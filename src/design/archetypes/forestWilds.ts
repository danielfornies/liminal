import type { ChunkContext } from '../../construction/ChunkContext';
import { type CrownPlanting, plantCrags, raiseCrags, type Stack } from '../../construction/elements/crags';
import { addLimb } from '../../construction/elements/nature';
import { polar } from '../../construction/elements/organic';
import {
    banksAlong,
    type Landform,
    mound,
    rollGround,
    shapeGround,
    sunkAlong,
} from '../../construction/elements/relief';
import { addFissure, discKeepout, trailKeepouts } from '../../construction/elements/rock';
import { addFallenLog, addHangingLantern } from '../../construction/props/forestProps';
import { addFirePit } from '../../construction/props/hellProps';
import { addAnimalSkull, addMossPatch, addPlankBridge } from '../../construction/props/rockProps';
import { boundsOf } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type ChunkRecord, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { clearestAngle } from './canyon';
import { beastAmong, crackInset, crackOutline, crackPlace, waysToBridge } from './cave';
import { lanternPost, markTrails, sunThrough, undergrowth } from './forest';
import { leaveLoneLight } from './loneLights';
import { scatterTrees } from './openLand';
import {
    type AxisFrame,
    askew,
    besideTrail,
    crossingOf,
    layTrails,
    nearMiddle,
    randomTurns,
    type Trail,
} from './recipes';

/**
 * The wild country of the woods, where the land itself is the room: gorges, sunken lanes, ravines, holes in the
 * ground and dens in the rock. Each shapes its own ground, lays its trails, then raises rock round them.
 */

/** Trees shoulder to shoulder on the rims, tall and thin as they reach for the light. */
const rimWood = { trees: 16, height: [5, 9.5] } satisfies CrownPlanting;

const pathsOf = (trails: readonly Trail[]) => trails.map(({ points }) => points);

const isGorge = ({ archetype }: ChunkRecord): boolean => archetype === 'gorge';

/**
 * A gorge: a narrow way between walls of rock that lean apart as they climb, trees standing high along both
 * rims, so the sky is a crooked strip. Gorges side by side run on into one another without a break.
 */
const gorge: Archetype = {
    zone: 'forest',
    label: 'Wooded gorge',
    weight: 2.4,
    relief: 'own',
    winds: true,
    build: (context) => {
        const { random } = context;
        const hub = nearMiddle(context, 2.5);
        const trails = layTrails(context, hub, 0.85, 0.4, true);
        const width = random.range(1.35, 1.9);
        const wide = random.range(1.9, 3);
        shapeGround(context, [mound(hub, 5.5, random.range(-1.2, 0.8)), banksAlong(pathsOf(trails), 0.7, 0.5, 1.1)]);
        const crags = raiseCrags(context, {
            mass: {
                ways: [...trailKeepouts(trails, width), discKeepout(hub, wide)],
                heights: [random.range(3, 5.5), random.range(9, 14)],
                rise: random.range(1.6, 3),
                joins: isGorge,
                crossing: (side) => crossingOf(context, side),
            },
        });
        sunThrough(context, hub, 1.2, 0.5);
        undergrowth(context, { ferns: random.integer(18, 34), deadwood: random.integer(1, 2) });
        lanternPost(context, trails);
        plantCrags(context, crags, rimWood);
    },
};

/** Roots hanging out of the banks of a sunken lane, feeling their way down to the ground of it. */
const bareRoots = (context: ChunkContext, trails: readonly Trail[]): void => {
    const { random, size } = context;
    for (let root = random.integer(9, 16); root > 0 && trails.length; root--) {
        const trail = random.pick(trails);
        const index = random.integer(4, Math.max(5, trail.points.length - 5));
        const side = random.pick([-1, 1] as const);
        if (index >= trail.points.length - 1) continue;

        const line = [2.7, 2, 1.45, 1.15].flatMap((offset): Vec3[] => {
            const point = besideTrail(trail, index, side * offset);
            if (!point) return [];
            const [x, z]: Vec2 = [point[0] + random.range(-0.25, 0.25), point[1] + random.range(-0.25, 0.25)];
            return [[x, context.groundHeight([x, z]) + (offset < 1.3 ? -0.1 : random.range(0.02, 0.12)), z]];
        });
        if (line.length < 4 || !line.every(([x, , z]) => context.isClear(rectAround([x, z], 0.1)))) continue;

        if (line.every(([x, , z]) => Math.min(x, z, size - x, size - z) > 0.3))
            addLimb(context, 'rootBank', line, {
                radii: [random.range(0.06, 0.12), 0.02],
                sides: 6,
                rings: 6,
                gnarl: 0.2,
            });
    }
};

