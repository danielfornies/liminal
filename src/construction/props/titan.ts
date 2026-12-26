import { Euler } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { unit } from '../../shared/vectors';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addSmoke } from '../elements/plumes';
import { addFloorLamp } from '../elements/worksLights';
import type { MeshBatcher } from '../MeshBatcher';
import { type MachineHold, type MachinePiece, machineCuts, machineStance } from './brokenMachine';
import { drawLung } from './growthProps';
import { aimed, drawFlange, drawHose, drawMotor, drawPolyps, drawTumour, drawValve } from './machineOrgans';

/** How many times the size of a person the giant is, and how far back it kneels from the middle of its place. */
const scale = 6;
const back = 0.55;
/** What it weighs when its yard is thinned out (`MeshBatcher.weighing`). */
const titanWeight = 3400;

/**
 * How it holds itself: down on its knees and bowed right over, one arm driven into the ground to hold it up and the other
 * clutching at what would be its head.
 */
const hold: MachineHold = {
    hips: [0, 0.5, -0.3],
    trunk: { lean: 0.78, roll: 0.2 },
    head: { pitch: 0.62, yaw: -0.3, roll: 0.55 },
    wrists: [
        [-0.17, 1.02, 0.5],
        [0.46, 0.05, 0.34],
    ],
    elbows: [
        [-1, 0.1, 0.35],
        [1, 0.5, 0.1],
    ],
    ankles: [
        [-0.24, 0.1, -0.62],
        [0.42, 0.1, -0.42],
    ],
    knees: [
        [-0.2, 0.1, 1],
        [0.7, 0.3, 0.8],
    ],
};

/** What of it never lies still: how far each piece rocks about its joint, in radians, and how many times a second. */
const throes: Partial<Record<MachinePiece, { axis: Vec3; rate: number }>> = {
    // Its head goes to and fro, slowly, as over something that cannot be borne.
    head: { axis: [0.035, 0.12, 0.05], rate: 0.21 },
    // The arm that holds it up shudders with the weight.
    'fore:1': { axis: [0.007, 0, 0.004], rate: 7.3 },
    'fore:0': { axis: [0.02, 0, 0.035], rate: 2.9 },
};

/** Its body, every piece where the hold puts it, and those that have no peace rocking about their joints. */
const drawThroes = (context: ChunkContext, plate: MaterialKey): void => {
    const { mesh, random } = context;
    const metals = { plate, patch: 'worksPlate', iron: 'sootyIron', eye: 'furnaceMouth' } as const;
    const stance = machineStance(hold);
    mesh.withFrame({ position: [0, back], turns: 0, pose: { scale } }, () => {
        for (const { piece, draw } of machineCuts(metals)) {
            const standing = stance.get(piece);
            if (!standing) continue;

            const { x, y, z } = new Euler().setFromQuaternion(standing.turn, 'YXZ');
            const [atX, atY, atZ] = standing.at;
            const placed = () =>
                mesh.withFrame(
                    { position: [atX, atZ], turns: 0, pose: { pitch: x, yaw: y, roll: z } },
                    () => draw(mesh),
                    atY,
                );
            const throe = throes[piece];
            if (!throe) placed();
            else {
                const { axis, rate: often } = throe;
                const angle = Math.hypot(...axis);
                mesh.driven(
                    {
                        kind: 'rock',
                        pivot: standing.at,
                        axis: unit(axis),
                        angle,
                        rate: often,
                        phase: random.next(),
                    },
                    placed,
                );
            }
        }
    });
};

/** The mains it has grown on, up out of the ground and in between its shoulders. Returns their heights for cables. */
const drawMains = (mesh: MeshBatcher, plate: MaterialKey): Vec3[] => {
    const anchors: Vec3[] = [];
    const shoulder: Vec3 = [0.2, 5.9, 1.3];
    for (const [x, z, high, girth, material] of [
        [-1.6, -3.1, 7.3, 0.3, plate],
        [0.35, -3.4, 8.1, 0.22, 'rustDeep'],
        [1.9, -2.6, 6.7, 0.17, 'sootyIron'],
        [-0.6, -3.2, 6.3, 0.13, 'greasyIron'],
    ] as const) {
        const arch: Vec3[] = [
            [x, -0.3, z],
            [x * 1.05, high * 0.45, z * 1.02],
            [x * 0.8, high * 0.86, z * 0.72],
            [x * 0.45, high, z * 0.2],
            [shoulder[0] + x * 0.2, shoulder[1], shoulder[2]],
        ];
        drawHose(mesh, arch, girth, material, 9);
        drawFlange(mesh, 'sootyIron', arch[1], [0, 1, -0.1], girth * 1.55, 6);
        drawFlange(mesh, 'rustDeep', arch[3], [0, 0.1, 1], girth * 1.5);
        mesh.cylinder('worksConcrete', [x, z], girth * 2.3, [-0.3, 0.3], { segments: 8 });
        anchors.push(mesh.toChunk(arch[2]));
    }
    drawValve(mesh, 'rustDeep', [-1.62, 3.4, -3.1], [-0.5, 0.2, -1], 0.6, 0.42);
    return anchors;
};

