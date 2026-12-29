import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import {
    type Cave,
    type CaveOptions,
    type CaveSpace,
    carveCave,
    type RockSpot,
} from '../../construction/elements/caveHollow';
import { addFall } from '../../construction/elements/fallingWater';
import { addIcicles } from '../../construction/elements/ice';
import { addBulb, addGlow, glowColorOf } from '../../construction/elements/lighting';
import { addSunShaft } from '../../construction/elements/lightVolumes';
import { addSlab, polar } from '../../construction/elements/organic';
import {
    addFissure,
    addRockPool,
    discKeepout,
    type Keepout,
    type RockPoolOptions,
    ragged,
    rectKeepout,
} from '../../construction/elements/rock';
import { paintRock } from '../../construction/elements/rockArt';
import { addSnowdrift } from '../../construction/elements/snowpack';
import { addFlight } from '../../construction/elements/stairs';
import {
    addBrokenRing,
    addPillarShaft,
    addWindingShaft,
    type WindingShaft,
    type WindingShaftOptions,
} from '../../construction/elements/windingShaft';
import { addFern } from '../../construction/props/forestProps';
import { addFirePit } from '../../construction/props/hellProps';
import {
    addBatRoost,
    addBoulder,
    addCrystalCluster,
    addDripstoneColumn,
    addFloodLamp,
    addFlowstoneDrape,
    addGuanoMound,
    addHungLamp,
    addLampPost,
    addLeaningTools,
    addMineCart,
    addMineRails,
    addMineTimber,
    addMossPatch,
    addPlankBridge,
    addRimstonePool,
    addRockBlob,
    addRowBoat,
    addSodaStraws,
    addStalactite,
    addStalagmite,
    addSteppingSlab,
    addWallLamp,
    type CartLoad,
    type CrystalKind,
    type TimberState,
} from '../../construction/props/rockProps';
import { addFrozenBlock, frozenThings } from '../../construction/props/winterProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rockPictureCells } from '../../materials/wallSheets';
import { boundsOf, distanceBetween } from '../../shared/geometry';
import { hash, SeededRandom } from '../../shared/random';
import { expandRect, rectAround, rectCenter, rectCorners, rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkRecord, Side } from '../../types/world';
import { pieceOf, placePiece } from '../artworks';
import { wingRandom } from '../moods';
import { stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { burrowArchetypes } from './burrows';
import { cavePillarArchetypes } from './cavePillar';
import { glowWormArchetypes } from './glowWorms';
import { climbToTheRest, raisedCeiling, raisedOpeningWithin } from './levels';
import { layRound } from './openCabins';
import {
    type AxisFrame,
    alongHeading,
    askew,
    axisFrame,
    axisFrameTowards,
    fixtureState,
    layTrails,
    pointsOf,
    preferredAxis,
    randomTurns,
    spotsApart,
    type Trail,
} from './recipes';

/**
 * The finishes of a cave's rock, in turn: the zone's upper wall, and the lower wall where it is another,
 * the stone with water running on it. A wing done out in limestone is cut from limestone throughout.
 */
const stoneOf = (context: ChunkContext): MaterialKey[] => {
    const { wallUpper, wallLower } = context.info.zone.materials;
    return wallUpper === wallLower ? [wallUpper] : [wallUpper, wallLower];
};

/** The cave's dry rock, the wet rock, and the floor of the zone as it is finished here. */
export const dryOf = (context: ChunkContext): MaterialKey => stoneOf(context)[0];
export const wetOf = (context: ChunkContext): MaterialKey => stoneOf(context).at(-1) ?? 'caveRockWet';
export const floorOf = (context: ChunkContext): MaterialKey => context.info.zone.materials.floor;

/** A work lamp's state: some of those left in a cave have long since failed, and more flicker. */
export const lampState = (context: ChunkContext, at: Vec2) =>
    fixtureState(context.random, { flickering: 0.2, dead: 0.2 }, context.blackoutAt(at));

/**
 * The state of a lamp that marks the way, at a mouth or lighting the rock. These were strung on a line of
 * their own, so a wing whose power is failing takes fewer of them.
 */
const wayLampState = (context: ChunkContext, at: Vec2) =>
    fixtureState(context.random, { flickering: 0.2, dead: 0.15 }, context.blackoutAt(at) * 0.4);

/**
 * Whether the room beyond an edge is a cave hollowed out as these are, so a passage runs on into it: any
 * cave, and any room of hell that is not a burrow.
 */
const hollowedAlike = (record: ChunkRecord): boolean =>
    record.zone === 'cave'
        ? record.archetype in caveArchetypes
        : record.zone === 'hell' && !(record.archetype in burrowArchetypes);

/** Odds that someone painted a cave's walls, and the most pictures they left. */
const rockArtConfig = { chance: 0.4, most: 3, width: [1.1, 1.9] as Vec2 };

/**
 * Pictures left on the rock at eye height: hands, herds and hunts in ochre in the caves, the same in soot in
 * hell. They draw from a stream of their own, so the cave round them stands as it would without them. `overlooked`
 * paints the caves chance passed over, and only those.
 */
const paintedByHand = (context: ChunkContext, cave: Cave, overlooked = false): void => {
    const { coordinates, worldSeed, record } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'rockArt'));
    if (random.chance(rockArtConfig.chance) === overlooked) return;

    const material = record.zone === 'hell' ? 'sootPictures' : 'rockPictures';
    context.mesh.withoutHolding(() => {
        for (let left = random.integer(1, rockArtConfig.most); left > 0; left--)
            paintRock(
                context,
                cave,
                random,
                material,
                random.pick(rockPictureCells),
                random.range(...rockArtConfig.width),
            );
    });
};

/**
 * Hollows the chunk out of the zone's rock round `spaces`, shaped as `rock` says (see `CaveOptions`), now and then
 * with pictures painted on its walls.
 */
export const hollow = (
    context: ChunkContext,
    spaces: readonly CaveSpace[],
    rock: Pick<CaveOptions, 'rugged' | 'grain'> & { materials?: readonly MaterialKey[] } = {},
): Cave => {
    const cave = carveCave(context, { materials: stoneOf(context), ...rock, spaces, joins: hollowedAlike });
    paintedByHand(context, cave);
    // Rock of its own, such as ice, grows what its room hangs on it.
    if (!rock.materials) hangGrowths(context, cave);
    return cave;
};

/** A passage along each trail, `half` either side of it at the floor and `roof` high. */
export const passagesAlong = (trails: readonly Trail[], half: number, roof: number): CaveSpace[] =>
    trails.map((trail) => ({ kind: 'passage', points: trail.points, half, roof }));

/** Room kept clear up to `roof` round each keepout. */
export const clearings = (keepouts: readonly Keepout[], roof: number): CaveSpace[] =>
    keepouts.map((keepout) => ({ kind: 'clearing', keepout, roof }));

/**
 * A chamber round `center` as wide as the chunk leaves room for, its floor standing back `inset` from the
 * edges, a little askew and never quite round.
 */
export const chamberAt = (context: ChunkContext, center: Vec2, roof: number, inset = 2.4): CaveSpace => {
    const { random, size } = context;
    const room = (along: number) => Math.max(1.6, Math.min(along, size - along) - inset);
    return {
        kind: 'chamber',
        center,
        radii: [room(center[0]) * random.range(0.85, 1), room(center[1]) * random.range(0.85, 1)],
        turn: random.range(-0.3, 0.3),
        roof,
    };
};

/**
 * A chamber round `hub` with passages running in to it along the trails: `roof` high over its middle, the
 * passages `half` wide either side and `passageRoof` high.
 */
export const chamberWithPassages = (
    context: ChunkContext,
    {
        hub,
        trails,
        roof,
        half = 1.3,
        passageRoof = 3.6,
        inset,
    }: { hub: Vec2; trails: readonly Trail[]; roof: number; half?: number; passageRoof?: number; inset?: number },
): CaveSpace[] => [chamberAt(context, hub, roof, inset), ...passagesAlong(trails, half, passageRoof)];

/** Rock left standing in a chamber as pillars, up to `count`, where the floor round them is free. */
export const pillars = (context: ChunkContext, count: number): CaveSpace[] => {
    const { random, size, placement } = context;
    const standing: CaveSpace[] = [];
    for (let attempt = 0; attempt < count * 4 && standing.length < count; attempt++) {
        const center: Vec2 = [random.range(5, size - 5), random.range(5, size - 5)];
        const radius = random.range(0.6, 1.1);
        if (!placement.claim(rectAround(center, radius * 2 + 0.9))) continue;

        standing.push({ kind: 'pillar', center, radius });
    }
    return standing;
};

/** Patches of glow moss on the rock, between `heights` up: the only light that grows here. */
export const mossOn = (context: ChunkContext, cave: Cave, count: number, heights: Vec2): void => {
    for (const { position, normal } of cave.wallSpots(count, heights))
        addMossPatch(
            context,
            [position[0] + normal[0] * 0.03, position[1] + normal[1] * 0.03, position[2] + normal[2] * 0.03],
            normal,
            context.random.range(0.5, 1.1),
        );
};

