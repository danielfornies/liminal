import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { drawInWallFrame } from '../../construction/elements/facadeSite';
import { addGlow } from '../../construction/elements/lighting';
import { addFire } from '../../construction/elements/plumes';
import { addCar } from '../../construction/props/car';
import { addStreetLamp } from '../../construction/props/cityProps';
import { addArmchair } from '../../construction/props/grandProps';
import { addFireplace } from '../../construction/props/homeFurniture';
import { addBasketballHoop } from '../../construction/props/schoolProps';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import { neighborOf } from '../../world/chunkKeys';
import { cityGridOf, lotAt } from '../cityGrid';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame } from './recipes';

/**
 * The lots nobody has built on, behind the night streets: two or three rooms long between the sides of the next houses, the
 * whole of each given over to one thing.
 */

const markingHeight = 0.004;

/** Which way a lot runs, whether this is the first room of it or the last, and draws that come out the same all along it. */
type Lot = { frame: AxisFrame; isFirst: boolean; isLast: boolean; shared: SeededRandom };

const lotOf = ({ info }: ChunkContext): Lot => {
    const { coordinates, worldSeed } = info;
    const first = lotAt(worldSeed, coordinates) ?? coordinates;
    const frame = axisFrame(cityGridOf(worldSeed).axis);
    return {
        frame,
        isFirst: first.x === coordinates.x && first.z === coordinates.z,
        isLast: !lotAt(worldSeed, neighborOf(coordinates, frame.endSide)),
        shared: new SeededRandom(hash(worldSeed, 'lot', first.x, first.z)),
    };
};

/** The side of a lot with a wall to it, or the higher one where both lie open. */
const walledSide = ({ info }: ChunkContext, { acrossSides }: AxisFrame): 0 | 1 =>
    info.edges[acrossSides[0]].shape.kind === 'wall' && info.edges[acrossSides[1]].shape.kind !== 'wall' ? 0 : 1;

/** The one lamp of a room of a lot, against the side with a wall to it. */
const lightLot = (context: ChunkContext, frame: AxisFrame): void => {
    const side = walledSide(context, frame);
    const position = frame.point(context.size / 2, side ? context.size - 0.6 : 0.6);
    if (context.placement.claim(rectAround(position, 0.3), { ignoreOpenEdges: true }))
        addStreetLamp(context, { position, turns: frame.facingAcross(side ? -1 : 1) }, { state: 'lit', height: 7 });
};

/** A car's four hazard lamps, blinking together, in the frame it stands in. */
const blinkHazards = (context: ChunkContext, frame: AxisFrame, [along, across]: Vec2): void => {
    const behavior = { kind: 'blink', periodSeconds: 1.1, duty: 0.5 } as const;
    const [x, z] = frame.point(along, across);
    addGlow(context, 'neonAmber', { behavior, lightPosition: [x, 0.8, z], candela: 16 }, (slot) => {
        for (const end of [-2.27, 2.27])
            for (const side of [-0.72, 0.72]) {
                const [a, b] = frame.point(along + side, across + end);
                context.mesh.sphere(slot, [a, 0.68, b], 0.055, 6);
            }
    });
};

/** A car park open to the rain, every bay of it empty but one, where a car has been left with its hazard lights going. */
const carLot: Archetype = {
    zone: 'street',
    label: 'Car park behind the street',
    weight: 1.2,
    streetPlace: 'lot',
    takesStairs: false,
    build: (context) => {
        const { size, mesh } = context;
        context.finishIn({ floor: 'wetAsphalt' });
        context.standAlone();
        const { frame, isFirst, shared } = lotOf(context);
        const bay = size / 6;
        for (const [wall, aisle] of [
            [0.9, 5.7],
            [size - 0.9, size - 5.7],
        ]) {
            for (let line = 0; line <= 6; line++) {
                const along = Math.min(size, Math.max(0, line * bay));
                const [from, to] = [Math.max(0, along - 0.05), Math.min(size, along + 0.05)];
                mesh.level('roadPaint', frame.rect([from, to], [wall, aisle]), markingHeight);
            }
            mesh.level('roadPaint', frame.rect([0, size], [wall - 0.05, wall + 0.05]), markingHeight);
        }
        lightLot(context, frame);
        if (!isFirst) return;

        const side = walledSide(context, frame);
        const spot: Vec2 = [bay * (shared.pick([1, 4]) + 0.5), side ? size - 3.3 : 3.3];
        const [along, across] = spot;
        context.placement.claim(frame.rect([along - 1.1, along + 1.1], [across - 2.4, across + 2.4]), {
            ignoreOpenEdges: true,
        });
        addCar(context, { position: frame.point(along, across), turns: frame.facingAcross(side ? -1 : 1) }, 'carCream');
        blinkHazards(context, frame, spot);
        context.addSight(frame.point(along, across), 2.6);
    },
};

