import type { ChunkContext } from '../../construction/ChunkContext';
import { otherAxis, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addBulb, addPendant } from '../../construction/elements/lighting';
import { polar } from '../../construction/elements/organic';
import { addPlatform, stairsFootprint } from '../../construction/elements/platforms';
import { addPool, addRoundPool, bathPoolFinishes } from '../../construction/elements/pool';
import { addDome, addRoundRoom, openCeilingOverCircle } from '../../construction/elements/rotunda';
import { addColumn, addSkylight } from '../../construction/elements/structure';
import { addDropCeiling } from '../../construction/elements/vaults';
import { addBucket } from '../../construction/props/saunaProps';
import { addChangingCabin } from '../../construction/props/serviceProps';
import {
    addBench,
    addDivingBoard,
    addDolphinStatue,
    addFootBath,
    addKickboardRack,
    addKurna,
    addLaneRope,
    addLifeguardChair,
    addLounger,
    addMarbleSlab,
    addMosaicMedallion,
    addPlant,
    addPoolsideTable,
    addRockPile,
    addShowerColumn,
    addSlipperRack,
    addSpaStool,
    addStartingBlock,
    addStoneLantern,
    addWallSpout,
} from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { expandRect, rectAround, rectCenter, rectOf, subtractRects } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import { facingAlong } from '../seating';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import {
    addPoolBays,
    addVaultOnArcades,
    addWashRow,
    decorateWalls,
    furnishWalls,
    maybeDaylight,
    placeAnimal,
    poolsideSeat,
} from './bathRecipes';
import { sideStrip } from './cityRecipes';
import {
    type AxisFrame,
    axisFrame,
    claimAgainstRoomWall,
    gridCenters,
    nudged,
    preferredAxis,
    randomTurns,
    solidSides,
    turnsToward,
} from './recipes';

/** Whether `rect` is free floor that nothing already stands on or needs kept open. */
const isFree = (context: ChunkContext, rect: Rect): boolean =>
    context.placement.isFree(rect) && context.clearOfStairs(rect) && context.isClear(rect);

/** A column at `at`, only where it blocks no doorway and nothing stands. */
const columnAt = (context: ChunkContext, at: Vec2, radius = 0.36, material?: 'marbleWhite'): void => {
    if (!isFree(context, rectAround(at, radius + 0.5))) return;
    context.placement.reserve(rectAround(at, radius + 0.1));
    addColumn(context, at, { style: 'round', radius, material });
};

/**
 * A round hammam under a dome pierced with stars of coloured glass that let the day in a dot at a time: a
 * marble slab in the middle, benches and basins round the wall, no lamp anywhere.
 */
