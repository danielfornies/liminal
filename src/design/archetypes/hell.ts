import type { ChunkContext } from '../../construction/ChunkContext';
import type { Cave, CaveSpace, RockSpot } from '../../construction/elements/caveHollow';
import { addPathGuard, addSlab, type GuardOptions } from '../../construction/elements/organic';
import { addFissure, discKeepout, type Keepout, ragged, rectKeepout } from '../../construction/elements/rock';
import { goatHeight } from '../../construction/props/cubistGoat';
import { figureHeightOf } from '../../construction/props/figures';
import {
    addBonePile,
    addChain,
    addCutGoat,
    addDamnedFigure,
    addFirePit,
    addHangingCage,
    addHookChain,
    addIronDoor,
    addLavaCracks,
    addLavaRill,
    addLavaSeam,
    addLittleFire,
    addScratches,
    addSunkFigure,
    addThorns,
    addWallFire,
    damnedPoses,
} from '../../construction/props/hellProps';
import {
    addBoulder,
    addPlankBridge,
    addRockBlob,
    addStalactite,
    addStalagmite,
} from '../../construction/props/rockProps';
import { boundsOf } from '../../shared/geometry';
import { clamp } from '../../shared/math';
import { expandRect, rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { Archetype } from './archetype';
import {
    buildRockfall,
    buildSinkhole,
    chamberAt,
    chamberWithPassages,
    chasmLips,
    clearings,
    crackInset,
    crackPlace,
    edgeFacing,
    headingAt,
    hollow,
    hubOf,
    mouthLamps,
    outlineOf,
    passagesAlong,
    scree,
    waysToBridge,
} from './cave';
import { type AxisFrame, anyWay, layTrails, randomTurns, type Trail } from './recipes';

/**
 * Hell: the caves' rock gone hot. It is hollowed as the caves are, but folded harder into crags, mostly low
 * and close, now and then opening into a hall where lava glows on every side. It is lit by lava and by fires
 * no one tends; chains hang from the roof, the damned writhe in black stone, and the way goes down.
 */

const fire = { kind: 'fire' } as const satisfies LightBehavior;

/** The colour of lava's light. */
const lavaLight = 0xff5a14;

/** How hard hell's rock is folded, against a cave's 1: close passages a little, open halls a lot. */
const rugged = { close: 1.35, open: 2 } as const;

/** Hollows a hot room out of the rock round `spaces`, folded `fold` hard. */
export const carve = (context: ChunkContext, spaces: readonly CaveSpace[], fold: keyof typeof rugged = 'open'): Cave =>
    hollow(context, spaces, rugged[fold]);

/** How far below the floor lava stands in a pool: brim-full, a hand under its rim of basalt. */
const brimMeters = 0.2;

/** How a hot hollow is dressed once it is carved: each is a count, and left out means none. */
type Dressing = {
    /** Spikes of basalt standing from the floor and hanging from the roof, at most this many of each. */
    spires?: Vec2;
    stones?: number;
    seams?: number;
    scratches?: number;
    /** The damned swallowed half into the walls. */
    figures?: number;
    /** The damned standing free on the floor, in black stone. */
    damned?: number;
    /** The odds that a goat stands reared up among them. */
    goat?: number;
    bones?: number;
    /** Clusters of thorns raking out of the rock overhead. */
    thorns?: number;
    /** Places where the floor's crust has split over lava. */
    cracks?: number;
    /** Ways lined on both sides with little fires on stones. */
    fires?: number;
    /** The fires at the mouths only glow, in a room its own hearths light. */
    dimMouths?: boolean;
    /** Ways with a thread of lava running over the floor beside them. */
    rills?: number;
};

/** How many of the little fires along a room's ways throw light; the rest only glow. */
const litFires = 3;

/**
 * Little fires on stones along both sides of `trail`, set back from its middle against the foot of the rock,
 * `lights` of them at most throwing their light. Returns how many do.
 */
const lineWithFires = (context: ChunkContext, cave: Cave, { points }: Trail, lights: number): number => {
    const { random, placement } = context;
    let lit = 0;
    for (let index = 2; index < points.length - 2; index += 2) {
        const [hx, hz] = headingAt(points, index);
        for (const side of [-1, 1]) {
            const reach = side * random.range(1, 1.3);
            const at: Vec2 = [
                points[index][0] - hz * reach + random.range(-0.12, 0.12),
                points[index][1] + hx * reach + random.range(-0.12, 0.12),
            ];
            const room = rectAround(at, 0.15);
            if (cave.roofAt(at) === undefined || !context.isClear(room) || !placement.isFree(room)) continue;

            const light = lit < lights && random.chance(0.25);
            if (light) lit++;
            addLittleFire(context, at, light);
        }
    }
    return lit;
};

/**
 * A thread of lava running over the floor beside `trail`, on one side of it beyond where little fires would
 * stand.
 */
const rillBeside = (context: ChunkContext, cave: Cave, { points }: Trail): void => {
    const { random } = context;
    const reach = random.pick([-1, 1]) * random.range(1.6, 2.1);
    const path: Vec2[] = [];
    for (let index = 2; index < points.length - 2; index += 2) {
        const [hx, hz] = headingAt(points, index);
        const wander = reach + random.range(-0.25, 0.25);
        const at: Vec2 = [points[index][0] - hz * wander, points[index][1] + hx * wander];
        if (cave.roofAt(at) === undefined || !context.clearOfStairs(rectAround(at, 0.4))) break;

        path.push(at);
    }
    addLavaRill(context, path, random.range(0.1, 0.2));
};

/** Spikes of basalt standing from the floor and hanging from the roof of `cave`, up to `floor` and `roof`. */
const spires = (context: ChunkContext, cave: Cave, [floor, roof]: Vec2): void => {
    const { random, size, placement } = context;
    for (let spike = 0; spike < floor; spike++) {
        const at: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const radius = random.range(0.14, 0.4);
        if (placement.claim(rectAround(at, radius + 0.35)))
            addStalagmite(context, at, random.range(0.5, 1.4) + radius * random.range(3, 6), radius, 'hellBasalt');
    }
    for (let spike = 0; spike < roof; spike++) {
        const at: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
        const top = cave.roofAt(at);
        const length = Math.min(random.range(0.8, 4), (top ?? 0) - 2.3);
        if (top !== undefined && length > 0.2)
            addStalactite(context, at, top + 0.2, length, random.range(0.12, 0.4), 'hellBasalt');
    }
};

/**
 * A fire bolted to the rock at each mouth, then whatever else `dressing` asks of the walls and the floor.
 */
export const dressRock = (
    context: ChunkContext,
    cave: Cave,
    trails: readonly Trail[],
    dressing: Dressing = {},
): void => {
    const { random, placement, size } = context;
    mouthLamps(context, cave, trails, (spot) => addWallFire(context, spot, !dressing.dimMouths));
    scree(context, cave, dressing.stones ?? 6);
    if (dressing.spires) spires(context, cave, dressing.spires);
    for (const spot of cave.wallSpots(dressing.seams ?? 0, [0.6, 2.4]))
        addLavaSeam(context, spot, random.range(0.9, 1.6));
    for (const spot of cave.wallSpots(dressing.scratches ?? 0, [0.9, 1.9])) addScratches(context, spot);
    for (const spot of cave.wallSpots(dressing.figures ?? 0, [0.9, 1.4])) addSunkFigure(context, spot);
    for (const spot of cave.wallSpots(dressing.thorns ?? 0, [2.6, 5.5])) addThorns(context, spot, random.integer(2, 4));
    for (let pile = dressing.bones ?? 0; pile > 0; pile--) {
        const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (placement.claim(rectAround(at, 0.8))) addBonePile(context, anyWay(random, at), random.range(0.35, 0.75));
    }
    for (let figure = dressing.damned ?? 0; figure > 0; figure--) damnedAt(context, cave, anywhere(context, 2.5));
    for (let crack = dressing.cracks ?? 0; crack > 0; crack--)
        addLavaCracks(context, anywhere(context, 2.5), random.range(2, 4), random.integer(1, 3));
    for (const trail of random.shuffle([...trails]).slice(0, dressing.rills ?? 0)) rillBeside(context, cave, trail);
    let lights = litFires;
    for (const trail of random.shuffle([...trails]).slice(0, dressing.fires ?? 0))
        lights -= lineWithFires(context, cave, trail, lights);
    if (random.chance(dressing.goat ?? 0)) goatIn(context, cave);
};

/** A goat of hell reared up somewhere in the open, turned towards the middle of the room, where the roof clears its horn. */
const goatIn = (context: ChunkContext, cave: Cave): void => {
    const { random, placement, size } = context;
    const pose = random.pick(['looming', 'looming', 'clawing'] as const);
    for (let attempt = 0; attempt < 24; attempt++) {
        const at = anywhere(context, 2.5);
        const top = cave.roofAt(at);
        if (top === undefined || top < goatHeight + 0.3 || !placement.claim(rectAround(at, 0.75))) continue;

        const yaw = Math.atan2(size / 2 - at[0], size / 2 - at[1]) + random.range(-0.6, 0.6);
        addCutGoat(context, { position: at, turns: 0, pose: { yaw } }, pose);
        return;
    }
};

/**
 * One of the damned standing at `at`, in black stone, where the floor is free and the roof clears its head.
 * Returns whether it stands.
 */
const damnedAt = (context: ChunkContext, cave: Cave, at: Vec2, scale = 1): boolean => {
    const { random, placement } = context;
    const pose = random.pick(damnedPoses);
    const top = cave.roofAt(at);
    if (top === undefined || top < figureHeightOf(pose, 'tormented') * scale + 0.4) return false;
    if (!placement.claim(rectAround(at, 0.36 * scale + 0.12))) return false;

    addDamnedFigure(
        context,
        { position: at, turns: randomTurns(random), pose: { yaw: random.range(-0.6, 0.6), scale }, decay: 'whole' },
        pose,
    );
    return true;
};

/** A colossus of the damned, up to `scale` times life size, somewhere near `near`: smaller where the floor is tight. */
const colossusNear = (context: ChunkContext, cave: Cave, near: Vec2, scale: number): void => {
    const { random } = context;
    for (let attempt = 0; attempt < 48; attempt++) {
        const reach = 1 + attempt * 0.2;
        const at: Vec2 = [near[0] + random.range(-reach, reach), near[1] + random.range(-reach, reach)];
        if (damnedAt(context, cave, at, scale * (1 - attempt / 96))) return;
    }
};

/**
 * A ragged pool of lava `radii` across, or smaller where the floor has no room for it, somewhere at least
 * `inset` in from the walls and clear of the ways through. Returns its outline, if one fitted.
 */
const lavaPoolIn = (context: ChunkContext, radii: Vec2, inset: number): Vec2[] | undefined => {
    const { random, placement } = context;
    for (let attempt = 0; attempt < 60; attempt++) {
        const shrink = 1 - attempt / 120;
        const sized: Vec2 = [radii[0] * shrink, radii[1] * shrink];
        const at = anywhere(context, inset + sized[0] * 0.5);
        const outline = ragged(context, at, sized, { turn: random.range(0, Math.PI) });
        if (!placement.claim(expandRect(boundsOf(outline), 0.45))) continue;

        sinkLava(context, outline, 1.6);
        return outline;
    }
    return undefined;
};

/** The lip of rock left standing round lava, knee-high so that no one steps in. */
const rim = { style: 'rock', material: 'hellBasalt', height: 0.8 } as const satisfies GuardOptions;

/** A pool of lava sunk in the floor along `outline`, `depth` deep, brim-full and lipped with rock. */
const sinkLava = (context: ChunkContext, outline: readonly Vec2[], depth: number): void => {
    addFissure(context, outline, {
        depth,
        wall: 'hellBasalt',
        bed: 'hellBasalt',
        water: 'lava',
        surface: -brimMeters,
    });
    addPathGuard(context, outline, 0, { closed: true, ...rim });
};

/** Chains hung from the roof of `cave`, some ending in hooks, their ends a body's height or two above the floor. */
const hangChains = (context: ChunkContext, cave: Cave, count: number): void => {
    const { random, size } = context;
    for (let chain = 0; chain < count; chain++) {
        const at: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const top = cave.roofAt(at);
        if (top === undefined) continue;

        const length = Math.min(top - random.range(1.2, 2.6), random.range(1.5, 5));
        if (length < 1) continue;

        const hung: Vec3 = [at[0], top + 0.1, at[1]];
        if (random.chance(0.6)) addHookChain(context, hung, length);
        else addChain(context, hung, length);
    }
};

/** A flickering red light at each of `at`: the glow of lava on the roof, the lips and the way across. */
export const glowOver = (context: ChunkContext, at: readonly Vec3[], candela: number): void => {
    for (const [x, y, z] of at) context.addLight([x, y, z], { color: lavaLight, candela, behavior: fire });
};

/** A point in the chunk at least `inset` from its edges. */
const anywhere = (context: ChunkContext, inset: number): Vec2 => [
    context.random.range(inset, context.size - inset),
    context.random.range(inset, context.size - inset),
];

/**
 * The outline of a channel of lava running along `frame`, `width` across, its banks wandering, with straight
 * banks `half` either side of `bridgeAt` for a bridge. Also returns the stretches of its length round, as
 * {@link addPathGuard} counts them, that the bridge's two ends cover.
 */
const channelOutline = (
    context: ChunkContext,
    frame: AxisFrame,
    {
        across,
        width,
        span,
        bridgeAt,
        half,
    }: { across: number; width: number; span: Vec2; bridgeAt: number; half: number },
): { outline: Vec2[]; gaps: Vec2[] } => {
    const { random } = context;
    const [before, after] = [bridgeAt - half, bridgeAt + half];
    const alongs = [
        ...Array.from({ length: 11 }, (_, step) => span[0] + (step / 10) * (span[1] - span[0])).filter(
            (at, step) => step === 0 || step === 10 || Math.abs(at - bridgeAt) > half + 0.5,
        ),
        before,
        after,
    ].sort((a, b) => a - b);
    const bank = (offset: number): Vec2[] =>
        alongs.map((at, step) => {
            const straight = step === 0 || step === alongs.length - 1 || at === before || at === after;
            return frame.point(at, across + offset + (straight ? 0 : random.range(-0.3, 0.3)));
        });
    const outline = [...bank(0), ...bank(width).reverse()];
    const reach = [0];
    outline.forEach((point, index) => {
        const next = outline[(index + 1) % outline.length];
        reach.push(reach[index] + Math.hypot(next[0] - point[0], next[1] - point[1]));
    });
    const [first, second] = [alongs.indexOf(before), alongs.indexOf(after)];
    const last = alongs.length - 1;
    return {
        outline,
        gaps: [
            [reach[first], reach[second]],
            [reach[last + 1 + (last - second)], reach[last + 1 + (last - first)]],
        ],
    };
};

/**
 * How a channel of lava lies: how far below the floor it glows, how it is crossed, and whether it is
 * bottomless. A `hall` runs it wider through a vast hall instead of a long, low chamber, dressed as it says
 * and then furnished with whatever else stands in it.
 */
type Channel = {
    depth: Vec2;
    bridge: 'rock' | 'iron';
    deep: boolean;
    hall?: { dressing: Dressing; furnish: (cave: Cave, hub: Vec2, roof: number) => void };
};

/**
 * The longest stretch along `frame` that a channel `width` across at `across` can run, wall to wall where
 * nothing is built in its way and else stopping short of the stairs and whatever else stands there.
 */
const channelSpan = (
    context: ChunkContext,
    frame: AxisFrame,
    { across, width, short }: { across: number; width: number; short: boolean },
): Vec2 | undefined => {
    const { size } = context;
    const wall = crackInset(short);
    const stretches: Vec2[] = [];
    for (let from = wall; from <= size / 2 - 2.5; from += 0.5)
        for (let to = size - wall; to >= size / 2 + 2.5; to -= 0.5) stretches.push([from, to]);
    return stretches
        .sort((a, b) => b[1] - b[0] - (a[1] - a[0]))
        .find(([from, to]) => context.isClear(frame.rect([from, to], [across - 0.8, across + width + 0.8])));
};

/**
 * A channel of lava across a long, low chamber, its banks lipped with knee-high basalt so that no one can step
 * in, and a bridge over it where the ways meet.
 */
const buildLavaChannel = (context: ChunkContext, { depth: depths, bridge, deep, hall }: Channel): void => {
    const { random, size } = context;
    const roof = hall ? random.range(13, 16) : random.range(7.5, 10);
    context.raiseCeiling(roof + 1.2);
    const width = hall ? random.range(4.6, 5.8) : random.range(3.2, 4.2);
    const half = 0.95;
    const { frame, across, short } = crackPlace(context, width);
    const span = channelSpan(context, frame, { across, width, short });
    const kept: Keepout[] = [];
    let hub: Vec2 = hubOf(context, 1.5);
    let bridgeAt = 0;
    if (span) {
        bridgeAt = random.range(span[0] + 2.5, span[1] - 2.5);
        for (let attempt = 0; attempt < 12; attempt++) {
            const crossing = frame.rect([bridgeAt - half, bridgeAt + half], [across - 1.6, across + width + 1.6]);
            if (context.isClear(crossing) || attempt === 11) break;

            bridgeAt = random.range(span[0] + 2.5, span[1] - 2.5);
        }
        hub = frame.point(bridgeAt, across + width / 2);
    }
    const trails = layTrails(context, hub, 0.9);
    const spaces: CaveSpace[] = [];
    if (span) {
        const { outline, gaps } = channelOutline(context, frame, { across, width, span, bridgeAt, half });
        addFissure(context, outline, {
            depth: random.range(...depths),
            wall: 'hellBasalt',
            bed: 'hellBasalt',
            water: 'lava',
            ...(deep ? {} : { surface: -brimMeters }),
        });
        addPathGuard(context, outline, 0, { closed: true, ...rim, gaps });
        const [from, to] = [frame.point(bridgeAt, across - 1), frame.point(bridgeAt, across + width + 1)];
        if (bridge === 'iron') {
            addPlankBridge(context, from, to, half * 2, 'iron');
        } else {
            const deck = frame.rect([bridgeAt - half, bridgeAt + half], [across - 1, across + width + 1]);
            addSlab(context, outlineOf(deck), 0, {
                thickness: 0.7,
                material: 'hellFloor',
                hewn: true,
                guard: rim,
                openEdges: [edgeFacing[frame.startSide], edgeFacing[frame.endSide]],
            });
        }
        glowOver(
            context,
            [0.2, 0.5, 0.8].map((share): Vec3 => {
                const [x, z] = frame.point(span[0] + share * (span[1] - span[0]), across + width / 2);
                return [x, 0.8, z];
            }),
            deep ? 30 : 34,
        );
        if (deep)
            glowOver(
                context,
                [-6, -14, -24].map((y): Vec3 => [hub[0], y, hub[1]]),
                90,
            );
        const ways = waysToBridge(context, frame, { across, width, bridgeAt }, trails);
        kept.push(...ways.map((way) => rectKeepout(way, 0.3)));
        const wall = crackInset(false);
        const stopsShort = span[0] > wall + 0.01 || span[1] < size - wall - 0.01;
        kept.push(rectKeepout(boundsOf(outline), 2.4), discKeepout(from, 1.7), discKeepout(to, 1.7));
        spaces.push(...clearings(chasmLips(frame, size, across, width, stopsShort), 3.2));
    }
    const [long, wide] = hall ? [size / 2 - 1.4, size / 2 - 1.4] : [size / 2 - 2, width / 2 + 2.8];
    const cave = carve(context, [
        {
            kind: 'chamber',
            center: frame.point(size / 2, across + width / 2),
            radii: frame.axis === 'x' ? [long, wide] : [wide, long],
            turn: 0,
            roof,
        },
        ...clearings(kept, 4.5),
        ...spaces,
        ...passagesAlong(trails, 1.2, 3.4),
    ]);
    hangChains(context, cave, random.integer(3, 6));
    dressRock(
        context,
        cave,
        trails,
        hall?.dressing ?? {
            spires: [random.integer(2, 5), random.integer(8, 14)],
            stones: random.integer(6, 10),
            seams: random.integer(1, 2),
            bones: random.integer(1, 2),
            thorns: random.integer(1, 3),
            figures: random.integer(0, 2),
            cracks: random.integer(0, 2),
            fires: random.integer(0, 1),
        },
    );
    hall?.furnish(cave, hub, roof);
};

/**
 * A river of lava in a channel across a long chamber, running bright just under its low lip of basalt,
 * crossed by a natural bridge of rock or an iron one hung with chain.
 */
const lavaRiver: Archetype = {
    zone: 'hell',
    label: 'Lava river',
    weight: 2.8,
    build: (context) =>
        buildLavaChannel(context, { depth: [2.2, 3], bridge: context.random.pick(['rock', 'iron']), deep: false }),
};

/**
 * An abyss: a fissure with no seen bottom but a red glow far down it, crossed on a bridge of iron slung on
 * chains, the heat rising round you as you go.
 */
const lavaAbyss: Archetype = {
    zone: 'hell',
    label: 'Abyss',
    weight: 1.4,
    build: (context) => buildLavaChannel(context, { depth: [30, 40], bridge: 'iron', deep: true }),
};

/** A lake of lava in a chamber under a low roof, black islets standing out of it, its edge lipped in basalt. */
const lavaLake: Archetype = {
    zone: 'hell',
    label: 'Lava lake',
    weight: 2.2,
    build: (context) => {
        const { random } = context;
        const roof = random.range(4, 5.6);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 2);
        const trails = layTrails(context, hub, 0.9);
        const kept: Keepout[] = [];
        const outline = lavaPoolIn(context, [random.range(3.6, 4.6), random.range(2.6, 3.4)], 2.2);
        if (outline) {
            const bounds = boundsOf(outline);
            const center: Vec2 = [(bounds.x0 + bounds.x1) / 2, (bounds.z0 + bounds.z1) / 2];
            const radii: Vec2 = [(bounds.x1 - bounds.x0) / 2, (bounds.z1 - bounds.z0) / 2];
            kept.push(rectKeepout(bounds, 0.8));
            for (let islet = random.integer(2, 4); islet > 0; islet--) {
                const reach = random.range(0.4, 0.8);
                addRockBlob(
                    context,
                    [
                        center[0] + random.range(-radii[0], radii[0]) * 0.45,
                        -0.5,
                        center[1] + random.range(-radii[1], radii[1]) * 0.45,
                    ],
                    [reach, 0.55, reach * 0.8],
                    'hellBasalt',
                );
            }
            glowOver(
                context,
                [-0.45, 0, 0.45].map((share): Vec3 => [center[0] + share * radii[0], 1, center[1]]),
                34,
            );
        }
        const cave = carve(context, [
            ...chamberWithPassages(context, { hub, trails, roof, inset: 2, passageRoof: 3 }),
            ...clearings(kept, 3),
        ]);
        dressRock(context, cave, trails, {
            goat: 0.3,
            spires: [random.integer(2, 4), random.integer(10, 16)],
            stones: random.integer(6, 10),
            seams: random.integer(1, 3),
            figures: random.integer(1, 2),
            cracks: random.integer(0, 2),
            rills: 1,
            fires: random.integer(0, 1),
        });
        hangChains(context, cave, random.integer(1, 3));
    },
};

