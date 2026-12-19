import type { ChunkContext } from '../../construction/ChunkContext';
import { addLump } from '../../construction/elements/nature';
import { addRockPool, ragged } from '../../construction/elements/rock';
import {
    addBoughs,
    addBoulder,
    addFallenLog,
    addFern,
    addHangingLantern,
    addHighSeat,
    addStones,
    addStump,
    addToadstools,
    addTree,
    addWaymarker,
    type TreeKind,
} from '../../construction/props/forestProps';
import { addDiningTable } from '../../construction/props/homeProps';
import { addLoneDoorframe, addParkBench, addPicnicTable } from '../../construction/props/outdoorProps';
import { addCairn, addStandingRing } from '../../construction/props/sculptureProps';
import { addBench } from '../../construction/props/spaProps';
import {
    addBoardwalk,
    addCharcoalMound,
    addFallenGiant,
    addForestSignpost,
    addForestTent,
    addHunterHide,
    addMushroomRing,
    addRangerHut,
    addReeds,
    addSteppingStones,
    addWoodpile,
} from '../../construction/props/woodlandProps';
import { type PropDecay, randomPropDecay } from '../../construction/sculpt/propDecay';
import { boundsOf } from '../../shared/geometry';
import { expandRect, rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { beastAmong } from './cave';
import {
    anyWay,
    askew,
    axisFrame,
    blightOf,
    layTrails,
    preferredAxis,
    randomTurns,
    standsBare,
    type Trail,
    turnsToward,
} from './recipes';

type Planting = { attempts: number; kinds: Partial<Record<TreeKind, number>>; height: Vec2; spacing: number };

const girthOf = (kind: TreeKind, context: ChunkContext): number => {
    const { random } = context;
    switch (kind) {
        case 'broadleaf':
        case 'autumn':
            return random.range(0.2, 0.42);
        case 'conifer':
            return random.range(0.14, 0.26);
        case 'birch':
        case 'aspen':
            return random.range(0.09, 0.17);
        case 'willow':
            return random.range(0.22, 0.36);
        case 'ancient':
            return random.range(0.55, 0.8);
        default:
            return random.range(0.16, 0.3);
    }
};

/** Plants a tree at `position` if there is room for its trunk and `spacing` round it. */
const plantAt = (
    context: ChunkContext,
    position: Vec2,
    kind: TreeKind,
    height: number,
    spacing: number,
    decay?: PropDecay,
): boolean => {
    const girth = girthOf(kind, context);
    if (!context.placement.claim(rectAround(position, girth + spacing), { borderMargin: 0.3 })) return false;

    // Trunks lean, the dead ones most, and none stands quite as straight as its neighbour.
    const tilt =
        kind === 'dead'
            ? 0.1
            : kind === 'conifer'
              ? 0.03
              : kind === 'birch' || kind === 'aspen'
                ? 0.08
                : kind === 'ancient'
                  ? 0.02
                  : 0.06;
    addTree(
        context,
        { position, turns: 0, pose: askew(context.random, Math.PI, tilt), ...(decay ? { decay } : {}) },
        { kind, girth, height, bare: standsBare(context, position) },
    );
    return true;
};

/** The odds of each kind of tree, with more dead trunks among them as the room's mood blights its wood. */
const blighted = (context: ChunkContext, kinds: Planting['kinds']): Planting['kinds'] => {
    const total = Object.values(kinds).reduce((sum, weight) => sum + weight, 0);
    return { ...kinds, dead: (kinds.dead ?? 0) + total * blightOf(context) * 0.25 };
};

/** Trees scattered wherever there is room, as a wood grows on its own. */
const scatterTrees = (context: ChunkContext, { attempts, kinds, height, spacing }: Planting): void => {
    const { random, size } = context;
    const odds = blighted(context, kinds);
    for (let attempt = 0; attempt < attempts; attempt++) {
        const position: Vec2 = [random.range(0.6, size - 0.6), random.range(0.6, size - 0.6)];
        plantAt(context, position, random.weighted(odds), random.range(height[0], height[1]), spacing);
    }
};

/** The litter of a forest floor: logs, stumps, boulders, ferns and toadstools, none of it on a trail. */
const undergrowth = (context: ChunkContext, amount: { ferns: number; deadwood: number }): void => {
    const { random, size, placement } = context;
    const spot = (): Vec2 => [random.range(1, size - 1), random.range(1, size - 1)];
    for (let log = random.integer(0, amount.deadwood + 1); log > 0; log--) {
        const [position, length] = [spot(), random.range(2, 4.6)];
        const placed = anyWay(random, position);
        const yaw = placed.pose?.yaw ?? 0;
        const [reach, thick] = [length / 2 + 0.3, 0.45];
        const [hx, hz] = [
            reach * Math.abs(Math.cos(yaw)) + thick * Math.abs(Math.sin(yaw)),
            reach * Math.abs(Math.sin(yaw)) + thick * Math.abs(Math.cos(yaw)),
        ];
        const footprint = placed.turns % 2 ? rectAround(position, hz, hx) : rectAround(position, hx, hz);
        if (placement.claim(footprint)) addFallenLog(context, placed, length, random.range(0.16, 0.38));
    }
    for (let stump = random.integer(0, amount.deadwood + 2); stump > 0; stump--) {
        const position = spot();
        if (placement.claim(rectAround(position, 0.5)))
            addStump(context, { position, turns: 0, pose: askew(random, Math.PI, 0.05) }, random.range(0.22, 0.45));
    }
    for (let boulder = random.integer(0, 3); boulder > 0; boulder--) {
        const [position, radius] = [spot(), random.range(0.3, 1)];
        if (placement.claim(rectAround(position, radius + 0.1))) addBoulder(context, position, radius);
    }
    for (let fern = 0; fern < amount.ferns; fern++) {
        const position = spot();
        if (placement.isFree(rectAround(position, 0.3)))
            addFern(context, { position, turns: 0, pose: askew(random, Math.PI, 0.1) }, random.range(0.35, 1));
    }
    for (let stones = random.integer(0, 4); stones > 0; stones--) {
        const position = spot();
        if (placement.isFree(rectAround(position, 0.45)))
            addStones(context, { position, turns: 0, pose: askew(random, Math.PI) });
    }
    for (let boughs = random.integer(0, 3); boughs > 0; boughs--) {
        const position = spot();
        if (placement.isFree(rectAround(position, 0.8)))
            addBoughs(context, { position, turns: 0, pose: askew(random, Math.PI) });
    }
    for (let clump = random.integer(1, 6); clump > 0; clump--) {
        const position = spot();
        if (placement.isFree(rectAround(position, 0.3)))
            addToadstools(context, { position, turns: 0, pose: askew(random, Math.PI) });
    }
};

/** A post beside the trail, `side` metres off its line, a short way in from where it enters. */
const besideTrail = (trail: Trail, index: number, offset: number): Vec2 | undefined => {
    const [a, b] = [trail.points[index], trail.points[Math.min(index + 1, trail.points.length - 1)]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1e-6) return undefined;

    return [a[0] - ((b[1] - a[1]) / length) * offset, a[1] + ((b[0] - a[0]) / length) * offset];
};

/** Waymarkers along a trail, all painted the same colour, as a path is marked through the woods. */
const markTrails = (context: ChunkContext, trails: Trail[]): void => {
    const { random, placement } = context;
    const band = random.pick(['fairRed', 'plasticWhite', 'fairYellow', 'fairBlue'] as const);
    for (const trail of trails) {
        if (!random.chance(0.55)) continue;

        const index = Math.min(trail.points.length - 2, random.integer(8, 14));
        const position = besideTrail(trail, index, random.chance(0.5) ? 1.15 : -1.15);
        if (position && placement.claim(rectAround(position, 0.15), { borderMargin: 0.4 }))
            addWaymarker(context, { position, turns: randomTurns(random) }, band);
    }
};

/** A crook-topped post with a storm lantern hanging off it, beside the trail. Sometimes it is still lit. */
const lanternPost = (context: ChunkContext, trails: Trail[]): void => {
    const { random, placement, mesh } = context;
    const trail = trails.length ? random.pick(trails) : undefined;
    if (!trail || trail.points.length < 12) return;

    const index = random.integer(6, trail.points.length - 4);
    const position = besideTrail(trail, index, random.chance(0.5) ? 1.2 : -1.2);
    if (!position || !placement.claim(rectAround(position, 0.2), { borderMargin: 0.6 })) return;

    const ground = context.groundHeight(position);
    const toward = trail.points[index];
    const heading = Math.atan2(toward[1] - position[1], toward[0] - position[0]);
    const [x, z] = position;
    const top = ground + 2.1;
    const hook: [number, number, number] = [x + Math.cos(heading) * 0.45, top - 0.05, z + Math.sin(heading) * 0.45];
    mesh.box('deadwood', [x - 0.05, ground - 0.3, z - 0.05], [x + 0.05, top + 0.08, z + 0.05]);
    mesh.tube('deadwood', [x, top, z], [hook[0], top, hook[2]], 0.03, 5);
    context.addCircleCollider(position, 0.08);
    addHangingLantern(context, hook, random.chance(0.6));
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
        if (placement.claim(rectAround(position, 1.5), { borderMargin: 0.4 }))
            addPicnicTable(context, { position, turns, pose: askew(random, 0.1) });
    } else if (placement.claim(rectAround(position, 1.1), { borderMargin: 0.4 }))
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
        if (random.chance(0.35)) lanternPost(context, trails);
        if (random.chance(0.4)) restStop(context, trails);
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
            })
        ](context, center, radius);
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
        const [rowSpacing, treeSpacing] = [random.range(2.1, 2.6), random.range(1.9, 2.4)];
        const rowShift = random.range(0, rowSpacing);
        for (let across = 0.8 + rowShift / 2; across < size - 0.6; across += rowSpacing) {
            for (let along = 0.8 + random.range(0, 0.6); along < size - 0.6; along += treeSpacing) {
                if (random.chance(0.08)) continue;

                const position = frame.point(along + random.range(-0.15, 0.15), across + random.range(-0.15, 0.15));
                const kind: TreeKind = random.chance(0.1)
                    ? 'dead'
                    : random.chance(0.06)
                      ? random.pick(['broadleaf', 'birch'] as const)
                      : 'conifer';
                plantAt(context, position, kind, random.range(10, 15), 0.25);
            }
        }
        undergrowth(context, { ferns: random.integer(2, 9), deadwood: random.integer(1, 3) });
    },
};

