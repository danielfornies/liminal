import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addIcicles } from '../elements/ice';
import { addGlow } from '../elements/lighting';
import { addLump } from '../elements/nature';
import { addPropDoor, doorwayOnFace } from '../elements/paintedDoors';
import { addSnowBlanket, addSnowdrift } from '../elements/snowpack';
import type { MeshBatcher } from '../MeshBatcher';
import { drawAnimal } from './animals';
import { drawCutStag } from './cubistBeasts';
import { meshStones, type Stone, stoneOf } from './dreamer/stone';
import { addFigure } from './figures';

/**
 * What is left out in the far north: sleds and snowshoes, a fishing hut on the ice, an aeroplane that
 * came down, a watchtower, felled timber under snow, and things frozen whole.
 */

const fire = { kind: 'fire' } as const satisfies LightBehavior;

/** A freight sled along z, its runners swept up at +z, `laden` with what someone meant to come back for. */
export const addSled = (context: ChunkContext, placement: PropPlacement, laden = false): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.3, 0.3]) {
            const run: Vec3[] = [
                [x, 0.03, -0.95],
                [x, 0.03, 0.55],
                [x, 0.08, 0.8],
                [x, 0.22, 0.98],
                [x, 0.4, 1.02],
            ];
            for (let index = 0; index + 1 < run.length; index++)
                mesh.tube('deadwood', run[index], run[index + 1], 0.024, 5);
            for (const z of [-0.8, -0.2, 0.4]) mesh.tube('deadwood', [x, 0.03, z], [x * 0.92, 0.24, z], 0.018, 5);
            mesh.tube('deadwood', [x * 0.92, 0.25, -0.9], [x * 0.92, 0.25, 0.7], 0.018, 5);
            mesh.tube('deadwood', [x * 0.92, 0.25, -0.85], [x * 0.8, 0.9, -1.05], 0.018, 5);
        }
        mesh.tube('deadwood', [-0.3, 0.4, 1.02], [0.3, 0.4, 1.02], 0.02, 5);
        mesh.tube('deadwood', [-0.27, 0.9, -1.05], [0.27, 0.9, -1.05], 0.02, 5);
        for (let slat = -2; slat <= 2; slat++)
            mesh.box('plankOld', [slat * 0.12 - 0.045, 0.265, -0.92], [slat * 0.12 + 0.045, 0.285, 0.72]);
        mesh.tube('rope', [-0.28, 0.4, 1.03], [-0.05, 0.04, 1.6], 0.01, 4);
        mesh.tube('rope', [0.28, 0.4, 1.03], [-0.05, 0.04, 1.6], 0.01, 4);
        if (laden) {
            mesh.roundedBox('tentCanvas', [-0.26, 0.29, -0.75], [0.26, 0.62, 0.05], 0.09, 2);
            mesh.roundedBox('cardboard', [-0.22, 0.29, 0.12], [0.2, 0.52, 0.5], 0.015, 1);
            mesh.ellipsoid('woolRed', [0, 0.68, -0.35], [0.24, 0.09, 0.13], [0, 1, 0], random.range(-0.3, 0.3));
            for (const z of [-0.55, -0.15, 0.32]) {
                mesh.tube('rope', [-0.28, 0.29, z], [-0.25, 0.63, z], 0.008, 4);
                mesh.tube('rope', [-0.25, 0.635, z], [0.25, 0.635, z], 0.008, 4);
                mesh.tube('rope', [0.28, 0.29, z], [0.25, 0.63, z], 0.008, 4);
            }
        }
        context.addBoxCollider({ x0: -0.34, z0: -1.05, x1: 0.34, z1: 1.03 }, { bottom: -1, top: 0.9 });
    });

/** One snowshoe standing on its tail along y, its face to +z. */
const drawSnowshoe = (mesh: MeshBatcher): void => {
    const rim = Array.from({ length: 15 }, (_, index): Vec3 => {
        const t = index / 14;
        const angle = Math.PI * 2 * t - Math.PI / 2;
        const up = 0.62 + Math.sin(angle) * 0.4;
        return [Math.cos(angle) * 0.13 * (0.6 + up * 0.55), up, up > 0.9 ? (up - 0.9) * 0.4 : 0];
    });
    for (let index = 0; index + 1 < rim.length; index++) mesh.tube('deadwood', rim[index], rim[index + 1], 0.011, 5);
    mesh.tube('deadwood', [0, 0.22, 0], [0, 0, 0], 0.012, 5);
    for (const y of [0.48, 0.78]) mesh.tube('deadwood', [-0.115, y, 0], [0.115, y, 0], 0.009, 5);
    for (let lace = 0; lace < 7; lace++) {
        const y = 0.34 + lace * 0.085;
        mesh.tube('rope', [-0.1, y, 0], [0.1, y + 0.07, 0], 0.004, 3);
        mesh.tube('rope', [0.1, y, 0], [-0.1, y + 0.07, 0], 0.004, 3);
    }
    mesh.box('bootLeather', [-0.05, 0.55, -0.012], [0.05, 0.72, 0.014]);
};

/** A pair of snowshoes: `hung` on the wall behind, or `stuck` upright in the snow where someone stepped out of them. */
export const addSnowshoes = (context: ChunkContext, placement: PropPlacement, how: 'hung' | 'stuck' = 'stuck'): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const side of [-1, 1])
            mesh.withFrame(
                {
                    position: [side * 0.17, 0],
                    turns: 0,
                    pose:
                        how === 'hung'
                            ? { roll: side * 0.12 }
                            : {
                                  roll: side * random.range(0.02, 0.2),
                                  pitch: random.range(-0.15, 0.15),
                                  yaw: random.range(-0.5, 0.5),
                              },
                },
                () => drawSnowshoe(mesh),
                how === 'hung' ? 0 : -0.14,
            );
    });