/** The way out of the rock at `spot`, level, and the point `aside` along the rock from it and a finger's breadth clear. */
const alongRock = (
    cave: Cave,
    spot: RockSpot,
): { out: Vec2; at: (height: number, aside: number) => Vec3 | undefined } => {
    const length = Math.hypot(spot.normal[0], spot.normal[2]) || 1;
    const out: Vec2 = [spot.normal[0] / length, spot.normal[2] / length];
    const at = (height: number, aside: number): Vec3 | undefined => {
        const [x, y, z] = spot.position;
        const wall = cave.wallAt(
            { position: [x - out[1] * aside, y, z + out[0] * aside], normal: spot.normal },
            Math.max(height, 0.2),
        );
        return wall && [wall.position[0] + out[0] * 0.1, height, wall.position[2] + out[1] * 0.1];
    };
    return { out, at };
};

/** How far the rock may jut from one row of a lava fall to the next. */
const longestLeap = 0.7;
const leapOf = (from: Vec3, to: Vec3): number => Math.hypot(to[0] - from[0], to[2] - from[2]);

/**
 * Lava falling down the rock of `cave` behind `spot` from `to` above the floor to `from`, a sheet `half` as wide at its
 * foot and wider the higher it is, wrapped round every bulge.
 */
const fallLava = (context: ChunkContext, cave: Cave, spot: RockSpot, [from, to]: Vec2, half: number): void => {
    const { out, at } = alongRock(cave, spot);
    const rowAt = (height: number) =>
        [-1, -0.5, 0, 0.5, 1].map((part) => at(height, part * (half + Math.max(height, 0) * 0.045)));
    let below = rowAt(from);
    for (let height = 0.2; height < to; height += 0.4) {
        const above = rowAt(height);
        for (let column = 0; column + 1 < above.length; column++) {
            const [a, b, c, d] = [below[column], below[column + 1], above[column + 1], above[column]];
            // Where the rock juts out over it, the lava springs from beneath.
            if (!a || !b || !c || !d || leapOf(a, d) > longestLeap || leapOf(b, c) > longestLeap) return;

            context.mesh.quad('lavaFall', [a, b, c, d], [out[0], 0, out[1]]);
        }
        below = above;
    }
};

