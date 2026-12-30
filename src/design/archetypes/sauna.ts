import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { addPool } from '../../construction/elements/pool';
import { buildFloorPlan, layFloorPlan, openRooms, type PlanStyle } from '../../construction/floorPlan';
import { addFlushLight } from '../../construction/props/grandProps';
import { addSaunaStove, addTieredBenches } from '../../construction/props/saunaProps';
import { addBench, addSpaStool } from '../../construction/props/spaProps';
import { boundsOf } from '../../shared/geometry';
import { expandRect, rectCenter, rectContains } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { oppositeSide, sides } from '../../types/world';

import type { Archetype } from './archetype';
import { addSaunaExtras, fitSauna, stoveSpot } from './bathRecipes';
import {
    axisFrame,
    type CellularRoom,
    cellularPlan,
    claimAgainstRoomWall,
    footprintOf,
    gridCenters,
    nudged,
    preferredAxis,
} from './recipes';
import { saunaPlaceArchetypes } from './saunaPlaces';
import { benchSteps } from './saunaSteps';

/**
 * Keeps a way a body wide through a cabin that one of the edge doors opens into, from there to its door onto the corridor:
 * straight in, and then across.
 */
const keepThrough = (context: ChunkContext, { rect, doorway }: CellularRoom): void => {
    if (!doorway) return;

    const middle = (doorway.span[0] + doorway.span[1]) / 2;
    const inner: Vec2 = doorway.axis === 'x' ? [middle, doorway.at] : [doorway.at, middle];
    for (const side of sides) {
        const span = openSpanOf(context.info.edges[side].shape);
        if (!span) continue;

        const [x, , z] = wallFacePoint(side, (span[0] + span[1]) / 2, 0);
        const entry: Vec2 = [x, z];
        if (!rectContains(rect, entry)) continue;

        const turn: Vec2 = side === 'n' || side === 's' ? [entry[0], inner[1]] : [inner[0], entry[1]];
        context.placement.reserveWay(expandRect(boundsOf([entry, turn]), throughHalf));
        context.placement.reserveWay(expandRect(boundsOf([turn, inner]), throughHalf));
    }
};

/** Half the width of the way kept through a cabin. */
const throughHalf = 0.45;

const saunaCabins: Archetype = {
    zone: 'sauna',
    label: 'Sauna cabins',
    takesStairs: false,
    weight: 3,
    build: (context) => {
        const { random, size } = context;
        const { rooms, frame } = cellularPlan(context, { corridorWidth: 2, roomLength: [3.2, 4.6] });
        for (const room of rooms) {
            keepThrough(context, room);
            const back = oppositeSide[room.doorSide];
            const benchLength =
                (back === 'n' || back === 's' ? room.rect.x1 - room.rect.x0 : room.rect.z1 - room.rect.z0) - 0.3;
            const benches = claimAgainstRoomWall(context, room.rect, back, [benchLength, 1.22], 0.62);
            if (benches) addTieredBenches(context, benches, benchLength);
            const stove = stoveSpot(room.rect, back, random);
            if (context.placement.claim(footprintOf(stove, [1.3, 1.3])))
                addSaunaStove(context, nudged(random, stove, 0.08));
            addSaunaExtras(context, room.rect, random.pick([0, 0, 0, 1, 1, 1, 1, 2]));
            if (random.chance(0.85)) addFlushLight(context, rectCenter(room.rect), 4);
        }
        for (const along of gridCenters(size, 4)) {
            if (random.chance(0.7)) addFlushLight(context, frame.point(along, size / 2), 4);
        }
    },
};

/** Saunas off a cooling room: each a few metres across, entered straight from it. */
const coolingPlan: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [1.6, 2],
    roomWidth: [2.8, 5.5],
    roomDepth: 4.6,
    hall: 0.1,
    door: { width: 0.9, height: 2 },
    locked: 0.1,
    connecting: 0.05,
};

/**
 * A cooling room down part of the chunk, a cold plunge pool in it and benches along its walls, with saunas
 * of every size opening off it: a big tiered one, small cabins for two or three.
 */
const steamHall: Archetype = {
    zone: 'sauna',
    label: 'Saunas round a cooling room',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const width = Math.round(random.range(4.5, 6) * 2) / 2;
        const placing = random.weighted({ middle: 2, start: 1, end: 1 });
        const left =
            placing === 'start'
                ? 0
                : placing === 'end'
                  ? size - width
                  : Math.round(random.range(3, size - width - 3) * 2) / 2;
        const shortened = random.chance(0.5) ? Math.round(random.range(3, 4.5) * 2) / 2 : 0;
        const along: Vec2 = random.chance(0.5) ? [shortened, size] : [0, size - shortened];
        const across: Vec2 = [left, left + width];
        const plan = layFloorPlan(context, coolingPlan, { halls: [frame.rect(along, across)] });
        buildFloorPlan(context, plan, { leaf: 'sauna', casing: 'saunaBench', leafOpen: 0.5 });
        const middle = (across[0] + across[1]) / 2;
        const centre = (along[0] + along[1]) / 2;
        const half = Math.min(1.6, (along[1] - along[0]) / 2 - 2.6);
        const pool = frame.rect([centre - half, centre + half], [middle - 0.9, middle + 0.9]);
        const room = expandRect(pool, 0.9);
        if (half >= 0.9 && context.placement.isFree(room) && context.clearOfStairs(room) && context.isClear(room))
            addPool(context, pool, { depth: 1.3, copingWidth: 0.3, stepsFrom: frame.startSide, shape: 'varied' });
        // At either end of the cold pool, a bench or a stool to sit on while the heat leaves.
        if (half >= 0.9) {
            for (const end of [-1, 1]) {
                const at = centre + end * (half + 1.3);
                const position = frame.point(at, middle);
                if (
                    !random.chance(0.45) ||
                    !context.placement.claim(frame.rect([at - 0.5, at + 0.5], [middle - 0.9, middle + 0.9]))
                )
                    continue;

                const turns = frame.facingAlong(-end as 1 | -1);
                if (random.chance(0.6)) addBench(context, nudged(random, { position, turns }, 0.06), 1.5);
                else addSpaStool(context, nudged(random, { position, turns }, 0.5));
            }
        }
        for (const at of gridCenters(along[1] - along[0], 4)) {
            if (random.chance(0.75)) addFlushLight(context, frame.point(along[0] + at, middle), 5);
        }
        for (const room of openRooms(plan)) fitSauna(context, room);
    },
};

export const saunaArchetypes = {
    benchSteps,
    saunaCabins,
    steamHall,
    ...saunaPlaceArchetypes,
} satisfies Record<string, Archetype>;
