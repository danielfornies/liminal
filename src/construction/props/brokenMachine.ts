import { Euler, Quaternion } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { lerp3, minus, plus } from '../../shared/vectors';
import type { WreckPlate } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { drawBar, drawBlock } from './cubistFigures';
import { type FigurePose, skeletonOf } from './figures';
import { bent, fromPiece, hanging, leaning, type PieceStance, xAxis } from './jointed';

/**
 * A machine that broke, and has mended itself ever since with whatever lay about, by nobody's drawing: a boiler for a
 * chest with a side of it torn out, a crane's arm too heavy for the shoulder it is bolted to, half a saw where the other
 * hand was, one leg a pillar and the other a rail lashed on for a splint. Its lenses are not of one make, and one is lit.
 *
 * Every piece of it is drawn about its own joint and hung from the joints of a {@link MachineHold}, so what stands welded
 * on a plinth, what lies wrecked in a yard and what gets up out of the wreck (`rendering/machineGait.ts`) are one.
 */

const sides = [0, 1] as const;
type Side = (typeof sides)[number];

type LimbPiece = 'upper' | 'fore' | 'thigh' | 'shin' | 'foot';
/** A piece that moves as one. Side 0 is towards −x: the saw's arm, and the pillar of a leg. */
export type MachinePiece = 'trunk' | 'head' | `${LimbPiece}:${Side}`;

/** What it is made of: its own plates, the plates it was patched with, the iron between them and the one eye still lit. */
export type MachineMetals = { plate: MaterialKey; patch: MaterialKey; iron: MaterialKey; eye: MaterialKey };

/** What each make of it, by its plates, is patched with. */
export const wreckPatches: Record<WreckPlate, MaterialKey> = {
    robotOrange: 'machineGreen',
    machineGreen: 'wornSteel',
    rustDeep: 'hazardYellow',
};

/** How it holds itself, facing +z. Leans are from upright, forwards, in radians. */
export type MachineHold = {
    hips: Vec3;
    trunk: { lean: number; roll: number };
    head: { pitch: number; yaw: number; roll: number };
    /** Where its wrists and ankles are, and the way each elbow and knee stands out. */
    wrists: readonly [Vec3, Vec3];
    elbows: readonly [Vec3, Vec3];
    ankles: readonly [Vec3, Vec3];
    knees: readonly [Vec3, Vec3];
};

/** How long its bones are, in metres: no limb is the length of its fellow. */
const bones = {
    trunk: 0.64,
    upper: [0.32, 0.46],
    fore: [0.34, 0.56],
    thigh: [0.44, 0.5],
    shin: [0.46, 0.44],
} as const;
const shoulderAt = (side: Side): Vec3 => (side === 0 ? [-0.27, 0.56, 0.02] : [0.31, 0.5, -0.01]);
const hipAt = (side: Side): Vec3 => (side === 0 ? [-0.15, -0.02, 0] : [0.14, -0.05, 0]);

/** A drum on its side for a joint, a pin through it. */
const drawJoint = (mesh: MeshBatcher, iron: MaterialKey, radius: number, half = radius): void => {
    mesh.tube(iron, [-half, 0, 0], [half, 0, 0], radius, 7, true);
    mesh.tube('wornSteel', [-half * 1.25, 0, 0], [half * 1.25, 0, 0], radius * 0.36, 5, true);
};

/** A piston: a sleeve, and a bright rod running out of it. */
const drawPiston = (mesh: MeshBatcher, iron: MaterialKey, from: Vec3, to: Vec3, girth: number): void => {
    mesh.tube(iron, from, lerp3(from, to, 0.55), girth, 6);
    mesh.tube('wornSteel', lerp3(from, to, 0.5), to, girth * 0.5, 5);
};

/** A cable through `points`, one end of it torn out and frayed. */
export const drawTornCable = (mesh: MeshBatcher, points: readonly Vec3[], girth: number, isFrayed = true): void => {
    for (let index = 1; index < points.length; index++) mesh.tube('cable', points[index - 1], points[index], girth, 4);
    if (!isFrayed) return;

    const [before, end] = points.slice(-2);
    const on = minus(end, before);
    for (const [x, z] of [
        [0.5, 0.2],
        [-0.4, 0.45],
        [0, -0.55],
    ])
        mesh.tube(
            'rustBright',
            end,
            plus(end, [on[0] * 0.4 + x * girth * 4, on[1] * 0.4, on[2] * 0.4 + z * girth * 4]),
            girth * 0.3,
            3,
        );
};

