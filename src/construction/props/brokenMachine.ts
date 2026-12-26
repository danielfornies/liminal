import { Euler, Quaternion } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { lerp3, minus, plus } from '../../shared/vectors';
import type { WreckPlate } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { drawBar } from './cubistFigures';
import { type FigurePose, skeletonOf } from './figures';
import { bent, fromPiece, hanging, leaning, type PieceStance, xAxis } from './jointed';
import {
    aimed,
    drawBellows,
    drawBurst,
    drawFlange,
    drawHose,
    drawMotor,
    drawPolyps,
    drawStub,
    drawTumour,
    drawValve,
} from './machineOrgans';

/**
 * A machine nobody drew. The works go on repairing themselves with whatever is nearest, and here the repairs have run on
 * like a disease: a motor for a chest with a boiler swollen out of its side, pipes that leave its spine only to go back
 * into it, bellows that never fill, and where a face would be a main burst open from the inside, fire far down in it. It holds no weapon.
 * Its limbs are of four machines, end in hoses that hang, and are as much a burden to it as a help.
 *
 * Every piece of it is drawn about its own joint and hung from the joints of a {@link MachineHold}, so what stands welded
 * on a plinth, what lies wrecked in a yard and what gets up out of the wreck (`rendering/machineGait.ts`) are one. Its
 * parts are in `machineOrgans.ts`.
 */

const sides = [0, 1] as const;
type Side = (typeof sides)[number];

type LimbPiece = 'upper' | 'fore' | 'thigh' | 'shin' | 'foot';
/** A piece that moves as one. Side 0 is towards −x: the thin arm, and the pillar of a leg. */
export type MachinePiece = 'trunk' | 'head' | `${LimbPiece}:${Side}`;

/** What it is made of: its own plates, the plates it was patched with, the iron between them and what still burns in it. */
export type MachineMetals = { plate: MaterialKey; patch: MaterialKey; iron: MaterialKey; eye: MaterialKey };

