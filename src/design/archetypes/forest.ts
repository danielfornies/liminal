import type { ChunkContext } from '../../construction/ChunkContext';
import { addShadowedSunShaft } from '../../construction/elements/lightVolumes';
import { addLump } from '../../construction/elements/nature';
import { addRockPool, ragged } from '../../construction/elements/rock';
import {
    addBoulder,
    addFallenLog,
    addFern,
    addHangingLantern,
    addHighSeat,
    addStump,
    addToadstools,
    addWaymarker,
} from '../../construction/props/forestProps';
import { addDiningTable } from '../../construction/props/homeProps';
import { addLoneDoorframe, addParkBench, addPicnicTable } from '../../construction/props/outdoorProps';
import { addCairn, addStandingRing } from '../../construction/props/sculptureProps';
import { addBench } from '../../construction/props/spaProps';
import {
    addBoardwalk,
    addCharcoalMound,
    addFallenGiant,
    addForestTent,
    addMushroomRing,
    addRangerHut,
    addReeds,
    addSteppingStones,
    addWoodpile,
} from '../../construction/props/woodlandProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { boundsOf } from '../../shared/geometry';
import { hash, SeededRandom } from '../../shared/random';
import { expandRect, rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { beastAmong } from './cave';
import { rankOf } from './grandKit';
import { leaveLoneLight } from './loneLights';
import { layRound } from './openCabins';
import { freeSpot, plantAt, scatterTrees } from './openLand';
import { askew, axisFrame, forwardOf, layTrails, preferredAxis, randomTurns, type Trail, turnsToward } from './recipes';

type FloorGrowth = { ferns: number; deadwood: number };

/** A free place anywhere on the floor of the wood. */
const anySpot = ({ random, size }: ChunkContext): Vec2 => [random.range(1, size - 1), random.range(1, size - 1)];

/**
 * What the floor of a wood is grown over with, one thing to a stretch of it. Each takes how thickly a room grows and
 * lays nothing on a trail.
 */
const woodFloors = {
    ferns: (context: ChunkContext, { ferns }: FloorGrowth) => {
        const { random, placement } = context;
        for (let fern = Math.round(ferns * 1.3); fern > 0; fern--) {
            const position = anySpot(context);
            if (placement.isFree(rectAround(position, 0.3)))
                addFern(context, { position, turns: 0, pose: askew(random, Math.PI, 0.1) }, random.range(0.35, 1));
        }
    },
    /** Trunks a storm laid, every one of them pointing the way it blew. */
    windthrow: (context: ChunkContext, { deadwood }: FloorGrowth) => {
        const { random, placement } = context;
        const blown = wingRandom(context.info, 'windthrow').range(0, Math.PI);
        for (let log = deadwood * 2 + 1; log > 0; log--) {
            const [position, length] = [anySpot(context), random.range(2.4, 5)];
            const yaw = blown + random.range(-0.08, 0.08);
            const [reach, thick] = [length / 2 + 0.3, 0.45];
            const [along, aside] = [Math.abs(Math.cos(yaw)), Math.abs(Math.sin(yaw))];
            if (placement.claim(rectAround(position, reach * along + thick * aside, reach * aside + thick * along)))
                addFallenLog(context, { position, turns: 0, pose: { yaw } }, length, random.range(0.18, 0.4));
        }
    },
    stones: (context: ChunkContext, { deadwood }: FloorGrowth) => {
        const { random, placement } = context;
        for (let boulder = deadwood + 3; boulder > 0; boulder--) {
            const [position, radius] = [anySpot(context), random.range(0.35, 1.1)];
            if (placement.claim(rectAround(position, radius + 0.1))) addBoulder(context, position, radius);
        }
    },
    toadstools: (context: ChunkContext) => {
        const { random, placement } = context;
        for (let clump = random.integer(8, 14); clump > 0; clump--) {
            const position = anySpot(context);
            if (placement.isFree(rectAround(position, 0.3)))
                addToadstools(context, { position, turns: 0, pose: askew(random, Math.PI) });
        }
    },
    bare: () => {},
} as const satisfies Record<string, (context: ChunkContext, growth: FloorGrowth) => void>;

/** Grows over the floor of a wood with the one thing its stretch has: ferns, trunks a storm laid, stones, toadstools or nothing. */
export const undergrowth = (context: ChunkContext, growth: FloorGrowth): void => {
    const floor = wingRandom(context.info, 'woodFloor').weighted({
        ferns: 3,
        windthrow: 1.5,
        stones: 1,
        toadstools: 0.8,
        bare: 2,
    });
    woodFloors[floor](context, growth);
};

/** A post beside the trail, `side` metres off its line, a short way in from where it enters. */
export const besideTrail = (trail: Trail, index: number, offset: number): Vec2 | undefined => {
    const [a, b] = [trail.points[index], trail.points[Math.min(index + 1, trail.points.length - 1)]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1e-6) return undefined;

    return [a[0] - ((b[1] - a[1]) / length) * offset, a[1] + ((b[0] - a[0]) / length) * offset];
};

/** Waymarkers along a trail, in the one colour a whole stretch of the wood is marked with. */
export const markTrails = (context: ChunkContext, trails: Trail[]): void => {
    const { random, placement } = context;
    const band = wingRandom(context.info, 'waymarks').pick([
        'fairRed',
        'plasticWhite',
        'fairYellow',
        'fairBlue',
    ] as const);
    for (const trail of trails) {
        if (!random.chance(0.55)) continue;

        const index = Math.min(trail.points.length - 2, random.integer(8, 14));
        const position = besideTrail(trail, index, random.chance(0.5) ? 1.15 : -1.15);
        if (position && placement.claim(rectAround(position, 0.15), { borderMargin: 0.4 }))
            addWaymarker(context, { position, turns: randomTurns(random) }, band);
    }
};

/**
 * A crook-topped post with a storm lantern hanging off it, beside the trail. Most stretches of the wood have none; where
 * one does, each place along it has its own, so they lead on through the dark, all of them lit or all of them out.
 */
export const lanternPost = (context: ChunkContext, trails: Trail[]): void => {
    const { random, placement, mesh } = context;
    const wing = wingRandom(context.info, 'lanterns');
    if (!wing.chance(0.35)) return;

    const lit = wing.chance(0.65);
    const trail = trails.length ? random.pick(trails) : undefined;
    if (!trail || trail.points.length < 12) return;

    const index = random.integer(6, trail.points.length - 4);
    const position = besideTrail(trail, index, random.chance(0.5) ? 1.2 : -1.2);
    if (!position || !placement.claim(rectAround(position, 0.2), { borderMargin: 0.6, ignoreWays: true })) return;

    const ground = context.groundHeight(position);
    const toward = trail.points[index];
    const heading = Math.atan2(toward[1] - position[1], toward[0] - position[0]);
    const [x, z] = position;
    const top = ground + 2.1;
    const hook: [number, number, number] = [x + Math.cos(heading) * 0.45, top - 0.05, z + Math.sin(heading) * 0.45];
    mesh.box('deadwood', [x - 0.05, ground - 0.3, z - 0.05], [x + 0.05, top + 0.08, z + 0.05]);
    mesh.tube('deadwood', [x, top, z], [hook[0], top, hook[2]], 0.03, 5);
    context.addCircleCollider(position, 0.08);
    addHangingLantern(context, hook, lit);
};

/**
 * With these odds, a gap in the crowns `radius` metres round `center` that the sun stands through in a handful of
 * beams whenever the cloud parts (`rendering/weather/sunBreaks.ts`). It draws from a stream of its own.
 */
export const sunThrough = (context: ChunkContext, center: Vec2, radius: number, odds: number): void => {
    const { coordinates, record, worldSeed } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'sunThrough'));
    if (!random.chance(odds)) return;

    const ground = context.groundHeight(center);
    const start = random.range(0, Math.PI * 2);
    const beams = random.integer(4, 6);
    for (let beam = 0; beam < beams; beam++) {
        const angle = start + ((beam + random.range(-0.2, 0.2)) / beams) * Math.PI * 2;
        const reach = radius * random.range(0.15, 1);
        addShadowedSunShaft(
            context,
            [center[0] + Math.cos(angle) * reach, ground, center[1] + Math.sin(angle) * reach],
            { top: ground + random.range(10, 13), bottom: ground - 0.3 },
            random.weighted({ thread: 3, shaft: 2, flood: 1 }) === 'thread'
                ? random.range(0.16, 0.3)
                : random.range(0.35, 0.85),
            'woodSunShaft',
        );
    }
};