const hammam: Archetype = {
    zone: 'spa',
    label: 'Hammam',
    holdsOddities: false,
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const center: Vec2 = [size / 2, size / 2];
        const radius = 7.6;
        const gaps = addRoundRoom(context, {
            radius,
            height: ceilingHeight,
            inner: 'hammamPlaster',
            wainscot: { material: 'zelligeWall', height: 2.4 },
        });
        const dome: Vec2 = [ceilingHeight, random.range(3.2, 4.4)];
        const inner = radius - 0.2;
        const oculus = random.range(0.4, 0.7);
        const collarTop = ceilingHeight + dome[1] + 1.2;
        openCeilingOverCircle(context, radius + 0.2, ceilingHeight);
        addDome(context, center, inner, dome, { oculus, collarTop, rings: 10, material: 'hammamPlaster' });
        context.mesh.disc('sky', center, [0, oculus], collarTop, 'down');
        context.addDaylight(rectAround(center, 1.6), collarTop - 1);
        // The stars: rings of small glowing glass in the dome, fewer and smaller towards the top.
        const top = Math.acos(oculus / inner);
        for (const [ring, count] of [
            [0.3, 20],
            [0.52, 14],
            [0.72, 9],
            [0.88, 5],
        ] as const) {
            const phi = ring * top;
            const offset = random.range(0, Math.PI);
            for (let star = 0; star < count; star++) {
                const theta = offset + (star / count) * Math.PI * 2;
                const r = inner * Math.cos(phi) - 0.04;
                const at: [number, number, number] = [
                    center[0] + Math.cos(theta) * r,
                    dome[0] + dome[1] * Math.sin(phi) - 0.04,
                    center[1] + Math.sin(theta) * r,
                ];
                const inward: [number, number, number] = [
                    -Math.cos(theta) * Math.cos(phi) * dome[1],
                    -Math.sin(phi) * inner,
                    -Math.sin(theta) * Math.cos(phi) * dome[1],
                ];
                const length = Math.hypot(...inward);
                const size3 = 0.07 + (1 - ring) * 0.08;
                context.mesh.ellipsoid(
                    random.pick(['backlitPanes', 'backlitGlassBlock', 'backlitLeaded'] as const),
                    at,
                    [size3, 0.015, size3],
                    [inward[0] / length, inward[1] / length, inward[2] / length],
                    theta,
                    6,
                );
            }
        }
        addMosaicMedallion(context, { position: center, turns: 0 }, 3.4);
        addMarbleSlab(
            context,
            { position: center, turns: 0, decay: random.chance(0.15) ? randomPropDecay(random, 3) : undefined },
            random.range(1.4, 1.9),
        );
        const clear = (angle: number) =>
            !gaps.some((gap) => {
                const middle = (gap.from + gap.to) / 2;
                const offset = Math.atan2(Math.sin(angle - middle), Math.cos(angle - middle));
                return Math.abs(offset) <= (gap.to - gap.from) / 2 + 0.3;
            });
        for (let i = 0; i < 8; i++) {
            const angle = ((i + 0.5) / 8) * Math.PI * 2;
            if (!clear(angle) || !random.chance(0.8)) continue;

            const position = polar(center, angle, inner - 0.3);
            if (!context.placement.claim(rectAround(position, 0.6))) continue;

            const facing = facingAlong([-Math.cos(angle), -Math.sin(angle)]);
            if (random.chance(0.6))
                addKurna(context, {
                    position,
                    ...facing,
                    decay: random.chance(0.1) ? randomPropDecay(random, 3) : undefined,
                });
            else addWallSpout(context, { position: polar(center, angle, inner - 0.05), ...facing });
        }
        for (let i = 0; i < 4; i++) {
            const angle = (i / 4) * Math.PI * 2 + Math.PI / 4 + random.range(-0.1, 0.1);
            const position = polar(center, angle, 4.6);
            if (!clear(angle) || !context.placement.claim(rectAround(position, 1))) continue;

            const facing = facingAlong([-Math.cos(angle), -Math.sin(angle)]);
            if (random.chance(0.65)) addBench(context, nudged(random, { position, ...facing }, 0.05), 1.6);
            else addSpaStool(context, { position, ...facing });
        }
    },
};

/**
 * Cold plunge tubs in a row of bays along a wall, deep and blue under a lowered ceiling, a shower post by each,
 * daylight through reeded glass.
 */
const coldPlunge: Archetype = {
    zone: 'spa',
    label: 'Cold plunge',
    weight: 1.6,
    build: (context) => {
        const { random } = context;
        maybeDaylight(context, 0.8, { glass: 'backlitReeded', layouts: { tall: 3, ribbon: 1, wall: 1 } });
        const walls = solidSides(context);
        const side = random.pick(walls.length ? walls : sides);
        const pools = addPoolBays(context, side, {
            count: 3,
            width: [2.2, 3],
            depth: [2.2, 3],
            soffit: 3.2,
            bay: (rect) => {
                addPool(context, rect, {
                    depth: random.pick([1.4, 1.8, 2.4]),
                    copingWidth: 0.3,
                    stepsFrom: oppositeSide[side],
                    finish: bathPoolFinishes.cold,
                    shape: 'varied',
                });
                poolsideSeat(context, rect, side);
            },
        });
        for (const pool of pools) {
            const spots: Record<Side, Vec2> = {
                n: [pool.x1 + 0.35, pool.z1 + 0.5],
                s: [pool.x1 + 0.35, pool.z0 - 0.5],
                w: [pool.x1 + 0.5, pool.z1 + 0.35],
                e: [pool.x0 - 0.5, pool.z1 + 0.35],
            };
            const spot = spots[side];
            if (context.placement.claim(rectAround(spot, 0.4))) addShowerColumn(context, { position: spot, turns: 0 });
        }
        decorateWalls(context);
        furnishWalls(context);
    },
};

