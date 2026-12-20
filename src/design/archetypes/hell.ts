import type { ChunkContext } from '../../construction/ChunkContext';
import type { Cave, CaveSpace } from '../../construction/elements/caveHollow';
import { addPathGuard, addSlab } from '../../construction/elements/organic';
import { addFissure, discKeepout, type Keepout, ragged, rectKeepout } from '../../construction/elements/rock';
import {
    addBonePile,
    addChain,
    addFirePit,
    addHangingCage,
    addHookChain,
    addIronBrazier,
    addIronDoor,
    addLavaSeam,
    addReachingFigure,
    addScratches,
    addSpikeRack,
    addStandingCage,
    addWallFire,
} from '../../construction/props/hellProps';
import {
    addBoulder,
    addPlankBridge,
    addRockBlob,
    addStalactite,
    addStalagmite,
} from '../../construction/props/rockProps';
import { boundsOf } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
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
    hollow,
    hubOf,
    mouthLamps,
    outlineOf,
    passagesAlong,
    pillars,
    scree,
} from './cave';
import { type AxisFrame, anyWay, layTrails, type Trail } from './recipes';

/**
 * Hell: the caves' rock gone hot. It is hollowed as the caves are, and lit by lava and by fires no one
 * tends; chains hang from the roof, and the way goes down.
 */

const fire = { kind: 'fire' } as const satisfies LightBehavior;

/** The colour of lava's light. */
const lavaLight = 0xff5a14;

