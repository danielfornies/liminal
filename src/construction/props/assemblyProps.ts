import { slamBeat } from '../../shared/drives';
import { hashUnit } from '../../shared/random';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { drawHose, drawMotor, drawPolyps, drawStub, drawTumour } from './machineOrgans';
import { dressHood } from './machineProps';

/** How long the thing being made is at a scale of 1, in metres. */
const carcassLength = 1.5;
/** What each weighs when a room is thinned out (`MeshBatcher.weighing`). */
const carcassWeight = 370;

/**
 * What the lines are making, whatever it is: a bowed keel with iron ribs that no longer match, a vessel swollen between
 * them and a motor at one end with its lines cut, lying along x with its middle at `[x, y, z]` and its keel at the bottom.
 * `made` tells one from the next.
 */
const drawCarcass = (mesh: MeshBatcher, [x, y, z]: Vec3, scale: number, made: number): void => {
    const at = (along: number, up: number, across: number): Vec3 => [
        x + along * scale,
        y + up * scale,
        z + across * scale,
    ];
    drawHose(
        mesh,
        [at(-0.75, 0.2, 0.05), at(-0.3, 0.07, -0.04), at(0.3, 0.09, 0.05), at(0.75, 0.24, 0)],
        0.075 * scale,
        'wornSteel',
        5,
    );
    for (let rib = 0; rib < 5; rib++) {
        const along = -0.61 + rib * 0.2;
        const spread = 0.42 - Math.abs(rib - 2) * 0.04;
        for (const side of [-1, 1]) {
            const whim = hashUnit(made, rib, side);
            const [foot, knee] = [at(along, 0.08, 0), at(along - 0.03, 0.36, side * spread)];
            mesh.tube('rustDeep', foot, knee, 0.03 * scale, 5);
            // Some are broken off short, and others have closed over what is inside.
            if (whim < 0.22) continue;

            const tip = at(along + 0.12 * (whim - 0.4), 0.72 + 0.16 * whim, side * spread * (0.75 - 0.6 * whim));
            mesh.taperedTube('rustDeep', knee, tip, [0.03 * scale, 0.014 * scale], 5);
        }
    }
    drawTumour(
        mesh,
        'sootyIron',
        at(-0.16, 0.36, 0),
        [0.2 * scale, 0.36 * scale, 0.21 * scale],
        [1, 0.16 * (made % 3) - 0.1, 0.1],
    );
    drawMotor(mesh, 'machineGreen', 'greasyIron', at(0.36, 0.34, -0.06), at(0.78, 0.4, 0.05), 0.24 * scale);
    drawStub(mesh, 'rustDeep', at(0.5, 0.5, -0.05), at(0.36, 0.82, -0.18), 0.05 * scale);
    drawHose(
        mesh,
        [at(0.4, 0.5, 0.1), at(0.1, 0.78, 0.16), at(-0.2, 0.6, 0.2), at(-0.3, 0.42, 0.18)],
        0.032 * scale,
        'rubber',
        5,
    );
};

/** What has grown on a machine of the line at `at`, crowding along `out`, from a stream of its own named by `part`. */
const growOver = (context: ChunkContext, part: string, at: Vec3, out: Vec3): void =>
    context.withDetail(part, () => {
        const { mesh, random } = context;
        const swell = random.range(0.2, 0.32);
        drawTumour(mesh, 'machineGreen', at, [swell, swell * 1.3, swell], out);
        drawPolyps(mesh, ['rustDeep', 'sootyIron'], at, out, {
            count: 4,
            girth: 0.08,
            spread: swell * 1.5,
            seed: random.integer(0, 999),
        });
    });

/** What has grown out of the crown of the press on either side, `crown` metres up, and the hoses it hangs down. */
const overgrowCrown = (context: ChunkContext, crown: number): void => {
    const { mesh } = context;
    for (const side of [-1, 1]) {
        growOver(context, `crown:${side}`, [side * 0.3, crown + 0.5, side * 1.15], [side * 0.3, 0.5, side]);
        drawHose(
            mesh,
            [
                [side * 0.5, crown + 0.1, side * 1.16],
                [side * 0.66, crown - 1.2, side * 1.24],
                [side * 0.4, crown - 1.7, side * 1.18],
                [side * 0.2, crown - 1.1, side * 1.12],
            ],
            0.05,
            'rubber',
        );
    }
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
            mesh.box('rustDeep', [mouth, belt + 1.05, -0.68], [mouth - end * 0.05, belt + 1.17, 0.68]);
            growOver(context, `hood:${end}`, [mouth - end * 0.35, belt + 1.72, 0.3], [-end, 1, 0.5]);
            mesh.cylinder('sootyIron', [(out + mouth) / 2, 0], 0.32, [belt + 1.7, belt + 4.2], { segments: 12 });
            dressHood(mesh, { back: out, mouth, half: 0.95, top: belt + 1.7, throat: [belt + 1.05, 0.6], flue: 0.32 });
            anchors.push(mesh.toChunk([(out + mouth) / 2, belt + 4, 0]));
        }
        const travel = length - hood;
        const count = Math.round(travel / spacing);
        for (let made = 0; made < count; made++)
            mesh.driven({ kind: 'convey', travel: [travel, 0, 0], rate: rate / count, phase: made / count }, () =>
                mesh.weighing(carcassWeight, () => drawCarcass(mesh, [-half + hood / 2, belt, 0], scale, made)),
            );
        // The press stands astride the belt, and comes down once for each that passes under it.
        const [crown, stroke] = [4.6, 0.9];
        for (const z of [-0.95, 0.95]) {
            mesh.box('machineGreen', [-0.55, 0, z - 0.16], [0.55, crown, z + 0.16], ['bottom']);
            mesh.box('rustDeep', [-0.57, 0.3, z - 0.18], [0.57, 0.5, z + 0.18], ['top', 'bottom']);
        }
        mesh.box('machineGreen', [-0.7, crown, -1.15], [0.7, crown + 0.9, 1.15]);
        mesh.cylinder('sootyIron', [0, 0], 0.4, [crown + 0.9, crown + 1.9], { segments: 12 });
        overgrowCrown(context, crown);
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
            dressHood(mesh, {
                back: out,
                mouth,
                half: 1.05,
                foot: keel - 0.3,
                top: height + 0.7,
                throat: [height, 0.8],
            });
            mesh.box('underfloorFire', [mouth, keel - 0.1, -0.8], [mouth - end * 0.02, height - 0.1, 0.8]);
            // The slats of its burnt curtain, no two hanging alike, so that the fire shows only in slits.
            for (let slat = 0; slat < 9; slat++) {
                const across = -0.72 + slat * 0.18;
                mesh.orientedBox(
                    'greasyIron',
                    [mouth - end * 0.05, keel + 0.95 + 0.3 * hashUnit(slat, end, 2), across],
                    [0.02, 2, 0.15],
                    [0.16 * (hashUnit(slat, end, 1) - 0.5), 0, 0],
                );
            }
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
                mesh.weighing(carcassWeight, () => drawCarcass(mesh, [x, keel, 0], scale, made));
                mesh.box('greasyIron', [x - 0.3, height - 0.16, -0.16], [x + 0.3, height, 0.16]);
                for (const at of [-0.5, 0.5])
                    mesh.tube('greasyIron', [x + at * 0.4, height - 0.1, 0], [x + at, keel + 0.2, 0], 0.025, 4);
            });
        context.addEmitter('hoist', [0, height, 0]);
    });
    return anchors;
};
