import type { MaterialKey } from '../../materials/materialCatalog';
import { type PaintingSubject, paintingAspect } from '../../materials/textures/paintingTexture';
import { lerp, smoothstep } from '../../shared/math';
import { onCircle } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';
import { capsule, clipped, ellipsoid, roundCone, type Solid, smoothUnion, subtract } from '../sculpt/sdf';
import { simplified } from '../sculpt/simplify';
import { drawPainting } from './sculptureProps';

/** What the strangest rooms of the gallery are made of: pictures with legs, ears for a wall, a keyboard with no end. */

/** How a pair of legs is caught in the middle of a step, each leg's knee and ankle out from its hip, along the way it walks. */
const strides = {
    striding: [
        { knee: [0.2, 0.44], ankle: [0.3, 0.075], heel: 0.03 },
        { knee: [-0.06, 0.42], ankle: [-0.33, 0.17], heel: 0.11 },
    ],
    passing: [
        { knee: [0.03, 0.44], ankle: [0, 0.065], heel: 0 },
        { knee: [0.2, 0.52], ankle: [0.02, 0.24], heel: 0.07 },
    ],
    stepping: [
        { knee: [0.12, 0.43], ankle: [0.1, 0.065], heel: 0 },
        { knee: [-0.02, 0.41], ankle: [-0.22, 0.12], heel: 0.07 },
    ],
} as const satisfies Record<string, readonly { knee: Vec2; ankle: Vec2; heel: number }[]>;
export type Stride = keyof typeof strides;

/** How high the hips of a pair of walking legs are, which is where whatever they carry begins. */
const hipHeight = 0.86;

/** A pair of bare legs from the hip down, walking towards +x. */
const legsSolid = (stride: Stride) => (): Solid => {
    const legs = strides[stride].flatMap(({ knee, ankle, heel }, index) => {
        const z = index ? -0.085 : 0.085;
        const [kneeAt, ankleAt]: [Vec3, Vec3] = [
            [knee[0], knee[1], z],
            [ankle[0], ankle[1], z],
        ];
        const thigh: Vec3 = [knee[0] * 0.3, lerp(hipHeight, knee[1], 0.36), z * 0.8];
        const calf: Vec3 = [lerp(knee[0], ankle[0], 0.3) - 0.025, lerp(knee[1], ankle[1], 0.3), z];
        const ball: Vec3 = [ankle[0] + 0.15 - heel * 0.35, ankle[1] - 0.042 - heel * 0.9, z];
        return [
            smoothUnion(
                0.035,
                // The hips grow out of the frame, so they are no thicker there than it is.
                roundCone([0, hipHeight + 0.08, z * 0.2], thigh, 0.045, 0.086),
                roundCone(thigh, kneeAt, 0.086, 0.056),
                roundCone(kneeAt, calf, 0.053, 0.058),
                roundCone(calf, ankleAt, 0.056, 0.034),
                roundCone([ankle[0] - 0.03, ankle[1] - 0.025, z], ball, 0.036, 0.03),
                roundCone(ball, [ball[0] + 0.055, ball[1] - 0.006 + heel * 0.25, z], 0.03, 0.018),
            ),
        ];
    });
    return smoothUnion(0.02, ...legs);
};

/**
 * A framed picture `width` wide walking off on a pair of bare legs, towards +x, its face to +z. `lean` tips it forward
 * into its step.
 */
export const addWalkingPicture = (
    context: ChunkContext,
    placement: PropPlacement,
    {
        subject,
        width,
        frame,
        stride,
        flesh,
        lean = 0,
    }: {
        subject: PaintingSubject;
        width: number;
        frame: MaterialKey;
        stride: Stride;
        flesh: MaterialKey;
        lean?: number;
    },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.withoutRefinement(() => mesh.sculpture(flesh, `walkingLegs:${stride}`, 0.028, legsSolid(stride)));
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { roll: -lean } }, () => {
            const height = width / paintingAspect[subject];
            const [bottom, half] = [hipHeight + width * 0.06 - 0.03, width / 2];
            mesh.withFrame({ position: [0, 0.005], turns: 0 }, () => drawPainting(mesh, subject, width, bottom, frame));
            // Its back: a stretcher and bare canvas, with the wire it hung by.
            mesh.box('grandCanvas', [-half, bottom, -0.022], [half, bottom + height, 0.004]);
            for (const x of [-half + 0.03, 0, half - 0.03])
                mesh.box('pineWood', [x - 0.028, bottom, -0.045], [x + 0.028, bottom + height, -0.02]);
            for (const y of [bottom + 0.03, bottom + height - 0.03])
                mesh.box('pineWood', [-half, y - 0.028, -0.045], [half, y + 0.028, -0.02]);
            const wire = bottom + height * 0.72;
            mesh.tube('metalDark', [-half + 0.03, wire, -0.05], [0, wire + 0.07, -0.055], 0.003, 4);
            mesh.tube('metalDark', [0, wire + 0.07, -0.055], [half - 0.03, wire, -0.05], 0.003, 4);
        });
        context.addBoxCollider({ x0: -width / 2 - 0.05, z0: -0.16, x1: width / 2 + 0.05, z1: 0.16 });
        context.addSight([0, 0.1], width / 2, 'wondrous', { kind: 'painting', subject });
    });