/** A plate riveted askew over a hole, a bead of `weld` along two of its edges. */
export const drawPatch = (
    mesh: MeshBatcher,
    metal: MaterialKey,
    at: Vec3,
    [wide, high]: Vec2,
    turn: Vec3,
    weld: MaterialKey = 'rustBright',
): void => {
    mesh.orientedBox(metal, at, [wide, high, 0.016], turn);
    const turned = new Quaternion().setFromEuler(new Euler(...turn));
    const corner = (x: number, y: number): Vec3 =>
        fromPiece({ at, turn: turned }, [(x * wide) / 2, (y * high) / 2, 0.006]);
    mesh.tube(weld, corner(-1, -1), corner(-1, 1), 0.011, 3);
    mesh.tube(weld, corner(-1, 1), corner(0.7, 1), 0.011, 3);
};

/** A splinter of torn plate standing out of `at` to a point at `tip`. */
const drawShard = (mesh: MeshBatcher, metal: MaterialKey, at: Vec3, tip: Vec3, wide: number): void =>
    drawBlock(mesh, metal, [
        [plus(at, [-wide, 0, 0.012]), plus(at, [wide, 0, 0.004]), plus(at, [wide * 0.4, 0, -0.016])],
        [plus(tip, [-0.002, 0, 0.002]), plus(tip, [0.002, 0, 0]), plus(tip, [0, 0, -0.003])],
    ]);

