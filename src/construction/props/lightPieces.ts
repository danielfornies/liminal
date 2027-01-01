import type { MaterialKey } from '../../materials/materialCatalog';
import { polar } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import { distance3, lerp3, plus } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { type LightBehavior, steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow, glowColorOf } from '../elements/lighting';
import { drawConeSide } from '../elements/lightVolumes';
import { drawReceding } from '../elements/mirrorImages';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';

/** The gallery's works in light and in looking-glass. */

/** A closed line on an upright plane, each corner `[x, y]`, that a cabinet repeats for ever. */
export const endlessFigures = {
    /** A doorway, as big as one. */
    door: [
        [-0.5, -1.2],
        [0.5, -1.2],
        [0.5, 0.95],
        [-0.5, 0.95],
    ],
    arch: [
        [-0.56, -1.15],
        [0.56, -1.15],
        ...Array.from({ length: 9 }, (_, step): Vec2 => polar([0, 0.35], (step / 8) * Math.PI, 0.56)),
    ],
    ring: Array.from({ length: 22 }, (_, step): Vec2 => polar([0, 0], (step / 22) * Math.PI * 2, 0.62)),
    triangle: [
        [-0.62, -0.72],
        [0.62, -0.72],
        [0, 0.86],
    ],
    /** A cross, all its arms alike. */
    cross: [
        [-0.2, -0.62],
        [0.2, -0.62],
        [0.2, -0.2],
        [0.62, -0.2],
        [0.62, 0.2],
        [0.2, 0.2],
        [0.2, 0.62],
        [-0.2, 0.62],
        [-0.2, 0.2],
        [-0.62, 0.2],
        [-0.62, -0.2],
        [-0.2, -0.2],
    ],
    /** A house, as a child draws one. */
    house: [
        [-0.58, -0.8],
        [0.58, -0.8],
        [0.58, 0.2],
        [0, 0.8],
        [-0.58, 0.2],
    ],
} as const satisfies Record<string, readonly Vec2[]>;
export type EndlessFigure = keyof typeof endlessFigures;

/** How big a cabinet of endless light is, and how deep: no deeper than a wardrobe. */
export const endlessCabinet = { width: 1.6, height: 2.7, depth: 0.42 } as const;

/**
 * A black cabinet as tall as a door and no deeper than a coat, facing +z, and in it a `figure` drawn in light going back,
 * and back, and back. Its other side is a looking-glass.
 */
export const addEndlessCabinet = (
    context: ChunkContext,
    placement: PropPlacement,
    figure: EndlessFigure,
    light: MaterialKey,
    behavior: LightBehavior = steadyLight,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { width, height, depth } = endlessCabinet;
        const [half, back, jamb] = [width / 2, -depth / 2, 0.06];
        mesh.box('galleryBlack', [-half, 0, back], [half, height, back + 0.03]);
        mesh.box('galleryBlack', [-half, 0, back], [-half + jamb, height, -back]);
        mesh.box('galleryBlack', [half - jamb, 0, back], [half, height, -back]);
        mesh.box('galleryBlack', [-half, height - jamb, back], [half, height, -back]);
        mesh.box('galleryBlack', [-half, 0, back], [half, jamb, -back]);
        mesh.box('mirrorSilver', [-half + 0.03, 0.03, back - 0.012], [half - 0.03, height - 0.03, back], ['s']);
        const centre = 1.42;
        const mouth = -back - 0.05;
        addGlow(context, light, { behavior, lightPosition: [0, centre, 1], candela: 7 }, (slot) =>
            drawReceding({ layers: 15, shrink: 0.86, depth: depth - 0.1 }, (scale, off, layer) => {
                const at = ([x, y]: Readonly<Vec2>): Vec3 => [x * scale, centre + y * scale, mouth - off];
                const corners = endlessFigures[figure].map(at);
                corners.forEach((corner, index) =>
                    mesh.tube(slot, corner, corners[(index + 1) % corners.length], 0.017 * scale, layer < 4 ? 6 : 4),
                );
            }),
        );
        context.addBoxCollider({ x0: -half, z0: back - 0.02, x1: half, z1: -back });
    });

/** How the rings of a well come together as they go: how many, how much each shrinks, and how far off the last is. */
export type WellShape = { half: number; layers: number; shrink: number; depth: number };

/**
 * A square well of light going away from `at`, `down` through the floor or up through the ceiling: a ring of light round
 * its mouth, and that ring again and again, each smaller, between black walls that meet in the end.
 */