/**
 * A holloway: a lane worn down over centuries until its banks stand higher than whoever walks it, roots out of
 * them on both sides and old trees leaning together over the top.
 */
const holloway: Archetype = {
    zone: 'forest',
    label: 'Sunken lane',
    weight: 1.7,
    relief: 'own',
    winds: true,
    build: (context) => {
        const { random } = context;
        const hub = nearMiddle(context, 2.5);
        const trails = layTrails(context, hub, 0.95, 0.4, true);
        const height = random.range(1.7, 2.5);
        shapeGround(context, [banksAlong(pathsOf(trails), 0.85, height, random.range(1.3, 1.9))], [0.6, 2.8]);
        const crags = raiseCrags(context);
        bareRoots(context, trails);
        scatterTrees(context, {
            attempts: 150,
            kinds: { broadleaf: 3, ancient: 0.12, willow: 0.6, birch: 0.6, dead: 0.5 },
            height: [6, 10],
            spacing: 0.35,
        });
        undergrowth(context, { ferns: random.integer(24, 42), deadwood: random.integer(1, 2) });
        lanternPost(context, trails);
        plantCrags(context, crags, { trees: 5, height: [3.5, 7] });
    },
};

/**
 * A ravine: the floor of the wood split open, a stream so far down it is only a sound, and one way over it: a
 * rope bridge, planks, or the trunk of a tree that fell the right way.
 */
const ravine: Archetype = {
    zone: 'forest',
    label: 'Ravine',
    weight: 1.6,
    relief: 'own',
    build: (context) => {
        const { random, size } = context;
        const width = random.range(2.4, 3.6);
        const { frame, across, short } = crackPlace(context, width);
        const bridgeAt = random.range(5.5, size - 5.5);
        const trails = layTrails(context, frame.point(bridgeAt, across + width / 2), 0.8);
        const outline = crackOutline(context, frame.point, across, width, crackInset(short));
        rollGround(context, 0.6);
        context.flatten(boundsOf([frame.point(1, across - 2.8), frame.point(size - 1, across + width + 2.8)]));
        addFissure(context, outline, {
            depth: random.range(6, 11),
            wall: context.info.zone.materials.wallLower,
            bed: 'gravel',
            water: 'streamWater',
        });
        const [from, to] = [frame.point(bridgeAt, across - 1.2), frame.point(bridgeAt, across + width + 1.2)];
        addPlankBridge(context, from, to, 1.2, random.pick(['rope', 'rope', 'planks'] as const));
        waysToBridge(context, frame, { across, width, bridgeAt }, trails);
        const crags = raiseCrags(context);
        // Trunks that came down across it, out over the drop.
        if (random.chance(0.6)) fellAcross(context, frame, { across, width, bridgeAt });
        sunThrough(context, frame.point(bridgeAt, across + width / 2), 1.6, 0.5);
        scatterTrees(context, {
            attempts: 110,
            kinds: { conifer: 3, broadleaf: 1, birch: 1, dead: 0.8 },
            height: [8, 13],
            spacing: 0.5,
        });
        undergrowth(context, { ferns: random.integer(10, 24), deadwood: random.integer(0, 2) });
        markTrails(context, trails);
        plantCrags(context, crags, { trees: 5, height: [3.5, 7] });
    },
};

/** What is found at the far end of a cave: a light left burning, moss that glows, or what died there. */
const caveEnd = (context: ChunkContext, end: Vec2, back: Vec2): void => {
    const { random, placement } = context;
    const found = random.weighted({ moss: 3, camp: 1.6, bones: 1.4, lantern: 1.4 });
    const ground = context.groundHeight(end);
    if (found === 'moss') {
        const across: Vec2 = [-back[1], back[0]];
        for (const side of [-1, 1])
            addMossPatch(
                context,
                [end[0] + across[0] * side * 0.5, ground + 0.03, end[1] + across[1] * side * 0.5],
                [0, 1, 0],
                random.range(0.7, 1.1),
            );
        return;
    }
    if (!placement.isFree(rectAround(end, 0.4))) return;

    if (found === 'camp') addFirePit(context, { position: end, turns: 0 }, 0.35);
    else {
        addAnimalSkull(context, { position: end, turns: randomTurns(random), pose: askew(random, 0.6) });
        if (found === 'lantern') {
            const hook: Vec3 = [end[0] - back[0] * 0.3, ground + 2.1, end[1] - back[1] * 0.3];
            addHangingLantern(context, hook, true);
        }
    }
};