/**
 * A stalactite hung from the roof over `at`, `length` long at most, its tip kept above the head of anyone
 * walking beneath; none where the point is in the rock.
 */
const stalactiteAt = (context: ChunkContext, cave: Cave, at: Vec2, length: number, radius: number): void => {
    const roof = cave.roofAt(at);
    if (roof === undefined) return;

    const longest = Math.min(length, roof - 2.3);
    if (longest > 0.15) addStalactite(context, at, roof, longest, radius, growthOf(context), cave.roofAt);
};

/** What grows from the rock here: in a cave the wet rock water goes on laying down, in hell the basalt, run and set. */
const growthOf = (context: ChunkContext): MaterialKey =>
    dryOf(context).startsWith('hell') ? 'hellBasalt' : wetOf(context);

/** How thickly the rock of a room grows overhead: clusters of growths, and how long and thick their longest are. */
const growthConfig = { clusters: [9, 13], length: [0.7, 3.4], radius: [0.12, 0.34], companions: [3, 6] } as const;

/**
 * Growths hung from the whole roof in clusters, each a long one with shorter ones crowding round it along a crack in the
 * rock, none low enough to touch. They draw from a stream of their own, so that the room stands as it would without them.
 */
const hangGrowths = (context: ChunkContext, cave: Cave): void => {
    const { coordinates, worldSeed, record } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'growths'));
    const { size } = context;
    const hang = (at: Vec2, length: number, radius: number): void => {
        const roof = cave.roofAt(at);
        // Up a shaft there is no roof to hang from, and over stairs no knowing how high a head goes by.
        if (roof === undefined || roof > context.ceilingHeight - 0.2) return;
        if (!context.clearOfStairs(rectAround(at, 0.5))) return;

        stalactiteAt(context, cave, at, length, radius);
    };
    for (let cluster = random.integer(...growthConfig.clusters); cluster > 0; cluster--) {
        const at: Vec2 = [random.range(0.9, size - 0.9), random.range(0.9, size - 0.9)];
        const [length, radius] = [random.range(...growthConfig.length), random.range(...growthConfig.radius)];
        const crack = random.range(0, Math.PI);
        hang(at, length, radius);
        for (let each = random.integer(...growthConfig.companions); each > 0; each--) {
            const [along, aside] = [random.range(-1.1, 1.1), random.range(-0.3, 0.3)];
            const share = random.range(0.2, 0.75) * (1 - Math.abs(along) * 0.4);
            hang(
                [
                    at[0] + Math.cos(crack) * along - Math.sin(crack) * aside,
                    at[1] + Math.sin(crack) * along + Math.cos(crack) * aside,
                ],
                length * share,
                Math.max(0.045, radius * share),
            );
        }
    }
};

/** Growths standing at the foot of the walls, in twos and threes, up to `count` groups where the floor is free. */
const growAtFoot = (context: ChunkContext, cave: Cave, count: number): void => {
    const { random, placement } = context;
    for (const { position, normal } of cave.wallSpots(count, [0.2, 0.5])) {
        const out = Math.hypot(normal[0], normal[2]) || 1;
        const [ux, uz] = [normal[0] / out, normal[2] / out];
        for (let each = random.integer(1, 3); each > 0; each--) {
            const radius = random.range(0.07, 0.17);
            const [reach, aside] = [radius * 1.1 + random.range(0, 0.2), random.range(-0.45, 0.45)];
            const at: Vec2 = [position[0] + ux * reach - uz * aside, position[2] + uz * reach + ux * aside];
            if (cave.roofAt(at) === undefined || !placement.claim(rectAround(at, radius + 0.06))) continue;

            addStalagmite(context, at, radius * random.range(3, 8), radius, growthOf(context));
        }
    }
};

/** Dripstone on a cave floor and roof: stalagmites in the free floor, stalactites overhead, columns where they met. */
const dripstone = (
    context: ChunkContext,
    cave: Cave,
    { floor, roof, columns }: { floor: number; roof: number; columns: number },
): void => {
    const { random, size, placement } = context;
    for (let column = 0; column < columns; column++) {
        const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        const radius = random.range(0.3, 0.5);
        const top = cave.roofAt(at);
        if (top !== undefined && placement.claim(rectAround(at, radius * 1.8 + 0.4)))
            addDripstoneColumn(context, at, top + 0.3, radius);
    }
    for (let spike = 0; spike < floor; spike++) {
        const at: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const radius = random.range(0.12, 0.38);
        if (placement.claim(rectAround(at, radius + 0.35)))
            addStalagmite(context, at, random.range(0.4, 1) + radius * random.range(3, 7), radius);
    }
    for (let spike = 0; spike < roof; spike++)
        stalactiteAt(
            context,
            cave,
            [random.range(1, size - 1), random.range(1, size - 1)],
            random.range(0.6, 3.5),
            random.range(0.1, 0.4),
        );
};

/**
 * A free square of floor `half` either side of a point, off the ways and as near `hub` as one is found, for the one thing a cave is
 * lit by. Claim it before the rock is carved, and keep the rock off it with {@link clearings}.
 */
const nookBy = (context: ChunkContext, hub: Vec2, half: number): Vec2 | undefined => {
    const { random, size, placement } = context;
    const margin = half + 0.9;
    const tried = Array.from(
        { length: 60 },
        (): Vec2 => [random.range(margin, size - margin), random.range(margin, size - margin)],
    )
        .filter((at) => placement.isFree(rectAround(at, half)) && context.clearOfStairs(rectAround(at, half)))
        .sort((a, b) => distanceBetween(a, hub) - distanceBetween(b, hub));
    return tried.find((at) => placement.claim(rectAround(at, half)));
};

/** The finishes of a pool with tubes burning under its water, all of one colour through a stretch of caves. */
const litPool = (context: ChunkContext): RockPoolOptions => ({
    depth: 0.4,
    rim: 'caveBedLit',
    bed: 'caveBedLit',
    water: 'caveWaterLit',
    tubes: wingRandom(context.info, 'pool light').pick(['poolGlow', 'poolGlowAqua', 'poolGlowAqua', 'poolGlowJade']),
});

/** The glow of a {@link litPool} standing over its water, `candela` strong, for the floor and whoever wades in it. */
const glowOverPool = (context: ChunkContext, outline: readonly Vec2[], candela: number): void => {
    const { tubes } = litPool(context);
    const [x, z] = rectCenter(boundsOf(outline));
    if (tubes) context.addLight([x, 0.7, z], { color: glowColorOf(tubes), candela, behavior: steadyLight });
};

/**
 * A pool lit from under its water, in the nook nearest `hub` with room for one, smaller where there is less: its rect as
 * a keepout.
 */
const glowingPool = (context: ChunkContext, hub: Vec2, radii: Vec2): Keepout[] => {
    for (const shrink of [1, 0.85, 0.72]) {
        const sized: Vec2 = [radii[0] * shrink, radii[1] * shrink];
        const center = nookBy(context, hub, Math.max(...sized) + 0.35);
        if (!center) continue;

        const outline = ragged(context, center, sized, { turn: context.random.range(0, Math.PI) });
        addRockPool(context, outline, litPool(context));
        glowOverPool(context, outline, 7);
        return [rectKeepout(boundsOf(outline), 0.7)];
    }
    return [];
};

/**
 * A work lamp on its pole just off `trail`, near `index` points along it, where someone once set one down
 * to see by. It stands clear of the way the trail keeps, on whichever side the rock leaves room.
 */
const lampBeside = (context: ChunkContext, trail: Trail, index: number): void => {
    const { random, placement } = context;
    const { points } = trail;
    for (let attempt = 0; attempt < 6; attempt++) {
        const at = Math.min(points.length - 2, Math.max(1, index + random.integer(-2, 2)));
        const [a, b] = [points[at - 1], points[at + 1]];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const side = random.chance(0.5) ? 1 : -1;
        const spot: Vec2 = [
            points[at][0] - ((b[1] - a[1]) / length) * 1.45 * side,
            points[at][1] + ((b[0] - a[0]) / length) * 1.45 * side,
        ];
        if (!placement.claim(rectAround(spot, 0.3))) continue;

        addLampPost(context, spot, lampState(context, spot));
        return;
    }
};

/** A work lamp beside one of the trails, somewhere along its middle. */
const lampAlong = (context: ChunkContext, trails: readonly Trail[]): void => {
    const { random } = context;
    const trail = trails.length ? random.pick(trails) : undefined;
    if (trail && trail.points.length >= 14) lampBeside(context, trail, random.integer(6, trail.points.length - 5));
};

/**
 * A light (`fit`: by default a work lamp) bolted to the rock a few metres in from each opening, so that from
 * the middle of a chamber every way on shows as a light, and from the passage the way in does.
 */
export const mouthLamps = (
    context: ChunkContext,
    cave: Cave,
    trails: readonly Trail[],
    fit: (spot: RockSpot) => void = (spot) =>
        addWallLamp(context, spot, wayLampState(context, [spot.position[0], spot.position[2]])),
): void => {
    const spots = cave.wallSpots(trails.length * 24, [1.9, 2.3]);
    for (const trail of trails) {
        if (trail.points.length <= 16) continue;

        const [x, z] = trail.points[context.random.integer(7, 11)];
        const ranges = spots.map(({ position }) => Math.hypot(position[0] - x, position[2] - z));
        const nearest = ranges.indexOf(Math.min(...ranges));
        if (nearest < 0 || ranges[nearest] > 2.4) continue;

        const [spot] = spots.splice(nearest, 1);
        fit(spot);
    }
};