/** What each make of it, by its plates, is patched with. */
export const wreckPatches: Record<WreckPlate, MaterialKey> = {
    robotEnamel: 'machineGreen',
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

const drawTrunk = (mesh: MeshBatcher, { plate, patch, iron, eye }: MachineMetals): void => {
    // Hips: a gearbox on its side, between flanges that do not match.
    mesh.tube(iron, [-0.2, -0.02, 0], [0.18, -0.05, 0], 0.095, 8, true);
    drawFlange(mesh, plate, [-0.17, -0.02, 0], [1, 0, 0], 0.125);
    drawFlange(mesh, iron, [0.15, -0.05, 0], [1, 0, 0], 0.11, 5);
    // A spine of couplings off as many shafts, bowed out through its back.
    const spine: Vec3[] = [
        [0, 0.05, -0.06],
        [0.03, 0.18, -0.13],
        [-0.02, 0.32, -0.185],
        [0.025, 0.46, -0.18],
        [0.01, 0.58, -0.11],
        [0.045, 0.66, 0],
    ];
    drawHose(mesh, spine, 0.044, iron, 7);
    for (const [index, radius] of [0.075, 0.1, 0.068, 0.092].entries()) {
        const at = spine[index + 1];
        drawFlange(mesh, index % 2 ? 'rustDeep' : iron, at, minus(spine[index + 2] ?? at, spine[index]), radius);
        mesh.tube('wornSteel', at, plus(at, [0.02 - 0.03 * (index % 2), 0.03, -0.12 - 0.03 * (index % 3)]), 0.013, 3);
    }
    drawValve(mesh, 'rustDeep', [-0.02, 0.33, -0.2], [-0.35, 0.3, -1], 0.13, 0.062);
    // Bellows for a belly, slipped out of line between the two.
    drawBellows(
        mesh,
        [
            [0, 0.02, 0.01],
            [-0.05, 0.12, 0.07],
            [0, 0.23, 0.05],
            [0.02, 0.32, 0.02],
        ],
        0.105,
        4,
    );
    // Its chest is a motor slung from shoulder to shoulder, and the shoulders are not level.
    drawMotor(mesh, plate, iron, [-0.25, 0.555, -0.02], [0.28, 0.49, -0.03], 0.118);
    // The boiler has swollen out of one side of it, and out of that another.
    drawTumour(mesh, plate, [0.12, 0.37, 0.1], [0.145, 0.175, 0.13], [0.25, 1, 0.1]);
    mesh.ellipsoid(patch, [0.225, 0.25, 0.05], [0.078, 0.095, 0.08], [0.6, 1, 0.3], 0, 8);
    drawPolyps(mesh, [iron, 'rustDeep', plate], [0.2, 0.47, 0.13], [0.6, 0.5, 0.7], {
        count: 6,
        girth: 0.028,
        spread: 0.07,
        seed: 11,
    });
    drawPolyps(mesh, ['rustDeep', iron], [-0.2, 0.6, -0.1], [-0.6, 1, -0.5], {
        count: 3,
        girth: 0.034,
        spread: 0.06,
        seed: 5,
    });
    // On the other side it is open, and pipes come out of its spine, round, and back into it like ribs.
    for (let rib = 0; rib < 4; rib++) {
        const y = 0.27 + rib * 0.066;
        const out = 0.2 + (rib % 2) * 0.035;
        drawHose(
            mesh,
            [
                [-0.03, y + 0.03, -0.15],
                [-out * 0.85, y + 0.02, -0.12],
                [-out, y - 0.02, 0.05],
                [-0.1, y - 0.05, 0.19 - 0.012 * rib],
                [0.04, y - 0.03 - 0.02 * (rib % 3), 0.17],
            ],
            0.014 + 0.005 * (rib % 2),
            rib === 1 ? 'rustBright' : iron,
            6,
        );
    }
    mesh.tube(eye, [-0.08, 0.31, 0.01], [-0.09, 0.45, 0], 0.032, 6, true);
    mesh.tube(iron, [-0.08, 0.27, 0.01], [-0.08, 0.315, 0.01], 0.052, 6, true);
    // A limb it began and left, folded up against it.
    const [stump, bend, end]: Vec3[] = [
        [0.02, 0.28, 0.2],
        [0.1, 0.17, 0.3],
        [-0.02, 0.24, 0.35],
    ];
    drawFlange(mesh, iron, stump, minus(bend, stump), 0.032);
    drawPiston(mesh, iron, stump, bend, 0.018);
    mesh.tube('wornSteel', plus(bend, [-0.022, 0, 0]), plus(bend, [0.022, 0, 0]), 0.02, 6, true);
    drawPiston(mesh, 'rustDeep', bend, end, 0.013);
    for (const x of [-0.02, 0, 0.022])
        drawStub(mesh, iron, end, plus(end, [x - 0.02, 0.03 - Math.abs(x), 0.03]), 0.008);
    // What it breathes through, bent over its back, and what feeds its arms.
    drawHose(
        mesh,
        [
            [0.13, 0.5, -0.13],
            [0.15, 0.72, -0.24],
            [0.11, 0.86, -0.2],
        ],
        0.034,
        'rustDeep',
        5,
    );
    drawStub(mesh, 'rustDeep', [0.12, 0.83, -0.22], [0.08, 0.91, -0.15], 0.036);
    drawHose(
        mesh,
        [
            [-0.1, 0.5, -0.14],
            [-0.24, 0.74, -0.2],
            [-0.35, 0.68, -0.04],
            [-0.28, 0.56, 0],
        ],
        0.019,
    );
    drawHose(
        mesh,
        [
            [0.08, 0.6, -0.12],
            [0.26, 0.7, -0.2],
            [0.4, 0.62, -0.08],
            [0.33, 0.5, 0],
        ],
        0.023,
    );
    drawPatch(mesh, patch, [0.1, 0.4, 0.232], [0.15, 0.12], [-0.08, -0.05, 0.32]);
    // Its insides, hanging out of it.
    for (const [x, z, long, sway] of [
        [-0.13, 0.1, 0.5, -0.05],
        [-0.07, 0.15, 0.74, 0.04],
        [-0.01, 0.12, 0.38, 0.07],
        [0.13, 0.12, 0.6, 0.05],
        [-0.17, 0.05, 0.3, -0.08],
    ])
        drawTornCable(
            mesh,
            [
                [x, 0.32, z - 0.06],
                [x + sway * 0.3, 0.2, z + 0.03],
                [x + sway, 0.27 - long * 0.6, z + 0.01],
                [x + sway * 0.6, 0.27 - long, z - 0.02],
            ],
            0.011 + (long % 0.1) * 0.1,
        );
};

/** No face: a main burst open on the end of a neck of bellows, pipes crowding round it, and what burns far down its throat. */
const drawHead = (mesh: MeshBatcher, { plate, patch, iron, eye }: MachineMetals): void => {
    drawBellows(
        mesh,
        [
            [0, -0.13, -0.09],
            [-0.02, -0.03, -0.08],
            [0, 0.07, -0.02],
        ],
        0.062,
        3,
    );
    mesh.ellipsoid(iron, [0, 0.12, 0], [0.088, 0.095, 0.1], [0, 1, 0], 0, 9);
    drawFlange(mesh, plate, [0, 0.115, 0.075], [-0.12, -0.1, 1], 0.088, 6);
    aimed(mesh, [0, 0.115, 0.08], [-0.12, -0.1, 1], () =>
        drawBurst(mesh, plate, eye, { radius: 0.074, long: 0.27, strips: 9, seed: 8 }),
    );
    // A second mouth, that never opened, and the stubs of others.
    drawHose(
        mesh,
        [
            [0.05, 0.16, -0.02],
            [0.13, 0.2, 0.02],
            [0.15, 0.15, 0.13],
        ],
        0.027,
        'rustDeep',
        4,
    );
    drawStub(mesh, 'rustDeep', [0.15, 0.17, 0.1], [0.155, 0.12, 0.18], 0.029);
    drawPolyps(mesh, [iron, patch, 'rustDeep'], [-0.02, 0.19, -0.03], [-0.25, 1, -0.45], {
        count: 6,
        girth: 0.03,
        spread: 0.085,
        seed: 23,
    });
    // Pipes that ought to go somewhere, bent back into its own neck.
    drawHose(
        mesh,
        [
            [-0.06, 0.18, 0],
            [-0.17, 0.2, -0.03],
            [-0.16, 0.02, -0.02],
            [-0.05, -0.09, -0.07],
        ],
        0.017,
        iron,
        6,
    );
    drawHose(
        mesh,
        [
            [0.03, 0.2, -0.05],
            [0.09, 0.25, -0.17],
            [0.09, 0.02, -0.21],
            [0.02, -0.1, -0.12],
        ],
        0.02,
        'cable',
        6,
    );
    // What hangs from its lip.
    for (const [x, long] of [
        [-0.1, 0.3],
        [-0.03, 0.42],
        [0.05, 0.24],
    ])
        drawTornCable(
            mesh,
            [
                [x, 0.03, 0.2],
                [x * 1.1, -0.07, 0.24],
                [x, -long, 0.21],
            ],
            0.009,
        );
};

/** The bones of its limbs, each hanging down −y from its joint, its front to +z. */
const limbs: Record<`${LimbPiece}:${Side}`, (mesh: MeshBatcher, metals: MachineMetals) => void> = {
    // A cylinder run right out of its sleeve, too thin for the shoulder it hangs from.
    'upper:0': (mesh, { iron }) => {
        const long = bones.upper[0];
        drawJoint(mesh, iron, 0.066);
        mesh.tube(iron, [0, -0.02, 0], [0.006, -long * 0.56, 0], 0.044, 8, true);
        drawFlange(mesh, 'rustDeep', [0.006, -long * 0.56, 0], [0, 1, 0], 0.056);
        mesh.tube('wornSteel', [0.006, -long * 0.5, 0], [0, -long, 0], 0.021, 6);
        drawHose(
            mesh,
            [
                [0.04, -0.03, -0.03],
                [0.1, -long * 0.4, -0.07],
                [0.03, -long * 0.95, -0.03],
            ],
            0.013,
        );
    },
    // It ends in the hoses of whatever it once fed, and they hang.
    'fore:0': (mesh, { plate, iron }) => {
        const long = bones.fore[0];
        drawJoint(mesh, iron, 0.045);
        mesh.tube(iron, [0, 0, 0], [0, -long, 0], 0.024, 6);
        for (let hose = 0; hose < 3; hose++) {
            const on = (share: number, off: number): Vec3 => {
                const angle = hose * 2.1 + share * 3.4;
                return [Math.cos(angle) * off, -long * share, Math.sin(angle) * off];
            };
            drawHose(mesh, [on(0.05, 0.03), on(0.35, 0.045), on(0.7, 0.04), on(1, 0.026)], 0.016, 'cable', 5);
        }
        drawFlange(mesh, plate, [0, -long, 0], [0, 1, 0], 0.05, 5);
        for (const [x, z, reach] of [
            [-0.05, 0.02, 0.3],
            [-0.012, 0.055, 0.22],
            [0.03, 0.035, 0.36],
            [0.05, -0.02, 0.2],
        ]) {
            const tip: Vec3 = [x * 1.5, -long - reach, z * 1.2];
            drawHose(
                mesh,
                [[x * 0.5, -long, z * 0.5], [x * 1.6, -long - reach * 0.4, z * 1.8], tip],
                0.011,
                'cable',
                4,
            );
            drawStub(mesh, 'rustDeep', plus(tip, [0, 0.02, 0]), plus(tip, [x * 0.2, -0.035, 0]), 0.014);
        }
    },
    // A motor bolted on for an arm, dragging its shoulder down.
    'upper:1': (mesh, { plate, patch, iron }) => {
        const long = bones.upper[1];
        drawJoint(mesh, iron, 0.1, 0.09);
        drawMotor(mesh, plate, iron, [0, -0.03, 0], [0, -long * 0.72, 0], 0.092);
        drawFlange(mesh, iron, [0, -long * 0.74, 0], [0, 1, 0], 0.1, 6);
        mesh.tube(patch, [0, -long * 0.74, 0], [0, -long, 0], 0.058, 7);
        drawPiston(mesh, iron, [0.07, 0.03, 0.09], [0.04, -long, 0.075], 0.024);
        drawPolyps(mesh, [iron, 'rustDeep'], [0.085, -0.13, -0.03], [1, 0.4, -0.2], {
            count: 4,
            girth: 0.034,
            spread: 0.065,
            seed: 41,
        });
    },
    // A length of main, flanged, that opens on nothing: roots of hose have come down through it.
    'fore:1': (mesh, { plate, patch, iron }) => {
        const long = bones.fore[1];
        drawJoint(mesh, iron, 0.082);
        mesh.tube(plate, [0, 0, 0], [0.012, -long * 0.46, 0.01], 0.066, 9);
        mesh.tube(patch, [0.012, -long * 0.46, 0.01], [0, -long * 0.9, 0], 0.076, 9);
        drawFlange(mesh, iron, [0.012, -long * 0.46, 0.01], [0, 1, 0], 0.1, 7);
        drawFlange(mesh, 'rustDeep', [0.004, -long * 0.14, 0], [0, 1, 0], 0.088);
        drawValve(mesh, 'rustBright', [0.05, -long * 0.68, 0.03], [1, 0.25, 0.4], 0.12, 0.06);
        drawHose(
            mesh,
            [
                [-0.06, 0.02, -0.05],
                [-0.14, -0.2, -0.09],
                [-0.07, -long * 0.62, -0.05],
            ],
            0.019,
        );
        aimed(mesh, [0, -long * 0.86, 0], [0.05, -1, 0.1], () =>
            drawBurst(mesh, iron, 'oilSlick', { radius: 0.08, long: 0.2, strips: 8, seed: 3 }),
        );
        for (const [x, z, reach] of [
            [-0.05, 0.03, 0.3],
            [0.02, 0.05, 0.42],
            [0.045, -0.02, 0.24],
            [-0.01, -0.045, 0.36],
        ])
            drawTornCable(
                mesh,
                [
                    [x * 0.6, -long * 0.9, z * 0.6],
                    [x * 1.7, -long - reach * 0.45, z * 1.5],
                    [x * 1.2, -long - reach, z * 1.9],
                ],
                0.012,
            );
    },
    // A pressure vessel for a thigh, strapped.
    'thigh:0': (mesh, { plate, patch, iron }) => {
        const long = bones.thigh[0];
        drawJoint(mesh, iron, 0.095);
        mesh.tube(plate, [0, -0.05, 0], [0, -long * 0.8, 0], 0.1, 10);
        mesh.ellipsoid(plate, [0, -0.06, 0], [0.1, 0.05, 0.1], [0, 1, 0], 0, 10);
        mesh.ellipsoid(plate, [0, -long * 0.8, 0], [0.1, 0.05, 0.1], [0, 1, 0], 0, 10);
        for (const y of [0.25, 0.64]) mesh.tube(iron, [0, -long * y, 0], [0, -long * y - 0.03, 0], 0.107, 10, true);
        drawPatch(mesh, patch, [-0.01, -long * 0.45, 0.1], [0.12, 0.12], [0.02, 0, 0.35]);
        mesh.tube(iron, [0, -long * 0.8, 0], [0, -long, 0], 0.05, 7);
        drawHose(
            mesh,
            [
                [0.07, -0.03, -0.07],
                [0.15, -long * 0.5, -0.08],
                [0.05, -long, -0.05],
            ],
            0.02,
        );
    },
    // A main stood on end, a joint of bellows giving under the weight of it.
    'shin:0': (mesh, { plate, iron }) => {
        const long = bones.shin[0];
        drawJoint(mesh, iron, 0.088);
        mesh.tube(plate, [0, -0.02, 0], [0, -long * 0.42, 0], 0.07, 9);
        drawFlange(mesh, iron, [0, -long * 0.42, 0], [0, 1, 0], 0.105, 7);
        drawBellows(
            mesh,
            [
                [0, -long * 0.44, 0],
                [0.02, -long * 0.58, 0.025],
                [0, -long * 0.74, 0],
            ],
            0.092,
            3,
        );
        drawFlange(mesh, 'rustDeep', [0, -long * 0.76, 0], [0, 1, 0], 0.11);
        mesh.taperedTube(iron, [0, -long * 0.76, 0], [0, -long, 0], [0.066, 0.09], 9);
    },
    // It stands on the blank end of a pipe, and has grown others round it.
    'foot:0': (mesh, { plate, iron }) => {
        mesh.tube(iron, [0, -ankleHeight, 0.03], [0, -ankleHeight + 0.045, 0.03], 0.17, 11, true);
        mesh.taperedTube(plate, [0, -ankleHeight + 0.04, 0.02], [0, 0.05, 0], [0.125, 0.075], 9);
        for (let bolt = 0; bolt < 7; bolt++) {
            const [x, z] = [Math.sin(bolt * 0.9) * 0.145, Math.cos(bolt * 0.9) * 0.145 + 0.03];
            mesh.tube('wornSteel', [x, -ankleHeight, z], [x, -ankleHeight + 0.062, z], 0.014, 5, true);
        }
        drawStub(mesh, iron, [0.03, -0.045, 0.1], [0.06, -0.04, 0.24], 0.034);
        drawStub(mesh, 'rustDeep', [-0.05, -0.05, 0.1], [-0.09, -0.052, 0.2], 0.026);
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
        drawHose(
            mesh,
            [
                [-0.05, -0.02, 0.04],
                [0.06, -long * 0.3, 0.07],
                [-0.06, -long * 0.6, 0.06],
                [0.03, -long, 0.03],
            ],
            0.018,
            'cable',
            6,
        );
        for (const y of [0.34, 0.44]) mesh.tube('cable', [-0.07, -long * y, 0], [0.07, -long * y - 0.02, 0], 0.024, 5);
    },
    // A length of rail, bent, lashed on for the shin that is gone.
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
        drawHose(
            mesh,
            [
                [0.03, 0, -0.05],
                [0.1, -long * 0.4, -0.06],
                [0.03, -long, -0.03],
            ],
            0.014,
        );
    },
    // Half a coupling, on its edge, which it drags by what is left of its shaft.
    'foot:1': (mesh, { iron }) => {
        mesh.tube(iron, [0, 0.03, 0], [0.01, -ankleHeight + 0.03, 0.04], 0.03, 6, true);
        aimed(mesh, [0.01, -ankleHeight + 0.035, 0.05], [0.25, 1, -0.14], () => {
            mesh.tube('rustDeep', [0, -0.018, 0], [0, 0.018, 0], 0.115, 10, true);
            mesh.tube(iron, [0, 0.01, 0], [0, 0.05, 0], 0.06, 8, true);
        });
        drawTornCable(
            mesh,
            [
                [0.02, -0.02, -0.02],
                [0.06, -ankleHeight + 0.02, -0.12],
                [0.02, -ankleHeight + 0.012, -0.26],
            ],
            0.012,
        );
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
    // It cannot lift a hand clear over its head: the cables it has for fingers trail far past the wrist.
    const heldLow = ([x, y, z]: Vec3): Vec3 => [x, Math.min(y, neck[1] + 0.14), z];
    return {
        hips: pelvis,
        trunk: { lean: Math.atan2(ahead, up) + 0.24, roll: -Math.atan2(across, up) + 0.06 },
        head: { pitch: Math.atan2(crownZ, crownY), yaw: 0.12, roll: -Math.atan2(crownX, crownY) - 0.16 },
        wrists: [heldLow(arms[0][2]), heldLow(arms[1][2])],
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