const drawTrunk = (mesh: MeshBatcher, { plate, patch, iron, eye }: MachineMetals): void => {
    const ring = (y: number, left: number, right: number, front: number, back: number, skew = 0): Vec3[] => [
        [-left, y, front * 0.45],
        [-left * 0.35, y + skew, front],
        [right * 0.55, y + skew, front * 0.9],
        [right, y, front * 0.3],
        [right * 0.85, y, -back],
        [-left * 0.8, y, -back],
    ];
    // Hips: an axle's housing on its side, and a spine of three castings that do not line up.
    mesh.tube(iron, [-0.21, -0.02, 0], [0.19, -0.05, 0], 0.095, 8, true);
    mesh.tube(plate, [-0.05, -0.03, 0], [0.06, -0.04, 0], 0.13, 8, true);
    for (const [index, x] of [0.02, -0.03, 0.015].entries()) {
        const y = 0.07 + index * 0.065;
        drawBlock(mesh, iron, [
            ring(y, 0.07 - x, 0.07 + x, 0.05, 0.09),
            ring(y + 0.05, 0.06 - x, 0.075 + x, 0.045, 0.1),
        ]);
    }
    drawPiston(mesh, iron, [0.13, 0, 0.03], [0.17, 0.3, 0.06], 0.026);
    // The boiler, whole on one side only, its top sheared off on the slant.
    drawBlock(mesh, plate, [
        ring(0.25, 0.02, 0.2, 0.13, 0.13),
        ring(0.42, 0.03, 0.27, 0.23, 0.17, 0.02),
        ring(0.62, 0.05, 0.25, 0.15, 0.17, 0.05),
    ]);
    drawBlock(mesh, iron, [ring(0.24, 0.19, 0.02, -0.02, 0.13), ring(0.64, 0.2, 0.02, -0.03, 0.15)]);
    // Where the rest of it was, the bent ribs, and what still glows behind them.
    for (let rib = 0; rib < 4; rib++) {
        const [y, out] = [0.29 + rib * 0.092, 0.225 + (rib % 2) * 0.03];
        const bend: Vec3 = [-out, y - 0.012 * rib, 0.08];
        drawBar(mesh, iron, [-0.17, y + 0.02, -0.12], bend, [
            [0.016, 0.02],
            [0.013, 0.02],
        ]);
        drawBar(
            mesh,
            iron,
            bend,
            [-0.05 - 0.035 * (rib % 3), y - 0.045, 0.2 - 0.03 * rib],
            [
                [0.013, 0.02],
                [0.004, 0.006],
            ],
        );
    }
    mesh.tube(eye, [-0.09, 0.33, 0.035], [-0.1, 0.5, 0.03], 0.034, 6, true);
    mesh.tube(iron, [-0.09, 0.29, 0.035], [-0.09, 0.335, 0.035], 0.055, 6, true);
    mesh.tube(iron, [-0.1, 0.495, 0.03], [-0.1, 0.56, 0.03], 0.05, 6, true);
    drawPatch(mesh, patch, [0.13, 0.42, 0.222], [0.19, 0.15], [-0.12, 0.2, 0.32]);
    drawPatch(mesh, 'rustDeep', [0.255, 0.52, 0.04], [0.2, 0.17], [0.05, 1.42, -0.2]);
    drawPatch(mesh, iron, [0.05, 0.3, 0.19], [0.13, 0.12], [0.25, -0.1, -0.5]);
    for (const [at, tip, wide] of [
        [[-0.03, 0.6, 0.12], [-0.1, 0.78, 0.17], 0.035],
        [[0.04, 0.64, 0.12], [0.03, 0.75, 0.15], 0.025],
        [[-0.02, 0.4, 0.2], [-0.13, 0.43, 0.29], 0.03],
        [[-0.02, 0.27, 0.13], [-0.11, 0.2, 0.2], 0.03],
    ] as const satisfies readonly (readonly [Vec3, Vec3, number])[])
        drawShard(mesh, plate, [...at], [...tip], wide);
    // On its back an engine that was never its own, its exhausts bent, and leads from it to all the rest.
    drawBlock(mesh, iron, [ring(0.34, 0.15, 0.16, -0.14, 0.29), ring(0.66, 0.17, 0.13, -0.12, 0.33, 0.03)]);
    for (const [x, y] of [
        [0.1, 0.94],
        [0.015, 0.82],
    ]) {
        mesh.tube('rustDeep', [x, 0.6, -0.25], [x + 0.02, y - 0.1, -0.27], 0.036, 7);
        mesh.tube('rustDeep', [x + 0.02, y - 0.1, -0.27], [x + 0.06, y, -0.36], 0.042, 7);
    }
    drawTornCable(
        mesh,
        [
            [-0.12, 0.6, -0.26],
            [-0.25, 0.79, -0.24],
            [-0.32, 0.72, -0.08],
            [-0.28, 0.57, 0],
        ],
        0.02,
        false,
    );
    drawTornCable(
        mesh,
        [
            [0.14, 0.56, -0.28],
            [0.32, 0.71, -0.22],
            [0.37, 0.61, -0.08],
            [0.33, 0.5, 0],
        ],
        0.024,
        false,
    );
    drawTornCable(
        mesh,
        [
            [0.1, 0.36, -0.28],
            [0.24, 0.2, -0.3],
            [0.22, 0.02, -0.16],
            [0.14, -0.04, -0.04],
        ],
        0.018,
        false,
    );
    // Its insides, hanging out of it.
    for (const [x, z, long, sway] of [
        [-0.13, 0.11, 0.5, -0.05],
        [-0.07, 0.15, 0.72, 0.04],
        [-0.02, 0.1, 0.36, 0.07],
        [-0.17, 0.05, 0.28, -0.08],
    ])
        drawTornCable(
            mesh,
            [
                [x, 0.32, z - 0.06],
                [x + sway * 0.3, 0.2, z + 0.03],
                [x + sway, 0.27 - long * 0.6, z + 0.01],
                [x + sway * 0.6, 0.27 - long, z - 0.02],
            ],
            0.012 + (long % 0.1) * 0.1,
        );
};