/** How high a floodlight's head stands on its tripod. */
const floodHeight = 1.6;

/**
 * A spot on the rock a floodlight at `head` could light: a wall turned towards it a few metres off, or
 * failing that the vault overhead, off along `heading`.
 */
const floodTarget = (cave: Cave, walls: RockSpot[], head: Vec3, heading: number): Vec3 | undefined => {
    const index = walls.findIndex(({ position, normal }) => {
        const toward: Vec3 = [head[0] - position[0], head[1] - position[1], head[2] - position[2]];
        const range = Math.hypot(...toward);
        const facing = (normal[0] * toward[0] + normal[1] * toward[1] + normal[2] * toward[2]) / range;
        return range > 3.5 && range < 11 && facing > 0.25;
    });
    if (index >= 0) return walls.splice(index, 1)[0].position;

    const under: Vec2 = [head[0] + Math.cos(heading) * 2.5, head[2] + Math.sin(heading) * 2.5];
    const roof = cave.roofAt(under);
    return roof !== undefined && roof > head[1] + 2.5 ? [under[0], roof - 0.1, under[1]] : undefined;
};

/**
 * Work floodlights aimed up at the rock across the chamber at `hub`, so that a patch of wall or vault stands
 * out of the dark and shows how far the chamber goes. Each stands on a tripod where the floor near the hub
 * is free with a metre clear all round, so it never narrows a way past the rock or a drop, and is otherwise
 * bolted high on the rock. Behind coloured `glass` they never fail.
 */
const floodsAcross = (context: ChunkContext, cave: Cave, hub: Vec2, count: number, glass?: MaterialKey): void => {
    const { random, placement } = context;
    const walls = cave.wallSpots(count * 10, [1.8, 4.5]);
    const brackets = cave.wallSpots(count * 4, [2.4, 3.2]);
    for (let flood = 0; flood < count; flood++) {
        let placed = false;
        for (let attempt = 0; attempt < 16 && !placed; attempt++) {
            const heading = random.range(0, Math.PI * 2);
            const away = random.range(1, 5);
            const foot: Vec2 = [hub[0] + Math.cos(heading) * away, hub[1] + Math.sin(heading) * away];
            if (!placement.isFree(rectAround(foot, 0.45)) || !context.isClear(rectAround(foot, 1))) continue;

            const target = floodTarget(cave, walls, [foot[0], floodHeight, foot[1]], heading);
            if (!target || !placement.claim(rectAround(foot, 0.45))) continue;

            addFloodLamp(
                context,
                { kind: 'tripod', foot, height: floodHeight },
                target,
                glass ? 'lit' : wayLampState(context, foot),
                glass,
            );
            placed = true;
        }
        const rock = placed ? undefined : brackets.pop();
        if (!rock) continue;

        const target = floodTarget(cave, walls, rock.position, random.range(0, Math.PI * 2));
        if (target)
            addFloodLamp(
                context,
                { kind: 'bracket', rock },
                target,
                glass ? 'lit' : wayLampState(context, [rock.position[0], rock.position[2]]),
                glass,
            );
    }
};

/**
 * What gathers at the foot of the rock: up to `count` stones broken from the walls and the roof, lying where they fell,
 * and growths standing among them where the rock `grows` any.
 */
export const scree = (context: ChunkContext, cave: Cave, count: number, grows = true): void => {
    const { random, placement } = context;
    if (grows) growAtFoot(context, cave, count);
    for (const { position, normal } of cave.wallSpots(count, [0.15, 0.35])) {
        const radius = random.range(0.12, 0.38);
        const out = Math.hypot(normal[0], normal[2]) || 1;
        const at: Vec2 = [
            position[0] + (normal[0] / out) * radius * 0.7,
            position[2] + (normal[2] / out) * radius * 0.7,
        ];
        if (!placement.claim(rectAround(at, radius * 0.8))) continue;

        addRockBlob(
            context,
            [at[0], radius * 0.35, at[1]],
            [radius * random.range(0.9, 1.4), radius * random.range(0.5, 0.8), radius],
            dryOf(context),
        );
    }
};

/**
 * What every cave is left with once its rock is hung: a lamp at each of its mouths, `floods` floodlights
 * round `hub` aimed at the rock, and `stones` of scree at the foot of the walls, bare of growths where the rock is `barren`.
 */
export const lightTheWay = (
    context: ChunkContext,
    cave: Cave,
    {
        trails,
        hub,
        floods,
        stones,
        barren = false,
    }: { trails: readonly Trail[]; hub: Vec2; floods: number; stones: number; barren?: boolean },
): void => {
    mouthLamps(context, cave, trails);
    floodsAcross(context, cave, hub, floods);
    scree(context, cave, stones, !barren);
};

/** A hub for a chamber's trails, off the middle of the chunk by up to `shift`. */
export const hubOf = (context: ChunkContext, shift = 2.5): Vec2 => [
    context.size / 2 + context.random.range(-shift, shift),
    context.size / 2 + context.random.range(-shift, shift),
];

/** The trail with the most points, if any. */
export const longestTrail = (trails: readonly Trail[]): Trail | undefined =>
    trails.reduce<Trail | undefined>(
        (best, trail) => (!best || trail.points.length > best.points.length ? trail : best),
        undefined,
    );

/** Moss glowing at the foot of each mouth, where a cave keeps no lamps. */
export const mossyMouths = (context: ChunkContext, cave: Cave, trails: readonly Trail[]): void =>
    mouthLamps(context, cave, trails, ({ position, normal }) =>
        addMossPatch(
            context,
            [position[0] + normal[0] * 0.03, position[1] + normal[1] * 0.03, position[2] + normal[2] * 0.03],
            normal,
            1.1,
        ),
    );

/**
 * A cavern: one great chamber under a low-slung vault, rock pillars left standing in it and stalagmites rising to meet the
 * stalactites. A stretch of them is lit by one thing: a fire before painted walls, moss that glows, or a pool with a light
 * under its water.
 */
const cavern: Archetype = {
    zone: 'cave',
    label: 'Cavern',
    weight: 4,
    build: (context) => {
        const { random } = context;
        const drawn = wingRandom(context.info, 'cavern light').weighted({ fire: 2, moss: 1.5, pool: 4 });
        // Under water there is no floor for a fire or a pool of its own, and moss lights the water instead.
        const wanted = context.info.record.flood ? 'moss' : drawn;
        const roof = random.range(8, 11);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 1.5);
        const trails = layTrails(context, hub, 0.9);
        const pool =
            wanted === 'pool' ? glowingPool(context, hub, [random.range(2.2, 2.7), random.range(1.8, 2.2)]) : [];
        const fire = wanted === 'fire' ? nookBy(context, hub, 1.1) : undefined;
        // Moss grows where the ways leave no floor for the rest.
        const light = pool.length || fire ? wanted : 'moss';
        const cave = hollow(context, [
            ...chamberWithPassages(context, { hub, trails, roof }),
            ...clearings(fire ? [...pool, discKeepout(fire, 1.9)] : pool, 4),
            ...pillars(context, random.integer(0, 2)),
        ]);
        if (fire) {
            addFirePit(context, { position: fire, turns: 0 }, 0.6);
            paintedByHand(context, cave, true);
            mouthLamps(context, cave, trails);
        } else mossyMouths(context, cave, trails);
        if (light === 'moss') mossOn(context, cave, random.integer(9, 13), [0.3, 4.5]);
        dripstone(context, cave, {
            floor: random.integer(4, 7),
            roof: random.integer(10, 16),
            columns: random.integer(1, 2),
        });
        scree(context, cave, random.integer(4, 8));
    },
};

/** A cable along a trail under the roof with lamps hung on it, `spacing` points apart, most dead. */
const lampString = (context: ChunkContext, cave: Cave, trail: Trail, spacing: number): void => {
    const { mesh } = context;
    const hung = trail.points
        .filter((_, index) => index % 3 === 0)
        .flatMap((point): Vec3[] => {
            const roof = cave.roofAt(point);
            return roof === undefined ? [] : [[point[0], roof - 0.15, point[1]]];
        });
    for (let index = 0; index + 1 < hung.length; index++) {
        const [a, b] = [hung[index], hung[index + 1]];
        if (Math.hypot(b[0] - a[0], b[2] - a[2]) < 2) mesh.tube('cable', a, [b[0], b[1] - 0.04, b[2]], 0.018, 4);
    }
    for (let index = 2; index < hung.length - 1; index += spacing) {
        const [x, y, z] = hung[index];
        const drop = Math.min(0.3, y - 2.1);
        if (drop > 0.08) addHungLamp(context, [x, y - drop, z], lampState(context, [x, z]), drop);
    }
};

/** What the rock of a crawlway always leaves open along its middle: room for one body, upright. */
const crawlCore = { half: 0.8, roof: 2.4 };