/** Half the breadth of a cave at the bottom of a swallow hole, and how much rock it leaves between it and the open. */
const caveHalf = 1.15;
const caveCover: Record<'open' | 'closed', number> = { open: 3.4, closed: 2.4 };

/** A trunk that came down across a chasm, a few metres along it from the bridge at `bridgeAt`. */
export const fellAcross = (
    context: ChunkContext,
    frame: AxisFrame,
    { across, width, bridgeAt }: { across: number; width: number; bridgeAt: number },
): void => {
    const { random, size } = context;
    const along = bridgeAt + (bridgeAt < size / 2 ? 1 : -1) * random.range(3, 4.2);
    const placement = {
        position: frame.point(along, across + width / 2),
        turns: frame.facingAcross(1),
        pose: askew(random, 0.3),
    };
    addFallenLog(context, placement, width + 1.6, 0.24);
};

/** A cave leading out from the rim of a hole at `hub` as far as the rock is thick enough to hold it, if that is far enough. */
export const caveInto = ({ info, size }: ChunkContext, hub: Vec2, angle: number, radius: number): Vec2[] => {
    const isCovered = ([x, z]: Vec2): boolean => {
        const insets = { n: z, s: size - z, w: x, e: size - x };
        return sides.every(
            (side) => insets[side] > caveCover[info.edges[side].shape.kind === 'open' ? 'open' : 'closed'],
        );
    };
    let reach = radius;
    while (reach < radius + 3.5 && isCovered(polar(hub, angle, reach + 0.2))) reach += 0.2;
    return reach < radius + 1 ? [] : [polar(hub, angle, radius - 1), polar(hub, angle, reach)];
};

/**
 * A swallow hole: the ground gone from under the wood, sunk between walls of rock hung with fern, every trail
 * going down into it, and at the bottom the mouths of caves that run back under the trees.
 */
const swallowHole: Archetype = {
    zone: 'forest',
    label: 'Swallow hole',
    weight: 1.5,
    relief: 'own',
    build: (context) => {
        const { random, size } = context;
        const hub = nearMiddle(context, 0.8);
        const radius = random.range(2.7, 3.3);
        const depth = random.range(2.6, 3.6);
        const trails = layTrails(context, hub, 0.9);
        const headings: number[] = [];
        const caves = Array.from({ length: random.integer(2, 3) }, () => {
            const angle = clearestAngle(context, hub, trails, headings);
            headings.push(angle);
            return caveInto(context, hub, angle + random.range(-0.2, 0.2), radius);
        }).filter((points) => points.length > 0);
        shapeGround(context, [sunkAlong([[hub, hub], ...caves], radius * 0.35, depth, size / 2 - 1.6)], [0.6, 3.2]);
        const crags = raiseCrags(context, {
            mass: {
                ways: [...trailKeepouts(trails, 1.4), discKeepout(hub, radius)],
                heights: [random.range(2.6, 3.4), random.range(4.2, 6)],
                rise: 1.1,
            },
            tunnels: caves.map((points) => ({ points, half: caveHalf, roof: random.range(2.3, 2.7) })),
        });
        for (const points of caves) {
            const [before, end] = [points[0], points[1]];
            const length = Math.hypot(end[0] - before[0], end[1] - before[1]);
            caveEnd(context, end, [(before[0] - end[0]) / length, (before[1] - end[1]) / length]);
        }
        sunThrough(context, hub, radius - 1.2, 0.6);
        undergrowth(context, { ferns: random.integer(22, 40), deadwood: random.integer(1, 2) });
        plantCrags(context, crags, { trees: 11, height: [4.5, 8] });
    },
};

/**
 * A den: a crag too broad to go round, and caves right through it that meet at a court open to the sky, where
 * someone has camped.
 */