/** The line round the rim of an ear a metre tall, from where it leaves the head over the top and down to the lobe. */
const earRim: readonly Vec3[] = [
    [-0.1, 0.02, 0.06],
    [-0.17, 0.2, 0.08],
    [-0.1, 0.37, 0.12],
    [0.06, 0.43, 0.15],
    [0.21, 0.35, 0.18],
    [0.28, 0.18, 0.19],
    [0.26, 0, 0.18],
    [0.18, -0.17, 0.15],
    [0.09, -0.29, 0.13],
];

/** The fold inside it. */
const earFold: readonly Vec3[] = [
    [0.05, 0.27, 0.1],
    [0.14, 0.18, 0.13],
    [0.15, 0.02, 0.13],
    [0.08, -0.13, 0.12],
    [-0.03, -0.18, 0.11],
];

const strung = (line: readonly Vec3[], radius: number): Solid[] =>
    line.slice(1).map((point, index) => capsule(line[index], point, radius));

/** A left ear a metre tall growing out of a wall at z = 0. */
const earSolid = (): Solid =>
    clipped(
        smoothUnion(
            0.045,
            subtract(
                ellipsoid([0.05, 0.02, 0], [0.24, 0.4, 0.12]),
                ellipsoid([-0.02, -0.03, 0.13], [0.1, 0.15, 0.11]),
                0.05,
            ),
            smoothUnion(0.02, ...strung(earRim, 0.048)),
            smoothUnion(0.02, ...strung(earFold, 0.034)),
            ellipsoid([0.02, -0.36, 0.1], [0.105, 0.12, 0.05]),
            ellipsoid([-0.13, -0.04, 0.1], [0.045, 0.07, 0.05]),
        ),
        0,
    );

/** An ear `height` tall growing out of the edge wall at `side`, `along` it and `up` it; every other one is a right ear. */
export const addWallEar = (
    context: ChunkContext,
    side: Side,
    [along, up]: Vec2,
    { height, material, askew = 0 }: { height: number; material: MaterialKey; askew?: number },
): void => {
    const [x, , z] = wallFacePoint(side, along, 0, 0);
    const turns = ({ n: 0, e: 3, s: 2, w: 1 } as const)[side];
    context.withFrame(
        { position: [x, z], turns, elevation: up, decay: 'whole', pose: { scale: height, roll: askew } },
        () => {
            const { mesh } = context;
            // Meshed fine and then thinned, since a wall of them is seen at once and one of them close to.
            const [cell, share] = height > 1 ? [0.022, 0.5] : [0.036, 0.22];
            mesh.withoutRefinement(() =>
                mesh.sculpture(material, `wallEar:${cell}`, cell, earSolid, (ear) => simplified(ear, share)),
            );
        },
    );
};

/** A white key and the black one after it, where there is one, in an octave. */
const hasSharp = [true, true, false, true, true, true, false] as const;

/**
 * A keyboard that climbs out of the end of a piano in a spiral of `radius` round its frame's middle, from `heights[0]` to
 * `heights[1]`, its keys a finger wide to begin with and as wide as a door by the time it reaches the ceiling. It starts
 * at `angle`. Returns how far round it is where it first clears a head.
 */