/**
 * A rill of lava finding its way down the rock of `cave` behind `spot` from `to` above the floor to `from`, now thick and
 * now a thread, `half` as wide at its thickest.
 */
export const runRill = (context: ChunkContext, cave: Cave, spot: RockSpot, [from, to]: Vec2, half: number): void => {
    const { out, at } = alongRock(cave, spot);
    const sample = (height: number): [Vec3, Vec3] | undefined => {
        const middle = at(height, 0);
        if (!middle) return undefined;

        const sway = Math.sin(height * 1.9 + spot.position[0] * 5) * 0.12;
        const across = (side: 1 | -1): Vec3 => {
            const reach = sway + side * half * (0.55 + 0.45 * Math.sin(height * 4.3 + side + spot.position[2] * 7));
            return [middle[0] - out[1] * reach, height, middle[2] + out[0] * reach];
        };
        return [across(-1), across(1)];
    };
    let below = sample(from);
    for (let height = from + 0.3; height < to && below; height += 0.2) {
        const above = sample(height);
        if (above) context.mesh.quad('lavaRill', [below[0], below[1], above[1], above[0]], [out[0], 0, out[1]]);
        below = above;
    }
};

/**
 * Lava pouring down the rock of `cave` from as high as it reaches under `roof`, into a pool at its foot,
 * the glow of it lighting the vault. Returns whether a wall had room for it.
 */
