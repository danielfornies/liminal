import { armJoints } from '../../shared/drives';
import type { WreckPlate } from '../../types/chunk';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ArmLink } from '../../types/machinery';
import type { ChunkContext } from '../ChunkContext';
import { drawRim } from '../elements/turnedParts';
import type { MeshBatcher } from '../MeshBatcher';
import {
    drawBrokenMachine,
    drawPatch,
    drawTornCable,
    type MachineMetals,
    type MachinePiece,
    machineWrecks,
    wreckPatches,
} from './brokenMachine';
import { aimed, drawBurst, drawFlange, drawHose, drawMotor, drawPolyps, drawTumour } from './machineOrgans';

/** What a robot ends in: a welding torch that never stops striking, the bent shaft of a tool long gone, or a stump. */
export type RobotTool = 'torch' | 'spindle' | 'stump';

/** How far from its base a robot of scale 1 can reach level with a body, in metres: keep anyone's way clear of it. */
export const robotReach = 2.75;

const drawTurntable = (mesh: MeshBatcher): void => {
    const { shoulder } = armJoints;
    mesh.cylinder('robotEnamel', [0, 0], 0.44, [0.34, 0.56], { segments: 14 });
    mesh.box('robotEnamel', [0.2, 0.5, -0.24], [0.34, shoulder + 0.2, 0.24], ['bottom']);
    mesh.box('machineGreen', [-0.36, 0.5, -0.2], [-0.24, shoulder + 0.12, 0.26], ['bottom']);
    // It turns on the motor of some other machine, too big for it.
    drawMotor(mesh, 'machineGreen', 'sootyIron', [-0.62, shoulder, 0.02], [0.02, shoulder, 0], 0.2);
    drawPolyps(mesh, ['sootyIron', 'rustDeep'], [0.05, 0.62, -0.3], [0.1, 0.5, -1], {
        count: 6,
        girth: 0.08,
        spread: 0.2,
        seed: 61,
    });
    drawPatch(mesh, 'rustDeep', [0.36, shoulder - 0.1, 0.05], [0.4, 0.42], [0, Math.PI / 2, 0.3], 'rustDeep');
    mesh.tube('greasyIron', [0, shoulder, 0], [0.4, shoulder, 0], 0.14, 10, true);
};

const drawUpperArm = (mesh: MeshBatcher): void => {
    const { shoulder, elbow } = armJoints;
    mesh.box('robotEnamel', [-0.12, shoulder - 0.16, -0.17], [0.17, elbow - 0.1, 0.12]);
    // Broken once, and what grew over the break is thicker than the arm.
    drawTumour(mesh, 'machineGreen', [-0.12, shoulder + 0.62, 0.05], [0.21, 0.3, 0.22], [-0.2, 1, 0.1]);
    drawPolyps(mesh, ['rustDeep', 'sootyIron'], [-0.26, shoulder + 0.8, 0.1], [-1, 0.6, 0.4], {
        count: 5,
        girth: 0.055,
        spread: 0.13,
        seed: 17,
    });
    mesh.tube('sootyIron', [0.25, shoulder + 0.1, -0.12], [0.25, shoulder + 0.75, -0.1], 0.07, 7, true);
    mesh.tube('wornSteel', [0.25, shoulder + 0.7, -0.1], [0.24, elbow - 0.06, -0.08], 0.035, 6);
    mesh.tube('greasyIron', [-0.3, elbow, 0], [0.3, elbow, 0], 0.16, 10, true);
    drawPatch(mesh, 'rustDeep', [0.04, shoulder + 0.95, 0.13], [0.26, 0.3], [0, 0, 0.3], 'rustDeep');
    drawHose(
        mesh,
        [
            [0, shoulder - 0.1, -0.2],
            [0.1, shoulder + 0.35, -0.46],
            [-0.08, elbow - 0.4, -0.42],
            [0, elbow, -0.18],
        ],
        0.045,
    );
};