/** The breast of a chimney standing up the whole of the wall over a hearth that is still alight. */
const raiseHearth = (context: ChunkContext, frame: AxisFrame, side: 0 | 1): void => {
    const { mesh, size } = context;
    const wall = frame.acrossSides[side];
    const facing = side ? -1 : 1;
    const across = side ? size - 0.55 : 0.55;
    drawInWallFrame(mesh, wall, 0, () =>
        mesh.box('brickDark', [size / 2 - 0.95, 1.22, 0], [size / 2 + 0.95, 12.6, 0.34], ['n']),
    );
    const hearth = frame.point(size / 2, across);
    context.placement.claim(rectAround(hearth, 1));
    addFireplace(context, { position: hearth, turns: frame.facingAcross(facing) });
    const [x, , z] = wallFacePoint(wall, size / 2, 0, 0.5);
    const base: Vec3 = [x, 0.12, z];
    addFire(
        context,
        base,
        { mouth: 0.12, opens: 0.2, height: 0.6, lean: [0, 0] },
        { behavior: fireLight, candela: 26 },
    );
    const chair = frame.point(size / 2, across + facing * 2.5);
    context.placement.claim(rectAround(chair, 0.6));
    addArmchair(context, { position: chair, turns: frame.facingAcross(side ? 1 : -1) });
    context.addSight(hearth, 1.6, 'tender');
};

/**
 * The gap where a house has been pulled down. Its rooms are still on the side of the next one, wallpaper over wallpaper, and
 * downstairs there is a chair in front of the fire, which is lit.
 */
const pulledDown: Archetype = {
    zone: 'street',
    label: 'Where a house was',
    weight: 1.2,
    streetPlace: 'lot',
    takesStairs: false,
    build: (context) => {
        context.finishIn({ floor: 'gravel' });
        context.standAlone();
        context.frontStyle = 'gable';
        const { frame, isFirst } = lotOf(context);
        if (!isFirst) return;

        const walled = ([0, 1] as const).filter((side) => context.edgeKind(frame.acrossSides[side]) === 'wall');
        if (walled.length) raiseHearth(context, frame, walled[0]);
    },
};

/** The cage of a ball court: how far it stands from the sides of the lot, how high, how far apart its posts are, its gates. */
const cage = { inset: 2.2, high: 4.2, post: 2, gate: [7, 9], gateHigh: 2.4 } as const;

/** Mesh between posts from one end of the room to the other, high enough that the ball never comes out, with a gate in it. */
const raiseMesh = (context: ChunkContext, frame: AxisFrame, across: number): void => {
    const { mesh, size } = context;
    const at = (along: number, y: number): Vec3 => {
        const [x, z] = frame.point(along, across);
        return [x, y, z];
    };
    const [nx, nz] = frame.point(0, 1);
    const { high, gate, gateHigh } = cage;
    for (const [from, to, foot] of [
        [0, gate[0], 0.06],
        [gate[0], gate[1], gateHigh],
        [gate[1], size, 0.06],
    ]) {
        for (const facing of [1, -1])
            mesh.quad(
                'chainLink',
                [at(from, foot), at(to, foot), at(to, high), at(from, high)],
                [nx * facing, 0, nz * facing],
            );
        mesh.tube('metalDark', at(from, foot), at(to, foot), 0.025, 6);
        if (foot === gateHigh) continue;

        context.addSegmentCollider(frame.point(from, across), frame.point(to, across), 0.05);
        context.placement.reserve(frame.rect([from, to], [across - 0.15, across + 0.15]));
    }
    mesh.tube('metalDark', at(0, high), at(size, high), 0.025, 6);
    for (let along = cage.post / 2; along < size; along += cage.post)
        mesh.tube('metalDark', at(along, 0), at(along, high), 0.035, 6);
};

/**
 * A ball court under two lamps, the length of the lot, in a cage as high as a house and open at both ends. The ball is in
 * the middle of it.
 */
const ballCourt: Archetype = {
    zone: 'street',
    label: 'Caged court',
    weight: 1,
    streetPlace: 'lot',
    takesStairs: false,
    build: (context) => {
        const { size, mesh } = context;
        context.finishIn({ floor: 'wetAsphalt' });
        context.standAlone();
        const { frame, isFirst, isLast } = lotOf(context);
        const { inset } = cage;
        const court: Vec2 = [inset + 0.6, size - inset - 0.6];
        const [from, to] = [isFirst ? 2.4 : 0, isLast ? size - 2.4 : size];
        const paint = (along: Vec2, across: Vec2) => mesh.level('roadPaint', frame.rect(along, across), markingHeight);
        for (const line of court) paint([from, to], [line - 0.03, line + 0.03]);
        for (const across of [inset, size - inset]) raiseMesh(context, frame, across);
        for (const [stands, end, facing] of [
            [isFirst, from, 1],
            [isLast, to, -1],
        ] as const) {
            if (!stands) continue;

            paint([end - 0.03, end + 0.03], court);
            const key = end + facing * 5.8;
            paint([key - 0.03, key + 0.03], [size / 2 - 1.8, size / 2 + 1.8]);
            for (const across of [size / 2 - 1.8, size / 2 + 1.8])
                paint([Math.min(end, key), Math.max(end, key)], [across - 0.03, across + 0.03]);
            const foot = frame.point(end - facing * 0.6, size / 2);
            context.placement.claim(rectAround(foot, 0.2), { ignoreOpenEdges: true });
            mesh.cylinder('metalDark', foot, 0.07, [0, 3.5], { segments: 8 });
            context.addCircleCollider(foot, 0.12);
            addBasketballHoop(context, { position: foot, turns: frame.facingAlong(facing) });
        }
        lightLot(context, frame);
        if (!isFirst) return;

        const [x, z] = frame.point(size - 1.2, size / 2 + 0.7);
        mesh.sphere('terracotta', [x, 0.12, z], 0.12, 12);
        context.addSight([x, z], 1);
    },
};

export const streetLotArchetypes = { carLot, pulledDown, ballCourt } satisfies Record<string, Archetype>;