/** Somewhere to stop beside a trail: a park bench facing it, or a picnic table, with a lantern post by it now and then. */
const restStop = (context: ChunkContext, trails: Trail[]): void => {
    const { random, placement } = context;
    const trail = trails.length ? random.pick(trails) : undefined;
    if (!trail || trail.points.length < 14) return;

    const index = random.integer(7, trail.points.length - 5);
    const side = random.chance(0.5) ? 1 : -1;
    const offset = random.chance(0.5) ? 1.7 : 2.3;
    const position = besideTrail(trail, index, side * offset);
    const toward = trail.points[index];
    if (!position) return;

    const turns = turnsToward([toward[0] - position[0], toward[1] - position[1]]);
    if (random.chance(0.35)) {
        if (!placement.claim(rectAround(position, 1.5), { borderMargin: 0.4 })) return;

        context.flatten(rectAround(position, 1.1));
        addPicnicTable(context, { position, turns, pose: askew(random, 0.1) });
        return;
    }
    if (!placement.claim(rectAround(position, 1.1), { borderMargin: 0.4 })) return;

    context.flatten(rectAround(position, 0.8));
    addParkBench(context, { position, turns, pose: askew(random, 0.1) }, random.range(1.4, 2));
};

/**
 * A path through a dark wood: trunks close on either side, crowns meeting overhead so the day comes
 * through only in scraps, ferns and fallen trees between them, and now and then a marked post or a
 * lantern left burning on a crook beside the way.
 */