/** Three lenses of three makes in a housing sheared across, a second face bolted over a corner of it, and a jaw of saw's teeth. */
const drawHead = (mesh: MeshBatcher, { plate, patch, iron, eye }: MachineMetals): void => {
    drawPiston(mesh, iron, [0.02, -0.12, -0.02], [0.03, 0.07, 0.02], 0.036);
    drawTornCable(
        mesh,
        [
            [-0.06, -0.12, -0.08],
            [-0.13, 0, -0.13],
            [-0.08, 0.13, -0.07],
        ],
        0.016,
        false,
    );
    drawTornCable(
        mesh,
        [
            [0.09, -0.12, -0.08],
            [0.16, 0.02, -0.12],
            [0.1, 0.14, -0.08],
        ],
        0.014,
        false,
    );
    const ring = (y: number, left: number, right: number, front: number, back: number): Vec3[] => [
        [-left, y, front],
        [right, y, front * 0.8],
        [right * 0.9, y, -back],
        [-left * 0.8, y, -back],
    ];
    drawBlock(mesh, iron, [ring(0.05, 0.075, 0.085, 0.13, 0.1), ring(0.15, 0.085, 0.1, 0.15, 0.12)]);
    drawBlock(mesh, plate, [
        ring(0.14, 0.125, 0.1, 0.16, 0.13),
        [
            [-0.13, 0.31, 0.12],
            [0.095, 0.185, 0.13],
            [0.085, 0.2, -0.12],
            [-0.1, 0.29, -0.13],
        ],
    ]);
    const lens = ([x, y, z]: Vec3, radius: number, proud: number, stuff: MaterialKey): void => {
        mesh.tube(iron, [x, y, z], [x * 1.12, y, z + proud], radius, 8, true);
        mesh.tube(stuff, [x * 1.1, y, z + proud * 0.7], [x * 1.13, y, z + proud * 1.1], radius * 0.66, 8, true);
    };
    lens([-0.062, 0.215, 0.13], 0.043, 0.085, eye);
    lens([0.022, 0.172, 0.13], 0.027, 0.05, 'greasyIron');
    lens([-0.004, 0.246, 0.1], 0.019, 0.09, 'wornSteel');
    drawPatch(mesh, patch, [0.078, 0.13, 0.142], [0.12, 0.16], [0.1, 0.35, -0.28]);
    mesh.orientedBox('greasyIron', [0.08, 0.145, 0.156], [0.07, 0.014, 0.014], [0.1, 0.35, -0.28]);
    // The jaw hangs by one hinge.
    drawBar(
        mesh,
        iron,
        [-0.085, 0.05, 0.02],
        [-0.05, -0.035, 0.17],
        [
            [0.018, 0.022],
            [0.012, 0.016],
        ],
    );
    drawBar(
        mesh,
        iron,
        [-0.05, -0.035, 0.17],
        [0.085, 0.005, 0.14],
        [
            [0.014, 0.02],
            [0.01, 0.014],
        ],
    );
    for (let tooth = 0; tooth < 5; tooth++) {
        const at = lerp3([-0.055, -0.03, 0.172], [0.08, 0.008, 0.142], tooth / 4);
        drawShard(mesh, 'wornSteel', at, plus(at, [0.006, 0.05 + 0.022 * (tooth % 2), 0.018]), 0.014);
    }
    // The lid of the housing, peeled back off it.
    drawShard(mesh, plate, [0.02, 0.23, -0.09], [0.13, 0.27, -0.34], 0.075);
    drawShard(mesh, plate, [-0.125, 0.17, -0.02], [-0.25, 0.1, -0.16], 0.04);
};

