import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { wayAlong } from '../elements/wayOn';
import type { MeshBatcher } from '../MeshBatcher';
import type { Quad } from '../quads';

/** The bands of a rainbow, outermost first. */
const rainbowBands = [
    'rainbowRed',
    'rainbowOrange',
    'rainbowYellow',
    'rainbowGreen',
    'rainbowBlue',
    'rainbowViolet',
] as const satisfies readonly MaterialKey[];

/**
 * A slab of glossy white wall standing on its own in the grass from `from` to `to`, `height` tall and
 * `thickness` thick, its upright edges eased round. It stands on the lowest ground along its foot.
 */
export const addWhiteSlab = (context: ChunkContext, from: Vec2, to: Vec2, height: number, thickness = 0.28): void => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    const middle: Vec2 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const foot = Math.min(context.groundHeight(from), context.groundHeight(to), context.groundHeight(middle)) - 0.3;
    const top = Math.max(context.groundHeight(from), context.groundHeight(to)) + height;
    context.mesh.orientedBox(
        'heavenWhite',
        [middle[0], (foot + top) / 2, middle[1]],
        [length, top - foot, thickness],
        [0, -Math.atan2(dz, dx), 0],
        0.05,
    );
    context.addSegmentCollider(from, to, thickness / 2);
};

/**
 * A green sign with a white arrow, as for the way out, on the face of a wall running from `from` to `to`,
 * `along` metres from `from` and `height` up, on the side `facing` (1 the left of the way from `from`).
 * The arrow points along the wall, the way on; where the way on does not lie along it, there is no sign.
 */
export const addArrowSign = (
    context: ChunkContext,
    [from, to]: [Vec2, Vec2],
    { along, height, facing, thickness }: { along: number; height: number; facing: 1 | -1; thickness: number },
): void => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const direction: Vec2 = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const out: Vec2 = [-direction[1] * facing, direction[0] * facing];
    const base = context.groundHeight([from[0] + direction[0] * along, from[1] + direction[1] * along]);
    const point = (u: number, y: number, w: number): Vec3 => [
        from[0] + direction[0] * u + out[0] * w,
        base + y,
        from[1] + direction[1] * u + out[1] * w,
    ];
    const sign = wayAlong(context, point(along, 0, 0), [direction[0], 0, direction[1]]);
    if (!sign) return;

    const face = thickness / 2;
    const half = 0.28;
    const center = point(along, height, face + 0.015);
    context.mesh.orientedBox(
        'signGreen',
        center,
        [half * 2, half * 2, 0.03],
        [0, -Math.atan2(direction[1], direction[0]), 0],
        0.01,
    );
    // The arrow: a shaft and a head, in the plane of the sign's face.
    const arrow: Vec2[] = [
        [-0.17, -0.045],
        [0.04, -0.045],
        [0.04, -0.12],
        [0.19, 0],
        [0.04, 0.12],
        [0.04, 0.045],
        [-0.17, 0.045],
    ];
    const at = ([u, y]: Vec2): Vec3 => point(along + u * sign, height + y, face + 0.032);
    const normal: Vec3 = [out[0], 0, out[1]];
    for (const [a, b, c] of [
        [0, 1, 6],
        [1, 5, 6],
        [2, 3, 4],
    ] as const) {
        context.mesh.triangle('heavenWhite', [at(arrow[a]), at(arrow[b]), at(arrow[c])], normal);
    }
};

/**
 * A wall of glossy white with one round-headed arch through it, `width` across and `height` to its top:
 * the arch `opening` wide, springing at `spring`. It stands across its frame's z axis, `thickness` deep.
 */