const pourLava = (context: ChunkContext, cave: Cave, roof: number, scale = 1): boolean => {
    const { random, placement, size } = context;
    const radii: Vec2 = [random.range(1.9, 2.4) * scale, random.range(1.5, 1.9) * scale];
    for (const spot of cave.wallSpots(60, [1.4, 2.4])) {
        const foot = cave.wallAt(spot, 0.2);
        if (!foot || Math.abs(spot.normal[1]) > 0.35) continue;

        const out = Math.hypot(foot.normal[0], foot.normal[2]) || 1;
        const [ux, uz] = [foot.normal[0] / out, foot.normal[2] / out];
        const before = (reach: number, across: number): Vec2 => [
            foot.position[0] + ux * reach - uz * across,
            foot.position[2] + uz * reach + ux * across,
        ];
        const center = before(radii[1] * 0.55, 0);
        // The pool runs in under the rock, which has taken its floor already: only what shows of it need be free.
        const shown = [0.8, 1.4, 2].flatMap((reach) =>
            [-1.5, -0.75, 0, 0.75, 1.5].map((across) => before(Math.max(reach * scale, 0.7), across * scale)),
        );
        if (!shown.every((at) => placement.isFree(rectAround(at, 0.3), { borderMargin: 0 }))) continue;

        const outline = ragged(context, center, radii, { turn: Math.atan2(uz, ux) + Math.PI / 2 });
        const inside = (value: number): number => clamp(value, 0.15, size - 0.15);
        placement.reserve(rectAround(center, radii[0]));
        sinkLava(
            context,
            outline.map(([x, z]): Vec2 => [inside(x), inside(z)]),
            1.8,
        );
        glowOver(context, [[center[0] + ux * 0.8, 2.2, center[1] + uz * 0.8]], 45);
        glowOver(context, [[center[0], 0.8, center[1]]], 28);
        fallLava(context, cave, spot, [-brimMeters, roof - 1], 0.7 * scale);
        return true;
    }
    return false;
};