/** The bones of its limbs, each hanging down −y from its joint, its front to +z. */
const limbs: Record<`${LimbPiece}:${Side}`, (mesh: MeshBatcher, metals: MachineMetals) => void> = {
    'upper:0': (mesh, { plate, iron }) => {
        const long = bones.upper[0];
        drawJoint(mesh, iron, 0.07);
        for (const x of [-0.03, 0.03]) mesh.tube(iron, [x, 0, 0], [x * 0.8, -long, 0], 0.017, 5);
        drawBar(
            mesh,
            plate,
            [0, -0.02, 0.012],
            [0.01, -long * 0.62, 0.02],
            [
                [0.05, 0.03],
                [0.03, 0.022],
            ],
        );
        for (const y of [0.35, 0.42, 0.7])
            mesh.tube('cable', [-0.045, -long * y, 0.01], [0.045, -long * y - 0.012, 0.01], 0.022, 5);
    },
    // A saw's arm, broken off short, with half the blade still on it.
    'fore:0': (mesh, { plate, iron }) => {
        const long = bones.fore[0];
        drawJoint(mesh, iron, 0.05);
        drawBar(
            mesh,
            iron,
            [0, 0, 0],
            [0, -long, 0],
            [
                [0.04, 0.045],
                [0.032, 0.036],
            ],
        );
        drawPatch(mesh, plate, [0.012, -long * 0.45, 0.045], [0.09, 0.15], [0.05, 0.1, 0.24]);
        mesh.tube(iron, [-0.035, -long, 0], [0.035, -long, 0], 0.045, 7, true);
        const teeth = 8;
        const rim = (step: number, reach: number): Vec3 => {
            const angle = -0.5 + (step / teeth) * Math.PI * 1.15;
            return [0, -long - Math.sin(angle) * reach, Math.cos(angle) * reach];
        };
        for (let tooth = 0; tooth < teeth; tooth++) {
            const inner = [rim(tooth, 0.17), rim(tooth + 1, 0.17), rim(tooth + 1, 0.03), rim(tooth, 0.03)];
            drawBlock(mesh, 'rustBright', [
                inner.map((at) => plus(at, [-0.005, 0, 0])),
                inner.map((at) => plus(at, [0.005, 0, 0])),
            ]);
            const cut = [rim(tooth, 0.17), rim(tooth + 1, 0.17), rim(tooth + 0.95, 0.215)];
            drawBlock(mesh, 'wornSteel', [
                cut.map((at) => plus(at, [-0.004, 0, 0])),
                cut.map((at) => plus(at, [0.004, 0, 0])),
            ]);
        }
        drawTornCable(
            mesh,
            [
                [0.03, -0.06, -0.04],
                [0.05, -0.2, -0.09],
                [0.03, -0.4, -0.06],
            ],
            0.013,
        );
    },
    // A crane's arm, on a shoulder braced to carry it.
    'upper:1': (mesh, { plate, patch, iron }) => {
        const long = bones.upper[1];
        drawJoint(mesh, iron, 0.115, 0.1);
        drawBar(
            mesh,
            plate,
            [0, 0.06, 0],
            [0, -long, 0],
            [
                [0.105, 0.115],
                [0.075, 0.085],
            ],
            -1,
        );
        drawPiston(mesh, iron, [0.06, 0.03, 0.11], [0.04, -long, 0.1], 0.03);
        drawPatch(mesh, patch, [0.085, -0.16, 0.05], [0.16, 0.2], [0, 1.15, 0.22]);
        drawShard(mesh, plate, [0.06, 0.06, -0.03], [0.17, 0.24, -0.09], 0.045);
        drawShard(mesh, plate, [0.03, 0.05, 0.04], [0.09, 0.17, 0.09], 0.03);
    },
    'fore:1': (mesh, { plate, patch, iron }) => {
        const long = bones.fore[1];
        drawJoint(mesh, iron, 0.085);
        drawBar(
            mesh,
            plate,
            [0, 0, 0],
            [0, -long * 0.9, 0],
            [
                [0.075, 0.085],
                [0.115, 0.12],
            ],
        );
        drawPatch(mesh, patch, [-0.02, -long * 0.6, 0.115], [0.17, 0.2], [0.08, 0, -0.3]);
        // Splinted with bars where it once snapped.
        for (const x of [-0.1, 0.105])
            mesh.tube('rustBright', [x, -0.08, 0.02], [x * 1.1, -long * 0.8, 0.03], 0.014, 4);
        for (const y of [0.3, 0.42])
            mesh.tube('cable', [-0.12, -long * y, 0.02], [0.12, -long * y - 0.02, 0.02], 0.03, 5);
        mesh.tube(iron, [0, -long * 0.86, 0], [0, -long, 0], 0.09, 7, true);
        drawTornCable(
            mesh,
            [
                [0.06, 0.03, -0.09],
                [0.13, -0.2, -0.16],
                [0.07, -long * 0.8, -0.1],
            ],
            0.022,
            false,
        );
        for (const [angle, reach] of [
            [0.35, 1],
            [2.5, 0.82],
            [4.4, 1.12],
        ]) {
            const out = (apart: number, down: number): Vec3 => [
                Math.sin(angle) * apart,
                -long - down,
                Math.cos(angle) * apart,
            ];
            const [root, knuckle, tip] = [out(0.05, 0), out(0.13, 0.12 * reach), out(0.035, 0.3 * reach)];
            drawBar(mesh, iron, root, knuckle, [
                [0.032, 0.03],
                [0.036, 0.03],
            ]);
            drawBar(mesh, 'wornSteel', knuckle, tip, [
                [0.032, 0.026],
                [0.003, 0.004],
            ]);
        }
    },
    'thigh:0': (mesh, { plate, patch, iron }) => {
        const long = bones.thigh[0];
        drawJoint(mesh, iron, 0.1);
        drawBar(
            mesh,
            plate,
            [0, 0.02, 0],
            [0, -long * 0.92, 0],
            [
                [0.115, 0.13],
                [0.09, 0.1],
            ],
        );
        drawPatch(mesh, patch, [-0.01, -long * 0.5, 0.115], [0.15, 0.17], [0.06, 0, 0.35]);
    },
    'shin:0': (mesh, { plate, iron }) => {
        const long = bones.shin[0];
        drawJoint(mesh, iron, 0.095);
        drawBar(
            mesh,
            plate,
            [0, -0.02, 0],
            [0, -long, 0],
            [
                [0.095, 0.1],
                [0.14, 0.15],
            ],
            -1,
        );
        drawShard(mesh, plate, [0.03, -0.06, 0.09], [0.06, 0.1, 0.17], 0.04);
        for (const y of [0.35, 0.75]) mesh.tube(iron, [0, -long * y, 0], [0, -long * y - 0.03, 0], 0.15, 8, true);
    },
    'foot:0': (mesh, { plate, iron }) => {
        const sole = (y: number, scale: number): Vec3[] => [
            [-0.13 * scale, y, -0.13 * scale],
            [0.13 * scale, y, -0.13 * scale],
            [0.11 * scale, y, 0.24 * scale],
            [-0.07 * scale, y, 0.29 * scale],
        ];
        drawBlock(mesh, iron, [sole(-ankleHeight, 1), sole(-ankleHeight + 0.045, 1.02)]);
        drawBlock(mesh, plate, [sole(-ankleHeight + 0.045, 0.94), sole(0.05, 0.55)]);
    },
    'thigh:1': (mesh, { iron }) => {
        const long = bones.thigh[1];
        drawJoint(mesh, iron, 0.075);
        for (const x of [-0.045, 0.045])
            drawBar(
                mesh,
                iron,
                [x, 0, 0],
                [x * 0.7, -long, 0],
                [
                    [0.02, 0.028],
                    [0.018, 0.024],
                ],
            );
        drawPiston(mesh, iron, [0, -0.02, -0.06], [0, -long, -0.05], 0.026);
        for (const y of [0.3, 0.38, 0.46])
            mesh.tube('cable', [-0.07, -long * y, 0], [0.07, -long * y - 0.02, 0], 0.024, 5);
    },
    // A length of rail, bent, for the shin that is gone.
    'shin:1': (mesh, { iron, patch }) => {
        const long = bones.shin[1];
        drawJoint(mesh, iron, 0.06);
        const bend: Vec3 = [0.025, -long * 0.55, 0.03];
        drawBar(mesh, 'rustDeep', [0, 0.05, 0], bend, [
            [0.034, 0.05],
            [0.032, 0.046],
        ]);
        drawBar(
            mesh,
            'rustDeep',
            bend,
            [0, -long, 0],
            [
                [0.032, 0.046],
                [0.034, 0.05],
            ],
        );
        drawPatch(mesh, patch, plus(bend, [0, 0.03, 0.05]), [0.1, 0.14], [0.05, 0, -0.4]);
    },
    // It ends in the blade of a spade, which it drags.
    'foot:1': (mesh, { iron }) => {
        const blade = (z: number, wide: number, y: number): Vec3[] => [
            [-wide, y, z],
            [wide, y + 0.01, z],
            [wide, y + 0.022, z],
            [-wide, y + 0.012, z],
        ];
        drawBlock(mesh, 'wornSteel', [
            blade(-0.09, 0.05, -ankleHeight + 0.02),
            blade(0.08, 0.085, -ankleHeight),
            blade(0.25, 0.02, -ankleHeight),
        ]);
        mesh.tube(iron, [0, -ankleHeight + 0.02, 0], [0, 0.03, 0], 0.04, 6, true);
    },
};