/**
 * A crawlway: the rock closing in until the passage is a body's width or two and the roof a hand above
 * your head, winding on between walls that lean in, a cable stapled along it with a string of work lamps
 * on it, the ones that still light only making the dark between them longer.
 */
const caveCrawlway: Archetype = {
    zone: 'cave',
    label: 'Crawlway',
    weight: 2.2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(0.85, 1.05);
        const roof = random.range(2.35, 2.75);
        const hub: Vec2 = [size / 2 + random.range(-3, 3), size / 2 + random.range(-3, 3)];
        const trails = layTrails(context, hub, half);
        const cave = hollow(context, [
            ...trails.map(({ points }): CaveSpace => ({ kind: 'passage', points, half, roof, core: crawlCore })),
            { kind: 'chamber', center: hub, radii: [1.7, 1.5], turn: random.range(0, Math.PI), roof: roof + 0.4 },
        ]);
        const long = longestTrail(trails);
        if (long) lampString(context, cave, long, random.integer(4, 6));
        for (let spike = random.integer(5, 9); spike > 0; spike--)
            stalactiteAt(
                context,
                cave,
                [random.range(1, size - 1), random.range(1, size - 1)],
                random.range(0.2, 0.4),
                random.range(0.05, 0.12),
            );
        mossOn(context, cave, random.integer(3, 5), [0.3, 1.4]);
        lightTheWay(context, cave, { trails, hub, floods: 0, stones: random.integer(4, 8) });
    },
};

/** What a sinkhole's room is dressed with once its shaft is built and its rock is carved. */
export type SinkholeParts = { cave: Cave; shaft: WindingShaft; trails: Trail[]; reach: number; roof: number };

/**
 * A domed chamber whose floor has fallen in: a hole broken through to the level below, open the whole way down, a
 * ledge of rock winding round its wall past lamps of `lamp`; with no level beneath it, to a floor of its own. Its mouth
 * has `corners`, falling in as far as `broken`, and a `lip`. Where a `pillar` that thick is left standing in the middle,
 * the ledge winds round that instead, unlit. `furnish` dresses the rock, and draws and lights the pillar.
 */
export const buildSinkhole = (
    context: ChunkContext,
    {
        lamp,
        mouth,
        pillar,
        furnish,
    }: {
        lamp: MaterialKey;
        mouth: Pick<WindingShaftOptions, 'corners' | 'broken' | 'lip'>;
        pillar?: number;
        furnish: (parts: SinkholeParts) => void;
    },
): void => {
    const { random, size } = context;
    const roof = random.range(8.5, 11);
    context.raiseCeiling(roof + 1.2);
    const middle: Vec2 = [size / 2, size / 2];
    const reach = pillar ? 5.7 : random.range(4.7, 5);
    const trails = layTrails(context, [size / 2, size / 2 - reach - 0.8], 0.9);
    const hole = {
        ...mouth,
        reach,
        ledge: pillar ? 2 : 2.3,
        fallback: random.pick([12, 18]),
        wall: wetOf(context),
        floor: floorOf(context),
    };
    const shaft = pillar
        ? addPillarShaft(context, middle, { ...hole, pillar })
        : addWindingShaft(context, middle, hole);
    const lamps = pillar ? 0 : Math.floor(shaft.depth / 4.5);
    for (let each = 0; each < lamps; each++) {
        const [x, y, z] = shaft.along((each + 0.6) / lamps, reach - 0.35);
        addBulb(context, [x, y + 2.3, z], { material: lamp, candela: 9, state: lampState(context, [x, z]) });
    }
    const cave = hollow(context, [
        { kind: 'chamber', center: middle, radii: [size / 2 - 2, size / 2 - 2], turn: 0, roof },
        ...clearings([rectKeepout(rectAround(middle, reach), 1.6)], 4.5),
        ...passagesAlong(trails, 1.2, 3.4),
    ]);
    furnish({ cave, shaft, trails, reach, roof });
};

/**
 * A sinkhole: the floor of a domed chamber has fallen in, and a thread of water falls from the roof down the middle of
 * the hole, past the ledge that winds round its wet walls and the old work lamps over it, onto the rock at the bottom.
 */
const sinkhole: Archetype = {
    zone: 'cave',
    label: 'Sinkhole',
    holdsOddities: false,
    weight: 0.7,
    takesStairs: false,
    descender: { weight: 3, drops: [4.5, 27] },
    build: (context) =>
        buildSinkhole(context, {
            lamp: 'workLamp',
            mouth: { corners: 30, broken: 0.6, lip: [0.3, 0.62] },
            furnish: ({ cave, shaft, trails, reach, roof }) => {
                const { random, size } = context;
                const [x, z] = shaft.center;
                for (let spike = random.integer(8, 12); spike > 0; spike--)
                    stalactiteAt(
                        context,
                        cave,
                        [x + random.range(-reach, reach), z + random.range(-reach, reach)],
                        random.range(1.5, 5),
                        random.range(0.15, 0.45),
                    );
                const bed = -shaft.depth;
                addFall(context, [x, (cave.roofAt([x, z]) ?? roof) + 0.3, z], 0.16, bed + 0.1, 'riverFall');
                context.mesh.disc(wetOf(context), [x, z], [0, 1.5], bed + 0.03);
                addBrokenRing(context, [x, z], 1.45, bed, { heights: [0.12, 0.34], wall: wetOf(context) });
                context.addEmitter('fountain', [x, bed + 0.6, z]);
                // Something bright a little way down, so the hole throws its light up into the dome.
                context.addLight([x, -Math.min(shaft.depth - 1.5, 3.2), z], {
                    color: glowColorOf('workLamp'),
                    candela: 48,
                    behavior: steadyLight,
                });
                lightTheWay(context, cave, {
                    trails,
                    hub: [size / 2, size / 2],
                    floods: 0,
                    stones: random.integer(6, 10),
                });
            },
        }),
};

/** The edge of a rect's outline facing each side, as {@link addSlab} counts its open edges. */
export const edgeFacing: Record<Side, number> = { n: 0, e: 1, s: 2, w: 3 };

/** What a rockfall's room is dressed with once its stair is built and its rock carved. */
export type RockfallParts = { cave: Cave; trails: Trail[]; hub: Vec2; climbs: boolean };

/**
 * A roof fallen long ago, the rubble of it heaped into a slope of broken stairs climbing to a ledge in the
 * wall where the cave goes on, a lamp of `lamp` above the ledge. Where the way on is higher than a heap can
 * climb, a ladder of bolted stairs goes up the wall beside the rubble. `furnish` dresses the rock.
 */
export const buildRockfall = (
    context: ChunkContext,
    { lamp: lampMaterial, furnish }: { lamp: MaterialKey; furnish: (parts: RockfallParts) => void },
): void => {
    const { random, size, placement } = context;
    const target = raisedOpeningWithin(context, [3.6, 5.4]);
    const roof = Math.max(random.range(8, 10.5), (target?.level ?? 0) + 4.4);
    context.raiseCeiling(Math.max(roof + 1.2, raisedCeiling(context, 4)));
    const spaces: CaveSpace[] = [];
    let hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
    let lamp: Vec3 | undefined;
    if (target) {
        const frame = axisFrameTowards(target.side);
        const [width, height] = [random.range(2.6, 3.4), target.level];
        const middle = Math.min(
            size - width / 2 - 1.6,
            Math.max(width / 2 + 1.6, (target.span[0] + target.span[1]) / 2),
        );
        const across: Vec2 = [
            Math.max(0.4, Math.min(middle - width / 2 - 1.2, target.span[0] - 0.3)),
            Math.min(size - 0.4, Math.max(middle + width / 2 + 1.2, target.span[1] + 0.3)),
        ];
        const start = 2.6;
        const zone = frame.rect([start - 0.8, size], across);
        placement.reserve(zone);
        climbToTheRest(context, [target]);
        const flight = addFlight(context, {
            start: frame.point(start, middle),
            heading: alongHeading(frame),
            width,
            from: 0,
            to: height,
            sideMaterial: wetOf(context),
            ...stairOf(stairLookFor(context)),
            support: { kind: 'solid', base: 0 },
            left: false,
            right: false,
        });
        const arrival = start + flight.length;
        const landing = frame.rect([arrival, size - worldConfig.wallHalfThickness], across);
        addSlab(context, rectCorners(landing), height, {
            thickness: 0.8,
            material: dryOf(context),
            sideMaterial: wetOf(context),
            guard: false,
            openEdges: [edgeFacing[frame.startSide], edgeFacing[frame.endSide]],
        });
        spaces.push(...clearings([rectKeepout(zone, 0.3)], height + 3.2));
        const [lx, lz] = frame.point(size - 2.2, middle);
        lamp = [lx, height + 2.6, lz];
        hub = frame.point(start - 0.2, middle);
    } else {
        climbToTheRest(context, []);
    }
    const trails = layTrails(context, hub, 0.9);
    const cave = hollow(context, [...spaces, ...chamberWithPassages(context, { hub, trails, roof })]);
    if (lamp)
        addBulb(context, lamp, {
            material: lampMaterial,
            candela: 26,
            state: 'lit',
            cableTop: cave.roofAt([lamp[0], lamp[2]]) ?? context.ceilingHeight,
        });
    furnish({ cave, trails, hub, climbs: !!target });
};

