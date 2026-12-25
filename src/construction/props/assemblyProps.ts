import { slamBeat } from '../../shared/drives';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

/** How long the thing being made is at a scale of 1, in metres. */
const carcassLength = 1.5;

/**
 * What the lines are making, whatever it is: a keel with iron ribs standing out of it and a lump of works at one end,
 * lying along x with its middle at `[x, y, z]` and its keel at the bottom.
 */
const drawCarcass = (mesh: MeshBatcher, [x, y, z]: Vec3, scale: number): void => {
    const half = (carcassLength / 2) * scale;
    const box = (material: 'greasyIron' | 'rustDeep' | 'wornSteel', a: Vec3, b: Vec3) =>
        mesh.box(
            material,
            [x + a[0] * scale, y + a[1] * scale, z + a[2] * scale],
            [x + b[0] * scale, y + b[1] * scale, z + b[2] * scale],
        );
    mesh.tube('wornSteel', [x - half, y + 0.08 * scale, z], [x + half, y + 0.08 * scale, z], 0.08 * scale, 6, true);
    for (let rib = 0; rib < 5; rib++) {
        const at = x - half + (0.14 + rib * 0.2) * scale;
        const spread = (0.42 - Math.abs(rib - 2) * 0.04) * scale;
        for (const side of [-1, 1]) {
            const [foot, knee, tip]: Vec3[] = [
                [at, y + 0.08 * scale, z],
                [at, y + 0.36 * scale, z + side * spread],
                [at + 0.05 * scale, y + 0.8 * scale, z + side * spread * 0.55],
            ];
            mesh.tube('rustDeep', foot, knee, 0.03 * scale, 5);
            mesh.tube('rustDeep', knee, tip, 0.026 * scale, 5);
        }
    }
    box('greasyIron', [0.34, 0.06, -0.3], [0.74, 0.62, 0.3]);
    box('wornSteel', [0.44, 0.62, -0.12], [0.62, 0.78, 0.12]);
    box('greasyIron', [-0.74, 0.02, -0.16], [-0.5, 0.3, 0.16]);
};

/** How far a tunnel at the end of a line must reach to swallow a carcass of `scale` before it goes back to the start. */
const hoodOf = (scale: number) => carcassLength * scale + 0.15;

/**
 * An assembly line along x in its frame, `length` from end to end: a belt at the height of a hip that carries one iron
 * carcass after another from a tunnel at one end into the tunnel at the other, through a press that comes down on each
 * as it passes, `rate` of them a second. Returns points on its tunnels and its press for cables.
 */
export const addAssemblyLine = (
    context: ChunkContext,
    placement: PropPlacement,
    { length, spacing = 2.1, rate }: { length: number; spacing?: number; rate: number },
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, belt, scale] = [length / 2, 0.82, 1];
        const hood = hoodOf(scale);
        mesh.box('megaBelt', [-half, belt - 0.12, -0.5], [half, belt, 0.5]);
        for (const z of [-0.58, 0.58])
            mesh.box('sootyIron', [-half, belt - 0.26, z - 0.07], [half, belt + 0.06, z + 0.07]);
        for (let x = -half + 0.4; x < half; x += 1.3) {
            for (const z of [-0.52, 0.52]) mesh.box('sootyIron', [x - 0.06, 0, z - 0.06], [x + 0.06, belt, z + 0.06]);
            mesh.box('sootyIron', [x - 0.04, 0.2, -0.5], [x + 0.04, 0.28, 0.5]);
        }
        for (const end of [-1, 1]) {
            const [out, mouth] = [end * half, end * (half - hood)];
            mesh.box('worksPlate', [out, 0, -0.95], [mouth, belt + 1.7, 0.95], ['bottom']);
            mesh.box('greasyIron', [mouth, belt - 0.05, -0.6], [mouth - end * 0.02, belt + 1.05, 0.6]);
            mesh.box('hazardYellow', [mouth, belt + 1.05, -0.68], [mouth - end * 0.05, belt + 1.17, 0.68]);
            mesh.cylinder('sootyIron', [(out + mouth) / 2, 0], 0.32, [belt + 1.7, belt + 4.2], { segments: 12 });
            anchors.push(mesh.toChunk([(out + mouth) / 2, belt + 4, 0]));
        }
        const travel = length - hood;
        const count = Math.round(travel / spacing);
        for (let made = 0; made < count; made++)
            mesh.driven({ kind: 'convey', travel: [travel, 0, 0], rate: rate / count, phase: made / count }, () =>
                drawCarcass(mesh, [-half + hood / 2, belt, 0], scale),
            );
        // The press stands astride the belt, and comes down once for each that passes under it.
        const [crown, stroke] = [4.6, 0.9];
        for (const z of [-0.95, 0.95]) {
            mesh.box('machineGreen', [-0.55, 0, z - 0.16], [0.55, crown, z + 0.16], ['bottom']);
            mesh.box('hazardYellow', [-0.57, 0.3, z - 0.18], [0.57, 0.5, z + 0.18], ['top', 'bottom']);
        }
        mesh.box('machineGreen', [-0.7, crown, -1.15], [0.7, crown + 0.9, 1.15]);
        mesh.cylinder('sootyIron', [0, 0], 0.4, [crown + 0.9, crown + 1.9], { segments: 12 });
        // A carcass is under the press half way along its travel, which is when it must land.
        const beat = { rate, phase: slamBeat.lands - count / 2 };
        mesh.driven({ kind: 'slam', travel: [0, -stroke, 0], ...beat }, () => {
            const foot = belt + 0.95 + stroke;
            mesh.box('greasyIron', [-0.5, foot, -0.62], [0.5, foot + 0.5, 0.62]);
            mesh.cylinder('wornSteel', [0, 0], 0.2, [foot + 0.5, crown + 0.6], { segments: 12 });
        });
        anchors.push(mesh.toChunk([0, crown + 1.8, 0]));
        context.addStriker('press', [0, belt + 1, 0], beat);
        for (const x of [-half * 0.55, half * 0.55]) context.addEmitter('conveyor', [x, belt, 0]);
        context.addBoxCollider({ x0: -half, z0: -1.12, x1: half, z1: 1.12 });
    });
    return anchors;
};