/** How high its ankles are over the soles of its feet. */
export const ankleHeight = 0.09;

const machinePieces: readonly MachinePiece[] = ['trunk', 'head', ...(Object.keys(limbs) as (keyof typeof limbs)[])];

/** Draws one piece of it about its own joint. */
const drawMachinePiece = (mesh: MeshBatcher, piece: MachinePiece, metals: MachineMetals): void => {
    switch (piece) {
        case 'trunk':
            return drawTrunk(mesh, metals);
        case 'head':
            return drawHead(mesh, metals);
        default:
            return limbs[piece](mesh, metals);
    }
};

/** It in its pieces, each drawn from its own joint. */
export const machineCuts = (metals: MachineMetals): { piece: MachinePiece; draw: (mesh: MeshBatcher) => void }[] =>
    machinePieces.map((piece) => ({ piece, draw: (mesh) => drawMachinePiece(mesh, piece, metals) }));

/** Where every piece of it is as it holds itself so. */
export const machineStance = ({
    hips,
    trunk: { lean, roll },
    head,
    wrists,
    elbows,
    ankles,
    knees,
}: MachineHold): Map<MachinePiece, PieceStance> => {
    const trunk: PieceStance = { at: hips, turn: leaning(lean, roll) };
    const stance = new Map<MachinePiece, PieceStance>([
        ['trunk', trunk],
        [
            'head',
            {
                at: fromPiece(trunk, [0.05, bones.trunk + 0.03, 0.13]),
                turn: new Quaternion().setFromEuler(new Euler(head.pitch, head.yaw, head.roll, 'YXZ')),
            },
        ],
    ]);
    for (const side of sides) {
        const [shoulder, hip] = [fromPiece(trunk, shoulderAt(side)), fromPiece(trunk, hipAt(side))];
        const elbow = bent(shoulder, wrists[side], bones.upper[side], bones.fore[side], elbows[side]).joint;
        const knee = bent(hip, ankles[side], bones.thigh[side], bones.shin[side], knees[side]);
        const front = (hint: Vec3): Vec3 => (Math.hypot(...hint) > 0 ? hint : [0, 0, 1]);
        stance.set(`upper:${side}`, {
            at: shoulder,
            turn: hanging(minus(elbow, shoulder), front(minus([0, 0, 0], elbows[side]))),
        });
        stance.set(`fore:${side}`, {
            at: elbow,
            turn: hanging(minus(wrists[side], elbow), front(minus([0, 0, 0], elbows[side]))),
        });
        stance.set(`thigh:${side}`, { at: hip, turn: hanging(minus(knee.joint, hip), front(knees[side])) });
        stance.set(`shin:${side}`, { at: knee.joint, turn: hanging(minus(knee.end, knee.joint), front(knees[side])) });
        // A foot lies flat until its leg does, and then trails after it.
        const lies = knee.end[1] < ankleHeight * 1.4 && knee.joint[1] < 0.3 ? 1.35 : 0;
        stance.set(`foot:${side}`, { at: knee.end, turn: new Quaternion().setFromAxisAngle(xAxis, lies) });
    }
    return stance;
};