/** A map of the country round, drawn by hand, pinned to a wall at `at` whose face is `out`. */
export const addMapSheet = (context: ChunkContext, at: Vec3, out: Vec3): void => {
    const { mesh, random } = context;
    const across: Vec3 = [out[2], 0, -out[0]];
    const point = (u: number, v: number, off = 0.004): Vec3 => [
        at[0] + across[0] * u + out[0] * off,
        at[1] + v,
        at[2] + across[2] * u + out[2] * off,
    ];
    mesh.quad('fairCream', [point(-0.34, -0.24), point(0.34, -0.24), point(0.34, 0.24), point(-0.34, 0.24)], out);
    // The creases it was folded along, and a pin in each corner.
    for (const u of [-0.17, 0, 0.17]) mesh.tube('cardboard', point(u, -0.24, 0.005), point(u, 0.24, 0.005), 0.0014, 3);
    mesh.tube('cardboard', point(-0.34, 0, 0.005), point(0.34, 0, 0.005), 0.0014, 3);
    for (const u of [-0.32, 0.32]) for (const v of [-0.22, 0.22]) mesh.sphere('fairRed', point(u, v, 0.008), 0.006, 5);
    // Hills drawn in rings, one inside another, and a river between them.
    for (let hill = 0; hill < 3; hill++) {
        const [u, v] = [-0.21 + hill * 0.2, hill % 2 ? -0.1 : 0.1];
        const wobble = random.range(0, 6);
        for (let ring = 1; ring < 5; ring++) {
            const at = (step: number): Vec3 => {
                const angle = (step / 9) * Math.PI * 2;
                const reach = ring * 0.021 * (1 + Math.sin(angle * 2 + wobble) * 0.28);
                return point(u + Math.cos(angle) * reach, v + Math.sin(angle) * reach * 0.8, 0.006);
            };
            for (let step = 0; step < 9; step++) mesh.tube('carBrown', at(step), at(step + 1), 0.0011, 3);
        }
    }
    let from = point(-0.33, random.range(-0.05, 0.05), 0.0065);
    for (let step = 1; step <= 9; step++) {
        const to = point(-0.33 + step * 0.073, Math.sin(step * 1.3) * 0.045 + random.range(-0.02, 0.02), 0.0065);
        mesh.tube('fairBlue', from, to, 0.0022, 3);
        from = to;
    }
    for (let cross = 0; cross < 3; cross++) {
        const [u, v] = [random.range(-0.25, 0.25), random.range(-0.17, 0.17)];
        for (const lean of [-1, 1])
            mesh.tube(
                'woolRed',
                point(u - 0.018, v - 0.018 * lean, 0.008),
                point(u + 0.018, v + 0.018 * lean, 0.008),
                0.003,
                3,
            );
    }
};

/** Trunks felled, trimmed and stacked along x for a lorry that never came, snow lying along the top. */
export const addLogDeck = (context: ChunkContext, placement: PropPlacement, length: number, rows = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const pitch = 0.4;
        for (let row = 0; row < rows; row++)
            for (let log = 0; log < rows + 1 - row; log++) {
                const z = (log - (rows - row) / 2) * pitch;
                const y = 0.19 + row * pitch * 0.86;
                const [near, far] = [-half + random.range(-0.2, 0.2), half + random.range(-0.2, 0.2)];
                const radius = random.range(0.17, 0.2);
                mesh.taperedTube(
                    random.chance(0.25) ? 'birchWall' : 'bark',
                    [near, y, z],
                    [far, y, z],
                    [radius, radius * 0.86],
                    10,
                );
                for (const [x, size] of [
                    [near - 0.004, radius],
                    [far + 0.004, radius * 0.86],
                ])
                    mesh.tube('deadwood', [x - 0.003, y, z], [x + 0.003, y, z], size * 0.9, 10, true);
            }
        const wide = ((rows + 1) * pitch) / 2;
        for (const x of [-half * 0.6, half * 0.6])
            for (const side of [-1, 1])
                mesh.tube('deadwood', [x, -0.2, side * (wide + 0.05)], [x, 1.25, side * (wide + 0.12)], 0.05, 6, true);
        const top = 0.19 + (rows - 1) * pitch * 0.86 + 0.2;
        addSnowBlanket(
            context,
            {
                a: [-half * 0.94, top - 0.04, -0.34],
                b: [half * 0.94, top - 0.04, -0.34],
                c: [half * 0.94, top - 0.04, 0.34],
                d: [-half * 0.94, top - 0.04, 0.34],
            },
            0.2,
        );
        context.addBoxCollider({ x0: -half, z0: -wide, x1: half, z1: wide });
    });

/** A bush plane's fuselage as a lathe: how wide it is, metre by metre from its broken tail to its cowling. */
const hull: readonly Vec2[] = [
    [0.34, 0],
    [0.46, 0.9],
    [0.6, 1.8],
    [0.68, 2.6],
    [0.7, 3.6],
    [0.66, 4.3],
    [0.56, 4.7],
];

/** A wing `length` long out along x from the origin, its leading edge to +z. */
const drawWing = (mesh: MeshBatcher, length: number, tip: MaterialKey): void => {
    mesh.withFrame({ position: [0, 0], turns: 0 }, () => {
        mesh.roundedBox('planeSkin', [0, -0.07, -0.72], [length * 0.8, 0.07, 0.72], 0.069, 2);
        mesh.roundedBox(tip, [length * 0.8, -0.065, -0.7], [length, 0.065, 0.7], 0.064, 2);
        mesh.box('charBlack', [length * 0.35, 0.071, -0.52], [length * 0.78, 0.073, -0.5]);
    });
};