/** How a hot hollow is dressed once it is carved: each is a count, and left out means none. */
type Dressing = {
    /** Spikes of basalt standing from the floor and hanging from the roof, at most this many of each. */
    spires?: Vec2;
    stones?: number;
    seams?: number;
    scratches?: number;
    figures?: number;
    bones?: number;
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

/** A fire bolted to the rock at each mouth, then whatever else `dressing` asks of the walls and the floor. */
const dressRock = (context: ChunkContext, cave: Cave, trails: readonly Trail[], dressing: Dressing = {}): void => {
    const { random, placement, size } = context;
    mouthLamps(context, cave, trails, (spot) => addWallFire(context, spot));
    scree(context, cave, dressing.stones ?? 6);
    if (dressing.spires) spires(context, cave, dressing.spires);
    for (const spot of cave.wallSpots(dressing.seams ?? 0, [0.6, 2.4]))
        addLavaSeam(context, spot, random.range(0.9, 1.6));
    for (const spot of cave.wallSpots(dressing.scratches ?? 0, [0.9, 1.9])) addScratches(context, spot);
    for (const spot of cave.wallSpots(dressing.figures ?? 0, [0.5, 1.4])) addReachingFigure(context, spot);
    for (let pile = dressing.bones ?? 0; pile > 0; pile--) {
        const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (placement.claim(rectAround(at, 0.8))) addBonePile(context, anyWay(random, at), random.range(0.35, 0.75));
    }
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
const glowOver = (context: ChunkContext, at: readonly Vec3[], candela: number): void => {
    for (const [x, y, z] of at) context.addLight([x, y, z], { color: lavaLight, candela, behavior: fire });
};

/** A brazier at `at` where the floor is free, set to face any way. */
const brazierAt = (context: ChunkContext, at: Vec2): void => {
    if (context.placement.claim(rectAround(at, 0.7))) addIronBrazier(context, anyWay(context.random, at));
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

/** How a channel of lava lies: how far below the floor it glows, how it is crossed, and whether it is bottomless. */
type Channel = { depth: Vec2; bridge: 'rock' | 'iron'; deep: boolean };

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
const buildLavaChannel = (context: ChunkContext, { depth: depths, bridge, deep }: Channel): void => {
    const { random, size } = context;
    const roof = random.range(7.5, 10);
    context.raiseCeiling(roof + 1.2);
    const width = random.range(3.2, 4.2);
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
        });
        addPathGuard(context, outline, 0, {
            closed: true,
            style: 'parapet',
            material: 'hellBasalt',
            height: 0.85,
            gaps,
        });
        const [from, to] = [frame.point(bridgeAt, across - 1), frame.point(bridgeAt, across + width + 1)];
        if (bridge === 'iron') {
            addPlankBridge(context, from, to, half * 2, 'iron');
        } else {
            const deck = frame.rect([bridgeAt - half, bridgeAt + half], [across - 1, across + width + 1]);
            addSlab(context, outlineOf(deck), 0, {
                thickness: 0.7,
                material: 'hellBasalt',
                guard: { style: 'parapet', material: 'hellBasalt', height: 0.85 },
                openEdges: [edgeFacing[frame.startSide], edgeFacing[frame.endSide]],
            });
        }
        glowOver(
            context,
            [0.2, 0.5, 0.8].map((share): Vec3 => {
                const [x, z] = frame.point(span[0] + share * (span[1] - span[0]), across + width / 2);
                return [x, 0.8, z];
            }),
            deep ? 30 : 22,
        );
        if (deep)
            glowOver(
                context,
                [-6, -14, -24].map((y): Vec3 => [hub[0], y, hub[1]]),
                90,
            );
        const wall = crackInset(false);
        const stopsShort = span[0] > wall + 0.01 || span[1] < size - wall - 0.01;
        kept.push(rectKeepout(boundsOf(outline), 2.4), discKeepout(from, 1.7), discKeepout(to, 1.7));
        spaces.push(...clearings(chasmLips(frame, size, across, width, stopsShort), 3.2));
    }
    const [long, wide] = [size / 2 - 2, width / 2 + 2.8];
    const cave = hollow(context, [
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
    if (span) {
        brazierAt(context, frame.point(bridgeAt + 1.9, across - 1.4));
        brazierAt(context, frame.point(bridgeAt - 1.9, across + width + 1.4));
    }
    hangChains(context, cave, random.integer(3, 6));
    dressRock(context, cave, trails, {
        spires: [random.integer(2, 5), random.integer(8, 14)],
        stones: random.integer(6, 10),
        seams: random.integer(1, 2),
        bones: random.integer(1, 2),
    });
};

/**
 * A river of lava in a channel across a long chamber, glowing a body's length below the floor, lipped in
 * basalt, crossed by a natural bridge of rock or an iron one hung with chain.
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
        const { random, placement } = context;
        const roof = random.range(5.5, 7.5);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 2);
        const trails = layTrails(context, hub, 0.9);
        const radii: Vec2 = [random.range(3.6, 4.6), random.range(2.6, 3.4)];
        const kept: Keepout[] = [];
        let center: Vec2 | undefined;
        for (let attempt = 0; attempt < 16 && !center; attempt++) {
            const at = anywhere(context, 5.5);
            if (placement.claim(rectAround(at, radii[0] + 1.3))) center = at;
        }
        if (center) {
            const outline = ragged(context, center, radii, { turn: random.range(0, Math.PI) });
            addFissure(context, outline, { depth: 1.8, wall: 'hellBasalt', bed: 'hellBasalt', water: 'lava' });
            addPathGuard(context, outline, 0, { closed: true, style: 'parapet', material: 'hellBasalt', height: 0.85 });
            kept.push(rectKeepout(boundsOf(outline), 0.8));
            for (let islet = random.integer(2, 4); islet > 0; islet--) {
                const reach = random.range(0.4, 0.8);
                addRockBlob(
                    context,
                    [
                        center[0] + random.range(-radii[0], radii[0]) * 0.45,
                        -1.1,
                        center[1] + random.range(-radii[1], radii[1]) * 0.45,
                    ],
                    [reach, 0.55, reach * 0.8],
                    'hellBasalt',
                );
            }
            glowOver(
                context,
                [-0.45, 0, 0.45].map((share): Vec3 => [center[0] + share * radii[0], 0.8, center[1]]),
                28,
            );
        }
        const cave = hollow(context, [
            ...chamberWithPassages(context, { hub: center ?? hub, trails, roof, inset: 2 }),
            ...clearings(kept, 3),
        ]);
        dressRock(context, cave, trails, {
            spires: [random.integer(2, 4), random.integer(10, 16)],
            stones: random.integer(6, 10),
            seams: random.integer(0, 2),
        });
        hangChains(context, cave, random.integer(1, 3));
    },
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
        const { random, placement } = context;
        const roof = random.range(8.5, 11);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 1.5);
        const trails = layTrails(context, hub, 0.9);
        const cave = hollow(context, chamberWithPassages(context, { hub, trails, roof }));
        const radii: Vec2 = [random.range(1.9, 2.4), random.range(1.5, 1.9)];
        for (const spot of cave.wallSpots(60, [1.4, 2.4])) {
            const foot = cave.wallAt(spot, 0.2);
            if (!foot || Math.abs(spot.normal[1]) > 0.35) continue;

            const out = Math.hypot(foot.normal[0], foot.normal[2]) || 1;
            const [ux, uz] = [foot.normal[0] / out, foot.normal[2] / out];
            const center: Vec2 = [foot.position[0] + ux * radii[1] * 0.55, foot.position[2] + uz * radii[1] * 0.55];
            if (!placement.claim(rectAround(center, radii[0] + 0.5))) continue;

            const outline = ragged(context, center, radii, { turn: Math.atan2(uz, ux) + Math.PI / 2 });
            addFissure(context, outline, { depth: 1.8, wall: 'hellBasalt', bed: 'hellBasalt', water: 'lava' });
            addPathGuard(context, outline, 0, { closed: true, style: 'parapet', material: 'hellBasalt', height: 0.85 });
            glowOver(context, [[center[0] + ux * 0.8, 2.2, center[1] + uz * 0.8]], 45);
            glowOver(context, [[center[0], 0.8, center[1]]], 28);
            const face: Vec3[] = [[foot.position[0] + ux * 0.1, -1, foot.position[2] + uz * 0.1]];
            for (let height = 0.2; height < roof - 1; height += 0.9) {
                const wall = cave.wallAt(spot, height);
                if (!wall) break;

                face.push([wall.position[0] + ux * 0.1, height, wall.position[2] + uz * 0.1]);
            }
            const across = (at: Vec3, reach: number): Vec3 => [at[0] - uz * reach, at[1], at[2] + ux * reach];
            for (let step = 0; step + 1 < face.length; step++) {
                const [a, b] = [face[step], face[step + 1]];
                const [wa, wb] = [0.55 + step * 0.04, 0.55 + (step + 1) * 0.04];
                context.mesh.quad(
                    'lavaFall',
                    [across(a, -wa), across(a, wa), across(b, wb), across(b, -wb)],
                    [ux, 0, uz],
                );
            }
            break;
        }
        dressRock(context, cave, trails, {
            spires: [random.integer(2, 4), random.integer(8, 12)],
            stones: random.integer(6, 10),
            seams: 1,
        });
        hangChains(context, cave, random.integer(1, 2));
    },
};

/**
 * A hall of cages: iron cages hung from the roof on chains over the dark, some with what was left in them,
 * others standing on the floor with their doors open, racks of spikes, hooks, and fires at the mouths.
 */
const cageHall: Archetype = {
    zone: 'hell',
    label: 'Cage hall',
    weight: 2,
    build: (context) => {
        const { random, placement } = context;
        const roof = random.range(8.5, 11);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 1.5);
        const trails = layTrails(context, hub, 0.9);
        const cave = hollow(context, [
            ...chamberWithPassages(context, { hub, trails, roof }),
            ...pillars(context, random.integer(0, 2)),
        ]);
        for (let cage = random.integer(3, 6); cage > 0; cage--) {
            const at = anywhere(context, 2.5);
            const top = cave.roofAt(at);
            const bottom = random.range(2.5, 4.5);
            if (top === undefined || top < bottom + 3) continue;

            addHangingCage(context, at, {
                top: top + 0.1,
                bottom,
                height: random.range(1.2, 1.7),
                radius: random.range(0.32, 0.46),
            });
        }
        for (let cage = random.integer(1, 2); cage > 0; cage--) {
            const at = anywhere(context, 2.5);
            if (placement.claim(rectAround(at, 1.1))) addStandingCage(context, anyWay(random, at));
        }
        for (let rack = random.integer(1, 3); rack > 0; rack--) {
            const at = anywhere(context, 2.5);
            if (placement.claim(rectAround(at, 1.2))) addSpikeRack(context, anyWay(random, at), random.range(1.5, 2.2));
        }
        for (let brazier = random.integer(1, 2); brazier > 0; brazier--) brazierAt(context, anywhere(context, 2.5));
        hangChains(context, cave, random.integer(4, 8));
        dressRock(context, cave, trails, {
            stones: random.integer(6, 10),
            scratches: random.integer(2, 4),
            figures: random.integer(0, 2),
            bones: random.integer(2, 4),
        });
    },
};

/**
 * A hall of fire pits: great hearths burning in rings of blackened stone with no one to tend them, braziers
 * between, the heat shaking the air and sparks climbing into the vault.
 */
const firePits: Archetype = {
    zone: 'hell',
    label: 'Fire pits',
    weight: 2.4,
    build: (context) => {
        const { random, placement } = context;
        const roof = random.range(8, 10.5);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 1.5);
        const trails = layTrails(context, hub, 0.9);
        const cave = hollow(context, [
            ...chamberWithPassages(context, { hub, trails, roof }),
            ...pillars(context, random.integer(1, 3)),
        ]);
        for (let pit = random.integer(3, 5); pit > 0; pit--) {
            const at = anywhere(context, 2.8);
            const radius = random.range(0.6, 1.1);
            if (placement.claim(rectAround(at, radius + 0.9))) addFirePit(context, anyWay(random, at), radius);
        }
        for (let brazier = random.integer(1, 2); brazier > 0; brazier--) brazierAt(context, anywhere(context, 2.5));
        hangChains(context, cave, random.integer(1, 3));
        dressRock(context, cave, trails, {
            spires: [random.integer(3, 6), random.integer(10, 16)],
            stones: random.integer(8, 14),
            scratches: random.integer(1, 3),
            bones: random.integer(2, 4),
        });
    },
};