const forestPath: Archetype = {
    zone: 'forest',
    label: 'Forest path',
    weight: 3,
    build: (context) => {
        const { random, size } = context;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, 0.85);
        context.placement.reserve(rectAround(hub, 1.2));
        scatterTrees(context, {
            attempts: 150,
            kinds: { broadleaf: 3, conifer: 1.6, dead: 0.6, birch: 1.2 },
            height: [7, 12],
            spacing: 0.5,
        });
        undergrowth(context, { ferns: random.integer(10, 28), deadwood: random.integer(1, 3) });
        markTrails(context, trails);
        lanternPost(context, trails);
        if (random.chance(0.15)) restStop(context, trails);
    },
};

/**
 * What someone left in the middle of a clearing `radius` metres across. Whatever it is leaves a clear ring
 * at least 1.2 m wide inside the clearing's edge, so the trails meeting there stay joined.
 */
const centrepieces = {
    stones: (context: ChunkContext, center: Vec2, radius: number) => {
        const { random } = context;
        const count = random.integer(5, 10);
        const ring = radius - 1.5;
        const start = random.range(0, Math.PI * 2);
        for (let stone = 0; stone < count; stone++) {
            if (random.chance(0.12)) continue;

            const angle = start + (stone / count) * Math.PI * 2 + random.range(-0.12, 0.12);
            const reach = ring + random.range(-0.2, 0.2);
            const position: Vec2 = [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach];
            const [width, height] = [random.range(0.22, 0.46), random.range(0.5, 2.3)];
            const depth = random.range(0.14, 0.26);
            context.withFrame(
                {
                    position,
                    turns: 0,
                    pose: {
                        yaw: -angle + random.range(-0.2, 0.2),
                        roll: random.range(-0.14, 0.14),
                        pitch: random.range(-0.08, 0.08),
                    },
                },
                () =>
                    addLump(context, 'mossStone', [0, height / 2 - 0.15, 0], {
                        radii: [width, height / 2 + 0.15, depth],
                        roughness: 0.14,
                        facets: random.integer(3, 5),
                        cut: 0.16,
                        // Weathered thinner at the top than where it stands.
                        sag: 0.25,
                        spin: random.range(-0.2, 0.2),
                    }),
            );
            context.addCircleCollider(position, width * 0.8);
        }
    },
    cairn: (context: ChunkContext, center: Vec2) => {
        addCairn(
            context,
            { position: center, turns: 0, pose: askew(context.random, Math.PI) },
            context.random.range(1, 2.1),
            'mossStone',
        );
        context.addCircleCollider(center, 0.5);
    },
    ring: (context: ChunkContext, center: Vec2) =>
        addStandingRing(
            context,
            { position: center, turns: randomTurns(context.random), pose: askew(context.random, 0.3) },
            context.random.range(2.2, 2.8),
            'metalRust',
        ),
    doorframe: (context: ChunkContext, center: Vec2) =>
        addLoneDoorframe(context, {
            position: center,
            turns: randomTurns(context.random),
            pose: askew(context.random, 0.5, 0.05),
        }),
    supper: (context: ChunkContext, center: Vec2) =>
        addDiningTable(
            context,
            { position: center, turns: randomTurns(context.random), pose: askew(context.random, 0.15) },
            { seats: 6, chairs: true },
        ),
    picnic: (context: ChunkContext, center: Vec2) =>
        addPicnicTable(context, {
            position: center,
            turns: randomTurns(context.random),
            pose: askew(context.random, 0.2),
        }),
    stumps: (context: ChunkContext, center: Vec2) => {
        // Stumps in a ring round a place where a fire was, each sat on and left.
        const { random } = context;
        const count = random.integer(4, 7);
        const start = random.range(0, Math.PI * 2);
        const ring = random.range(1.1, 1.5);
        for (let stump = 0; stump < count; stump++) {
            const angle = start + (stump / count) * Math.PI * 2 + random.range(-0.2, 0.2);
            const position: Vec2 = [center[0] + Math.cos(angle) * ring, center[1] + Math.sin(angle) * ring];
            addStump(context, { position, turns: 0, pose: askew(random, Math.PI, 0.04) }, random.range(0.2, 0.3));
        }
        context.mesh.cylinder('darkPaint', center, 0.5, [0, 0.015], { segments: 10 });
        for (let ember = random.integer(2, 4); ember > 0; ember--)
            context.mesh.tube(
                'deadwood',
                [center[0] + random.range(-0.3, 0.3), 0.03, center[1] + random.range(-0.3, 0.3)],
                [center[0] + random.range(-0.3, 0.3), 0.08, center[1] + random.range(-0.3, 0.3)],
                0.025,
                4,
            );
    },
    bench: (context: ChunkContext, center: Vec2) => {
        const { random, mesh } = context;
        // Along the lantern's post, so the post stands at its end, not in front of it.
        const length = random.range(1.5, 2);
        const at = { position: center, turns: random.pick([0, 2] as const) };
        if (random.chance(0.5)) addParkBench(context, at, length);
        else addBench(context, at, 1.8);
        const [x, z] = center;
        const ground = context.groundHeight(center);
        mesh.box('deadwood', [x + 1.25, ground - 0.3, z - 0.05], [x + 1.35, ground + 2.1, z + 0.05]);
        mesh.tube('deadwood', [x + 1.3, ground + 2.05, z], [x + 0.85, ground + 2.05, z], 0.03, 5);
        context.addCircleCollider([x + 1.3, z], 0.08);
        addHangingLantern(context, [x + 0.88, ground + 2, z], random.chance(0.7));
    },
    loneLight: leaveLoneLight,
} as const;