/** The ski of an aeroplane, along z, its tip turned up at +z and the stub of its strut on it. */
const drawSki = (mesh: MeshBatcher): void => {
    mesh.box('planeRed', [-0.13, 0, -0.85], [0.13, 0.035, 0.7]);
    mesh.orientedBox('planeRed', [0, 0.1, 0.86], [0.26, 0.035, 0.4], [-0.5, 0, 0]);
    mesh.box('stoveIron', [-0.02, 0.035, -0.6], [0.02, 0.09, 0.5]);
    for (const z of [-0.25, 0.2]) mesh.tube('stoveIron', [0, 0.07, z], [0, 0.42, -0.02], 0.022, 6, true);
};

/** What makes an aeroplane of a tube: the seams its skin is riveted along, a door gone from its side, and its struts. */
const drawHullFittings = (mesh: MeshBatcher): void => {
    const widthAt = (z: number): number => {
        const next = Math.max(
            1,
            hull.findIndex(([, along]) => along >= z),
        );
        const [[a, from], [b, to]] = [hull[next - 1], hull[next]];
        return lerp(a, b, (z - from) / (to - from));
    };
    for (const z of [0.45, 0.95, 1.45, 1.95, 3.85, 4.3])
        mesh.withFrame({ position: [0, z], turns: 0 }, () => {
            const reach = widthAt(z);
            const steps = 20;
            for (let step = 0; step < steps; step++) {
                const at = (turn: number): Vec3 => {
                    const angle = (turn / steps) * Math.PI * 2;
                    return [Math.cos(angle) * (reach + 0.002), Math.sin(angle) * (reach + 0.002) * 1.12, 0];
                };
                mesh.tube('stoveIron', at(step), at(step + 1), 0.005, 3);
            }
        });
    // The doorway, dark inside, with its sill bent.
    mesh.orientedBox('charBlack', [0.62, -0.05, 2.02], [0.09, 0.95, 0.62], [0, -0.1, 0.1], 0.03);
    mesh.tube('planeRed', [0.67, 0.44, 1.7], [0.67, 0.44, 2.34], 0.018, 5);
    for (const z of [1.7, 2.34]) mesh.tube('planeRed', [0.67, 0.44, z], [0.66, -0.53, z], 0.018, 5);
    // The bars of the windscreen.
    for (const x of [-0.42, -0.14, 0.14, 0.42]) mesh.tube('planeSkin', [x, 0.76, 4.06], [x, 0.49, 4.52], 0.015, 5);
    mesh.tube('stoveIron', [-0.45, 1.02, 0.7], [0.3, 0.72, 2.9], 0.004, 3);
    mesh.tube('stoveIron', [-0.45, 0.4, 0.7], [-0.45, 1.05, 0.7], 0.014, 5, true);
};

/**
 * A bush plane down in the snow, its nose to +z: one wing still on, the other torn off beside it, the tail thrown
 * clear, and a flare someone lit before they walked away, if it still `burns`.
 */