/** A hall down the middle of which two foot-baths run end to end, slippers on racks at the ends, benches to sit and dry. */
const footBathCorridor: Archetype = {
    zone: 'spa',
    label: 'Foot-bath corridor',
    weight: 1.8,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        maybeDaylight(context, 0.7, { layout: 'clerestory', glass: 'backlitGlassBlock' });
        const length = 3.4;
        const turns = frame.axis === 'x' ? 0 : 1;
        for (const across of [middle - 1.9, middle + 1.9]) {
            for (const along of [size / 2 - length / 2 - 0.4, size / 2 + length / 2 + 0.4]) {
                const position = frame.point(along, across);
                if (
                    context.placement.claim(
                        frame.rect([along - length / 2, along + length / 2], [across - 0.4, across + 0.4]),
                    )
                )
                    addFootBath(context, { position, turns }, length);
            }
        }
        for (const along of [2.4, size - 2.4]) {
            const position = frame.point(along, middle - 3.6);
            if (random.chance(0.8) && context.placement.claim(rectAround(position, 0.8, 0.3)))
                addSlipperRack(context, { position, turns: frame.facingAcross(1) });
        }
        for (const side of [-1, 1] as const) {
            for (const along of gridCenters(size, 3.2)) {
                if (!random.chance(0.55)) continue;

                const across = middle + side * 4.6;
                const position = frame.point(along, across);
                if (context.placement.claim(frame.rect([along - 0.9, along + 0.9], [across - 0.3, across + 0.3])))
                    addBench(
                        context,
                        nudged(random, { position, turns: frame.facingAcross(side === 1 ? -1 : 1) }, 0.05),
                        1.6,
                    );
            }
        }
        addMosaicMedallion(context, { position: [middle, middle], turns: 0 }, 1.2);
        for (const along of gridCenters(size, 4)) columnAt(context, frame.point(along, middle - 3), 0.3);
        decorateWalls(context);
    },
};

/**
 * A round bath whose walls step down in four tiers, each one a bench under the water, a mosaic laid in
 * every corner of the floor round it and a ring of columns with the light through the roof.
 */
const mosaicBath: Archetype = {
    zone: 'spa',
    label: 'Mosaic bath',
    weight: 1.8,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const center: Vec2 = [size / 2, size / 2];
        const radius = random.range(3.6, 4.2);
        const finish = random.pick([bathPoolFinishes.hammam, bathPoolFinishes.roman, {}]);
        addRoundPool(context, center, radius, { depth: random.range(1.5, 1.9), steps: 4, finish });
        if (random.chance(0.5))
            addBacklitCeiling(context, rectAround(center, radius + 0.5), ceilingHeight, { glass: 'backlitLaylight' });
        else addSkylight(context, rectAround(center, radius * 0.8), { mullionSpacing: 1.1 });
        for (const [x, z] of [
            [2.2, 2.2],
            [size - 2.2, 2.2],
            [2.2, size - 2.2],
            [size - 2.2, size - 2.2],
        ] as Vec2[])
            if (context.placement.claim(rectAround([x, z], 1.2)))
                addMosaicMedallion(context, { position: [x, z], turns: 0 }, 1.2);
        for (let i = 0; i < 10; i++) {
            const angle = ((i + 0.5) / 10) * Math.PI * 2;
            columnAt(context, polar(center, angle, radius + 1.9), 0.32);
        }
        if (random.chance(0.35)) placeAnimal(context, [2.4, size - 2.4]);
        for (let i = 0; i < 4; i++) {
            const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
            const position = polar(center, angle, radius + 1.4);
            if (!context.isClear(rectAround(position, 0.7)) || !context.placement.claim(rectAround(position, 0.7)))
                continue;

            const facing = facingAlong([-Math.cos(angle), -Math.sin(angle)]);
            if (random.chance(0.6)) addLounger(context, nudged(random, { position, ...facing }, 0.1));
            else addBench(context, { position, ...facing }, 1.6);
        }
        decorateWalls(context);
    },
};