/**
 * Lava pouring down the rock of a chamber into a pool at its foot, the glow of it on the whole vault and the
 * heat against your face.
 */
const lavaFall: Archetype = {
    zone: 'hell',
    label: 'Lava fall',
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        const roof = random.range(8.5, 11);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 1.5);
        const trails = layTrails(context, hub, 0.9);
        const cave = carve(context, chamberWithPassages(context, { hub, trails, roof, passageRoof: 3 }));
        pourLava(context, cave, roof) || pourLava(context, cave, roof, 0.7) || pourLava(context, cave, roof, 0.5);
        dressRock(context, cave, trails, {
            goat: 0.35,
            spires: [random.integer(2, 4), random.integer(8, 12)],
            stones: random.integer(6, 10),
            seams: 1,
            thorns: random.integer(2, 4),
            figures: random.integer(1, 3),
            cracks: random.integer(1, 2),
            rills: random.integer(1, 2),
            fires: random.integer(0, 1),
        });
        hangChains(context, cave, random.integer(1, 2));
    },
};

/**
 * A hall of cages: iron cages hung in ranks from a low roof, all at one height, some with what was left in them,
 * fires burning on the floor beneath those the ways leave room under.
 */
const cageHall: Archetype = {
    zone: 'hell',
    label: 'Cage hall',
    weight: 2,
    build: (context) => {
        const { random, placement } = context;
        const roof = random.range(6, 8);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 0.6);
        const trails = layTrails(context, hub, 0.9);
        const cave = carve(context, chamberWithPassages(context, { hub, trails, roof, passageRoof: 3, inset: 1.4 }));
        const [bottom, height] = [random.range(2.3, 2.8), random.range(1.2, 1.6)];
        const places = [3.2, 5.6, 8, 10.4, 12.8].flatMap((x) => [4, 8, 12].map((z): Vec2 => [x, z]));
        let lit = 2;
        for (const at of random.shuffle(places)) {
            const top = cave.roofAt(at);
            if (top === undefined || top < bottom + 2.4) continue;

            addHangingCage(context, at, { top: top + 0.1, bottom, height, radius: 0.4 });
            if (placement.claim(rectAround(at, 0.75))) addFirePit(context, { position: at, turns: 0 }, 0.55, lit-- > 0);
        }
        hangChains(context, cave, random.integer(5, 9));
        dressRock(context, cave, trails, {
            goat: 0.5,
            stones: random.integer(6, 10),
            scratches: random.integer(2, 4),
            dimMouths: true,
        });
    },
};