export const addPlaneWreck = (context: ChunkContext, placement: PropPlacement, burns: boolean): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        mesh.withFrame(
            { position: [0, -2.2], turns: 0, pose: { roll: -0.2, pitch: 0.09 } },
            () => {
                mesh.shapedLathe('planeSkin', [0, 0, 0], hull, {
                    rotation: [Math.PI / 2, 0, 0],
                    scale: [1, 1, 1.12],
                    segments: 18,
                });
                mesh.shapedLathe(
                    'charBlack',
                    [0, 0, 0.02],
                    [
                        [0.32, 0],
                        [0.02, 0.5],
                    ],
                    { rotation: [Math.PI / 2, 0, 0], segments: 14 },
                );
                // Cowling, a radial engine in it, and what the ground left of the propeller.
                mesh.shapedLathe(
                    'planeRed',
                    [0, -0.02, 4.55],
                    [
                        [0.6, 0],
                        [0.62, 0.5],
                        [0.55, 0.78],
                        [0.42, 0.8],
                    ],
                    { rotation: [Math.PI / 2, 0, 0], segments: 18 },
                );
                for (let cylinder = 0; cylinder < 9; cylinder++) {
                    const angle = (cylinder / 9) * Math.PI * 2;
                    mesh.tube(
                        'stoveIron',
                        [Math.cos(angle) * 0.14, Math.sin(angle) * 0.14 - 0.02, 5.22],
                        [Math.cos(angle) * 0.44, Math.sin(angle) * 0.44 - 0.02, 5.22],
                        0.07,
                        7,
                    );
                }
                mesh.ellipsoid('planeSkin', [0, -0.02, 5.45], [0.15, 0.15, 0.2]);
                for (const [turn, bend] of [
                    [0.5, 0.55],
                    [0.5 + Math.PI, 0.15],
                ]) {
                    const [c, s] = [Math.cos(turn), Math.sin(turn)];
                    mesh.orientedBox(
                        'stoveIron',
                        [c * 0.5, s * 0.5 - 0.02, 5.46],
                        [0.85, 0.14, 0.03],
                        [0, 0, turn],
                        0.01,
                    );
                    mesh.orientedBox(
                        'stoveIron',
                        [c * 1.1, s * 1.1 - 0.02, 5.46 - bend * 0.3],
                        [0.5, 0.12, 0.025],
                        [0, bend * 1.4, turn],
                        0.01,
                    );
                }
                drawHullFittings(mesh);
                // The cabin's glass, crazed and dark, over a stripe of red.
                for (const side of [-1, 1]) {
                    for (const z of [2.3, 3.0])
                        mesh.orientedBox(
                            'darkWindow',
                            [side * 0.69, 0.3, z + 0.3],
                            [0.06, 0.36, 0.52],
                            [0, 0, side * 0.28],
                            0.02,
                        );
                    mesh.orientedBox(
                        'planeRed',
                        [side * 0.71, -0.06, 2.4],
                        [0.03, 0.12, 3.4],
                        [0, side * 0.03, 0],
                        0.01,
                    );
                }
                mesh.orientedBox('darkWindow', [0, 0.62, 4.28], [0.84, 0.03, 0.5], [0.62, 0, 0], 0.01);
                mesh.withFrame(
                    { position: [0.35, 3.2], turns: 0, pose: { roll: 0.04 } },
                    () => drawWing(mesh, 5.2, 'planeRed'),
                    0.78,
                );
                mesh.tube('stoveIron', [0.6, -0.3, 3.2], [2.7, 0.74, 3.2], 0.03, 6);
                mesh.orientedBox('planeSkin', [-0.2, 0.78, 3.2], [1, 0.12, 1.4], [0, 0, 0.1], 0.03);
                for (const z of [2.7, 3.2, 3.7])
                    mesh.tube('stoveIron', [-0.65, 0.76, z], [-1.05 - random.range(0, 0.3), 0.6, z + 0.1], 0.02, 5);
            },
            0.52,
        );
        // The wing torn off, up on its broken root, and the tail thrown clear.
        mesh.withFrame(
            { position: [-1.7, -1.4], turns: 0, pose: { yaw: 2.6, roll: -0.12, pitch: 0.25 } },
            () => drawWing(mesh, 4.6, 'planeRed'),
            0.42,
        );
        mesh.withFrame(
            { position: [0.9, -4], turns: 0, pose: { yaw: 0.7, roll: 0.9 } },
            () => {
                mesh.shapedLathe(
                    'planeSkin',
                    [0, 0, -1.6],
                    [
                        [0.1, 0],
                        [0.2, 0.7],
                        [0.32, 1.6],
                    ],
                    { rotation: [Math.PI / 2, 0, 0], segments: 14 },
                );
                mesh.orientedBox('planeRed', [0, 0.72, -1.25], [0.07, 1.3, 0.8], [-0.25, 0, 0], 0.03);
                mesh.orientedBox('planeSkin', [0, 0.05, -1.25], [2.3, 0.06, 0.62], [0, 0, 0], 0.028);
            },
            0.3,
        );
        // The torn end of the wing: its spars and what is left of the ribs, bent back.
        for (const z of [-0.35, 0.1, 0.45])
            mesh.tube('stoveIron', [-1.75, 0.45, -1.4 + z], [-1.2 + z * 0.3, 0.72 + z * 0.2, -1.3 + z * 1.2], 0.022, 5);
        // The ski it came down on, snapped off.
        mesh.withFrame(
            { position: [1.75, 2.75], turns: 0, pose: { yaw: 0.5, pitch: -0.12 } },
            () => drawSki(mesh),
            0.08,
        );
        addSnowBlanket(
            context,
            { a: [0.9, 1.32, 0.35], b: [5.1, 0.32, 0.35], c: [5.1, 0.32, 1.65], d: [0.9, 1.32, 1.65] },
            0.14,
        );
        addSnowdrift(context, [-0.75, 0.6], { width: 2.6, reach: 1.7, height: 0.65, yaw: -Math.PI / 2 });
        addSnowdrift(context, [0.7, 0.2], { width: 1.8, reach: 1.4, height: 0.4, yaw: Math.PI / 2 });
        for (let crate = random.integer(2, 4); crate > 0; crate--) {
            const [x, z, size] = [random.range(-2.6, 2.4), random.range(-4.6, -2.6), random.range(0.22, 0.34)];
            mesh.orientedBox(
                random.pick(['plankOld', 'cardboard'] as const),
                [x, size * 0.55, z],
                [size * 2, size * 1.3, size * 1.5],
                [random.range(-0.3, 0.3), random.range(0, 3), random.range(-0.3, 0.3)],
                0.01,
            );
        }
        if (burns) {
            mesh.tube('planeRed', [1.6, 0.04, 3.9], [1.78, 0.09, 3.98], 0.016, 6, true);
            addGlow(context, 'flareLight', { behavior: fire, lightPosition: [1.95, 0.7, 4.05], candela: 24 }, (slot) =>
                mesh.taperedTube(slot, [1.78, 0.09, 3.98], [1.95, 0.24, 4.08], [0.03, 0.005], 6),
            );
        }
        context.addSight([0, 0], 3, 'sombre');
        context.addBoxCollider({ x0: -0.8, z0: -2.3, x1: 0.85, z1: 3.4 });
        context.addBoxCollider({ x0: 0.7, z0: 0.3, x1: 5.3, z1: 1.75 });
        context.addBoxCollider({ x0: -5.4, z0: -1.8, x1: -1.2, z1: 1.2 });
        context.addBoxCollider({ x0: 0.1, z0: -5.2, x1: 1.6, z1: -3.6 });
    });

/** A hole cut through the ice, slush round it, a line down into it from a stick laid across. */
export const addIceHole = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        mesh.disc('charBlack', [0, 0], [0, 0.24], 0.055);
        mesh.disc('streamWater', [0, 0], [0, 0.24], 0.06);
        // Slush thrown out round it and frozen again, and the plates it was cut in.
        for (let lump = 0; lump < 13; lump++) {
            const angle = (lump / 13) * Math.PI * 2 + random.range(-0.15, 0.15);
            const out = random.range(0.28, 0.36);
            const at: Vec3 = [Math.cos(angle) * out, 0.045, Math.sin(angle) * out];
            if (lump % 3) addIceChip(context, at, random.range(0.07, 0.13));
            else mesh.ellipsoid('winterSnow', at, [0.12, 0.05, 0.09], [0, 1, 0], angle, 8);
        }
        addIceChip(context, [0.52, 0.05, 0.3], 0.24);
        mesh.tube('deadwood', [-0.42, 0.13, 0.05], [0.42, 0.13, -0.04], 0.012, 5);
        mesh.tube('rope', [0, 0.125, 0], [0.02, 0.05, 0], 0.003, 3);
    });