/**
 * A Roman caldarium: a square pool under a barrel vault carried on marble arcades, aisles beyond them, round
 * basins in the walls with water running into them, and tall windows of warm glass.
 */
const caldarium: Archetype = {
    zone: 'spa',
    label: 'Caldarium',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const middle = size / 2;
        maybeDaylight(context, 0.85, { glass: 'backlitPanesWarm', layout: 'tall', walls: 2 });
        // The vault runs the way the room opens most, or across it where a stair stands in the way.
        const preferred = preferredAxis(context);
        const frame =
            [axisFrame(preferred), axisFrame(otherAxis(preferred))].find((candidate) =>
                addVaultOnArcades(context, candidate),
            ) ?? axisFrame(preferred);
        const half = random.range(1.9, 2.3);
        const pool = rectAround([middle, middle], half);
        addPool(context, pool, {
            depth: random.range(1.1, 1.4),
            copingWidth: 0.4,
            stepsFrom: frame.startSide,
            finish: bathPoolFinishes.roman,
            shape: 'varied',
        });
        for (const side of [-1, 1] as const) {
            const along = middle + side * (half + 3.2);
            const position = frame.point(Math.max(2, Math.min(size - 2, along)), middle);
            if (random.chance(0.5) && placeAnimal(context, position, random.pick(['animal', 'animalPair'] as const)))
                continue;
            if (context.placement.claim(rectAround(position, 0.9))) addDolphinStatue(context, { position, turns: 0 });
        }
        decorateWalls(context);
        furnishWalls(context);
    },
};

/** Wet black boulders heaped about the edge of an onsen's pool, and stone lanterns at two of its corners. */
const rockEdge = (context: ChunkContext, pool: Rect): void => {
    const { random } = context;
    const edge = expandRect(pool, 0.9);
    for (let rock = 0; rock < 8; rock++) {
        const at: Vec2 = [random.range(edge.x0, edge.x1), random.range(edge.z0, edge.z1)];
        const onEdge = Math.abs(at[0] - pool.x0) < 1.2 || Math.abs(at[0] - pool.x1) < 1.2;
        if (!onEdge && Math.abs(at[1] - pool.z0) > 1.2 && Math.abs(at[1] - pool.z1) > 1.2) continue;
        if (at[0] > pool.x0 && at[0] < pool.x1 && at[1] > pool.z0 && at[1] < pool.z1) continue;
        if (context.isClear(rectAround(at, 0.9)) && context.placement.claim(rectAround(at, 0.9)))
            addRockPile(context, { position: at, turns: randomTurns(random) }, random.range(0.8, 1.4));
    }
    for (const corner of [
        [pool.x0 - 1.1, pool.z0 - 1.1],
        [pool.x1 + 1.1, pool.z1 + 1.1],
    ] as Vec2[])
        if (
            random.chance(0.8) &&
            context.isClear(rectAround(corner, 0.5)) &&
            context.placement.claim(rectAround(corner, 0.5))
        )
            addStoneLantern(context, { position: corner, turns: 0 });
};