/**
 * A rail overhead along x in its frame, `height` up, that carries carcasses twice the size of those below by a hook in
 * the keel, out of one furnace and into the next, `length` from end to end. Its lowest point is over 3 m up.
 */
export const addOverheadLine = (
    context: ChunkContext,
    placement: PropPlacement,
    { length, height, rate }: { length: number; height: number; rate: number },
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, ceilingHeight } = context;
        const [half, scale] = [length / 2, 1.5];
        const hood = hoodOf(scale);
        const keel = height - 2;
        for (const z of [-0.22, 0.22])
            mesh.box('sootyIron', [-half, height, z - 0.06], [half, height + 0.24, z + 0.06]);
        for (let x = -half + 1.4; x < half; x += 3.3) {
            mesh.box('sootyIron', [x - 0.09, height + 0.24, -0.4], [x + 0.09, height + 0.42, 0.4]);
            mesh.box('sootyIron', [x - 0.05, height + 0.42, -0.05], [x + 0.05, ceilingHeight, 0.05]);
        }
        for (const end of [-1, 1]) {
            const [out, mouth] = [end * half, end * (half - hood)];
            mesh.box('worksPlate', [out, keel - 0.3, -1.05], [mouth, height + 0.7, 1.05]);
            mesh.box('underfloorFire', [mouth, keel - 0.1, -0.8], [mouth - end * 0.02, height - 0.1, 0.8]);
            for (const z of [-0.86, 0.86])
                mesh.box('greasyIron', [mouth, keel - 0.2, z - 0.07], [mouth - end * 0.12, height, z + 0.07]);
            context.addLight([mouth - end * 0.7, keel + 0.6, 0], {
                color: 0xff6a20,
                candela: 14,
                behavior: { kind: 'pulse', periodSeconds: 6, minimum: 0.5 },
            });
            anchors.push(mesh.toChunk([(out + mouth) / 2, height + 0.7, 0]));
        }
        const travel = length - hood;
        const count = Math.max(2, Math.round(travel / 3.6));
        for (let made = 0; made < count; made++)
            mesh.driven({ kind: 'convey', travel: [travel, 0, 0], rate: rate / count, phase: made / count }, () => {
                const x = -half + hood / 2;
                drawCarcass(mesh, [x, keel, 0], scale);
                mesh.box('greasyIron', [x - 0.3, height - 0.16, -0.16], [x + 0.3, height, 0.16]);
                for (const at of [-0.5, 0.5])
                    mesh.tube('greasyIron', [x + at * 0.4, height - 0.1, 0], [x + at, keel + 0.2, 0], 0.025, 4);
            });
        context.addEmitter('hoist', [0, height, 0]);
    });
    return anchors;
};