/**
 * A round clearing the trees stand back from, the sky showing grey above it, and in the middle whatever
 * someone left there: a ring of stones, a cairn, a doorframe, a table laid for supper.
 */
const clearing: Archetype = {
    zone: 'forest',
    label: 'Clearing',
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        const center: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        const radius = random.range(3.6, 4.6);
        context.flatten(rectAround(center, radius - 0.6));
        const trails = layTrails(context, center, 0.8);
        context.placement.reserve(rectAround(center, radius));
        centrepieces[
            random.weighted({
                stones: 2,
                cairn: 1,
                ring: 1,
                doorframe: 1,
                supper: 1,
                bench: 1.5,
                picnic: 1,
                stumps: 1.2,
                loneLight: 3,
            })
        ](context, center, radius);
        sunThrough(context, center, radius - 0.8, 0.5);
        scatterTrees(context, {
            attempts: 140,
            kinds: { broadleaf: 3, conifer: 1, dead: 1, birch: 1.4 },
            height: [8, 13],
            spacing: 0.45,
        });
        undergrowth(context, { ferns: random.integer(6, 20), deadwood: random.integer(1, 2) });
        markTrails(context, trails);
    },
};

/**
 * A spruce plantation: trunks in straight rows as far as the fog lets you see, the ground bare and brown
 * under them, a ride cut straight through and, beside it, a hunter's high seat looking down the ride.
 */