/**
 * The washing place of an onsen, which comes before the water: a row of stations on a wall under a low ceiling,
 * each a stool, a bucket and a tap, a plain wooden floor beneath.
 */
const washRowAlongWall = (context: ChunkContext): void => {
    const walls = solidSides(context);
    if (!walls.length) return;

    const side = context.random.pick(walls);
    if (addWashRow(context, side) === 0) return;

    const strip = sideStrip(context, side, 1.7);
    if (context.clearOfStairs(strip)) addDropCeiling(context, strip, 2.5, 'pineWood');
    context.mesh.level('pineWood', sideStrip(context, side, 1.7, [0, context.size], 0.1), 0.012);
};

/**
 * An onsen as the hills have them: a row of wash stations under a low ceiling, then black wet boulders about a pool of cloudy water, stone lanterns on the
 * edge, paper screens lit from behind and a deck of boards to sit on and let the heat go.
 */
const rockPool: Archetype = {
    zone: 'spa',
    label: 'Onsen',
    weight: 1.6,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        maybeDaylight(context, 1, {
            glass: 'backlitPaper',
            layout: random.pick(['tall', 'ribbon'] as const),
            walls: 2,
            frame: 'teak',
        });
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        washRowAlongWall(context);
        const length = random.range(7.5, 9);
        const width = random.range(4.5, 5.5);
        const shift = random.range(-1, 1);
        const pool = frame.rect(
            [middle - length / 2, middle + length / 2],
            [middle + shift - width / 2, middle + shift + width / 2],
        );
        addPool(context, pool, {
            depth: random.range(0.85, 1.1),
            copingWidth: 0.3,
            stepsFrom: frame.startSide,
            finish: bathPoolFinishes.onsen,
            underwaterLights: false,
            shape: 'varied',
        });
        rockEdge(context, pool);
        const deck = rectOf(1.2, size - 3.4, 6, size - 1.2);
        if (isFree(context, deck)) {
            context.placement.reserve(deck);
            context.mesh.level('pineWood', deck, 0.012);
            addBucket(context, { position: [deck.x0 + 0.6, deck.z0 + 0.6], turns: randomTurns(random) });
            addSpaStool(context, { position: [deck.x1 - 0.7, deck.z1 - 0.7], turns: randomTurns(random) });
        }
        for (let stone = 0; stone < 5; stone++) {
            const at: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
            if (isFree(context, rectAround(at, 0.5))) context.mesh.disc('stonePath', at, [0, 0.28], 0.014);
        }
        if (random.chance(0.6)) addPlant(context, { position: [size - 1.4, 1.4], turns: 0 }, 1.6);
        if (ceilingHeight > 5) context.addDaylight(rectAround([middle, middle], 1.5), ceilingHeight - 0.2);
        furnishWalls(context);
    },
};

/** What a wading path may be laid with, as a floor to walk the soles on. */
const pathSurfaces = ['pebbleFloor', 'stonePath', 'slateFloor', 'hexFloor'] as const;

/**
 * Therapy channels: three narrow wading streams down a hall, one hot, one cold, between paths laid with
 * pebbles, cobbles and slate for the soles; rails to hold and a wall spout at the head of each.
 */