/**
 * A hall of fire pits under a low, smoky vault: great hearths burning in a ring with no one to tend them, the heat
 * shaking the air and the damned kneeling round them.
 */
const firePits: Archetype = {
    zone: 'hell',
    label: 'Fire pits',
    weight: 2.4,
    build: (context) => {
        const { random, placement } = context;
        const roof = random.range(4.5, 6.5);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 0.6);
        const trails = layTrails(context, hub, 0.9);
        const cave = carve(context, chamberWithPassages(context, { hub, trails, roof, passageRoof: 3, inset: 1.4 }));
        // A ring of hearths, all of one size, wherever the ways leave room for one; two of them throw light.
        let lit = 2;
        for (let pit = 0; pit < 12; pit++) {
            const angle = (pit / 12) * Math.PI * 2;
            const at = [3.7, 4.4, 5.1]
                .map((reach): Vec2 => [hub[0] + Math.cos(angle) * reach, hub[1] + Math.sin(angle) * reach])
                .find((each) => placement.claim(rectAround(each, 0.95)));
            if (at) addFirePit(context, { position: at, turns: 0 }, 0.8, lit-- > 0);
        }
        hangChains(context, cave, random.integer(1, 3));
        dressRock(context, cave, trails, {
            goat: 0.5,
            spires: [random.integer(3, 6), random.integer(10, 16)],
            stones: random.integer(6, 10),
            damned: random.integer(1, 2),
            dimMouths: true,
        });
    },
};