const pinewood: Archetype = {
    zone: 'forest',
    label: 'Spruce plantation',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const hub: Vec2 = [size / 2, size / 2];
        layTrails(context, hub, 0.8);
        const rideAcross = random.range(5, 11);
        const ride = random.chance(0.6) ? frame.rect([0, size], [rideAcross - 1.4, rideAcross + 1.4]) : undefined;
        if (ride) {
            context.placement.reserve(ride);
            const seatAlong = random.range(4, 12);
            const seatAcross = rideAcross + (rideAcross < size / 2 ? 3 : -3);
            const seat = frame.point(seatAlong, seatAcross);
            if (random.chance(0.6) && context.placement.claim(expandRect(rectAround(seat, 1.4), 0.2))) {
                const toward: Vec2 = frame.point(seatAlong, rideAcross);
                addHighSeat(context, {
                    position: seat,
                    turns: turnsToward([toward[0] - seat[0], toward[1] - seat[1]]),
                    pose: askew(random, 0.12, 0.02),
                });
            }
        }
        // Planted on one grid the whole wood over, so the rows run on from chunk to chunk without a step in them.
        const rows = 7;
        const spacing = size / rows;
        for (let row = 0; row < rows; row++)
            for (let tree = 0; tree < rows; tree++)
                plantAt(
                    context,
                    frame.point((tree + 0.5) * spacing, (row + 0.5) * spacing),
                    'conifer',
                    random.range(12, 15),
                    0.25,
                    { brashed: 5.5 },
                );
    },
};

/** Birches and nothing else, so close and so many that the wood is all white bars, on ground with nothing on it. */
const birchGrove: Archetype = {
    zone: 'forest',
    label: 'Birch grove',
    weight: 2.2,
    build: (context) => {
        const { random, size } = context;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, 0.85);
        context.placement.reserve(rectAround(hub, 1.2));
        scatterTrees(context, {
            attempts: 170,
            kinds: { birch: 1 },
            height: [10, 14],
            spacing: 0.35,
        });
        markTrails(context, trails);
        beastAmong(context, 0.08);
    },
};

/** A wood gone to autumn: broad trees standing well apart, every crown of them rust or yellow, over bare ground. */
const autumnWood: Archetype = {
    zone: 'forest',
    label: 'Autumn wood',
    weight: 1.8,
    build: (context) => {
        const { random, size } = context;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, 0.85);
        context.placement.reserve(rectAround(hub, 1.2));
        scatterTrees(context, {
            attempts: 110,
            kinds: { autumn: 4, aspen: 1 },
            height: [8, 13],
            spacing: 0.9,
        });
        markTrails(context, trails);
        lanternPost(context, trails);
        beastAmong(context, 0.08);
    },
};

/** Boulders the size of cars, green with moss, stranded in the trees where the ice put them. */
const boulderField: Archetype = {
    zone: 'forest',
    label: 'Boulder field',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, 0.95);
        context.placement.reserve(rectAround(hub, 1.4));
        // The biggest first, while there is still room for them.
        for (const radius of [2.4, 2.1, 1.8, 1.5, 1.2, 1.2, 0.9, 0.9, 0.9]) {
            const position = freeSpot(context, radius + 0.3, radius + 0.5);
            if (position) addBoulder(context, position, radius * random.range(0.9, 1.1));
        }
        scatterTrees(context, {
            attempts: 50,
            kinds: { conifer: 1 },
            height: [9, 14],
            spacing: 0.5,
        });
        markTrails(context, trails);
        beastAmong(context, 0.12);
    },
};

/**
 * A stream wading across the wood from side to side, its bed of gravel, stepping stones and a fallen trunk laid
 * over it, reeds on its banks, the trees leaning in.
 */
const streamCrossing: Archetype = {
    zone: 'forest',
    label: 'Stream crossing',
    weight: 1.8,
    relief: 0.7,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(5.5, 10.5);
        const hub = frame.point(size / 2, across + random.pick([-3.2, 3.2]));
        const trails = layTrails(context, hub, 0.85);
        const stream = ragged(context, frame.point(size / 2, across), [size / 2 - 0.8, random.range(0.8, 1.2)], {
            turn: frame.axis === 'x' ? 0 : Math.PI / 2,
            rough: 0.1,
            corners: 24,
        });
        addRockPool(context, stream, { depth: 0.35, rim: 'mossStone', water: 'streamWater', bed: 'gravel' });
        for (let crossing = random.integer(1, 3); crossing > 0; crossing--) {
            const along = random.range(2.5, size - 2.5);
            addSteppingStones(context, frame.point(along, across - 2.2), frame.point(along, across + 2.2));
        }
        if (random.chance(0.5)) {
            const along = random.range(3, size - 3);
            const log = frame.point(along, across);
            addFallenLog(context, { position: log, turns: frame.facingAcross(1) }, 5, 0.3);
        }
        scatterTrees(context, {
            attempts: 110,
            kinds: { broadleaf: 2, willow: 1.5, birch: 1.5, conifer: 0.8 },
            height: [7, 12],
            spacing: 0.5,
        });
        for (let reeds = random.integer(4, 9); reeds > 0; reeds--) {
            const position = frame.point(
                random.range(1.5, size - 1.5),
                across + random.pick([-1, 1]) * random.range(1.3, 1.9),
            );
            if (context.placement.isFree(rectAround(position, 0.4))) addReeds(context, { position, turns: 0 });
        }
        undergrowth(context, { ferns: random.integer(8, 20), deadwood: random.integer(0, 2) });
        markTrails(context, trails);
        beastAmong(context, 0.1);
    },
};