const drawForearm = (mesh: MeshBatcher): void => {
    const { elbow, wrist } = armJoints;
    // This half of its arm came off another.
    drawMotor(mesh, 'robotEnamel', 'sootyIron', [0.03, elbow - 0.24, 0], [-0.02, elbow + 0.44, 0.03], 0.21);
    mesh.cylinder('rustDeep', [0, 0], 0.13, [elbow + 0.4, wrist - 0.05], { topRadius: 0.075, segments: 9 });
    drawFlange(mesh, 'sootyIron', [0, elbow + 0.5, 0], [0, 1, 0], 0.19, 6);
    drawFlange(mesh, 'rustDeep', [0, elbow + 0.76, 0], [0.12, 1, 0], 0.15);
    // Pipes that leave it only to go back into it.
    drawHose(
        mesh,
        [
            [0.18, elbow + 0.1, 0.04],
            [0.42, elbow - 0.02, 0.08],
            [0.37, elbow + 0.5, 0.02],
            [0.08, elbow + 0.72, 0],
        ],
        0.036,
        'sootyIron',
    );
    drawTornCable(
        mesh,
        [
            [0.2, elbow + 0.1, 0],
            [0.36, elbow - 0.1, 0.06],
            [0.33, elbow - 0.42, 0.02],
        ],
        0.018,
    );
    mesh.tube('greasyIron', [-0.15, wrist, 0], [0.15, wrist, 0], 0.1, 8, true);
    drawHose(
        mesh,
        [
            [0, elbow + 0.2, -0.22],
            [-0.06, elbow + 0.6, -0.32],
            [0, wrist, -0.12],
        ],
        0.035,
    );
};

/** A welding torch: a tube, the shroud round its tip and the wire it is fed, and the arc it never stops striking. */
const drawTorch = (mesh: MeshBatcher): void => {
    const { wrist, tip } = armJoints;
    mesh.cylinder('wornSteel', [0, 0], 0.05, [wrist + 0.2, tip - 0.08], { topRadius: 0.025, segments: 6 });
    mesh.withoutHolding(() => {
        drawRim(
            mesh,
            'rustDeep',
            { center: [0, tip, 0], axis: 'y' },
            [
                [0.045, -0.26],
                [0.085, -0.2],
                [0.07, -0.05],
                [0.05, -0.05],
            ],
            8,
        );
        drawHose(
            mesh,
            [
                [0.02, wrist + 0.05, -0.1],
                [-0.04, wrist + 0.26, -0.24],
                [0, tip - 0.24, -0.06],
            ],
            0.022,
        );
    });
    mesh.sphere({ material: 'arcBlue', animation: { kind: 'arc' } }, [0, tip, 0], 0.09, 6);
};

const drawTool = (mesh: MeshBatcher, tool: RobotTool): void => {
    const { wrist, tip } = armJoints;
    mesh.cylinder('sootyIron', [0, 0], 0.1, [wrist, wrist + 0.22], { segments: 8 });
    switch (tool) {
        case 'torch':
            drawTorch(mesh);
            return;
        case 'spindle':
            drawFlange(mesh, 'rustDeep', [0, wrist + 0.26, 0], [0, 1, 0], 0.16, 6);
            mesh.tube('wornSteel', [0, wrist + 0.2, 0], [0.02, wrist + 0.45, 0.01], 0.045, 7);
            mesh.tube('wornSteel', [0.02, wrist + 0.45, 0.01], [0.1, tip - 0.06, 0.05], 0.04, 7, true);
            drawTornCable(
                mesh,
                [
                    [-0.08, wrist + 0.1, 0.05],
                    [-0.2, wrist + 0.35, 0.1],
                    [-0.12, wrist + 0.62, 0.14],
                ],
                0.018,
            );
            return;
        case 'stump':
            aimed(mesh, [0, wrist + 0.14, 0], [0.1, 1, 0], () =>
                drawBurst(mesh, 'rustDeep', 'oilSlick', { radius: 0.11, long: 0.4, strips: 7, seed: 29 }),
            );
            for (const [x, z] of [
                [0.05, 0.03],
                [-0.06, 0.05],
                [0, -0.07],
            ])
                drawTornCable(
                    mesh,
                    [
                        [x * 0.6, wrist + 0.2, z * 0.6],
                        [x * 2, wrist + 0.44, z * 2],
                        [x * 3.6, wrist + 0.62, z * 3.6],
                    ],
                    0.02,
                );
    }
};

/** What a robot's arm and a wreck weigh when a room is thinned out (`MeshBatcher.weighing`). */
const [robotWeight, wreckWeight] = [640, 2400];

/**
 * An industrial robot bolted to the floor, its arm in spasms from pose to pose at `rate` a second with no work left to do,
 * mended with so much of other machines that they have grown over it, `scale` times the size of a big one. Its arm sweeps
 * {@link robotReach} metres round its front: the way past it must keep clear of that. Its foot alone is solid.
 */