/** What a fishing hut was nailed together with, and what hangs on it: battens, corner boards, window frames, the catch. */
const addHutFittings = (context: ChunkContext, [half, deep]: Vec2): void => {
    const { mesh, random } = context;
    const top = (z: number) => lerp(1.8, 2.15, (z + deep) / (deep * 2));
    for (const side of [-1, 1]) {
        const face = side * (half + 0.008);
        for (const z of [-0.78, -0.5, 0.5, 0.78])
            mesh.box('deadwood', [face - 0.012, 0.14, z - 0.02], [face + 0.012, top(z) - 0.03, z + 0.02]);
        for (const z of [-deep, deep])
            mesh.box('deadwood', [face - 0.03, 0.1, z - 0.045], [face + 0.03, top(z), z + 0.045]);
        for (const y of [1.08, 1.5])
            mesh.box('deadwood', [face - 0.02, y - 0.02, -0.25], [face + 0.025, y + 0.02, 0.25]);
        for (const z of [-0.22, 0, 0.22])
            mesh.box('deadwood', [face - 0.02, 1.08, z - 0.018], [face + 0.022, 1.5, z + 0.018]);
    }
    for (const x of [-0.6, 0, 0.6])
        mesh.box('deadwood', [x - 0.02, 0.14, -deep - 0.02], [x + 0.02, 1.78, -deep + 0.005]);
    for (const x of [-0.38, 0.38]) mesh.box('deadwood', [x - 0.03, 0.14, deep - 0.06], [x + 0.03, 1.9, deep + 0.02]);
    mesh.box('deadwood', [-0.41, 1.84, deep - 0.06], [0.41, 1.9, deep + 0.02]);
    // A tow rope from the runners, and the pipe's collar and cowl.
    for (const x of [-0.7, 0.7]) mesh.tube('rope', [x, 0.12, -deep - 0.26], [x * 0.15, 0.05, -deep - 1.05], 0.012, 4);
    mesh.cylinder('metalRust', [half - 0.25, -deep + 0.6], 0.09, [1.92, 1.96], { segments: 10 });
    mesh.cylinder('metalRust', [half - 0.25, -deep + 0.6], 0.11, [2.8, 2.9], { segments: 10, topRadius: 0.02 });
    // The catch, frozen stiff on a line down one side.
    const side = random.pick([-1, 1]);
    const x = side * (half + 0.09);
    for (const z of [-0.95, 0.95])
        mesh.tube('deadwood', [side * half, 1.66, z], [x + side * 0.03, 1.7, z], 0.014, 5, true);
    mesh.tube('rope', [x, 1.69, -0.95], [x, 1.66, 0.95], 0.004, 3);
    for (let fish = 0; fish < 5; fish++)
        mesh.withFrame(
            {
                position: [x, -0.76 + fish * 0.34],
                turns: 0,
                pose: { pitch: -Math.PI / 2, scale: random.range(0.3, 0.42) },
            },
            () => drawAnimal(mesh, 'carp', 'standing', 'pewter', 'natural'),
            1.5,
        );
};

/** The hut's door of `paint`, shut, its hinge at the origin: ledged and braced on both faces, with a bar to pull. */
const addHutDoor = (mesh: MeshBatcher, paint: MaterialKey): void => {
    mesh.box(paint, [0, 0.16, -0.02], [0.7, 1.83, 0.02]);
    for (const face of [-0.035, 0.02]) {
        for (const y of [0.35, 1.5]) mesh.box('deadwood', [0.03, y, face], [0.67, y + 0.1, face + 0.015]);
        mesh.orientedBox('deadwood', [0.35, 0.98, face + 0.0075], [1.2, 0.09, 0.015], [0, 0, 1.05]);
    }
    mesh.tube('stoveIron', [0.62, 0.92, 0.05], [0.62, 1.08, 0.05], 0.011, 5, true);
};

/** A fishing hut dragged out onto the ice on runners, its door to +z, a lamp in it if somebody is still `in`. */
export const addFishingHut = (context: ChunkContext, placement: PropPlacement, inside: boolean): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [half, deep] = [0.85, 1.05];
        const paint = random.pick(['planeRed', 'weatherboard', 'fairBlue', 'plankOld'] as const);
        for (const x of [-0.7, 0.7]) mesh.box('deadwood', [x - 0.06, 0, -deep - 0.3], [x + 0.06, 0.14, deep + 0.3]);
        const outline: Vec2[] = [
            [-deep, 0.14],
            [deep, 0.14],
            [deep, 2.15],
            [-deep, 1.8],
        ];
        for (const side of [-1, 1])
            mesh.extrudeSide(paint, outline, side < 0 ? [-half, -half + 0.05] : [half - 0.05, half]);
        mesh.box(paint, [-half, 0.14, -deep], [half, 1.8, -deep + 0.05]);
        mesh.box(paint, [-half, 0.14, deep - 0.05], [-0.36, 2.15, deep]);
        mesh.box(paint, [0.36, 0.14, deep - 0.05], [half, 2.15, deep]);
        mesh.box(paint, [-0.36, 1.85, deep - 0.05], [0.36, 2.15, deep]);
        mesh.box('plankOld', [-half, 0.1, -deep], [half, 0.145, deep]);
        mesh.orientedBox('corrugatedRust', [0, 2, 0], [half * 2 + 0.3, 0.04, deep * 2 + 0.35], [-0.165, 0, 0]);
        addPropDoor(
            context,
            doorwayOnFace([-0.36, 0.34], [0.16, 1.83], deep + 0.02),
            { style: 'plank', stands: random.range(1.2, 2.3) },
            () => mesh.withFrame({ position: [-0.36, deep + 0.02], turns: 0 }, () => addHutDoor(mesh, paint)),
        );
        addHutFittings(context, [half, deep]);
        mesh.box('deadwood', [-half + 0.05, 0.55, -deep + 0.05], [half - 0.05, 0.6, -deep + 0.4]);
        addSnowBlanket(
            context,
            {
                a: [-half - 0.12, 1.83, -deep - 0.14],
                b: [half + 0.12, 1.83, -deep - 0.14],
                c: [half + 0.12, 2.2, deep + 0.14],
                d: [-half - 0.12, 2.2, deep + 0.14],
            },
            0.2,
        );
        addIcicles(context, [-half - 0.1, 2.17, deep + 0.16], [half + 0.1, 2.17, deep + 0.16], 0.28, 6);
        mesh.cylinder('stoveIron', [half - 0.25, -deep + 0.6], 0.05, [1.7, 2.75], { segments: 8 });
        for (const [x, z] of [
            [half + 0.001, 0],
            [-half - 0.001, 0],
        ]) {
            const out: Vec3 = [Math.sign(x), 0, 0];
            const pane = [
                [x, 1.1, z - 0.2],
                [x, 1.1, z + 0.2],
                [x, 1.5, z + 0.2],
                [x, 1.5, z - 0.2],
            ] as [Vec3, Vec3, Vec3, Vec3];
            mesh.quad(inside ? { material: 'lampWindow', animation: fire } : 'darkWindow', pane, out);
        }
        if (inside)
            addGlow(context, 'lanternGlow', { behavior: fire, lightPosition: [0, 1.4, 0.35], candela: 7 }, (slot) =>
                mesh.cylinder(slot, [0, -0.2], 0.045, [1.5, 1.62], { segments: 8 }),
            );
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep });
        context.addSight([0, 0], 1.6);
    });