/** A ranger's station: a log hut with a stovepipe, a woodpile, a tent beside it, a hide and a post of signs. */
const rangerStation: Archetype = {
    zone: 'forest',
    label: 'Ranger station',
    weight: 1.3,
    relief: 0.6,
    build: (context) => {
        const { random, size } = context;
        const hut: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        const turns = randomTurns(random);
        const [ahead, across] = forwardOf(turns);
        context.flatten(rectAround(hut, 4.5));
        context.placement.reserve(rectAround(hut, 2.6));
        // The ways meet before its door and go round it.
        const trails = layRound(context, [hut[0] + ahead * 3.6, hut[1] + across * 3.6], rectAround(hut, 3.2));
        // Now and then the day itself is at its window, in a wood that has none.
        const window = random.chance(0.3)
            ? random.pick(['backlitDappled', 'backlitPaper', 'backlitLeaded'] as const)
            : random.chance(0.5);
        addRangerHut(context, { position: hut, turns, pose: askew(random, 0.05) }, 3.4, window);
        // The camp round the station is one thing in a row: tents all pitched one way, charcoal mounds or stacked wood.
        const camp = wingRandom(context.info, 'rangerCamp').weighted({ tents: 2, mounds: 1, wood: 1, nothing: 1 });
        if (camp === 'tents') rankOf(context, 3, [1.4, 1.1], (at) => addForestTent(context, at), 0.9);
        else if (camp === 'mounds') rankOf(context, 3, [1.7, 1.7], (at) => addCharcoalMound(context, at, 1.6), 0.9);
        else if (camp === 'wood') rankOf(context, 4, [1.3, 0.5], (at) => addWoodpile(context, at, 2.4), 0.9);
        scatterTrees(context, {
            attempts: 90,
            kinds: { conifer: 2, broadleaf: 1.5, dead: 0.8, birch: 1 },
            height: [7, 12],
            spacing: 0.5,
        });
        undergrowth(context, { ferns: random.integer(5, 14), deadwood: random.integer(0, 2) });
        markTrails(context, trails);
        beastAmong(context, 0.08);
    },
};

/** A giant that fell whole: its trunk thick as a wall and its root plate taller than a man, ferns and brackets on it. */
const giantFall: Archetype = {
    zone: 'forest',
    label: 'Fallen giant',
    weight: 1.1,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const length = random.range(8, 9.4);
        const across = size / 2 + random.range(-1.5, 1.5);
        const position = frame.point(size / 2 + 0.9, across);
        const placement = { position, turns: frame.axis === 'x' ? 0 : 1, pose: askew(random, 0.05) } as const;
        const lying = frame.rect(
            [size / 2 - length / 2 - 1.1, size / 2 + length / 2 + 0.9],
            [across - 1.7, across + 1.7],
        );
        context.flatten(expandRect(lying, 0.4));
        context.placement.reserve(lying);
        // The ways go round it, and meet beside the middle of the trunk.
        const trails = layRound(
            context,
            frame.point(size / 2, across + (across > size / 2 ? -2.8 : 2.8)),
            expandRect(lying, 0.7),
        );
        addFallenGiant(context, placement, length);
        scatterTrees(context, {
            attempts: 110,
            kinds: { broadleaf: 2, ancient: 0.3, conifer: 1, dead: 1.2, birch: 1 },
            height: [7, 13],
            spacing: 0.5,
        });
        undergrowth(context, { ferns: random.integer(10, 26), deadwood: random.integer(1, 3) });
        markTrails(context, trails);
        beastAmong(context, 0.1);
    },
};