/** Birches and aspens crowded together, the ground white with fallen leaf. */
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
            attempts: 105,
            kinds: { birch: 5, aspen: 1.6, broadleaf: 0.3, dead: 0.3 },
            height: [8, 13],
            spacing: 0.4,
        });
        undergrowth(context, { ferns: random.integer(8, 20), deadwood: random.integer(0, 2) });
        markTrails(context, trails);
        if (random.chance(0.3)) restStop(context, trails);
        beastAmong(context, 0.08);
    },
};

/** A wood gone to autumn: rust and yellow crowns, a deep litter, a woodpile and a swing hung from a limb. */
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
            attempts: 150,
            kinds: { autumn: 4, aspen: 2, dead: 0.8, broadleaf: 1, conifer: 0.5 },
            height: [7, 12],
            spacing: 0.5,
        });
        undergrowth(context, { ferns: random.integer(4, 14), deadwood: random.integer(1, 3) });
        markTrails(context, trails);
        for (let pile = random.integer(0, 2); pile > 0; pile--) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            if (context.placement.claim(rectAround(position, 1.5), { borderMargin: 0.4 }))
                addWoodpile(context, anyWay(random, position), random.range(1.8, 3));
        }
        if (random.chance(0.4)) lanternPost(context, trails);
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
        for (let rock = random.integer(7, 13); rock > 0; rock--) {
            const radius = random.range(0.7, 1.9);
            const position: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
            if (context.placement.claim(rectAround(position, radius + 0.35), { borderMargin: 0.2 }))
                addBoulder(context, position, radius);
        }
        scatterTrees(context, {
            attempts: 70,
            kinds: { conifer: 2, broadleaf: 1, birch: 1, dead: 0.7 },
            height: [7, 12],
            spacing: 0.5,
        });
        undergrowth(context, { ferns: random.integer(8, 22), deadwood: random.integer(0, 2) });
        markTrails(context, trails);
        if (random.chance(0.35)) {
            const at: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
            if (context.placement.claim(rectAround(at, 0.8)))
                addCairn(
                    context,
                    { position: at, turns: 0, pose: askew(random, Math.PI) },
                    random.range(0.9, 1.6),
                    'mossStone',
                );
        }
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
    build: (context) => {
        const { random, size } = context;
        const centre: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        context.flatten(rectAround(centre, 5));
        const trails = layTrails(context, centre, 0.9);
        context.placement.reserve(rectAround(centre, 1.5));
        const hut: Vec2 = [centre[0] + random.pick([-1, 1]) * 4.2, centre[1] + random.pick([-1, 1]) * 4.2];
        const turns = turnsToward([centre[0] - hut[0], centre[1] - hut[1]]);
        if (context.placement.claim(rectAround(hut, 3))) {
            // Now and then the day itself is at its window, in a wood that has none.
            const window = random.chance(0.3)
                ? random.pick(['backlitDappled', 'backlitPaper', 'backlitLeaded'] as const)
                : random.chance(0.5);
            addRangerHut(context, { position: hut, turns, pose: askew(random, 0.05) }, 3.4, window);
        }
        const spots = [
            (at: Vec2) => addWoodpile(context, anyWay(random, at), random.range(1.8, 3)),
            (at: Vec2) =>
                addForestTent(context, { position: at, turns: randomTurns(random), pose: askew(random, 0.3) }),
            (at: Vec2) => addHunterHide(context, { position: at, turns: randomTurns(random) }),
            (at: Vec2) =>
                addForestSignpost(context, {
                    position: at,
                    turns: randomTurns(random),
                    pose: askew(random, 0.3, 0.03),
                }),
            (at: Vec2) => addCharcoalMound(context, { position: at, turns: 0 }, random.range(1.4, 2)),
        ];
        for (const make of random.shuffle(spots).slice(0, random.integer(2, 4))) {
            for (let attempt = 0; attempt < 6; attempt++) {
                const at: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
                if (!context.placement.claim(rectAround(at, 1.8), { borderMargin: 0.3 })) continue;

                make(at);
                break;
            }
        }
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
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, 0.9);
        const length = random.range(8.5, 11);
        const across = random.range(3, size - 3);
        const position = frame.point(size / 2 + random.range(-0.5, 0.5), across);
        const placement = { position, turns: frame.axis === 'x' ? 0 : 1, pose: askew(random, 0.05) } as const;
        if (
            context.placement.claim(
                frame.rect([size / 2 - length / 2 - 2, size / 2 + length / 2], [across - 2.4, across + 2.4]),
                { borderMargin: 0.2 },
            )
        )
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
        undergrowth(context, { ferns: random.integer(0, 6), deadwood: random.integer(0, 2) });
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
                random.chance(0.3) ? randomPropDecay(random, 14) : undefined,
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