/**
 * A watchtower on four splayed legs, `height` to its deck, a cabin of windows on top with a lamp left burning if it is
 * `kept`, and a ladder with its lowest rungs gone.
 */
export const addWatchtower = (context: ChunkContext, placement: PropPlacement, height: number, kept: boolean): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const corners: Vec2[] = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ];
        const leg = ([x, z]: Vec2, y: number): Vec3 => {
            const wide = lerp(1.55, 0.95, y / height);
            return [x * wide, y, z * wide];
        };
        for (const corner of corners) {
            mesh.taperedTube('deadwood', leg(corner, -0.4), leg(corner, height), [0.13, 0.1], 8);
            const [x, , z] = leg(corner, 0);
            context.addCircleCollider([x, z], 0.16);
        }
        const bays = Math.round(height / 2.1);
        for (let bay = 0; bay < bays; bay++) {
            const [low, high] = [(bay / bays) * height + 0.2, ((bay + 1) / bays) * height];
            corners.forEach((corner, index) => {
                const next = corners[(index + 1) % 4];
                mesh.tube('deadwood', leg(corner, high), leg(next, high), 0.06, 6);
                mesh.tube('deadwood', leg(corner, low), leg(next, high), 0.04, 5);
                mesh.tube('deadwood', leg(next, low), leg(corner, high), 0.04, 5);
            });
        }
        context.outOfReach(() => {
            const wide = 1.45;
            mesh.box('plankOld', [-wide - 0.5, height, -wide - 0.5], [wide + 0.5, height + 0.08, wide + 0.5]);
            for (const [a, b] of corners.map((corner, index) => [corner, corners[(index + 1) % 4]])) {
                const at = ([x, z]: Vec2, y: number, reach: number): Vec3 => [x * reach, height + y, z * reach];
                for (const y of [0.5, 0.95])
                    mesh.tube('deadwood', at(a, y, wide + 0.45), at(b, y, wide + 0.45), 0.03, 5);
                mesh.tube('deadwood', at(a, 0, wide + 0.45), at(a, 1, wide + 0.45), 0.04, 5);
                const [p, q] = [at(a, 0.08, wide), at(b, 0.08, wide)];
                const along = (t: number, y: number): Vec3 => [lerp(p[0], q[0], t), height + y, lerp(p[2], q[2], t)];
                mesh.box(
                    'weatherboard',
                    [Math.min(p[0], q[0]) - 0.04, height + 0.08, Math.min(p[2], q[2]) - 0.04],
                    [Math.max(p[0], q[0]) + 0.04, height + 1, Math.max(p[2], q[2]) + 0.04],
                );
                const out: Vec3 = [Math.sign(a[0] + b[0]), 0, Math.sign(a[1] + b[1])];
                mesh.quad(
                    kept ? { material: 'lampWindow', animation: fire } : 'darkWindow',
                    [along(0, 1), along(1, 1), along(1, 1.9), along(0, 1.9)],
                    out,
                );
                for (const t of [0, 0.25, 0.5, 0.75])
                    mesh.box(
                        'deadwood',
                        along(t, 1).map((value) => value - 0.03) as Vec3,
                        along(t, 1.93).map((value) => value + 0.03) as Vec3,
                    );
            }
            for (let side = 0; side < 4; side++)
                mesh.withFrame({ position: [0, 0], turns: side as 0 | 1 | 2 | 3 }, () => {
                    const reach = wide + 0.6;
                    const [low, peak] = [height + 1.88, height + 2.75];
                    mesh.triangle(
                        'corrugatedRust',
                        [
                            [-reach, low, reach],
                            [reach, low, reach],
                            [0, peak, 0],
                        ],
                        [0, 0.8, 0.6],
                    );
                    mesh.triangle(
                        'deadwood',
                        [
                            [-reach, low - 0.02, reach],
                            [reach, low - 0.02, reach],
                            [0, peak - 0.02, 0],
                        ],
                        [0, -0.8, -0.6],
                    );
                    addIcicles(context, [-reach, low, reach], [reach, low, reach], 0.6, 3);
                });
            if (kept) context.addLight([0, height + 1.6, wide + 1.2], { color: 0xffb35c, candela: 14, behavior: fire });
        });
        for (const x of [-0.22, 0.22]) mesh.tube('deadwood', [x, height * 0.3, 1.45], [x, height, 1.1], 0.03, 5);
        for (let rung = Math.ceil((height * 0.3) / 0.32); rung * 0.32 < height; rung++) {
            const y = rung * 0.32;
            if (random.chance(0.88))
                mesh.tube(
                    'deadwood',
                    [-0.22, y, lerp(1.6, 1.1, y / height)],
                    [0.22, y, lerp(1.6, 1.1, y / height)],
                    0.018,
                    4,
                );
        }
        context.addSight([0, 0], 2);
    });