/**
 * A gate in the rock: a great door of black iron under a lintel at the far end of a chamber, a red crack of
 * light between its leaves, two of the damned twice a body's height writhing either side of it, and more
 * of them sunk in the walls with their arms reaching out.
 */
const ironGate: Archetype = {
    zone: 'hell',
    label: 'Iron gate',
    weight: 1.2,
    build: (context) => {
        const { random } = context;
        const roof = random.range(9, 11);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 1.5);
        const trails = layTrails(context, hub, 0.9);
        const cave = carve(context, chamberWithPassages(context, { hub, trails, roof }));
        const distance = ({ position }: { position: Vec3 }) => Math.hypot(position[0] - hub[0], position[2] - hub[1]);
        const [far] = cave
            .wallSpots(80, [1.8, 2.4])
            .filter(({ normal }) => Math.abs(normal[1]) < 0.3)
            .sort((a, b) => distance(b) - distance(a));
        if (far) {
            addIronDoor(context, far, [random.range(3, 3.6), random.range(4.2, 5)]);
            const out = Math.hypot(far.normal[0], far.normal[2]) || 1;
            const [ux, uz] = [far.normal[0] / out, far.normal[2] / out];
            for (const side of [-1, 1]) {
                const beside = (reach: number, across: number): Vec2 => [
                    far.position[0] + ux * reach - uz * side * across,
                    far.position[2] + uz * reach + ux * side * across,
                ];
                colossusNear(context, cave, beside(1.6, 4.2), random.range(1.8, 2.2));
            }
        }
        dressRock(context, cave, trails, {
            goat: 0.5,
            stones: random.integer(6, 10),
            scratches: random.integer(3, 5),
            figures: random.integer(2, 4),
            bones: random.integer(2, 3),
            thorns: random.integer(2, 4),
            cracks: random.integer(1, 2),
            fires: trails.length,
        });
        hangChains(context, cave, random.integer(2, 4));
    },
};

/**
 * A squeeze: the rock closing in until the passage is a shoulder's width and the roof a hand over your head,
 * seams of glowing stone down its walls, the crust cracked open underfoot and the heat pressing in from
 * every side.
 */
const hotSqueeze: Archetype = {
    zone: 'hell',
    label: 'Hot squeeze',
    weight: 2.2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(1.05, 1.2);
        const roof = random.range(2.7, 3.1);
        const hub: Vec2 = [size / 2 + random.range(-3, 3), size / 2 + random.range(-3, 3)];
        const trails = layTrails(context, hub, half);
        const cave = carve(
            context,
            [...passagesAlong(trails, half, roof), chamberAt(context, hub, roof + 0.4, size / 2 - 2)],
            'close',
        );
        dressRock(context, cave, trails, {
            stones: random.integer(3, 6),
            seams: random.integer(4, 6),
            scratches: random.integer(1, 3),
            figures: random.integer(1, 2),
            cracks: random.integer(1, 2),
            fires: random.integer(1, 2),
            rills: random.integer(0, 1),
        });
    },
};

/**
 * A warren: low, hot burrows twisting off one another, some looping back and some ending in a pocket where
 * one of the damned waits in the dark, the walls seamed with fire and scored with claws.
 */