export const addEndlessKeyboard = (
    context: ChunkContext,
    placement: PropPlacement,
    {
        radius,
        heights: [bottom, top],
        turns,
        angle: from,
        wood,
    }: { radius: number; heights: Vec2; turns: number; angle: number; wood: MaterialKey },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const length = Math.PI * 2 * radius * turns;
        const growth = 1.0125;
        const heightAt = (run: number) => lerp(bottom, top, (run / length) ** 1.15);
        let [run, wide, key] = [0, 0.03, 0];
        while (run + wide < length) {
            const angle = from + (run + wide / 2) / radius;
            const [y, deep] = [heightAt(run), Math.min(1.15, 0.16 + wide * 1.9)];
            const pitch = Math.atan2(heightAt(run + wide) - y, wide);
            const thick = 0.02 + wide * 0.12;
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
            const drawKey = () => {
                const half = (wide / 2) * 0.96;
                mesh.box('grandIvory', [-half, 0, 0], [half, thick, deep]);
                mesh.box(wood, [-wide / 2, -thick * 2.2, -0.05 - wide * 0.2], [wide / 2, -0.004, deep + 0.02]);
                mesh.box(wood, [-wide / 2, -0.004, -0.05 - wide * 0.2], [wide / 2, thick * 2.4, -0.004]);
                if (hasSharp[key % 7])
                    mesh.box(
                        'grandLeatherBlack',
                        [wide / 2 - wide * 0.27, thick, 0.002],
                        [wide / 2 + wide * 0.27, thick * 2.1, deep * 0.62],
                    );
            };
            // In this frame x runs on along the keyboard and z in towards the middle of the spiral. The higher it climbs the
            // further it turns its keys down, so that whoever stands under it sees them and not its case.
            mesh.withFrame(
                { position: [cos * radius, sin * radius], turns: 0, pose: { yaw: -angle - Math.PI / 2, roll: pitch } },
                () => {
                    const turned = smoothstep(0.02, 0.5, run / length) * 2.1;
                    mesh.withFrame({ position: [0, 0], turns: 0, pose: { pitch: turned } }, drawKey);
                },
                y,
            );
            run += wide;
            wide *= growth;
            key++;
        }
        const clears = Array.from({ length: 200 }, (_, index) => (index / 200) * length).find(
            (at) => heightAt(at) > 2.35,
        );
        const stops = Math.ceil((clears ?? length) / 0.7);
        for (let stop = 0; stop < stops; stop++) {
            const [a, b] = [stop, stop + 1].map((step): Vec2 => {
                const [x, , z] = onCircle(from + (step * 0.7) / radius, radius - 0.15, 0);
                return [x, z];
            });
            context.addSegmentCollider(a, b, 0.26, { bottom: 0, top: 2.4 });
        }
    });

/** A pea on a cushion under a dome of glass, on a column of black marble as high as a chest. */
export const addPea = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.lathe(
            'marbleBlack',
            [0, 0, 0],
            [
                [0.34, 0],
                [0.34, 0.1],
                [0.29, 0.14],
                [0.23, 0.2],
                [0.21, 0.8],
                [0.24, 0.9],
                [0.3, 0.96],
                [0.31, 1.02],
                [0, 1.02],
            ],
            32,
        );
        mesh.torus('gold', [0, 0.2, 0], 0.24, 0.018);
        mesh.torus('gold', [0, 0.88, 0], 0.235, 0.014);
        mesh.torus('gold', [0, 1.025, 0], 0.235, 0.012);
        mesh.ellipsoid('velvet', [0, 1.065, 0], [0.155, 0.05, 0.155], [0, 1, 0], 0, 20);
        for (let tassel = 0; tassel < 4; tassel++) {
            const [x, , z] = onCircle((tassel / 4) * Math.PI * 2 + 0.785, 0.15, 0);
            mesh.sphere('gold', [x, 1.055, z], 0.016, 8);
            mesh.taperedTube('gold', [x, 1.05, z], [x * 1.28, 1.03, z * 1.28], [0.006, 0.014], 7);
        }
        mesh.sphere('toyGreen', [0, 1.124, 0], 0.011, 14);
        mesh.lathe(
            'glass',
            [0, 1.02, 0],
            [
                [0.215, 0],
                [0.215, 0.22],
                [0.19, 0.32],
                [0.12, 0.4],
                [0.03, 0.43],
                [0, 0.431],
            ],
            28,
        );
        mesh.sphere('gold', [0, 1.47, 0], 0.02, 10);
        context.addCircleCollider([0, 0], 0.36);
        context.addSight([0, 0], 0.4, 'wondrous');
    });