/** What the ice has closed over. */
export const frozenThings = ['door', 'chair', 'stag', 'person', 'child', 'telephone', 'fish', 'tree'] as const;
export type FrozenThing = (typeof frozenThings)[number];

const frozenHeight: Record<FrozenThing, number> = {
    door: 2.4,
    chair: 1.5,
    stag: 2.35,
    person: 2.15,
    child: 1.6,
    telephone: 2.1,
    fish: 1.6,
    tree: 3,
};

const drawFrozen = (context: ChunkContext, thing: FrozenThing): void => {
    const { mesh, random } = context;
    switch (thing) {
        case 'door':
            mesh.box('deadwood', [-0.5, 0, -0.06], [-0.42, 2.1, 0.06]);
            mesh.box('deadwood', [0.42, 0, -0.06], [0.5, 2.1, 0.06]);
            mesh.box('deadwood', [-0.5, 2.05, -0.06], [0.5, 2.14, 0.06]);
            mesh.withFrame({ position: [-0.42, 0], turns: 0, pose: { yaw: -0.5 } }, () => {
                mesh.box('woolRed', [0, 0.02, -0.02], [0.82, 2.04, 0.02]);
                mesh.sphere('brass', [0.74, 1, 0.05], 0.035, 8);
            });
            return;
        case 'chair':
            for (const x of [-0.2, 0.2])
                for (const z of [-0.2, 0.2])
                    mesh.box('teak', [x - 0.02, 0.25, z - 0.02], [x + 0.02, z < 0 ? 1.2 : 0.7, z + 0.02]);
            mesh.box('teak', [-0.23, 0.7, -0.23], [0.23, 0.74, 0.23]);
            for (const y of [0.95, 1.12]) mesh.box('teak', [-0.2, y, -0.21], [0.2, y + 0.06, -0.19]);
            return;
        case 'stag':
            // Caught with its head up, its antlers just short of the top.
            mesh.withFrame(
                { position: [0, 0.05], turns: 1, pose: { scale: 0.86 } },
                () => drawCutStag(mesh, 'listening'),
                0.06,
            );
            return;
        case 'person':
            addFigure(
                context,
                { position: [0, 0], turns: 0, elevation: 0.1, decay: 'whole' },
                { pose: random.pick(['reaching', 'coveringEyes', 'standing'] as const), material: 'charBlack' },
            );
            return;
        case 'child':
            addFigure(
                context,
                { position: [0, 0], turns: 0, elevation: 0.15, decay: 'whole', pose: { scale: 0.72 } },
                { pose: 'standing', material: 'woolRed' },
            );
            return;
        case 'telephone':
            mesh.box('stoveIron', [-0.05, 0, -0.05], [0.05, 1.1, 0.05]);
            mesh.roundedBox('planeRed', [-0.17, 1.05, -0.1], [0.17, 1.6, 0.12], 0.03, 2);
            mesh.tube('charBlack', [-0.2, 1.15, 0.14], [-0.2, 1.42, 0.14], 0.025, 6, true);
            mesh.disc('metalPaint', [0, 0], [0, 0.001], 0);
            return;
        case 'fish':
            for (let fish = 0; fish < 5; fish++)
                mesh.withFrame(
                    {
                        position: [random.range(-0.35, 0.35), random.range(-0.3, 0.3)],
                        turns: 0,
                        pose: {
                            yaw: 0.8 + random.range(-0.3, 0.3),
                            scale: random.range(0.35, 0.6),
                            pitch: random.range(-0.3, 0.3),
                        },
                    },
                    () =>
                        drawAnimal(
                            mesh,
                            'carp',
                            'standing',
                            random.pick(['planeRed', 'crowBlack', 'planeSkin'] as const),
                        ),
                    0.35 + fish * 0.22,
                );
            return;
        case 'tree':
            mesh.taperedTube('birchWall', [0, 0, 0], [0.1, 2.7, 0], [0.09, 0.03], 7);
            for (let branch = 0; branch < 9; branch++) {
                const [y, angle] = [0.9 + branch * 0.2, branch * 2.4];
                const root: Vec3 = [y * 0.037, y, 0];
                mesh.taperedTube(
                    'birchWall',
                    root,
                    [root[0] + Math.cos(angle) * 0.4, y + 0.3, Math.sin(angle) * 0.35],
                    [0.018, 0.004],
                    4,
                );
            }
            return;
    }
};

/** How many ways a block of each size has been broken off. */
const blockCuts = 3;

/** A block of ice `half` by `deep` by `height`, split off along its flaws: no edge of it square, its corners struck away. */
const iceStone = ([half, deep, height]: Vec3, cut: number): Stone => {
    const random = new SeededRandom(hash('iceBlock', cut, half));
    const lost = Array.from({ length: 4 }, () => random.range(0.12, 0.34));
    const levels: readonly Vec2[] = [
        [-0.2, 1.06],
        [height * random.range(0.3, 0.45), 1.02],
        [height * random.range(0.8, 0.9), 0.93],
    ];
    const corners: readonly Vec2[] = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ];
    const points = levels.flatMap(([y, wide]) =>
        corners.flatMap(([x, z], index): Vec3[] => {
            const off = lost[index] * random.range(0.6, 1.2);
            return [
                [x * half * wide * (1 - off), y, z * deep * wide],
                [x * half * wide, y + random.range(-0.08, 0.08), z * deep * wide * (1 - off)],
            ];
        }),
    );
    const top = corners.map(
        ([x, z], index): Vec3 => [
            x * half * (0.8 - lost[index] * 0.5),
            height + random.range(-0.14, 0.06),
            z * deep * (0.8 - lost[index] * 0.5),
        ],
    );
    return stoneOf('trunk', [...points, ...top]);
};