const rockDen: Archetype = {
    zone: 'forest',
    label: 'Den in the rock',
    weight: 1.4,
    relief: 'own',
    build: (context) => {
        const { random, placement } = context;
        const hub = nearMiddle(context, 1);
        const court = random.range(2.2, 3);
        const trails = layTrails(context, hub, 0.8);
        shapeGround(context, [mound(hub, 6.5, -random.range(0.4, 1.3))]);
        const crags = raiseCrags(context, {
            mass: { ways: [discKeepout(hub, court)], heights: [4.5, random.range(7, 11)], rise: 2.2 },
            tunnels: trails.map(({ side, points }) => ({
                // Over an open side the rock has given way already, and what stands there belongs to both rooms.
                points: points.filter(
                    (_, index) =>
                        (index % 3 === 0 && (index > 5 || context.info.edges[side].shape.kind !== 'open')) ||
                        index === points.length - 1,
                ),
                half: random.range(1.25, 1.75),
                roof: random.range(2.7, 3.6),
            })),
        });
        for (const trail of trails) {
            const index = Math.floor(trail.points.length * random.range(0.35, 0.55));
            const point = besideTrail(trail, index, random.pick([-1, 1]) * 0.95);
            const roof = point && crags.roofAt(point);
            if (!point || !roof) continue;

            const ground = context.groundHeight(point);
            if (random.chance(0.4))
                addHangingLantern(context, [point[0], ground + roof - 0.05, point[1]], random.chance(0.7));
            else addMossPatch(context, [point[0], ground + 0.02, point[1]], [0, 1, 0], random.range(0.5, 1));
        }
        const heading = clearestAngle(context, hub, trails);
        const fire = polar(hub, heading, court - 0.7);
        if (random.chance(0.45) && placement.isFree(rectAround(fire, 0.4)))
            addFirePit(context, { position: fire, turns: 0 }, 0.35);
        sunThrough(context, hub, 0.8, 0.6);
        undergrowth(context, { ferns: random.integer(14, 26), deadwood: 0 });
        plantCrags(context, crags, { trees: 13, height: [4, 8] });
    },
};

/** A tor: a hill bare at the top, great stacks of rock leaning in a broken crown round whatever stands on it. */
const tor: Archetype = {
    zone: 'forest',
    label: 'Tor',
    weight: 1.3,
    relief: 'own',
    build: (context) => {
        const { random } = context;
        const hub = nearMiddle(context, 0.8);
        const trails = layTrails(context, hub, 0.9);
        const height = random.range(2.2, 3.2);
        // Level on top, so what stands there stands straight.
        const top: Landform = (point) => Math.min(height, mound(hub, 7.4, height * 1.35)(point));
        shapeGround(context, [top], [0.6, 3]);
        const start = random.range(0, Math.PI * 2);
        const count = random.integer(4, 7);
        const stacks = Array.from({ length: count }, (_, index): Stack => {
            const angle = start + ((index + random.range(-0.25, 0.25)) / count) * Math.PI * 2;
            return {
                center: polar(hub, angle, random.range(3.5, 5)),
                radius: random.range(0.6, 1.4),
                height: random.range(1.6, 6.5),
            };
        }).filter(({ center, radius }) =>
            trails.every(({ points }) =>
                points.every(([x, z]) => Math.hypot(x - center[0], z - center[1]) > radius * 1.3 + 1.1),
            ),
        );
        const crags = raiseCrags(context, { stacks });
        if (random.chance(0.45)) leaveLoneLight(context, hub);
        sunThrough(context, hub, 2.2, 0.6);
        scatterTrees(context, {
            attempts: 60,
            kinds: { conifer: 3, birch: 1.5, dead: 1 },
            height: [6, 11],
            spacing: 0.6,
        });
        undergrowth(context, { ferns: random.integer(8, 20), deadwood: random.integer(0, 2) });
        beastAmong(context, 0.12);
        plantCrags(context, crags, { trees: 5, height: [3, 6] });
    },
};

/**
 * A light in the trees: a gap in the wood no wider than a room, and in it one lit thing nobody should have left
 * there, a bench under a street lamp, a telephone, a chair by a television still talking.
 */
const loneLight: Archetype = {
    zone: 'forest',
    label: 'Light in the trees',
    weight: 2.2,
    relief: 0.8,
    build: (context) => {
        const { random } = context;
        const center = nearMiddle(context, 2);
        const radius = random.range(2.9, 3.7);
        context.flatten(rectAround(center, 2.1));
        const trails = layTrails(context, polar(center, random.range(0, Math.PI * 2), 2.4), 0.8);
        context.placement.reserve(rectAround(center, radius));
        leaveLoneLight(context, center);
        scatterTrees(context, {
            attempts: 160,
            kinds: random.pick([
                { conifer: 4, dead: 0.6, birch: 0.5 },
                { birch: 4, aspen: 1, dead: 0.5 },
                { broadleaf: 3, conifer: 1, dead: 0.8 },
            ]),
            height: [8, 13],
            spacing: 0.45,
        });
        undergrowth(context, { ferns: random.integer(10, 26), deadwood: random.integer(1, 2) });
        markTrails(context, trails);
    },
};

export const forestWildArchetypes = {
    gorge,
    holloway,
    ravine,
    swallowHole,
    rockDen,
    tor,
    loneLight,
} satisfies Record<string, Archetype>;