/** What has swollen out of its flanks. */
const drawSwellings = (mesh: MeshBatcher, plate: MaterialKey): void => {
    drawTumour(mesh, plate, [-1.5, 2.5, -1.2], [0.95, 1.25, 1.05], [-0.35, 1, 0.1]);
    drawTumour(mesh, 'sootyIron', [-1.95, 1.05, -0.2], [0.72, 0.8, 0.75], [0.2, 1, 0.4]);
    drawTumour(mesh, 'sootyIron', [1.55, 3.6, -0.7], [0.62, 0.95, 0.66], [0.5, 1, -0.2]);
    for (const [at, out, seed] of [
        [[-2.15, 3.1, -1.2], [-1, 0.8, 0.1], 7],
        [[1.95, 4.3, -0.8], [1, 0.7, -0.3], 19],
        [[-0.5, 6.3, -0.6], [-0.4, 1, -0.5], 31],
    ] as const)
        drawPolyps(mesh, ['sootyIron', 'rustDeep', plate], [...at], [...out], {
            count: 7,
            girth: 0.21,
            spread: 0.6,
            seed,
        });
    drawMotor(mesh, 'machineGreen', 'sootyIron', [1.3, 0.75, -2.7], [2.5, 0.6, -1.7], 0.6);
};

/** What still smokes, off its back. Returns points on its chimneys for cables. */
const addChimneys = (context: ChunkContext): Vec3[] => {
    const { mesh } = context;
    const anchors: Vec3[] = [];
    for (const [x, z, high] of [
        [-0.75, -0.9, 9.4],
        [0.35, -1.35, 10.9],
    ]) {
        const foot: Vec3 = [x, 5.4, z];
        const mouth: Vec3 = [x * 1.5, high, z - 0.9];
        mesh.taperedTube('rustDeep', foot, mouth, [0.42, 0.3], 9);
        drawFlange(mesh, 'sootyIron', [x * 1.25, (foot[1] + high) / 2, z - 0.45], [x * 0.5, 4, -0.9], 0.46, 6);
        aimed(mesh, mouth, [x * 0.5, 4, -0.9], () => {
            mesh.cylinder('oilSlick', [0, 0], 0.27, [-0.02, 0.02], { segments: 9 });
            mesh.torus('sootyIron', [0, 0, 0], 0.31, 0.06);
        });
        anchors.push(mesh.toChunk([x * 1.2, 7.4, z - 0.4]));
    }
    addSmoke(context, [0.53, 11, -2.25], { mouth: 0.3, opens: 2.4, height: 7, lean: [0.9, -1.4] });
    return anchors;
};

/** What keeps it as it is: a lung on the ground beside it, and the ram that beats on it `rate` times a second. */
const addKeeper = (context: ChunkContext, rate: number): void => {
    const { mesh } = context;
    const tempo = { rate, phase: 0.35 };
    drawLung(mesh, [-1.75, 0.1, 1.7], { radius: 0.62, height: 1.5, folds: 5, tempo });
    drawHose(
        mesh,
        [
            [-1.75, 0.2, 1.1],
            [-1.1, 0.5, 0.4],
            [-0.9, 2.2, 0.3],
            [-0.4, 3.6, 0.6],
        ],
        0.17,
        'rubber',
        8,
    );
    const beat = { rate, phase: 0 };
    const [ramX, ramZ] = [2, 2.2];
    mesh.cylinder('sootyIron', [ramX, ramZ], 0.52, [0, 0.55], { segments: 10 });
    for (const x of [-0.4, 0.4]) mesh.tube('sootyIron', [ramX + x, 0.4, ramZ], [ramX + x, 4.3, ramZ], 0.08, 6);
    mesh.box('machineGreen', [ramX - 0.6, 4, ramZ - 0.35], [ramX + 0.6, 4.55, ramZ + 0.35]);
    mesh.driven({ kind: 'labour', travel: [0, 1.7, 0], ...beat }, () => {
        mesh.box('greasyIron', [ramX - 0.5, 0.56, ramZ - 0.34], [ramX + 0.5, 1.5, ramZ + 0.34]);
        mesh.cylinder('wornSteel', [ramX, ramZ], 0.17, [1.5, 4.2], { segments: 9 });
    });
    context.addBeat([ramX, 0.5, ramZ], beat, 0.9);
    context.addEmitter('ram', [ramX, 1, ramZ]);
};

/**
 * A machine as tall as a house that was never one machine. It has grown out of the yard: it is down on its knees with an
 * arm in the ground, mains have come up through its back, boilers have swollen out of its sides, and pumps labour to keep
 * something in it going. It strains, and shudders, and gets nowhere. Returns points on its back for cables.
 */
export const addTitan = (context: ChunkContext, placement: PropPlacement, plate: MaterialKey): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        mesh.weighing(titanWeight, () => {
            drawThroes(context, plate);
            anchors.push(...drawMains(mesh, plate));
            drawSwellings(mesh, plate);
            anchors.push(...addChimneys(context));
        });
        addKeeper(context, random.range(0.13, 0.17));
        // Lit from behind, so that what comes over the yard's fog is its outline.
        addFloorLamp(context, [3.35, -2.9], [-0.4, 5.2, 0.2], { tone: 'cold', candela: 230 });
        context.addBoxCollider({ x0: -2.6, z0: -3.4, x1: 2.6, z1: 3.1 });
        context.addCircleCollider([0.46 * scale, 0.34 * scale + back], 0.7);
    });
    return anchors;
};