export const drawWell = (
    { mesh }: ChunkContext,
    [x, y, z]: Vec3,
    down: boolean,
    light: SlotInput,
    { half, layers, shrink, depth }: WellShape,
): void => {
    const sign = down ? -1 : 1;
    const corners = (reach: number, off: number): Vec3[] =>
        (
            [
                [-1, -1],
                [1, -1],
                [1, 1],
                [-1, 1],
            ] as const
        ).map(([dx, dz]) => [x + dx * reach, y + sign * off, z + dz * reach]);
    const reachOf = (scale: number) => half * scale;
    drawReceding({ layers, shrink, depth }, (scale, off) => {
        const [near, next] = [
            corners(reachOf(scale), off),
            corners(reachOf(scale * shrink), depth * (1 - scale * shrink)),
        ];
        const bar = 0.035 * scale;
        near.forEach((corner, index) => {
            const [other, below, beyond] = [near[(index + 1) % 4], next[index], next[(index + 1) % 4]];
            const middle = lerp3(corner, other, 0.5);
            mesh.quad('inkBlack', [corner, other, beyond, below], [x - middle[0], sign * -0.2, z - middle[2]]);
            const inward = (point: Vec3): Vec3 => [
                point[0] - Math.sign(point[0] - x) * bar,
                point[1] + sign * bar,
                point[2] - Math.sign(point[2] - z) * bar,
            ];
            mesh.tube(light, inward(corner), inward(other), bar, 6);
        });
    });
    const last = shrink ** layers;
    mesh.quad('inkBlack', corners(reachOf(last), depth * (1 - last)) as [Vec3, Vec3, Vec3, Vec3], [0, -sign, 0]);
};

/** A shard of looking-glass about `size` across, silver on both faces and green at its broken edge, in the current frame. */
export const drawShard = (mesh: MeshBatcher, random: SeededRandom, size: number): void => {
    const count = random.integer(3, 5);
    const turn = random.range(0, Math.PI * 2);
    const outline = Array.from({ length: count }, (_, corner): Vec2 => {
        const angle = turn + ((corner + random.range(-0.28, 0.28)) / count) * Math.PI * 2;
        return polar([0, 0], angle, size * random.range(0.38, 0.72));
    });
    const thick = 0.006;
    for (const side of [1, -1])
        for (let corner = 1; corner < outline.length - 1; corner++)
            mesh.triangle(
                'mirrorSilver',
                [outline[0], outline[corner], outline[corner + 1]].map(([x, y]): Vec3 => [x, y, side * thick]) as [
                    Vec3,
                    Vec3,
                    Vec3,
                ],
                [0, 0, side],
            );
    outline.forEach(([x, y], corner) => {
        const [nx, ny] = outline[(corner + 1) % outline.length];
        mesh.quad(
            'bottle',
            [
                [x, y, thick],
                [nx, ny, thick],
                [nx, ny, -thick],
                [x, y, -thick],
            ],
            [ny - y, x - nx, 0],
        );
    });
};

/**
 * The outline of a doorway in light, `width` by `height`, `far` metres in front of an eye at `eye` and seen whole from
 * there alone: every length of it hangs on its own wires, at a distance of its own. Seen from the eye they join up. The
 * eye looks along the current frame's +z, whose origin lies on the floor under it.
 */
export const addScatteredDoor = (
    context: ChunkContext,
    { eye, far, width, height, light }: { eye: number; far: number; width: number; height: number; light: MaterialKey },
): void => {
    const { mesh, random, ceilingHeight } = context;
    const [half, foot, eyePoint] = [width / 2, 0.06, [0, eye, 0] as Vec3];
    const corners: Vec3[] = [
        [-half, foot, far],
        [-half, height, far],
        [half, height, far],
        [half, foot, far],
        [-half, foot, far],
    ];
    const lengths = corners.slice(1).flatMap((to, index) => {
        const from = corners[index];
        const pieces = Math.max(3, Math.round(distance3(from, to) / 0.62));
        return Array.from({ length: pieces }, (_, piece) => [
            lerp3(from, to, piece / pieces),
            lerp3(from, to, (piece + 1) / pieces),
        ]);
    });
    // And a handle, so that there is no doubt what it is.
    const handle: Vec3 = [half - 0.24, 1.7, far];
    lengths.push([handle, plus(handle, [0, 0.34, 0])]);
    const stand = (share: number, [from, to]: readonly Vec3[], tilt: number) =>
        [lerp3(eyePoint, from, share * (1 - tilt)), lerp3(eyePoint, to, share * (1 + tilt))] as const;
    addGlow(context, light, {}, (slot) => {
        for (const length of lengths) {
            const tilt = random.range(-0.1, 0.1);
            const share = Array.from({ length: 12 }, () => random.range(0.3, 0.9)).find((share) =>
                stand(share, length, tilt).every(
                    ([x, y, z]) =>
                        y > 2.2 ||
                        context.placement.claim(mesh.toChunkRect(rectAround([x, z], 0.14)), {
                            ignoreWays: true,
                            ignoreCorners: true,
                        }),
                ),
            );
            if (share === undefined) continue;

            const ends = stand(share, length, tilt);
            const radii = [1 - tilt, 1 + tilt].map((by) => 0.042 * share * by) as Vec2;
            mesh.taperedTube(slot, ends[0], ends[1], radii, 7);
            for (const [x, y, z] of ends) {
                mesh.tube('metalDark', [x, y, z], [x, ceilingHeight, z], 0.003, 3);
                if (y < 2) context.addCircleCollider([x, z], 0.05);
            }
        }
    });
    for (const z of [0.4, 0.75])
        context.addLight([0, 2.6, far * z], { color: glowColorOf(light), candela: 15, behavior: steadyLight });
};