export const addArchway = (
    context: ChunkContext,
    placement: PropPlacement,
    {
        width,
        height,
        opening,
        spring,
        thickness,
    }: { width: number; height: number; opening: number; spring: number; thickness: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const [half, open] = [width / 2, opening / 2];
        const arc = Array.from({ length: 13 }, (_, index): Vec2 => {
            const angle = Math.PI - (index / 12) * Math.PI;
            return [Math.cos(angle) * open, spring + Math.sin(angle) * open];
        });
        const outline: Vec2[] = [
            [-half, -0.4],
            [-open, -0.4],
            [-open, spring],
            ...arc.slice(1, -1),
            [open, spring],
            [open, -0.4],
            [half, -0.4],
            [half, height],
            [-half, height],
        ];
        context.mesh.extrudeSide('heavenWhite', outline, [-thickness / 2, thickness / 2]);
        context.addSegmentCollider([0, -half], [0, -open], thickness / 2);
        context.addSegmentCollider([0, open], [0, half], thickness / 2);
        // Above the opening, for anyone standing on something under it.
        context.addSegmentCollider([0, -open], [0, open], thickness / 2, { bottom: spring + 0.2 });
    });

/** How far a sunflower's face looks up: the way it faces, and its own way up. */
const faceOut: Vec3 = [0, 0.33, 0.944];
const faceUp: Vec3 = [0, 0.944, -0.33];

/** The petals of a sunflower round `center`, pointed, in two rounds of which the one behind shows between the other. */
const drawPetals = (mesh: MeshBatcher, center: Vec3, radius: number, turned: number): void => {
    const petals = 11;
    const at = (angle: number, reach: number, out: number): Vec3 => {
        const [across, rise] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
        return [
            center[0] + across,
            center[1] + faceUp[1] * rise + faceOut[1] * out,
            center[2] + faceUp[2] * rise + faceOut[2] * out,
        ];
    };
    for (let petal = 0; petal < petals * 2; petal++) {
        const behind = petal % 2;
        const [angle, out] = [turned + (petal / petals) * Math.PI, -0.012 * behind];
        const [reach, wide] = [radius * (behind ? 0.94 : 1), 0.2];
        const outline: Quad = [
            at(angle, radius * 0.4, out),
            at(angle - wide, radius * 0.72, out + 0.012),
            at(angle, reach, out + 0.03),
            at(angle + wide, radius * 0.72, out + 0.012),
        ];
        mesh.quad('sunflowerPetal', outline, faceOut);
        if (behind) mesh.quad('sunflowerPetal', outline, [-faceOut[0], -faceOut[1], -faceOut[2]]);
    }
};

/** A sunflower `height` tall, its face turned towards its frame's +z and a little up, two leaves on its stalk. */
export const addSunflower = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const lean = random.range(-0.08, 0.08);
        const top: Vec3 = [lean, height, 0.06];
        mesh.taperedTube('sunflowerStalk', [0, -0.05, 0], top, [0.025, 0.014], 5);
        for (const [y, side] of [
            [height * 0.4, 1],
            [height * 0.62, -1],
        ] as const)
            mesh.ellipsoid('sunflowerStalk', [side * 0.13, y, 0.02], [0.13, 0.015, 0.08], [side * -0.3, 1, 0], 0, 6);
        const up: Vec3 = [0, 0.35, 1];
        const radius = random.range(0.16, 0.24);
        drawPetals(mesh, [top[0], top[1], top[2] + 0.02], radius * 1.25, random.range(0, 0.4));
        mesh.ellipsoid(
            'sunflowerHeart',
            [top[0], top[1] + 0.012, top[2] + 0.05],
            [radius * 0.55, 0.05, radius * 0.55],
            up,
            0,
            8,
        );
    });

/**
 * A rainbow standing on the ground, its foot `radius` out either side of `center` along `heading` (radians on
 * the floor plane), its six bands of glowing air soft-edged and fading into the ground at both ends.
 */
