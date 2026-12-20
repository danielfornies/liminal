import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal } from '../../construction/edgeFrame';
import { addPool } from '../../construction/elements/pool';
import {
    buildFloorPlan,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import { addFlushLight } from '../../construction/props/grandProps';
import { addBucket, addSaunaStove, addTieredBenches } from '../../construction/props/saunaProps';
import { addBench, addPoolsideTable, addSpaStool, addTowelStand } from '../../construction/props/spaProps';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';

import type { Archetype } from './archetype';
import { backWallOf, doorSidesOf, roomShape } from './planRecipes';
import {
    axisFrame,
    cellularPlan,
    claimAgainstRoomWall,
    footprintOf,
    gridCenters,
    nudged,
    preferredAxis,
    randomTurns,
    turnsToward,
} from './recipes';
import { saunaPlaceArchetypes } from './saunaPlaces';

/** Against one side wall of `room`, a little nearer its door than its back: where the stove goes. */
const stoveSpot = (room: Rect, back: Side, random: ChunkContext['random']): PropPlacement => {
    const [x, z] = rectCenter(room);
    const [ux, , uz] = wallFaceNormal(back);
    const side = random.pick(sides.filter((candidate) => candidate !== back && candidate !== oppositeSide[back]));
    const [nx, , nz] = wallFaceNormal(side);
    const half = nx ? (room.x1 - room.x0) / 2 : (room.z1 - room.z0) / 2;
    const inset = half - 0.75;
    return { position: [x + ux * 0.6 - nx * inset, z + uz * 0.6 - nz * inset], turns: turnsToward([nx, nz]) };
};

/** What else a sauna room holds beside its benches and stove: a bucket or two, a stool, a towel stand. */
const addSaunaExtras = (context: ChunkContext, room: Rect, buckets: number): void => {
    const { random } = context;
    const [cx, cz] = rectCenter(room);
    for (let bucket = 0; bucket < buckets; bucket++) {
        const at: Vec2 = [cx + random.range(-0.5, 0.5), cz + random.range(-0.5, 0.5)];
        if (context.placement.claim(rectAround(at, 0.25)))
            addBucket(context, { position: at, turns: randomTurns(random), pose: { yaw: random.range(-3, 3) } });
    }
    const roll = random.next();
    const order: Side[] = random.shuffle([...sides]);
    for (const side of order) {
        if (roll > 0.5) break;

        const spot = claimAgainstRoomWall(context, room, side, [0.8, 0.5], 0.3, random.range(-0.5, 0.5));
        if (!spot) continue;

        if (roll < 0.2) addSpaStool(context, nudged(random, spot, 0.5));
        else if (roll < 0.35) addTowelStand(context, spot);
        else addPoolsideTable(context, nudged(random, spot, 0.3));
        break;
    }
};

const saunaCabins: Archetype = {
    zone: 'sauna',
    label: 'Sauna cabins',
    takesStairs: false,
    weight: 3,
    build: (context) => {
        const { random, size } = context;
        const { rooms, frame } = cellularPlan(context, { corridorWidth: 2, roomLength: [3.2, 4.6] });
        for (const room of rooms) {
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
 * A sauna in `room`: tiered benches across the back wall, and down a side wall too in a big one, the stove
 * against the other side near the door, a bucket by it and a dish of light overhead.
 */
const fitSauna = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const backLength = back === 'n' || back === 's' ? room.rect.x1 - room.rect.x0 : room.rect.z1 - room.rect.z0;
    const benchLength = Math.min(4.2, backLength - 0.4);
    const benches = claimAgainstRoomWall(context, room.rect, back, [benchLength, 1.22], 0.62);
    if (benches) addTieredBenches(context, benches, benchLength);
    const stove = stoveSpot(room.rect, back, random);
    if (context.placement.claim(footprintOf(stove, [1.3, 1.3]))) addSaunaStove(context, nudged(random, stove, 0.08));
    if (roomShape(room).short >= 4.2) {
        const doors = doorSidesOf(room);
        for (const side of random.shuffle(sides.filter((side) => side !== back && side !== oppositeSide[back]))) {
            if (doors.includes(side)) continue;
            const sideLength =
                (side === 'n' || side === 's' ? room.rect.x1 - room.rect.x0 : room.rect.z1 - room.rect.z0) - 2.8;
            const offset = (back === 'n' || back === 'w' ? -1 : 1) * 1.2;
            const along =
                sideLength >= 1.6 && claimAgainstRoomWall(context, room.rect, side, [sideLength, 1.22], 0.62, offset);
            if (along) addTieredBenches(context, along, sideLength);
            break;
        }
    }
    const [cx, cz] = roomCentre(room);
    addSaunaExtras(context, room.rect, random.pick([0, 0, 0, 1, 1, 1, 1, 2, 2]));
    if (random.chance(0.85)) addFlushLight(context, [cx, cz], 4);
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
        buildFloorPlan(context, plan, { leaf: 'saunaWood', casing: 'saunaBench', leafOpen: 0.5 });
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

export const saunaArchetypes = { saunaCabins, steamHall, ...saunaPlaceArchetypes } satisfies Record<string, Archetype>;