/**
 * A rockfall: a roof fallen long ago, the rubble of it heaped into a slope of broken stairs climbing to
 * a ledge in the wall where the cave goes on, boulders the size of rooms flanking it. Where the way on is
 * higher than a heap can climb, a ladder of bolted stairs goes up the wall beside the rubble.
 */
const rockfall: Archetype = {
    zone: 'cave',
    label: 'Rockfall',
    weight: 0,
    connector: 2,
    build: (context) =>
        buildRockfall(context, {
            lamp: 'workLamp',
            furnish: ({ cave, trails, hub, climbs }) => {
                const { random, size, placement } = context;
                for (let boulder = random.integer(3, 6); boulder > 0; boulder--) {
                    const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
                    const radius = random.range(0.4, 1.1);
                    if (placement.claim(rectAround(at, radius + 0.4)))
                        addBoulder(context, at, radius, random.pick(stoneOf(context)));
                }
                dripstone(context, cave, { floor: random.integer(2, 5), roof: random.integer(6, 12), columns: 0 });
                lightTheWay(context, cave, {
                    trails,
                    hub,
                    floods: climbs ? 0 : 1,
                    stones: random.integer(6, 10),
                });
                if (!climbs) lampAlong(context, trails);
            },
        }),
};
/** How far a crack stops short of the walls: a short one to be walked round, else only the walls' thickness. */
const shortCrackInset = 2.4;
export const crackInset = (short: boolean) => (short ? shortCrackInset : worldConfig.wallHalfThickness);

/** The outline of a long crack: its two sides wandering as they run along `frame`, `width` apart at `across`. */
export const crackOutline = (
    context: ChunkContext,
    point: (along: number, across: number) => Vec2,
    across: number,
    width: number,
    inset: number,
): Vec2[] => {
    const { random, size } = context;
    const along = Array.from({ length: 11 }, (_, step) => inset + (step / 10) * (size - inset * 2));
    const [left, right] = [0, width].map((offset) =>
        along.map((at, step) => {
            const end = step === 0 || step === along.length - 1;
            return point(at, across + offset + (end ? 0 : random.range(-0.3, 0.3)));
        }),
    );
    return [...left, ...right.reverse()];
};

/**
 * Where a crack of `width` runs across a chamber: wall to wall where it cuts none of the openings, else
 * stopping short of the walls (`short`) to be walked round. Either way it keeps clear of the stairs.
 */
export const crackPlace = (
    context: ChunkContext,
    width: number,
): { frame: ReturnType<typeof axisFrame>; across: number; short: boolean } => {
    const { random, size } = context;
    const clearOfStairs = (frame: AxisFrame, at: number, inset: number) =>
        context.clearOfStairs(boundsOf([frame.point(inset, at - 0.6), frame.point(size - inset, at + width + 0.6)]));
    const preferred = preferredAxis(context);
    for (const axis of random.chance(0.5)
        ? [preferred, preferred === 'x' ? 'z' : 'x']
        : [preferred === 'x' ? 'z' : 'x', preferred]) {
        const frame = axisFrame(axis as 'x' | 'z');
        const ends = [frame.startSide, frame.endSide];
        const spans = ends.flatMap((side) => {
            const span = openSpanOf(context.info.edges[side].shape);
            return span ? [span] : [];
        });
        const tried = Array.from({ length: 12 }, () => random.range(4, size - 4 - width));
        const across = tried.find(
            (at) =>
                spans.every(([from, to]) => at + width < from - 0.6 || at > to + 0.6) && clearOfStairs(frame, at, 0),
        );
        if (across !== undefined) return { frame, across, short: false };
    }
    const frame = axisFrame(preferredAxis(context));
    let across = random.range(4, size - 4 - width);
    for (let attempt = 0; attempt < 8 && !clearOfStairs(frame, across, shortCrackInset); attempt++)
        across = random.range(4, size - 4 - width);
    return { frame, across, short: true };
};

/**
 * What the rock keeps clear round a crack of `width` at `across` in `frame`: where it stops short of the
 * walls (`short`), a lip at each end and a bank along each side to walk round by.
 */
export const chasmLips = (frame: AxisFrame, size: number, across: number, width: number, short: boolean): Keepout[] =>
    short
        ? [
              ...[1.2, size - 1.2].flatMap((along) =>
                  Array.from({ length: 17 }, (_, step) =>
                      discKeepout(frame.point(along, 1.5 + step * 0.8), 1.35, true),
                  ),
              ),
              ...[across - 1.3, across + width + 1.3].flatMap((bank) =>
                  Array.from({ length: 17 }, (_, step) => discKeepout(frame.point(1.5 + step * 0.8, bank), 1.35, true)),
              ),
          ]
        : [];

/** How far back from a crack the way along its bank runs: past the ends of a bridge's rails, clear of its lamps. */
const bankWay: Vec2 = [1.35, 2.55];

/**
 * The ways along the banks of a crack of `width` at `across`, each from where a trail comes to the bank to the
 * foot of the bridge at `bridgeAt`. Trails make for the middle of the bridge, so they reach a bank anywhere.
 * Their floor is reserved here; the rock is kept off them by whoever raises it.
 */
export const waysToBridge = (
    context: ChunkContext,
    frame: AxisFrame,
    { across, width, bridgeAt }: { across: number; width: number; bridgeAt: number },
    trails: readonly Trail[],
): Rect[] =>
    trails.flatMap(({ points }) => {
        const path = points.map(([x, z]): Vec2 => (frame.axis === 'x' ? [x, z] : [z, x]));
        const near = path[0][1] < across + width / 2;
        const back = (at: number) => (near ? across - at : at - across - width);
        const reached = path.find(([, at]) => back(at) < (bankWay[0] + bankWay[1]) / 2);
        if (!reached || back(path[0][1]) < bankWay[0]) return [];

        const edge = near ? across : across + width;
        const [from, to] = near ? [edge - bankWay[1], edge - bankWay[0]] : [edge + bankWay[0], edge + bankWay[1]];
        const way = frame.rect(
            [Math.min(reached[0], bridgeAt) - 0.6, Math.max(reached[0], bridgeAt) + 0.6],
            [from, to],
        );
        context.placement.reserve(way);
        return [way];
    });

/**
 * A chasm: a fissure running the length of a long, low chamber, so deep that no light finds its bottom, a
 * bridge of old planks and rope laid across it with a lamp at either end, and the roof over the void hung
 * with dripstone.
 */
const chasm: Archetype = {
    zone: 'cave',
    label: 'Chasm',
    weight: 1.4,
    windingStairs: false,
    build: (context) => {
        const { random, size, placement } = context;
        const roof = random.range(7.5, 10);
        context.raiseCeiling(roof + 1.2);
        const width = random.range(3.2, 4.4);
        const { frame, across, short } = crackPlace(context, width);
        const bridgeAt = random.range(5, size - 5);
        const hub = frame.point(bridgeAt, across + width / 2);
        const trails = layTrails(context, hub, 0.9);
        const outline = crackOutline(context, frame.point, across, width, crackInset(short));
        addFissure(context, outline, {
            depth: random.range(32, 40),
            wall: wetOf(context),
            bed: dryOf(context),
            water: 'caveWater',
        });
        const [from, to] = [frame.point(bridgeAt, across - 1.2), frame.point(bridgeAt, across + width + 1.2)];
        addPlankBridge(context, from, to, 1.3);
        const ways = waysToBridge(context, frame, { across, width, bridgeAt }, trails);
        const [long, wide] = [size / 2 - 2, width / 2 + 2.8];
        const cave = hollow(context, [
            {
                kind: 'chamber',
                center: frame.point(size / 2, across + width / 2),
                radii: frame.axis === 'x' ? [long, wide] : [wide, long],
                turn: 0,
                roof,
            },
            ...clearings([rectKeepout(boundsOf(outline), 1.2), discKeepout(from, 1.7), discKeepout(to, 1.7)], 4.5),
            ...clearings(chasmLips(frame, size, across, width, short), 3.2),
            ...clearings(
                ways.map((way) => rectKeepout(way, 0.3)),
                3.2,
            ),
            ...passagesAlong(trails, 1.2, 3.4),
        ]);
        for (const end of [from, to]) {
            const beside = frame.point(bridgeAt + 1.15, end === from ? across - 1.0 : across + width + 1.0);
            if (placement.claim(rectAround(beside, 0.3))) addLampPost(context, beside, lampState(context, beside));
        }
        const rim = boundsOf(outline);
        for (let spike = random.integer(8, 12); spike > 0; spike--)
            stalactiteAt(
                context,
                cave,
                [random.range(rim.x0, rim.x1), random.range(rim.z0, rim.z1)],
                random.range(2, 6),
                random.range(0.15, 0.4),
            );
        // A pale light with no source, coming up the crack from far below.
        for (const along of [0.2, 0.5, 0.8]) {
            const [x, z] = frame.point(size * along, across + width / 2);
            context.addLight([x, -3.4, z], {
                color: glowColorOf('glowMoss'),
                candela: 26,
                behavior: { kind: 'pulse', periodSeconds: 17, minimum: 0.55 },
            });
        }
        lightTheWay(context, cave, { trails, hub, floods: 0, stones: random.integer(4, 8) });
    },
};

