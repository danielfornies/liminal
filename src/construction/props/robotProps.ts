import { armJoints } from '../../shared/drives';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ArmLink } from '../../types/machinery';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

/** What a robot holds: a welding torch that never stops striking, a claw, a saw, or the stump of whatever it held. */
export type RobotTool = 'torch' | 'claw' | 'saw' | 'stump';

/** How far from its base a robot of scale 1 can reach level with a body, in metres: keep anyone's way clear of it. */
export const robotReach = 2.75;

const drawTurntable = (mesh: MeshBatcher): void => {
    const { shoulder } = armJoints;
    mesh.cylinder('robotOrange', [0, 0], 0.44, [0.34, 0.56], { segments: 14 });
    for (const x of [-0.27, 0.27])
        mesh.box('robotOrange', [x - 0.08, 0.5, -0.24], [x + 0.08, shoulder + 0.2, 0.24], ['bottom']);
    mesh.box('sootyIron', [-0.16, 0.5, -0.46], [0.16, 0.9, -0.2]);
    mesh.tube('greasyIron', [-0.38, shoulder, 0], [0.38, shoulder, 0], 0.14, 10, true);
};

const drawUpperArm = (mesh: MeshBatcher): void => {
    const { shoulder, elbow } = armJoints;
    mesh.box('robotOrange', [-0.17, shoulder - 0.16, -0.17], [0.17, elbow - 0.1, 0.15]);
    mesh.box('sootyIron', [-0.18, shoulder + 0.3, -0.18], [0.18, shoulder + 0.42, 0.16]);
    mesh.tube('wornSteel', [0.24, shoulder + 0.1, -0.14], [0.24, elbow - 0.1, -0.1], 0.05, 6);
    mesh.tube('greasyIron', [-0.3, elbow, 0], [0.3, elbow, 0], 0.16, 10, true);
    // The cable that feeds it, bulging off its back.
    mesh.tube('cable', [0, shoulder, -0.2], [0.06, (shoulder + elbow) / 2, -0.42], 0.045, 5);
    mesh.tube('cable', [0.06, (shoulder + elbow) / 2, -0.42], [0, elbow, -0.18], 0.045, 5);
};

const drawForearm = (mesh: MeshBatcher): void => {
    const { elbow, wrist } = armJoints;
    mesh.box('robotOrange', [-0.2, elbow - 0.12, -0.2], [0.2, elbow + 0.32, 0.2]);
    mesh.cylinder('robotOrange', [0, 0], 0.16, [elbow + 0.3, wrist - 0.05], { topRadius: 0.1, segments: 10 });
    mesh.tube('greasyIron', [-0.17, wrist, 0], [0.17, wrist, 0], 0.11, 8, true);
    mesh.tube('cable', [0, elbow + 0.2, -0.22], [0, wrist, -0.13], 0.035, 5);
};

const drawTool = (mesh: MeshBatcher, tool: RobotTool): void => {
    const { wrist, tip } = armJoints;
    mesh.cylinder('sootyIron', [0, 0], 0.1, [wrist, wrist + 0.22], { segments: 8 });
    switch (tool) {
        case 'torch':
            mesh.cylinder('wornSteel', [0, 0], 0.05, [wrist + 0.2, tip - 0.08], { topRadius: 0.025, segments: 6 });
            mesh.sphere({ material: 'arcBlue', animation: { kind: 'arc' } }, [0, tip, 0], 0.09, 6);
            return;
        case 'claw':
            for (const side of [-1, 1]) {
                mesh.orientedBox('wornSteel', [side * 0.17, wrist + 0.38, 0], [0.08, 0.4, 0.2], [0, 0, side * -0.5]);
                mesh.orientedBox('wornSteel', [side * 0.16, tip - 0.06, 0], [0.07, 0.36, 0.16], [0, 0, side * 0.6]);
            }
            return;
        case 'saw':
            mesh.box('sootyIron', [-0.06, wrist + 0.2, -0.06], [0.06, tip - 0.2, 0.06]);
            mesh.tube('wornSteel', [-0.03, tip - 0.2, 0], [0.03, tip - 0.2, 0], 0.36, 14, true);
            return;
        case 'stump':
            for (const [x, z] of [
                [0.05, 0.03],
                [-0.06, 0.05],
                [0, -0.07],
            ])
                mesh.tube('cable', [x, wrist + 0.2, z], [x * 4, wrist + 0.5, z * 4], 0.02, 4);
    }
};

/**
 * An industrial robot bolted to the floor, its arm snatching from pose to pose at `rate` a second with no work left
 * to do, `scale` times the size of a big one. Its arm sweeps {@link robotReach} metres round its front: the way past
 * it must keep clear of that. Its foot alone is solid.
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
            for (const [link, draw] of links)
                mesh.driven({ kind: 'arm', pivot: [0, 0, 0], link, scale: 1, rate, phase }, draw);
        });
        if (tool === 'torch')
            context.addLight([0, 1.7 * scale, 1.5 * scale], {
                color: 0xa8c8ff,
                candela: 42,
                behavior: { kind: 'arc' },
            });
        context.addCircleCollider([0, 0], foot);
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
