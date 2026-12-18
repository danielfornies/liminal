import type { ChunkContext } from '../../construction/ChunkContext';
import { addLockerBank, addShowerStall } from '../../construction/props/serviceProps';
import { addBench } from '../../construction/props/spaProps';
import { oppositeSide } from '../../types/world';
import type { Archetype } from './archetype';
import {
    type AxisFrame,
    alongWall,
    axisFrame,
    type CeilingLightOptions,
    ceilingLightGrid,
    cellularPlan,
    claimAgainstRoomWall,
    preferredAxis,
    solidSides,
} from './recipes';

const tubeLights = (axis: AxisFrame['axis']): CeilingLightOptions => ({
    kind: 'tube',
    spacing: 4,
    axis,
    odds: { flickering: 0.12, dead: 0.1 },
});

/** A pair of locker banks back to back down the room, split by a walkway, with benches either side. */
const lockerIsland = (context: ChunkContext, frame: AxisFrame, across: number): void => {
    const { size } = context;
    for (const [start, end] of [
        [2.6, size / 2 - 0.8],
        [size / 2 + 0.8, size - 2.6],
    ]) {
        const along = (start + end) / 2;
        const length = end - start;
        context.placement.reserve(frame.rect([start, end], [across - 0.5, across + 0.5]));
        addLockerBank(context, { position: frame.point(along, across + 0.5), turns: frame.facingAcross(1) }, length);
        addLockerBank(context, { position: frame.point(along, across - 0.5), turns: frame.facingAcross(-1) }, length);
        for (const sign of [-1, 1]) {
            const benchAcross = across + sign * 1.5;
            const footprint = frame.rect(
                [along - length / 2 + 0.3, along + length / 2 - 0.3],
                [benchAcross - 0.3, benchAcross + 0.3],
            );
            if (context.placement.claim(footprint)) {
                addBench(
                    context,
                    { position: frame.point(along, benchAcross), turns: frame.facingAcross(1) },
                    length - 0.6,
                );
            }
        }
    }
};

const lockerRoom: Archetype = {
    zone: 'service',
    label: 'Locker room',
    weight: 3,
    build: (context) => {
        const frame = axisFrame(preferredAxis(context));
        lockerIsland(context, frame, context.size / 2);
        for (const side of solidSides(context)) {
            alongWall(
                context,
                side,
                1.6,
                [1.6, 0.5],
                (position, turns) => addLockerBank(context, { position, turns }, 1.6),
                0.5,
            );
        }
        ceilingLightGrid(context, tubeLights(frame.axis));
    },
};

const showers: Archetype = {
    zone: 'service',
    label: 'Showers',
    weight: 2,
    build: (context) => {
        const frame = axisFrame(preferredAxis(context));
        const walls = solidSides(context);
        for (const side of walls.length ? walls : frame.acrossSides) {
            alongWall(
                context,
                side,
                1.25,
                [1.2, 1.4],
                (position, turns) => addShowerStall(context, { position, turns }),
                0.1,
            );
        }
        const middle = context.size / 2;
        const drain = frame.rect([1.5, context.size - 1.5], [middle - 0.08, middle + 0.08]);
        context.mesh.level('metalDark', drain, 0.003);
        ceilingLightGrid(context, tubeLights(frame.axis));
    },
};

const serviceCorridor: Archetype = {
    zone: 'service',
    label: 'Service corridor',
    weight: 2,
    build: (context) => {
        const { rooms } = cellularPlan(context, {
            corridorWidth: 2.4,
            roomLength: [3, 5.3],
            lights: { kind: 'tube', odds: { flickering: 0.15, dead: 0.15 } },
        });
        for (const room of rooms) {
            if (!context.random.chance(0.5)) continue;

            const placement = claimAgainstRoomWall(context, room.rect, oppositeSide[room.doorSide], [1.6, 0.5], 0.6);
            if (placement) addLockerBank(context, placement, 1.6);
        }
    },
};

export const serviceArchetypes = { lockerRoom, showers, serviceCorridor } satisfies Record<string, Archetype>;