/** Fronds of fern in the light, set in a ring round the heap of fallen stone. */
const fernsAround = (context: ChunkContext, center: Vec2, [inner, outer]: Vec2, count: number): void => {
    const { random, placement } = context;
    for (let fern = 0; fern < count; fern++) {
        const angle = random.range(0, Math.PI * 2);
        const reach = random.range(inner, outer);
        const at: Vec2 = [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach];
        if (
            at[0] > 1 &&
            at[0] < context.size - 1 &&
            at[1] > 1 &&
            at[1] < context.size - 1 &&
            placement.isFree(rectAround(at, 0.3))
        )
            addFern(
                context,
                { position: at, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } },
                random.range(0.5, 1.1),
            );
    }
};

/** How far the sun's slant carries a hole in the ceiling sideways by the time its light reaches the floor. */
const sunSlant = (context: ChunkContext): Vec2 => {
    const [sx, sy, sz] = worldConfig.sunDirection;
    return [(sx / sy) * context.ceilingHeight, (sz / sy) * context.ceilingHeight];
};

/**
 * A chimney through the rock from `landing` on the floor up along the sun's slant to a hole in the ceiling
 * `half` across, so the day falls down it onto the landing. The hole is kept in the ceiling.
 */
const chimneyTo = (context: ChunkContext, landing: Vec2, half: number): { space: CaveSpace; opening: Rect } => {
    const { size } = context;
    const ceiling = context.ceilingHeight;
    const [sx, sy, sz] = worldConfig.sunDirection;
    const [slantX, slantZ] = sunSlant(context);
    const hole: Vec2 = [
        Math.min(size - half - 0.6, landing[0] + slantX),
        Math.min(size - half - 0.6, landing[1] + slantZ),
    ];
    const opening = rectAround(hole, half);
    context.ceilingHoles.push(opening);
    return {
        space: {
            kind: 'chimney',
            from: [landing[0], 0, landing[1]],
            to: [hole[0] + (sx / sy) * 2, ceiling + 2, hole[1] + (sz / sy) * 2],
            radius: half,
        },
        opening,
    };
};

/**
 * A fallen roof: the vault of a chamber broken through, a chimney of raw rock climbing to the day, a column
 * of light coming down it onto the heap of stone it brought with it, ferns that found the light growing round
 * the foot of it, the only green for a hundred metres of rock.
 */
const fallenRoof: Archetype = {
    zone: 'cave',
    label: 'Fallen roof',
    weight: 0.8,
    build: (context) => {
        const { random, size, placement } = context;
        const roof = random.range(7, 9.5);
        context.raiseCeiling(roof + random.range(3, 5));
        const [slantX, slantZ] = sunSlant(context);
        const half = random.range(1.6, 2.2);
        const heap = random.range(2, 2.7);
        const hub = hubOf(context, 2);
        const trails = layTrails(context, hub, 0.9);
        const candidate = (): Vec2 => [
            random.range(3.5, Math.max(3.6, size - 3.5 - slantX)),
            random.range(3.5, Math.max(3.6, size - 3.5 - slantZ)),
        ];
        // The heap goes where the trails and stairs leave room for it; where they leave none, the day falls on bare floor.
        let landing = candidate();
        let roomForHeap = false;
        for (let attempt = 0; attempt < 24 && !roomForHeap; attempt++) {
            const room = rectAround(landing, heap + 1.4);
            roomForHeap = placement.isFree(room) && context.clearOfStairs(room);
            if (!roomForHeap) landing = candidate();
        }
        const { space: chimney, opening } = chimneyTo(context, landing, half);
        addSunShaft(context, expandRect(opening, -0.3), context.ceilingHeight);
        context.addDaylight(rectAround(landing, 2), 3);
        if (roomForHeap) placement.reserve(rectAround(landing, heap));
        const cave = hollow(context, [
            ...chamberWithPassages(context, { hub, trails, roof }),
            ...clearings([discKeepout(landing, heap + 0.6)], 4),
            chimney,
        ]);
        for (let rock = roomForHeap ? random.integer(7, 11) : 0; rock > 0; rock--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = Math.sqrt(random.range(0, 1)) * heap * 0.8;
            const radius = random.range(0.45, 0.95) * (1.25 - reach / (heap * 1.1));
            const at: Vec2 = [landing[0] + Math.cos(angle) * reach, landing[1] + Math.sin(angle) * reach];
            addRockBlob(
                context,
                [at[0], radius * 0.45 + (1 - reach / heap) * 0.5, at[1]],
                [radius, radius * 0.75, radius],
                random.pick(stoneOf(context)),
            );
            context.addCircleCollider(at, radius * 0.8);
        }
        fernsAround(context, landing, roomForHeap ? [heap + 0.2, heap + 2.6] : [0.3, 2.6], random.integer(8, 13));
        dripstone(context, cave, { floor: 0, roof: random.integer(6, 10), columns: 0 });
        mossOn(context, cave, random.integer(2, 4), [0.4, 2]);
        lightTheWay(context, cave, { trails, hub, floods: 0, stones: random.integer(6, 10) });
    },
};

/** Now and then, with these odds, a sculpted beast stands where the place left room for it. */
export const beastAmong = (context: ChunkContext, odds: number): void => {
    const { random } = context;
    if (!random.chance(odds)) return;

    const piece = pieceOf(context, random, 'animal');
    if (piece) placePiece(context, random, piece, { clearance: 0.8, margin: 0.5 });
};

/**
 * A crystal grotto: one great cluster of crystals as tall as a person near the middle of the floor, and smaller ones of the
 * same kind grown out from the foot of the walls, whose light is all the light there is.
 */
const crystalGrotto: Archetype = {
    zone: 'cave',
    label: 'Crystal grotto',
    weight: 2,
    build: (context) => {
        const { random } = context;
        const kind = wingRandom(context.info, 'crystals').weighted<CrystalKind>({ ice: 1, violet: 1 });
        const roof = random.range(6, 8.5);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context);
        const trails = layTrails(context, hub, 0.9);
        const heart = nookBy(context, hub, 1.5);
        const cave = hollow(context, [
            ...chamberWithPassages(context, { hub, trails, roof }),
            ...clearings(heart ? [discKeepout(heart, 2)] : [], 4.8),
        ]);
        const grow = (at: Vec2, scale: number) =>
            addCrystalCluster(context, { position: at, turns: 0, pose: askew(random, Math.PI, 0.05) }, scale, kind);
        if (heart) {
            grow(heart, random.range(2.4, 2.8));
            context.addLight([heart[0], 3.2, heart[1]], {
                color: glowColorOf(kind === 'ice' ? 'crystalGlow' : 'crystalViolet'),
                candela: 16,
                behavior: { kind: 'pulse', periodSeconds: 12, minimum: 0.75 },
            });
        }
        // Grown out from the foot of the walls, never into a way or onto a stair.
        const spots = spotsApart();
        for (const { position, normal } of cave.wallSpots(random.integer(12, 16), [0.2, 0.5])) {
            const scale = random.range(0.5, 1.1);
            const at: Vec2 = [position[0] + normal[0] * scale * 0.2, position[2] + normal[2] * scale * 0.2];
            const beside = pointsOf(trails).every((point) => distanceBetween(point, at) > 1.05 + scale * 0.35);
            if (
                beside &&
                context.clearOfStairs(rectAround(at, scale * 0.4 + 0.8)) &&
                spots(rectAround(at, scale * 0.5))
            )
                grow(at, scale);
        }
        beastAmong(context, 0.15);
    },
};