const therapyChannels: Archetype = {
    zone: 'spa',
    label: 'Therapy channels',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        maybeDaylight(context, 0.6, { layout: 'ribbon' });
        const acrosses = [size / 2 - 3.8, size / 2, size / 2 + 3.8];
        const waters = random.shuffle(['coldWater', 'tealWater', 'coldWater'] as const);
        for (const [index, across] of acrosses.entries()) {
            const channel = frame.rect([2.6, size - 2.6], [across - 0.5, across + 0.5]);
            if (!context.clearOfStairs(expandRect(channel, 0.6))) continue;

            addPool(context, channel, {
                depth: 0.4,
                copingWidth: 0.2,
                stepsFrom: index % 2 ? frame.endSide : frame.startSide,
                finish: { water: waters[index] },
                underwaterLights: false,
            });
        }
        for (const across of [size / 2 - 1.9, size / 2 + 1.9]) {
            const strip = frame.rect([2.4, size - 2.4], [across - 0.75, across + 0.75]);
            let at = strip.x0;
            const alongX = frame.axis === 'x';
            const [from, to] = alongX ? [strip.x0, strip.x1] : [strip.z0, strip.z1];
            at = from;
            while (at < to - 0.5) {
                const run = Math.min(to - at, random.range(1.4, 2.6));
                const patch = alongX
                    ? rectOf(at, strip.z0, at + run, strip.z1)
                    : rectOf(strip.x0, at, strip.x1, at + run);
                if (isFree(context, patch)) context.mesh.level(random.pick(pathSurfaces), patch, 0.012);
                at += run;
            }
        }
        for (const across of [size / 2 - 5.6, size / 2 + 5.6]) {
            const position = frame.point(size / 2, across);
            if (context.placement.claim(rectAround(position, 0.8, 0.3)))
                addBench(context, { position, turns: frame.facingAcross(across < size / 2 ? 1 : -1) }, 1.8);
        }
        decorateWalls(context);
    },
};

/**
 * A swimming hall: a long pool of four lanes under a laylight with ropes across it, starting blocks at one
 * end and a diving board at the other, a lifeguard's chair, kickboards on a rack.
 */
const swimHall: Archetype = {
    zone: 'spa',
    label: 'Swim hall',
    weight: 2,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const lanes = 4;
        const [length, width] = [random.range(11, 12.4), lanes * 1.35];
        const pool = frame.rect([middle - length / 2, middle + length / 2], [middle - width / 2, middle + width / 2]);
        if (random.chance(0.7))
            addBacklitCeiling(context, expandRect(pool, 0.6), ceilingHeight, { glass: 'backlitLaylight' });
        else maybeDaylight(context, 1, { layout: 'clerestory', walls: 2 });
        addPool(context, pool, {
            depth: random.range(1.4, 2),
            copingWidth: 0.5,
            laneCount: lanes,
            ladders: [{ side: frame.endSide, along: middle - width / 2 + 0.7 }],
            stepsFrom: frame.startSide,
        });
        for (let rope = 1; rope < lanes; rope++) {
            const across = middle - width / 2 + (rope * width) / lanes;
            addLaneRope(
                context,
                {
                    position: frame.point(middle, across),
                    turns: frame.axis === 'x' ? 0 : 1,
                    elevation: worldConfig.waterLevel,
                },
                length - 1.4,
            );
        }
        for (let lane = 0; lane < lanes; lane++) {
            const across = middle - width / 2 + ((lane + 0.5) * width) / lanes;
            const position = frame.point(middle - length / 2 - 1.1, across);
            if (random.chance(0.8) && context.placement.claim(rectAround(position, 0.45)))
                addStartingBlock(context, { position, turns: frame.facingAlong(1) });
        }
        const board = frame.point(middle + length / 2 + 1.2, middle);
        if (random.chance(0.6) && context.placement.claim(rectAround(board, 0.5, 0.5)))
            addDivingBoard(context, { position: board, turns: frame.facingAlong(-1) }, 1.4);
        const chair = frame.point(middle, middle + width / 2 + 1.4);
        if (context.placement.claim(rectAround(chair, 0.8)))
            addLifeguardChair(context, { position: chair, turns: frame.facingAcross(-1) });
        const rack = frame.point(size - 2.6, 0.4);
        if (context.placement.claim(rectAround(rack, 0.8, 0.4)))
            addKickboardRack(context, { position: rack, turns: frame.facingAcross(1) });
        municipalSides(context, frame);
        decorateWalls(context);
        furnishWalls(context);
    },
};

/**
 * The sides of a municipal pool hall: on one long wall a spectator deck of boards raised on a platform, up a few
 * steps from the end, with parents' benches along its rail, and on the other a low strip of changing cabins and a
 * bench under a lowered ceiling. Each is left out where a doorway or stair takes its floor.
 */