export const addRobot = (
    context: ChunkContext,
    placement: PropPlacement,
    { scale, tool, rate, phase }: { scale: number; tool: RobotTool; rate: number; phase: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const foot = 0.62 * scale;
        mesh.box('sootyIron', [-foot, 0, -foot], [foot, 0.12, foot], ['bottom']);
        mesh.cylinder('greasyIron', [0, 0], 0.5 * scale, [0.1, 0.36 * scale], { segments: 14 });
        const links: [ArmLink, () => void][] = [
            [0, () => drawTurntable(mesh)],
            [1, () => drawUpperArm(mesh)],
            [2, () => drawForearm(mesh)],
            [3, () => drawTool(mesh, tool)],
        ];
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale } }, () => {
            mesh.weighing(robotWeight, () => {
                for (const [link, draw] of links)
                    mesh.driven({ kind: 'arm', pivot: [0, 0, 0], link, scale: 1, rate, phase }, draw);
            });
        });
        context.addEmitter(tool === 'torch' ? 'welder' : 'robot', [0, 1.4 * scale, 0]);
        if (tool === 'torch')
            context.addLight([0, 1.7 * scale, 1.5 * scale], {
                color: 0xa8c8ff,
                candela: 42,
                behavior: { kind: 'arc' },
            });
        context.addCircleCollider([0, 0], foot);
    });

/** What is left of a machine that lies in pieces: the limbs it has lost, by how it lies. */
const lost = {
    fallen: [],
    slumped: ['thigh:1', 'shin:1', 'foot:1'],
    toppled: ['thigh:0', 'shin:0', 'foot:0', 'thigh:1', 'shin:1', 'foot:1'],
} as const satisfies Record<keyof typeof machineWrecks, readonly MachinePiece[]>;

/**
 * A machine that mended itself until it could no more, lying as it fell: whole, on its face, or with its legs gone. One
 * that is whole may only be waiting: where its kind hunts it can get up (`ChunkContext.standBeast`).
 */
export const addMachineWreck = (
    context: ChunkContext,
    placement: PropPlacement,
    plate: WreckPlate,
    lies: keyof typeof machineWrecks,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const metals: MachineMetals = { plate, patch: wreckPatches[plate], iron: 'greasyIron', eye: 'greasyIron' };
        const draw = () =>
            mesh.weighing(wreckWeight, () =>
                mesh.withoutRefinement(() => drawBrokenMachine(mesh, metals, machineWrecks[lies], lost[lies])),
            );
        context.addCircleCollider([0, 0], 0.55);
        if (lies === 'fallen') context.standBeast(plate, draw);
        else draw();
        context.addLesserSight([0, 0], 0.6, 'dreadful');
    });

/** A robot no one reset, slumped over its own foot: still, and dead. `pose` it with its placement. */
export const addDeadRobot = (context: ChunkContext, placement: PropPlacement, scale: number): Vec3 => {
    let head: Vec3 = [0, 0, 0];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale } }, () => {
            mesh.box('sootyIron', [-0.62, 0, -0.62], [0.62, 0.12, 0.62], ['bottom']);
            mesh.cylinder('greasyIron', [0, 0], 0.5, [0.1, 0.36], { segments: 14 });
            drawTurntable(mesh);
            const { shoulder, elbow, wrist } = armJoints;
            // Folded forward a joint at a time, until its tool rests on the floor.
            const bent = (height: number, pitch: number, draw: () => void) => () =>
                mesh.withFrame(
                    { position: [0, 0], turns: 0, pose: { pitch } },
                    () => mesh.withFrame({ position: [0, 0], turns: 0 }, draw, -height),
                    height,
                );
            bent(shoulder, 0.5, () => {
                drawUpperArm(mesh);
                bent(elbow, 1.55, () => {
                    drawForearm(mesh);
                    bent(wrist, 0.5, () => drawTool(mesh, 'stump'))();
                })();
            })();
            head = mesh.toChunk([0, elbow, 0.6]);
        });
        context.addCircleCollider([0, 0], 0.62 * scale);
        context.addBoxCollider({ x0: -0.35 * scale, z0: 0, x1: 0.35 * scale, z1: 1.9 * scale });
    });
    return head;
};