const hellWarren: Archetype = {
    zone: 'hell',
    label: 'Warren',
    weight: 2.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(1.05, 1.25);
        const roof = random.range(2.8, 3.2);
        const hub = hubOf(context, 3);
        const trails = layTrails(context, hub, half);
        const burrows: CaveSpace[] = [];
        const ends: Vec2[] = [];
        for (let burrow = random.integer(2, 4); burrow > 0 && trails.length; burrow--) {
            const { points } = random.pick(trails);
            const from = points[random.integer(0, points.length - 1)];
            const to = anywhere(context, 2.8);
            const bend: Vec2 = [
                (from[0] + to[0]) / 2 + random.range(-2, 2),
                (from[1] + to[1]) / 2 + random.range(-2, 2),
            ];
            burrows.push({ kind: 'passage', points: [from, bend, to], half: half * 0.9, roof });
            burrows.push({
                kind: 'chamber',
                center: to,
                radii: [1.7, 1.4],
                turn: random.range(0, Math.PI),
                roof: roof + 0.5,
            });
            ends.push(to);
        }
        const cave = carve(
            context,
            [...passagesAlong(trails, half, roof), chamberAt(context, hub, roof + 0.6, size / 2 - 2.2), ...burrows],
            'close',
        );
        for (const end of ends.slice(0, 2)) if (random.chance(0.5)) damnedAt(context, cave, end);
        dressRock(context, cave, trails, {
            stones: random.integer(4, 7),
            seams: random.integer(4, 7),
            scratches: random.integer(2, 4),
            figures: random.integer(1, 3),
            bones: random.integer(1, 2),
            cracks: random.integer(1, 3),
            fires: random.integer(1, 2),
        });
    },
};

/**
 * An inferno: a hall so high its vault is lost in smoke, a broad river of lava running through it, more
 * pouring down its walls, the crust either side cracked with fire, a colossus of the damned writhing beside
 * the bridge and thorns of basalt raking out of the rock overhead.
 */
const infernoHall: Archetype = {
    zone: 'hell',
    label: 'Inferno',
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        buildLavaChannel(context, {
            depth: [2.2, 3],
            bridge: 'rock',
            deep: false,
            hall: {
                dressing: {
                    spires: [random.integer(3, 6), random.integer(14, 22)],
                    stones: random.integer(8, 12),
                    seams: random.integer(2, 4),
                    figures: random.integer(2, 3),
                    damned: random.integer(1, 2),
                    goat: 0.8,
                    thorns: random.integer(3, 6),
                    cracks: random.integer(6, 9),
                    bones: random.integer(1, 3),
                    rills: random.integer(1, 2),
                    fires: 1,
                },
                furnish: (cave, hub, roof) => {
                    colossusNear(context, cave, hub, random.range(2.4, 3.2));
                    pourLava(context, cave, roof);
                    glowOver(context, [[size / 2, roof * 0.6, size / 2]], 60);
                },
            },
        });
    },
};

/**
 * A shaft ringed with fires, a stair winding down it past the glow of lava far below, which lights the rock
 * of its walls red and is seen in cracks.
 */
const hellDescent: Archetype = {
    zone: 'hell',
    label: 'The descent',
    holdsOddities: false,
    weight: 1.6,
    takesStairs: false,
    descender: { weight: 3, drops: [4.5, 27] },
    build: (context) =>
        buildSinkhole(context, {
            lamp: 'fireGlow',
            furnish: ({ cave, pit, depth, trails }) => {
                const { random } = context;
                const [cx, cz] = [(pit.x0 + pit.x1) / 2, (pit.z0 + pit.z1) / 2];
                glowOver(
                    context,
                    [-4, -10, -18].filter((level) => -level < depth).map((y): Vec3 => [cx, y, cz]),
                    80,
                );
                for (let seam = 0; seam < 3; seam++) {
                    const position: Vec3 = [
                        random.range(pit.x0 + 1, pit.x1 - 1),
                        -random.range(1.5, Math.max(2, depth - 1)),
                        pit.z0 + 0.03,
                    ];
                    addLavaSeam(context, { position, normal: [0, 0, 1] }, random.range(1, 2.5));
                }
                spires(context, cave, [0, random.integer(8, 12)]);
                dressRock(context, cave, trails, { stones: random.integer(6, 10), bones: random.integer(1, 2) });
            },
        }),
};

/** A slope of fallen slag banked into a stair up to the ledge where hell goes on, fires burning above it. */
const slagFall: Archetype = {
    zone: 'hell',
    label: 'Slag fall',
    weight: 0,
    connector: 2,
    build: (context) =>
        buildRockfall(context, {
            lamp: 'fireGlow',
            furnish: ({ cave, trails }) => {
                const { random, placement } = context;
                for (let boulder = random.integer(3, 6); boulder > 0; boulder--) {
                    const at = anywhere(context, 2);
                    const radius = random.range(0.4, 1.1);
                    if (placement.claim(rectAround(at, radius + 0.4))) addBoulder(context, at, radius, 'hellBasalt');
                }
                dressRock(context, cave, trails, {
                    spires: [random.integer(1, 3), random.integer(6, 10)],
                    stones: random.integer(6, 10),
                    bones: random.integer(1, 2),
                    seams: 1,
                });
            },
        }),
};

export const hellArchetypes = {
    lavaRiver,
    lavaAbyss,
    lavaLake,
    lavaFall,
    cageHall,
    firePits,
    ironGate,
    hotSqueeze,
    hellWarren,
    infernoHall,
    hellDescent,
    slagFall,
} satisfies Record<string, Archetype>;