/** Which way a path runs at its point `index`, as a unit vector. */
export const headingAt = (points: readonly Vec2[], index: number): Vec2 => {
    const [a, b] = [points[Math.max(0, index - 1)], points[Math.min(points.length - 1, index + 1)]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
};

/**
 * Where along the main line of a mine its timbers and carts may stand: on straight track, away from the
 * edges, the hub and the other trails.
 */
const mineStations = (context: ChunkContext, hub: Vec2, trails: readonly Trail[], long: Trail) => {
    const { size } = context;
    const { points } = long;
    const straight = (index: number): boolean => {
        const [a, b] = [headingAt(points, index - 4), headingAt(points, index + 4)];
        return a[0] * b[0] + a[1] * b[1] > 0.995;
    };
    const alone = (point: Vec2): boolean =>
        Math.min(point[0], point[1], size - point[0], size - point[1]) > 3.4 &&
        Math.hypot(point[0] - hub[0], point[1] - hub[1]) > 4.5 &&
        trails.every(
            (trail) =>
                trail === long ||
                trail.points.every((other) => Math.hypot(point[0] - other[0], point[1] - other[1]) > 3.4),
        );
    return (index: number): boolean => straight(index) && alone(points[index]);
};

/**
 * A mine gallery: a tunnel as wide as a cart, its roof held up by timbers, one pair snapped and one leaning,
 * rails running down it past a cart with ore still in it, standing in a bay cut wider so a body can pass,
 * tools propped against the wall and a string of work lamps along the roof. In the dream the cart comes
 * apart.
 */
const mineGallery: Archetype = {
    zone: 'cave',
    label: 'Mine gallery',
    weight: 1.8,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(1.25, 1.5);
        const hub = hubOf(context, 3);
        const trails = layTrails(context, hub, half);
        const long = longestTrail(trails);
        const points = long?.points ?? [];
        const station = long ? mineStations(context, hub, trails, long) : () => false;
        const carts: number[] = [];
        for (let cart = random.integer(1, 2); cart > 0 && points.length > 16; cart--) {
            const index = random.integer(7, points.length - 8);
            if (station(index) && carts.every((other) => Math.abs(other - index) > 6)) carts.push(index);
        }
        const cave = hollow(context, [
            ...passagesAlong(trails, half, random.range(2.75, 3)),
            { kind: 'chamber', center: hub, radii: [2.2, 2], turn: random.range(0, Math.PI), roof: 3.2 },
            ...carts.map((index): CaveSpace => {
                const [ux, uz] = headingAt(points, index);
                return {
                    kind: 'chamber',
                    center: points[index],
                    radii: [2.2, half + 1.1],
                    turn: -Math.atan2(uz, ux),
                    roof: 3.1,
                };
            }),
        ]);
        if (!long) return;

        addMineRails(
            context,
            points.filter((_, index) => index % 2 === 0 || index === points.length - 1),
        );
        const span = half - 0.4;
        for (let index = random.integer(5, 8); index < points.length - 4; index += random.integer(8, 12)) {
            const [ux, uz] = headingAt(points, index);
            const posts = [-1, 1].map(
                (side): Vec3 => [points[index][0] - uz * side * span, 0, points[index][1] + ux * side * span],
            );
            if (!station(index) || posts.some((post) => context.isSolidNear(post, 0.1))) continue;

            // Set from the roof it holds up, however deep the floor lies under water.
            addMineTimber(
                context,
                { position: points[index], turns: 0, elevation: 0, pose: { yaw: Math.atan2(-ux, -uz) } },
                span * 2,
                2.2,
                random.weighted<TimberState>({ sound: 3, leaning: 1, broken: 1 }),
            );
        }
        const dreamy = random.chance(0.2);
        for (const index of carts) {
            const [ux, uz] = headingAt(points, index);
            addMineCart(
                context,
                {
                    position: points[index],
                    turns: 0,
                    pose: { yaw: Math.atan2(ux, uz) + random.range(-0.08, 0.08) },
                    decay: dreamy ? randomPropDecay(random, context.ceilingHeight) : undefined,
                },
                random.weighted<CartLoad>({ ore: 3, empty: 2, spoil: 1 }),
            );
        }
        for (let tool = random.integer(1, 2); tool > 0; tool--) {
            const index = random.integer(4, points.length - 5);
            const [ux, uz] = headingAt(points, index);
            const side = random.chance(0.5) ? 1 : -1;
            const at: Vec2 = [points[index][0] - uz * side * (half - 0.5), points[index][1] + ux * side * (half - 0.5)];
            if (context.placement.claim(rectAround(at, 0.4), { ignoreWays: true }))
                addLeaningTools(context, { position: at, turns: 0, pose: { yaw: Math.atan2(-uz * side, ux * side) } });
        }
        lampString(context, cave, long, random.integer(4, 6));
        for (let spike = random.integer(3, 6); spike > 0; spike--)
            stalactiteAt(
                context,
                cave,
                [random.range(1, size - 1), random.range(1, size - 1)],
                random.range(0.2, 0.4),
                random.range(0.05, 0.12),
            );
        mossOn(context, cave, random.integer(1, 3), [0.3, 1.2]);
        lightTheWay(context, cave, { trails, hub, floods: 1, stones: random.integer(8, 12) });
    },
};

/**
 * A lake shore: a still lake under a low roof with pale sand along its edge, and one light. In most stretches it is tubes
 * burning under the water, their ripples running over the rock; in others the lake is black, and a lantern stands out on
 * it, in the bow of a rowing boat with nobody in it or on the middle one of a line of stepping stones.
 */
const lakeShore: Archetype = {
    zone: 'cave',
    label: 'Lake shore',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        const { random, size, placement } = context;
        const roof = random.range(5.5, 7.5);
        context.raiseCeiling(roof + 1.2);
        const center: Vec2 = [size / 2 + random.range(-0.8, 0.8), size / 2 + random.range(-0.8, 0.8)];
        const radii: Vec2 = [random.range(3.4, 4.1), random.range(2.3, 2.9)];
        const turn = random.range(0, Math.PI);
        const outline = ragged(context, center, radii, { turn });
        const water = boundsOf(outline);
        placement.reserve(expandRect(water, 0.3));
        // The ways run round the water and meet on its near bank, across from its long side.
        const [ux, uz] = [Math.cos(turn), Math.sin(turn)];
        const side = random.chance(0.5) ? 1 : -1;
        const hub: Vec2 =
            Math.abs(ux) > Math.abs(uz)
                ? [center[0], side > 0 ? water.z1 + 1.1 : water.z0 - 1.1]
                : [side > 0 ? water.x1 + 1.1 : water.x0 - 1.1, center[1]];
        const trails = layRound(context, hub, expandRect(water, 0.8));
        const shore = ragged(context, center, [radii[0] * 1.4, radii[1] * 1.5], { turn, rough: 0.08 });
        const light = wingRandom(context.info, 'lake').weighted({ water: 3, boat: 1.6, stone: 1 });
        addRockPool(
            context,
            outline,
            light === 'water'
                ? litPool(context)
                : { depth: 0.4, rim: wetOf(context), water: 'caveWater', bed: 'caveSand' },
        );
        context.mesh.polygon('caveSand', shore, 0.014, 'up', [outline]);
        if (light === 'water') glowOverPool(context, outline, 9);
        else if (light === 'boat')
            addRowBoat(
                context,
                {
                    position: center,
                    turns: 0,
                    pose: { yaw: Math.PI / 2 - turn + random.range(-0.4, 0.4) },
                    elevation: worldConfig.waterLevel - 0.1,
                },
                true,
            );
        else {
            for (let step = -3; step <= 3; step++)
                addSteppingSlab(
                    context,
                    [center[0] + ux * step * radii[0] * 0.3, center[1] + uz * step * radii[0] * 0.3],
                    0.3,
                );
            addGlow(context, 'workLamp', { lightPosition: [center[0], 0.7, center[1]], candela: 16 }, (slot) =>
                context.mesh.box(
                    slot,
                    [center[0] - 0.05, 0.02, center[1] - 0.05],
                    [center[0] + 0.05, 0.22, center[1] + 0.05],
                ),
            );
        }
        const cave = hollow(context, [
            ...chamberWithPassages(context, { hub: center, trails, roof, inset: 2 }),
            ...clearings([rectKeepout(water, 1.4)], 3.4),
        ]);
        for (let straws = random.integer(2, 4); straws > 0; straws--) {
            const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            const top = cave.roofAt(at);
            if (top !== undefined) addSodaStraws(context, at, top + 0.1, random.integer(6, 12));
        }
        for (let spike = random.integer(6, 10); spike > 0; spike--)
            stalactiteAt(
                context,
                cave,
                [random.range(1, size - 1), random.range(1, size - 1)],
                random.range(1, 3),
                random.range(0.12, 0.35),
            );
        mossyMouths(context, cave, trails);
        scree(context, cave, random.integer(4, 8));
    },
};

/**
 * A bat roost: a high dome with one crack in its crown, and down the crack one thin blade of day, with bats hanging in their
 * hundreds from the long stalactites round it, black against the light.
 */
const batDome: Archetype = {
    zone: 'cave',
    label: 'Bat roost',
    weight: 1.2,
    build: (context) => {
        const { random, size, placement } = context;
        const roof = random.range(10, 13);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 1.5);
        const trails = layTrails(context, hub, 0.9);
        const landing = polar(hub, random.range(0, Math.PI * 2), 1.4);
        const { space, opening } = chimneyTo(context, landing, 0.75);
        addSunShaft(context, expandRect(opening, -0.1), context.ceilingHeight);
        context.addDaylight(rectAround(landing, 1.2), 4);
        const cave = hollow(context, [...chamberWithPassages(context, { hub, trails, roof, inset: 2 }), space]);
        for (let attempt = 0, roosts = 0, wanted = random.integer(4, 7); attempt < 40 && roosts < wanted; attempt++) {
            const at: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
            const top = cave.roofAt(at);
            if (top === undefined || top < 6 || !placement.claim(rectAround(at, 1.1))) continue;

            const length = random.range(2, Math.min(5, top - 3));
            addStalactite(context, at, top + 0.2, length, random.range(0.25, 0.5));
            addBatRoost(context, [at[0], top - length + 0.7, at[1]], random.integer(10, 22));
            addGuanoMound(context, { position: at, turns: 0, pose: askew(random, Math.PI) }, random.range(0.8, 1.5));
            roosts++;
        }
        for (let patch = random.integer(2, 4); patch > 0; patch--) {
            const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            const top = cave.roofAt(at);
            if (top !== undefined) addBatRoost(context, [at[0], top - 0.15, at[1]], random.integer(12, 24));
        }
        lightTheWay(context, cave, { trails, hub, floods: 0, stones: random.integer(4, 8) });
    },
};