/** Draws it as it holds itself in `hold`, from the ground under it, facing +z, but for the pieces `gone` from it. */
export const drawBrokenMachine = (
    mesh: MeshBatcher,
    metals: MachineMetals,
    hold: MachineHold,
    gone: readonly MachinePiece[] = [],
): void => {
    const stance = machineStance(hold);
    for (const { piece, draw } of machineCuts(metals)) {
        const standing = stance.get(piece);
        if (!standing || gone.includes(piece)) continue;

        const { x, y, z } = new Euler().setFromQuaternion(standing.turn, 'YXZ');
        const [atX, atY, atZ] = standing.at;
        mesh.withFrame({ position: [atX, atZ], turns: 0, pose: { pitch: x, yaw: y, roll: z } }, () => draw(mesh), atY);
    }
};

/** How much taller than life it is as a statue. */
const drawnOut = 1.12;

/** How it holds itself to stand in the pose of a person, `pose`. */
export const heldAs = (pose: FigurePose): MachineHold => {
    const { pelvis, neck, crown, arms, legs } = skeletonOf(pose, drawnOut);
    const [across, up, ahead] = minus(neck, pelvis);
    const [crownX, crownY, crownZ] = crown;
    const outward = (from: Vec3, joint: Vec3, to: Vec3, otherwise: Vec3): Vec3 => {
        const out = minus(joint, lerp3(from, to, 0.5));
        return Math.hypot(...out) > 0.02 ? out : otherwise;
    };
    return {
        hips: pelvis,
        trunk: { lean: Math.atan2(ahead, up) + 0.24, roll: -Math.atan2(across, up) + 0.06 },
        head: { pitch: Math.atan2(crownZ, crownY), yaw: 0.12, roll: -Math.atan2(crownX, crownY) - 0.16 },
        wrists: [arms[0][2], arms[1][2]],
        elbows: [outward(...arms[0], [-0.6, 0, -1]), outward(...arms[1], [0.6, 0, -1])],
        ankles: [legs[0][2], legs[1][2]],
        knees: [outward(...legs[0], [-0.1, 0, 1]), outward(...legs[1], [0.1, 0, 1])],
    };
};