/**
 * A gate in the rock: a great door of black iron under a lintel at the far end of a chamber, a red crack of
 * light between its leaves, figures of grey stone sunk in the walls with their arms reaching out.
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
        const cave = hollow(context, chamberWithPassages(context, { hub, trails, roof }));
        const distance = ({ position }: { position: Vec3 }) => Math.hypot(position[0] - hub[0], position[2] - hub[1]);
        const [far] = cave
            .wallSpots(80, [1.8, 2.4])
            .filter(({ normal }) => Math.abs(normal[1]) < 0.3)
            .sort((a, b) => distance(b) - distance(a));
        if (far) {
            addIronDoor(context, far, [random.range(3, 3.6), random.range(4.2, 5)]);
            const out = Math.hypot(far.normal[0], far.normal[2]) || 1;
            const [ux, uz] = [far.normal[0] / out, far.normal[2] / out];
            for (const side of [-1, 1])
                brazierAt(context, [
                    far.position[0] + ux * 1.6 - uz * side * 2.6,
                    far.position[2] + uz * 1.6 + ux * side * 2.6,
                ]);
        }
        dressRock(context, cave, trails, {
            stones: random.integer(6, 10),
            scratches: random.integer(3, 5),
            figures: random.integer(4, 7),
            bones: random.integer(2, 3),
        });
        hangChains(context, cave, random.integer(2, 4));
    },
};

/**
 * A squeeze: the rock closing in until the passage is a shoulder's width and the roof a hand over your head,
 * seams of glowing stone down its walls and the heat pressing in from every side.
 */
const hotSqueeze: Archetype = {
    zone: 'hell',
    label: 'Hot squeeze',
    weight: 2.2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(1.05, 1.2);
        const roof = random.range(2.7, 3.1);
        const hub: Vec2 = [size / 2 + random.range(-3, 3), size / 2 + random.range(-3, 3)];
        const trails = layTrails(context, hub, half);
        const cave = hollow(context, [
            ...passagesAlong(trails, half, roof),
            chamberAt(context, hub, roof + 0.6, size / 2 - 2),
        ]);
        dressRock(context, cave, trails, {
            stones: random.integer(3, 6),
            seams: random.integer(3, 5),
            scratches: random.integer(1, 3),
            figures: random.integer(0, 1),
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
    hellDescent,
    slagFall,
} satisfies Record<string, Archetype>;