/** The shade of a big pendant lamp and its cord, its mouth at `mouth` over `[x, z]`, white inside unless it is `dark`. */
const drawShade = (context: ChunkContext, [x, z]: Vec2, mouth: number, dark: boolean): void => {
    const { mesh, ceilingHeight } = context;
    mesh.tube('rubber', [x, mouth + 0.42, z], [x, ceilingHeight, z], 0.008, 5);
    mesh.cylinder('metalDark', [x, z], 0.05, [mouth + 0.3, mouth + 0.44], { segments: 10 });
    mesh.cylinder('galleryBlack', [x, z], 0.36, [mouth, mouth + 0.32], {
        topRadius: 0.06,
        segments: 20,
        capped: false,
    });
    mesh.lathe(
        dark ? 'tunnelDark' : 'plasticWhite',
        [x, mouth, z],
        [
            [0.05, 0.3],
            [0.35, 0.002],
        ],
        20,
    );
};

/** A big black pendant lamp over `at`, its mouth at `mouth`, and the cone of light it stands in the air, `radius` wide. */
export const addConeLamp = (context: ChunkContext, [x, z]: Vec2, mouth: number, radius: number): void => {
    const { mesh } = context;
    drawShade(context, [x, z], mouth, false);
    mesh.sphere('globe', [x, mouth + 0.12, z], 0.09, 12);
    context.addDownlight([x, mouth + 0.12, z], radius * 1.15, 0, {
        color: 0xfff0d8,
        candela: 30,
        behavior: steadyLight,
    });
    const around = (reach: number, y: number) => (angle: number) => {
        const [px, pz] = polar([x, z], angle, reach);
        return [px, y, pz] as Vec3;
    };
    drawConeSide(mesh, 'beamWhite', 28, { foot: around(radius, 0.01), head: around(0.3, mouth), pictured: [0, 1] });
};

/**
 * The same lamp, switched on, that throws the dark: a cone of it as solid as its neighbours' light, and a pool of it on the
 * floor. Anybody can walk in. From the inside it is dark all round.
 */
export const addDarkLamp = (context: ChunkContext, [x, z]: Vec2, mouth: number, radius: number): void => {
    const { mesh } = context;
    drawShade(context, [x, z], mouth, true);
    mesh.sphere('tunnelDark', [x, mouth + 0.12, z], 0.09, 12);
    mesh.disc('tunnelDark', [x, z], [0, radius * 1.12], 0.012);
    const segments = 36;
    for (let step = 0; step < segments; step++) {
        const [a, b] = [step, step + 1].map((at) => (at / segments) * Math.PI * 2);
        const point = (angle: number, reach: number, y: number): Vec3 => {
            const [px, pz] = polar([x, z], angle, reach);
            return [px, y, pz];
        };
        const [ox, oz] = polar([0, 0], (a + b) / 2, 1);
        for (const facing of [1, -1])
            mesh.quad(
                'tunnelDark',
                [point(a, radius, 0.012), point(b, radius, 0.012), point(b, 0.34, mouth), point(a, 0.34, mouth)],
                [ox * facing, 0.3 * facing, oz * facing],
            );
    }
};

/** The coloured lights of a kaleidoscope, the deep ones behind and the bright ones before them. */
const kaleidoscopeGlass = {
    deep: ['shopTeal', 'shopViolet', 'shopRose', 'abyssGlowViolet', 'shopAmber'],
    bright: ['abyssGlow', 'abyssGlowRed', 'abyssGlowGreen', 'crystalViolet', 'iceGlow', 'shopAmber', 'paperLamp'],
} as const satisfies Record<string, readonly MaterialKey[]>;

/**
 * One layer of a kaleidoscope over `[x, z]` at `y`, facing down: a wedge of splinters, `share` of them there, and the wedge
 * turned over and over between its two mirrors until it has gone all the way round.
 */