/** `thing` standing in a block of clear ice, split off long ago and worn since, flaws running through it. */
export const addFrozenBlock = (context: ChunkContext, placement: PropPlacement, thing: FrozenThing): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const cut = random.integer(0, blockCuts - 1);
        const height = frozenHeight[thing] + 0.12 + cut * 0.08;
        const [half, deep] = thing === 'stag' ? [1.2, 0.62] : [0.68 + cut * 0.05, 0.56 + cut * 0.04];
        drawFrozen(context, thing);
        mesh.faceted('clearIce', `iceBlock:${thing}:${cut}`, () => meshStones([iceStone([half, deep, height], cut)]));
        // Flaws, each a pale sheet that stops partway through.
        for (let flaw = random.integer(2, 4); flaw > 0; flaw--) {
            const [x, y, z] = [
                random.range(-0.6, 0.6) * half,
                random.range(0.15, 0.8) * height,
                random.range(-0.5, 0.5) * deep,
            ];
            const [turn, reach] = [random.range(0, Math.PI), random.range(0.18, 0.42)];
            const across: Vec3 = [Math.cos(turn) * reach, random.range(-0.15, 0.15), Math.sin(turn) * reach * 0.6];
            const sheet: readonly [Vec3, Vec3, Vec3] = [
                [x - across[0], y - across[1], z - across[2]],
                [x + across[0], y + across[1], z + across[2]],
                [x + across[0] * 0.2, y + reach * 1.3, z - across[2] * 0.4],
            ];
            for (const side of [-1, 1])
                mesh.triangle('clearIce', sheet, [-Math.sin(turn) * side, 0, Math.cos(turn) * side]);
        }
        const lid = (x: number, z: number): Vec3 => [x * half * 0.7, height - 0.08, z * deep * 0.68];
        addSnowBlanket(context, { a: lid(-1, -1), b: lid(1, -1), c: lid(1, 1), d: lid(-1, 1) }, 0.17);
        for (let bubble = random.integer(9, 16); bubble > 0; bubble--)
            mesh.sphere(
                'fallIce',
                [random.range(-0.7, 0.7) * half, random.range(0.1, 0.85) * height, random.range(0.5, 0.8) * deep],
                random.range(0.006, 0.018),
                4,
            );
        // What came off it, lying where it fell.
        for (let chip = random.integer(2, 4); chip > 0; chip--) {
            const angle = random.range(0, Math.PI * 2);
            addIceChip(
                context,
                [Math.cos(angle) * (half + 0.22), 0.04, Math.sin(angle) * (deep + 0.22)],
                random.range(0.1, 0.2),
            );
        }
        addSnowdrift(context, [0, 0], { width: half * 1.7, reach: 1.5, height: 0.35, yaw: random.range(0, 6) });
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep });
        context.addLesserSight([0, 0], half, 'dreadful');
    });

/** A piece struck off the ice, `size` across, lying any way up. */
const addIceChip = ({ mesh, random }: ChunkContext, [x, y, z]: Vec3, size: number): void => {
    const cut = random.integer(0, 5);
    mesh.withFrame(
        {
            position: [x, z],
            turns: 0,
            pose: { yaw: random.range(0, 6), pitch: random.range(-0.5, 0.5), scale: size * 5 },
        },
        () =>
            mesh.faceted('fallIce', `iceChip:${cut}`, () => {
                const own = new SeededRandom(hash('iceChip', cut));
                const point = (): Vec3 => [own.range(-0.1, 0.1), own.range(-0.05, 0.06), own.range(-0.1, 0.1)];
                return meshStones([stoneOf('trunk', Array.from({ length: 9 }, point))]);
            }),
        y,
    );
};

/** Someone made of snow, life size, in the attitude of a person who was only standing there. */
export const addSnowPerson = (
    context: ChunkContext,
    placement: PropPlacement,
    pose: 'standing' | 'mourning' | 'coveringEyes' | 'reaching',
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        addFigure(context, { position: [0, 0], turns: 0, decay: 'whole' }, { pose, material: 'winterSnow' });
        if (random.chance(0.3)) {
            mesh.torus('woolRed', [0, 1.47, 0.01], 0.085, 0.035, { axis: 'y' });
            mesh.orientedBox('woolRed', [0.05, 1.28, 0.13], [0.09, 0.34, 0.025], [-0.1, 0, 0.1], 0.01);
        }
        addSnowdrift(context, [0, 0.1], { width: 0.6, reach: 0.9, height: 0.22, yaw: random.range(0, 6) });
    });

/** A rock standing out of the snow, `radius` across, of the stone of the crags here unless it is given one. */
export const addFrostBoulder = (
    context: ChunkContext,
    position: Vec2,
    radius: number,
    stone: MaterialKey = context.info.zone.materials.wallLower,
): void => {
    const { random } = context;
    const [x, z] = position;
    const radii: Vec3 = [
        radius * random.range(0.8, 1.15),
        radius * random.range(0.55, 0.95),
        radius * random.range(0.8, 1.1),
    ];
    addLump(context, stone, [x, context.groundHeight(position) + radii[1] * 0.35, z], {
        radii,
        facets: 7,
        cut: 0.4,
        roughness: 0.2,
        spin: random.range(0, 6),
    });
    if (radius > 0.35) context.addCircleCollider(position, radius * 0.85);
};