const municipalSides = (context: ChunkContext, frame: AxisFrame): void => {
    const { size, random } = context;
    const [deckSide, changingSide] = random.shuffle([...frame.acrossSides]);
    const deck = sideStrip(context, deckSide, 2.2, [3.4, size - 3.4], 0.3);
    const height = 0.8;
    const steps = { side: frame.startSide, width: 1.4 } as const;
    const approach = stairsFootprint(deck, height, steps, 1);
    if (
        context.placement.isFree(expandRect(deck, 0.5)) &&
        context.isClear(expandRect(deck, 0.5)) &&
        context.placement.isFree(approach) &&
        context.clearOfStairs(expandRect(deck, 1.5))
    ) {
        addPlatform(context, deck, { height, material: 'pineWood', sideMaterial: 'plasterWall', stairs: [steps] });
        context.placement.reserve(approach);
        const bench: Vec2 = rectCenter(deck);
        addBench(
            context,
            {
                position: bench,
                turns: deckSide === frame.acrossSides[0] ? frame.facingAcross(1) : frame.facingAcross(-1),
                elevation: height,
            },
            3,
        );
    }
    const strip = sideStrip(context, changingSide, 1.9, [2, size - 2], 0.1);
    if (!context.placement.isFree(strip) || !context.isClear(strip) || !context.clearOfStairs(strip)) return;

    addDropCeiling(context, strip, 2.7);
    const wall = rectOf(0, 0, size, size);
    for (const offset of [-4.8, -3.6, -2.4, 2.4, 3.6, 4.8]) {
        if (!random.chance(0.8)) continue;

        const cabin = claimAgainstRoomWall(context, wall, changingSide, [1.1, 1.3], 0, offset);
        if (cabin) addChangingCabin(context, cabin);
    }
};

/** Lion's heads along every solid wall, each where the floor before it and its stretch of wall are free. */
const spoutsAlongWalls = (context: ChunkContext): void => {
    const { size, random } = context;
    for (const side of solidSides(context)) {
        const [nx, , nz] = wallFaceNormal(side);
        for (const along of gridCenters(size, 3.2)) {
            if (!random.chance(0.8)) continue;

            const [x, , z] = wallFacePoint(side, along, 0);
            const height = random.range(1.2, 1.5);
            if (
                context.placement.claim(rectAround([x + nx * 0.4, z + nz * 0.4], 0.5)) &&
                context.mountOnWall(side, [along - 0.35, along + 0.35], [height - 0.3, height + 0.35])
            )
                addWallSpout(context, { position: [x, z], turns: turnsToward([nx, nz]) }, height);
        }
    }
};

/**
 * A court of lion heads: a long shallow trough down the middle, spouts along both walls each pouring into a
 * basin of its own, the whole court loud with water and lit through a laylight.
 */
const lionCourt: Archetype = {
    zone: 'spa',
    label: 'Fountain court',
    weight: 1.4,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const trough = frame.rect([2.8, size - 2.8], [middle - 1, middle + 1]);
        addBacklitCeiling(context, expandRect(trough, 1.2), ceilingHeight, {
            glass: random.pick(['backlitLaylight', 'backlitMilk'] as const),
        });
        addPool(context, trough, {
            depth: 0.5,
            copingWidth: 0.35,
            stepsFrom: frame.startSide,
            finish: bathPoolFinishes.hammam,
        });
        spoutsAlongWalls(context);
        for (const along of [size / 2 - 3.4, size / 2 + 3.4])
            columnAt(context, frame.point(along, middle - 2.4), 0.3, 'marbleWhite');
        if (random.chance(0.7)) addPendant(context, frame.point(middle, middle + 3.2), ceilingHeight - 2.4);
        if (random.chance(0.5)) addPoolsideTable(context, { position: frame.point(middle, middle + 3.4), turns: 0 });
        placeAnimal(
            context,
            frame.point(size - 2.2, middle + random.pick([-3.2, 3.2])),
            random.chance(0.4) ? 'animalPair' : 'animal',
        );
        furnishWalls(context);
    },
};