/** How a wreck of it lies: on its face where it fell, sat down against nothing, or what is left of it on its back. */
export const machineWrecks = {
    fallen: {
        hips: [0, 0.22, -0.42],
        trunk: { lean: 1.46, roll: 0.16 },
        head: { pitch: 0.75, yaw: 0.5, roll: 0.5 },
        wrists: [
            [-0.52, 0.09, 0.02],
            [0.56, 0.13, 0.78],
        ],
        elbows: [
            [-1, 0.5, -0.3],
            [1, 0.55, -0.4],
        ],
        ankles: [
            [-0.3, 0.12, -1.18],
            [0.44, 0.1, -0.98],
        ],
        knees: [
            [-0.5, 0.3, 0.6],
            [0.9, 0.12, 0.5],
        ],
    },
    slumped: {
        hips: [0, 0.2, -0.2],
        trunk: { lean: 0.28, roll: 0.24 },
        head: { pitch: 0.85, yaw: -0.25, roll: 0.45 },
        wrists: [
            [-0.55, 0.12, 0.1],
            [0.62, 0.14, 0.2],
        ],
        elbows: [
            [-1, 0.2, -0.6],
            [1, 0.2, -0.6],
        ],
        ankles: [
            [-0.24, 0.1, 0.62],
            [0.4, 0.1, 0.58],
        ],
        knees: [
            [-0.3, 1, 0.2],
            [0.5, 0.5, 0.2],
        ],
    },
    toppled: {
        hips: [0, 0.2, 0.3],
        trunk: { lean: -1.38, roll: -0.2 },
        head: { pitch: -0.9, yaw: 0.7, roll: -0.4 },
        wrists: [
            [-0.62, 0.1, -0.5],
            [0.42, 0.95, 0.05],
        ],
        elbows: [
            [-1, 0.2, 0],
            [1, 0.1, -0.3],
        ],
        ankles: [
            [-0.3, 0.12, 1.02],
            [0.4, 0.1, 0.9],
        ],
        knees: [
            [-0.4, 1, 0],
            [0.6, 0.6, 0],
        ],
    },
} as const satisfies Record<string, MachineHold>;

/** Something between two ways of holding itself, `share` of the way from `from` to `to`. */
export const betweenHolds = (from: MachineHold, to: MachineHold, share: number): MachineHold => {
    if (share <= 0) return from;
    if (share >= 1) return to;

    const both = (key: 'wrists' | 'elbows' | 'ankles' | 'knees'): [Vec3, Vec3] => [
        lerp3(from[key][0], to[key][0], share),
        lerp3(from[key][1], to[key][1], share),
    ];
    return {
        hips: lerp3(from.hips, to.hips, share),
        trunk: { lean: lerp(from.trunk.lean, to.trunk.lean, share), roll: lerp(from.trunk.roll, to.trunk.roll, share) },
        head: {
            pitch: lerp(from.head.pitch, to.head.pitch, share),
            yaw: lerp(from.head.yaw, to.head.yaw, share),
            roll: lerp(from.head.roll, to.head.roll, share),
        },
        wrists: both('wrists'),
        elbows: both('elbows'),
        ankles: both('ankles'),
        knees: both('knees'),
    };
};