const drawKaleidoscopeLayer = (
    context: ChunkContext,
    [x, y, z]: Vec3,
    radius: number,
    glass: readonly MaterialKey[],
    share: number,
): void => {
    const { mesh, random } = context;
    const [mirrors, rows, columns] = [6, 7, 2];
    const wedge = Math.PI / mirrors;
    const corners = Array.from({ length: rows + 1 }, (_, row) =>
        Array.from({ length: columns + 1 }, (_, column): Vec2 => {
            const inner = row > 0 && row < rows;
            const reach = (row / rows) ** 0.85 * radius + (inner ? random.range(-0.28, 0.28) * (radius / rows) : 0);
            const across = column / columns + (column > 0 && column < columns ? random.range(-0.3, 0.3) : 0);
            return [across * wedge, reach];
        }),
    );
    for (let row = 0; row < rows; row++)
        for (let column = 0; column < columns; column++) {
            const [a, b] = [corners[row][column], corners[row][column + 1]];
            const [c, d] = [corners[row + 1][column + 1], corners[row + 1][column]];
            for (const splinter of [
                [a, b, c],
                [a, c, d],
            ]) {
                const colour = random.pick(glass);
                if (!random.chance(share)) continue;

                for (let image = 0; image < mirrors * 2; image++) {
                    const turned = splinter.map(([angle, reach]): Vec3 => {
                        const seen = image % 2 ? (image + 1) * wedge - angle : image * wedge + angle;
                        const [px, pz] = polar([x, z], seen, reach);
                        return [px, y, pz];
                    });
                    mesh.triangle(colour, turned as [Vec3, Vec3, Vec3], [0, -1, 0]);
                }
            }
        }
};

/**
 * A kaleidoscope `radius` across from its middle, let into the ceiling over `[x, z]`: three layers of coloured glass, each
 * turning at its own pace and its own way, so that what they make together is never made twice.
 */
export const addKaleidoscope = (context: ChunkContext, [x, z]: Vec2, radius: number): void => {
    const { mesh, random, ceilingHeight } = context;
    const layers = [
        { drop: 0.04, share: 0.86, rate: 1 / 190, glass: kaleidoscopeGlass.deep },
        { drop: 0.22, share: 0.42, rate: -1 / 130, glass: kaleidoscopeGlass.bright },
        { drop: 0.4, share: 0.24, rate: 1 / 90, glass: kaleidoscopeGlass.bright },
    ];
    for (const { drop, share, rate, glass } of layers)
        mesh.driven({ kind: 'turn', pivot: [x, 0, z], axis: [0, 1, 0], rate, phase: random.next() }, () =>
            drawKaleidoscopeLayer(context, [x, ceilingHeight - drop, z], radius, glass, share),
        );
    mesh.disc('tunnelDark', [x, z], [0, radius + 0.02], ceilingHeight - 0.02, 'down');
    const rim: Vec2 = [ceilingHeight - 0.6, ceilingHeight];
    mesh.ring('chrome', [x, z], radius + 0.02, rim, 'inward');
    mesh.ring('galleryBlack', [x, z], radius + 0.16, rim, 'outward');
    mesh.disc('galleryBlack', [x, z], [radius + 0.02, radius + 0.16], rim[0], 'down');
    const colors = [0x5fd0ff, 0xff6ac0, 0xffb060, 0x9a6bff];
    colors.forEach((color, index) => {
        const [lx, lz] = polar([x, z], (index / colors.length + 0.12) * Math.PI * 2, radius * 0.6);
        context.addLight([lx, ceilingHeight - 1.3, lz], {
            color,
            candela: 13,
            behavior: { kind: 'pulse', periodSeconds: lerp(9, 15, index / 3), minimum: 0.45 },
        });
    });
};

/** A stage lamp set on the floor and turned up to face +z, `candela` strong, throwing its light on what is at `target`. */
export const addFloorSpot = (context: ChunkContext, placement: PropPlacement, target: Vec3, candela: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('metalDark', [-0.16, 0, -0.13], [0.16, 0.025, 0.13]);
        for (const side of [-1, 1])
            mesh.box('metalDark', [side * 0.13 - 0.01, 0, -0.03], [side * 0.13 + 0.01, 0.3, 0.03]);
        mesh.taperedTube('galleryBlack', [0, 0.27, -0.17], [0, 0.31, 0.15], [0.08, 0.115], 14);
        mesh.taperedTube('globe', [0, 0.311, 0.15], [0, 0.312, 0.158], [0.098, 0.098], 14);
        context.addFloodlight([0, 0.32, 0.18], target, {
            spread: 0.62,
            color: 0xfff2dc,
            candela,
            behavior: steadyLight,
            hooded: true,
        });
        context.addBoxCollider(rectAround([0, 0], 0.17), { top: 0.4 });
    });