/** The two colours a stretch of show caves is lit in. */
const showGlass = [
    ['showRose', 'showBlue'],
    ['showJade', 'showAmber'],
    ['showBlue', 'showJade'],
    ['showAmber', 'showRose'],
] as const satisfies readonly (readonly MaterialKey[])[];

/**
 * Flowstone terraces: the floor built up in rank after rank of rimstone pools, each held in by a rounded
 * wall of calcite and a little lower than the one before, flowstone running down the walls above them. It was a show cave
 * once, and one of the coloured floodlights that showed it to visitors is still on, in one of the stretch's two colours.
 */
const flowstoneTerraces: Archetype = {
    zone: 'cave',
    label: 'Flowstone terraces',
    weight: 1.4,
    build: (context) => {
        const { random, size, placement } = context;
        const roof = random.range(6.5, 9);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context);
        const trails = layTrails(context, hub, 0.9);
        const frame = axisFrame(preferredAxis(context));
        const ranks = random.integer(3, 5);
        for (let rank = 0; rank < ranks; rank++) {
            const along = 3.2 + rank * ((size - 6.4) / Math.max(1, ranks - 1)) + random.range(-0.4, 0.4);
            const rim = 0.52 - (rank / ranks) * 0.3;
            for (let pool = random.integer(2, 3); pool > 0; pool--) {
                const radii: Vec2 = [random.range(0.9, 1.5), random.range(0.7, 1.1)];
                const at = frame.point(along, random.range(3, size - 3));
                if (placement.claim(rectAround(at, Math.max(...radii) + 0.45)))
                    addRimstonePool(context, at, radii, rim, random.range(0, Math.PI));
            }
        }
        const cave = hollow(context, chamberWithPassages(context, { hub, trails, roof, inset: 2 }));
        for (const { position, normal } of cave.wallSpots(random.integer(4, 7), [2.2, 3.6])) {
            const across = Math.hypot(normal[0], normal[2]) || 1;
            addFlowstoneDrape(
                context,
                [position[0] + normal[0] * 0.05, position[1], position[2] + normal[2] * 0.05],
                [normal[0] / across, 0, normal[2] / across],
                random.range(0.5, 1),
            );
        }
        dripstone(context, cave, {
            floor: random.integer(2, 4),
            roof: random.integer(8, 14),
            columns: random.integer(0, 2),
        });
        for (let straws = random.integer(1, 3); straws > 0; straws--) {
            const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            const top = cave.roofAt(at);
            if (top !== undefined) addSodaStraws(context, at, top + 0.1, random.integer(6, 12));
        }
        floodsAcross(context, cave, hub, 1, random.pick(wingRandom(context.info, 'show cave').pick(showGlass)));
        mouthLamps(context, cave, trails);
    },
};

/**
 * A pierced roof: the vault of a chamber holed like a colander, a handful of narrow chimneys bringing shafts
 * of day down onto floor of ferns and moss, the rest of the chamber dark. Where the day reaches, no lamp is
 * needed.
 */
const piercedRoof: Archetype = {
    zone: 'cave',
    label: 'Pierced roof',
    weight: 0.9,
    build: (context) => {
        const { random, size, placement } = context;
        const roof = random.range(7, 9);
        context.raiseCeiling(roof + random.range(2.5, 4));
        const ceiling = context.ceilingHeight;
        const [slantX, slantZ] = sunSlant(context);
        const hub = hubOf(context, 2);
        const trails = layTrails(context, hub, 0.9);
        const openings: Rect[] = [];
        const landings: Vec2[] = [];
        const chimneys: CaveSpace[] = [];
        for (let attempt = 0; attempt < 30 && openings.length < random.integer(3, 5); attempt++) {
            const half = random.range(0.7, 1.1);
            const landing: Vec2 = [
                random.range(3.5, Math.max(3.6, size - 3.5 - slantX)),
                random.range(3.5, Math.max(3.6, size - 3.5 - slantZ)),
            ];
            const hole = rectAround([landing[0] + slantX, landing[1] + slantZ], half);
            const room = rectAround(landing, 1.6);
            if (openings.some((other) => rectsOverlap(expandRect(other, 1.5), hole))) continue;
            if (!placement.isFree(room) || !context.clearOfStairs(room)) continue;

            placement.reserve(rectAround(landing, 1.3));
            const { space, opening } = chimneyTo(context, landing, half);
            addSunShaft(context, expandRect(opening, -0.2), ceiling);
            context.addDaylight(rectAround(landing, 1.5), 3);
            openings.push(opening);
            landings.push(landing);
            chimneys.push(space);
        }
        const cave = hollow(context, [
            ...chamberWithPassages(context, { hub, trails, roof }),
            ...clearings(
                landings.map((at) => discKeepout(at, 1.6)),
                3.5,
            ),
            ...chimneys,
        ]);
        for (const landing of landings) fernsAround(context, landing, [0.4, 2], random.integer(4, 7));
        dripstone(context, cave, { floor: random.integer(2, 5), roof: 0, columns: 0 });
        for (let spike = random.integer(5, 9); spike > 0; spike--) {
            const at: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
            if (landings.some((landing) => Math.hypot(at[0] - landing[0], at[1] - landing[1]) < 2)) continue;

            stalactiteAt(context, cave, at, random.range(0.8, 3), random.range(0.1, 0.4));
        }
        mossOn(context, cave, random.integer(2, 4), [0.4, 1.6]);
        lightTheWay(context, cave, { trails, hub, floods: 0, stones: random.integer(6, 10) });
    },
};

/**
 * A cave melted through old ice: blue walls with a day long gone still in them, a frozen lake for a floor, icicles
 * off the roof, drifts blown in at the mouths, and now and then something held in a block that did not melt.
 */
const iceCave: Archetype = {
    zone: 'cave',
    label: 'Ice cave',
    weight: 1.1,
    build: (context) => {
        const { random, size, placement, mesh } = context;
        const roof = random.range(4.8, 8);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 1.5);
        const trails = layTrails(context, hub, 0.9);
        const cave = hollow(
            context,
            [
                ...chamberWithPassages(context, { hub, trails, roof, half: 1.5, passageRoof: random.range(2.9, 3.8) }),
                ...pillars(context, random.integer(0, 2)),
            ],
            { rugged: 0.6, materials: ['crevasseIce', 'crevasseIce', 'fallIceDeep'] },
        );
        const lake = ragged(context, hub, [random.range(3, 4.4), random.range(2.4, 3.6)], {
            turn: random.range(0, Math.PI),
        });
        mesh.polygon('blackIce', lake, 0.012, 'up');
        for (let row = random.integer(16, 26); row > 0; row--) {
            const at: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
            const top = cave.roofAt(at);
            if (top === undefined || top < 2.6) continue;

            const [dx, dz] = [random.range(-0.45, 0.45), random.range(-0.45, 0.45)];
            addIcicles(
                context,
                [at[0] - dx, top + 0.12, at[1] - dz],
                [at[0] + dx, top + 0.12, at[1] + dz],
                Math.min(random.range(0.5, 1.8), top - 2.2),
                9,
            );
        }
        for (const { position, normal } of cave.wallSpots(random.integer(3, 5), [0.6, 2.4])) {
            const [x, y, z] = position;
            context.addLight([x + normal[0] * 0.7, y, z + normal[2] * 0.7], {
                color: 0x56c4ff,
                candela: random.range(3, 6),
                behavior: { kind: 'pulse', periodSeconds: random.range(9, 16), minimum: 0.6 },
            });
        }
        for (const { side, points } of trails)
            if (random.chance(0.6))
                addSnowdrift(context, points[1] ?? hub, {
                    width: 1.3,
                    reach: 1.6,
                    height: 0.12,
                    yaw: side === 'n' || side === 's' ? 0 : Math.PI / 2,
                });
        if (random.chance(0.45))
            for (let attempt = 0; attempt < 12; attempt++) {
                const at: Vec2 = [random.range(4, size - 4), random.range(4, size - 4)];
                if ((cave.roofAt(at) ?? 0) < 3.2 || !placement.claim(rectAround(at, 1.2))) continue;

                addFrozenBlock(context, { position: at, turns: randomTurns(random) }, random.pick(frozenThings));
                break;
            }
        lightTheWay(context, cave, { trails, hub, floods: 0, stones: random.integer(2, 5), barren: true });
        if (random.chance(0.4)) lampAlong(context, trails);
    },
};

export const caveArchetypes = {
    cavern,
    caveCrawlway,
    sinkhole,
    rockfall,
    chasm,
    fallenRoof,
    crystalGrotto,
    mineGallery,
    lakeShore,
    batDome,
    flowstoneTerraces,
    piercedRoof,
    iceCave,
    ...glowWormArchetypes,
    ...cavePillarArchetypes,
} satisfies Record<string, Archetype>;