/** A clearing with a ring of toadstools as wide as a room, the ground bare inside it; in the dream they swell and sag. */
const fairyRing: Archetype = {
    zone: 'forest',
    label: 'Toadstool ring',
    weight: 1,
    build: (context) => {
        const { random, size } = context;
        const centre: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        context.flatten(rectAround(centre, 4));
        const trails = layTrails(context, centre, 0.8);
        const scale = random.range(1.2, 2.2);
        context.placement.reserve(rectAround(centre, 1.3));
        addMushroomRing(
            context,
            {
                position: centre,
                turns: 0,
                pose: { scale },
                ...(random.chance(0.5) ? { decay: randomPropDecay(random, 5) } : {}),
            },
            1.6,
        );
        scatterTrees(context, {
            attempts: 120,
            kinds: { broadleaf: 2, birch: 1.5, dead: 0.8 },
            height: [8, 13],
            spacing: 0.45,
        });
        undergrowth(context, { ferns: random.integer(6, 16), deadwood: random.integer(0, 2) });
        markTrails(context, trails);
        if (random.chance(0.5)) beastAmong(context, 1);
    },
};

/** A bog: black water in the peat, reeds, willows and dead trees, and a boardwalk of grey planks over the trails. */
const bog: Archetype = {
    zone: 'forest',
    label: 'Bog',
    weight: 1.5,
    relief: 0.4,
    build: (context) => {
        const { random, size } = context;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, 0.9);
        context.placement.reserve(rectAround(hub, 1.2));
        const peat = ragged(context, [size / 2, size / 2], [size * 0.42, size * 0.42], { rough: 0.2, corners: 22 });
        context.flatten(boundsOf(peat));
        context.mesh.polygon('peat', peat, 0.012, 'up');
        for (let pool = random.integer(2, 4); pool > 0; pool--) {
            const radii: Vec2 = [random.range(1.3, 2.4), random.range(1, 1.8)];
            const centre: Vec2 = [random.range(3.5, size - 3.5), random.range(3.5, size - 3.5)];
            if (!context.placement.isFree(rectAround(centre, Math.max(...radii) + 0.8))) continue;

            addRockPool(context, ragged(context, centre, radii, { turn: random.range(0, Math.PI) }), {
                depth: 0.4,
                rim: 'peat',
                water: 'bogWater',
                bed: 'peat',
            });
        }
        for (const trail of trails)
            for (let index = 0; index + 5 < trail.points.length; index += 5)
                addBoardwalk(context, trail.points[index], trail.points[index + 5], 1.1);
        scatterTrees(context, {
            attempts: 60,
            kinds: { willow: 2, dead: 2, birch: 1.2 },
            height: [5, 9],
            spacing: 0.6,
        });
        for (let reeds = random.integer(10, 20); reeds > 0; reeds--) {
            const position: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
            if (context.placement.isFree(rectAround(position, 0.4))) addReeds(context, { position, turns: 0 });
        }
        beastAmong(context, 0.1);
    },
};

/** Old oaks and willows: trunks as thick as pillars, hollow, a crown overhead that shuts the dark in completely. */
const ancientGrove: Archetype = {
    zone: 'forest',
    label: 'Ancient grove',
    weight: 1.1,
    build: (context) => {
        const { random, size } = context;
        const hub: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        const trails = layTrails(context, hub, 0.95);
        context.placement.reserve(rectAround(hub, 1.4));
        for (let giant = random.integer(2, 4); giant > 0; giant--) {
            const position: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
            plantAt(
                context,
                position,
                'ancient',
                random.range(9, 12),
                1.5,
                random.chance(0.3) ? { decay: randomPropDecay(random, 14) } : {},
            );
        }
        scatterTrees(context, {
            attempts: 90,
            kinds: { willow: 2, broadleaf: 1.5, dead: 0.7 },
            height: [7, 12],
            spacing: 0.5,
        });
        undergrowth(context, { ferns: random.integer(8, 22), deadwood: random.integer(1, 3) });
        markTrails(context, trails);
        beastAmong(context, 0.2);
    },
};

export const forestArchetypes = {
    forestPath,
    clearing,
    pinewood,
    birchGrove,
    autumnWood,
    boulderField,
    streamCrossing,
    rangerStation,
    giantFall,
    fairyRing,
    bog,
    ancientGrove,
} satisfies Record<string, Archetype>;