/**
 * A cloister bath: a pool in a court open to a skylight, ringed by a colonnade, and round that a walk under
 * a low ceiling, lit by bulbs, that every doorway opens onto. Low parapets close the colonnade but for a
 * gap in the middle of each side.
 */
const cloisterBath: Archetype = {
    zone: 'spa',
    label: 'Cloister bath',
    weight: 1.4,
    // The walk's low ceiling would cut through a stair tower.
    takesStairs: false,
    build: (context) => {
        const { size, random, ceilingHeight, mesh } = context;
        const walk = random.range(2.3, 2.8);
        const court = rectOf(walk, walk, size - walk, size - walk);
        const soffit = Math.min(ceilingHeight - 1.4, random.range(3.3, 3.8));
        const { ceiling, wallLower } = context.info.zone.materials;
        for (const strip of subtractRects(rectOf(0, 0, size, size), [court]))
            mesh.box(ceiling, [strip.x0, soffit, strip.z0], [strip.x1, soffit + 0.35, strip.z1]);
        const bays = random.pick([3, 4]);
        const span = (court.x1 - court.x0) / bays;
        const posts = Array.from({ length: bays + 1 }, (_, index) => court.x0 + index * span);
        for (const x of posts) for (const z of [court.z0, court.z1]) columnAt(context, [x, z], 0.3, 'marbleWhite');
        for (const z of posts.slice(1, -1))
            for (const x of [court.x0, court.x1]) columnAt(context, [x, z], 0.3, 'marbleWhite');
        const gap = Math.floor(bays / 2);
        for (const side of sides) {
            const vertical = side === 'w' || side === 'e';
            const line = { n: court.z0, s: court.z1, w: court.x0, e: court.x1 }[side];
            posts.slice(0, -1).forEach((start, bay) => {
                if (bay === gap) return;

                const [from, to] = [start + 0.35, start + span - 0.35];
                const rect = vertical
                    ? rectOf(line - 0.12, from, line + 0.12, to)
                    : rectOf(from, line - 0.12, to, line + 0.12);
                if (!isFree(context, rect)) return;

                context.placement.reserve(rect);
                mesh.box(wallLower, [rect.x0, 0, rect.z0], [rect.x1, 0.75, rect.z1]);
                mesh.box('marbleWhite', [rect.x0 - 0.04, 0.75, rect.z0 - 0.04], [rect.x1 + 0.04, 0.82, rect.z1 + 0.04]);
                context.addBoxCollider(rect, { top: 0.82 });
            });
        }
        const pool = expandRect(court, -random.range(1.2, 1.5));
        addPool(context, pool, {
            depth: random.range(1.3, 1.9),
            copingWidth: 0.35,
            stepsFrom: random.pick(sides),
            finish: random.pick([{}, bathPoolFinishes.roman, bathPoolFinishes.hammam]),
            shape: 'varied',
        });
        addSkylight(context, expandRect(court, -0.6), { mullionSpacing: 1.4 });
        const middle = walk / 2;
        for (const along of gridCenters(size - walk, 6).map((value) => value + walk / 2))
            for (const [x, z] of [
                [along, middle],
                [along, size - middle],
                [middle, along],
                [size - middle, along],
            ] satisfies Vec2[])
                addBulb(context, [x, soffit - 0.25, z], { cableTop: soffit });
        decorateWalls(context);
        furnishWalls(context);
    },
};

export const spaPlaceArchetypes = {
    hammam,
    coldPlunge,
    footBathCorridor,
    mosaicBath,
    caldarium,
    rockPool,
    therapyChannels,
    swimHall,
    lionCourt,
    cloisterBath,
} satisfies Record<string, Archetype>;