export const addRainbow = (context: ChunkContext, center: Vec3, radius: number, heading: number): void => {
    const band = Math.max(0.35, radius * 0.045);
    const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
    const normal: Vec3 = [-sin, 0, cos];
    const segments = 40;
    rainbowBands.forEach((material, index) => {
        const [inner, outer] = [radius - (index + 1) * band, radius - index * band + band * 0.4];
        const at = (angle: number, reach: number): Vec3 => [
            center[0] + cos * Math.cos(angle) * reach,
            center[1] + Math.sin(angle) * reach,
            center[2] + sin * Math.cos(angle) * reach,
        ];
        for (let step = 0; step < segments; step++) {
            const [a, b] = [(step / segments) * Math.PI, ((step + 1) / segments) * Math.PI];
            const [va, vb] = [Math.sin(a), Math.sin(b)];
            context.mesh.quad(material, [at(a, inner), at(b, inner), at(b, outer), at(a, outer)], normal, [
                [0, va],
                [0, vb],
                [1, vb],
                [1, va],
            ]);
        }
    });
};

/** A bench of glossy white, one smooth slab on two plinths, `length` long, facing its frame's +z. */
export const addWhiteBench = (context: ChunkContext, placement: PropPlacement, length = 1.8): void =>
    context.withFrame(placement, () => {
        const half = length / 2;
        const seat = 0.44;
        context.mesh.roundedBox('heavenWhite', [-half, seat - 0.1, -0.22], [half, seat, 0.22], 0.04, 1);
        for (const x of [-half + 0.3, half - 0.3])
            context.mesh.roundedBox('heavenWhite', [x - 0.14, -0.2, -0.18], [x + 0.14, seat - 0.1, 0.18], 0.03, 1);
        context.addSurface({ x0: -half + 0.15, z0: -0.12, x1: half - 0.15, z1: 0.15 }, seat, 'seat');
        context.addBoxCollider({ x0: -half, z0: -0.22, x1: half, z1: 0.22 });
        context.addSeat([0, seat, 0], { span: Math.max(0, half - 0.3), backless: true });
    });

/** The light of the heavens, in the glow it shines from and the colour of the light it casts. */
export type SkyGlow = { material: MaterialKey; color: number };

/** Soft warm light over the ways above the clouds, and the red of blood over hell on earth. */
export const skyGlows = {
    fair: { material: 'heavenGlow', color: 0xfff0d8 },
    fallen: { material: 'bloodGlow', color: 0xff2a14 },
} as const satisfies Record<string, SkyGlow>;

/** A lamp of the heavens: a slender white post and a ball of `glow` on top, `height` tall, lit. */
export const addOrbLamp = (
    context: ChunkContext,
    placement: PropPlacement,
    height = 2.6,
    glow: SkyGlow = skyGlows.fair,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.cylinder('heavenWhite', [0, 0], 0.05, [-0.1, height - 0.18], { segments: 8 });
        mesh.cylinder('spireGold', [0, 0], 0.09, [height - 0.22, height - 0.16], { segments: 10 });
        mesh.sphere(glow.material, [0, height, 0], 0.18, 12);
        context.addCircleCollider([0, 0], 0.1);
        context.addLight([0, height, 0], { color: glow.color, candela: 6, behavior: steadyLight });
    });

/**
 * A gate of light at the end of a way into the sky: a white arch, gilt along its edges, its opening filled
 * with `glow` there is no seeing through. It stands across its frame's z axis, as {@link addArchway} does.
 */
export const addGateOfLight = (
    context: ChunkContext,
    placement: PropPlacement,
    glow: SkyGlow = skyGlows.fair,
): void => {
    const [opening, spring] = [1.5, 2.1];
    addArchway(context, placement, { width: 2.6, height: spring + 1.3, opening, spring, thickness: 0.32 });
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const half = opening / 2;
        const arc = Array.from({ length: 11 }, (_, index): Vec2 => {
            const angle = (index / 10) * Math.PI;
            return [Math.cos(angle) * half, spring + Math.sin(angle) * half];
        });
        context.mesh.extrudeSide(glow.material, [[half, 0], ...arc, [-half, 0]], [-0.03, 0.03]);
        context.mesh.box('spireGold', [-0.18, spring + 1.3, -1.3], [0.18, spring + 1.36, 1.3]);
        context.addLight([0.6, spring, 0], { color: glow.color, candela: 14, behavior: steadyLight });
    });
};
