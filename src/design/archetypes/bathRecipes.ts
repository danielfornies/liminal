import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { type BacklitGlass, letDaylightIn } from '../../construction/elements/backlit';
import { addPlatform, stairsFootprint } from '../../construction/elements/platforms';
import { addArcade, addBarrelVault, addDropCeiling } from '../../construction/elements/vaults';
import { addWallPanel, addWindowRow } from '../../construction/elements/wallDecor';
import { type PlanRoom, roomCentre } from '../../construction/floorPlan';
import { addFlushLight } from '../../construction/props/grandProps';
import { addBucket, addSaunaStove, addTieredBenches } from '../../construction/props/saunaProps';
import { addChangingCabin } from '../../construction/props/serviceProps';
import {
    addBackstrokeFlags,
    addBench,
    addFootBath,
    addLaneRope,
    addLifeguardChair,
    addLounger,
    addPaceClock,
    addPlant,
    addPoolsideTable,
    addShowerColumn,
    addSlipperRack,
    addSpaStool,
    addStartingBlock,
    addTowelStand,
    addWallSpout,
} from '../../construction/props/spaProps';
import { type MaterialKey, muralMaterials } from '../../materials/materialCatalog';
import { expandRect, rectAround, rectCenter, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { oppositeSide, sides } from '../../types/world';
import { pieceOf } from '../artworks';
import { wingRandom } from '../moods';
import { worldConfig } from '../worldConfig';
import { sideStrip } from './cityRecipes';
import { backWallOf, doorSidesOf, roomShape } from './planRecipes';
import {
    type AxisFrame,
    claimAgainstRoomWall,
    footprintOf,
    gridCenters,
    nudged,
    randomTurns,
    solidSides,
    turnsToward,
    twinsIn,
} from './recipes';

/** The glasses a bath hall lets the day through: block, reeds, milk and frosted panes. */
export const bathGlasses = [
    'backlitGlassBlock',
    'backlitReeded',
    'backlitMilk',
    'backlitPanes',
] as const satisfies readonly BacklitGlass[];

/**
 * Lets the day in through the room's walls with `chance`, in glass that suits a bath, before any lamp goes
 * up. Returns how many panes went in.
 */
export const maybeDaylight = (
    context: ChunkContext,
    chance: number,
    options: Parameters<typeof letDaylightIn>[2] = {},
): number =>
    context.random.chance(chance)
        ? letDaylightIn(context, context.random, { glass: context.random.pick(bathGlasses), ...options })
        : 0;

/** Windows along solid walls, and now and then a mosaic mural in their place. */
export const decorateWalls = (context: ChunkContext): void => {
    const { size, random, ceilingHeight } = context;
    let hasMural = false;
    for (const side of solidSides(context)) {
        if (!hasMural && random.chance(0.4)) {
            hasMural = true;
            const half = random.range(2.8, 4);
            const heights: Vec2 = [2.6, Math.min(ceilingHeight - 0.6, 2.6 + half)];
            addWallPanel(
                context,
                side,
                [size / 2 - half, size / 2 + half],
                heights,
                random.pick(muralMaterials),
                'coping',
            );
        } else {
            addWindowRow(context, side);
        }
    }
};

/** What stands along the walls of a stretch of baths, `half` as wide and deep as half of it, facing in. */
const wallThings = {
    benches: { half: 1, add: (context, placement) => addBench(context, placement, 1.8) },
    stools: { half: 0.35, add: addSpaStool },
    towels: { half: 0.6, add: addTowelStand },
    plants: { half: 0.4, add: (context, placement) => addPlant(context, placement, 1.5) },
    slippers: { half: 0.6, add: addSlipperRack },
    showers: { half: 0.5, add: addShowerColumn },
} as const satisfies Record<string, { half: number; add: (context: ChunkContext, placement: PropPlacement) => void }>;

/**
 * The same thing all round a flooded hall, two to a side of its dry walk and turned to the water: lifeguards' chairs,
 * tall plants, benches, foot baths or showers, alike all over a wing. In as many wings the walk is bare.
 */
export const furnishPoolside = (context: ChunkContext): void => {
    const kind = wingRandom(context.info, 'poolside').weighted({
        nothing: 4,
        lifeguards: 1.5,
        plants: 1.5,
        benches: 1.2,
        footBaths: 0.7,
        showers: 0.8,
    });
    if (kind === 'nothing') return;

    const alike = twinsIn(context);
    for (const side of sides)
        for (const along of [context.size / 4, (context.size * 3) / 4]) {
            const [nx, , nz] = wallFaceNormal(side);
            const [x, , z] = wallFacePoint(side, along, 0, 0.8);
            if (!context.placement.claim(rectAround([x, z], nx ? 0.6 : 0.85, nz ? 0.6 : 0.85))) continue;

            const placement: PropPlacement = { position: [x, z], turns: turnsToward([nx, nz]) };
            alike(() => {
                if (kind === 'lifeguards') addLifeguardChair(context, placement);
                else if (kind === 'plants') addPlant(context, placement, 1.6);
                else if (kind === 'benches') addBench(context, placement, 1.7);
                else if (kind === 'footBaths') addFootBath(context, placement, 1.6);
                else addShowerColumn(context, placement);
            });
        }
};

/** Spouts along the wall at `side`, two metres apart and all running, wherever it is solid and bare. */
const lineSpouts = (context: ChunkContext, side: Side): void => {
    const height = 1.15;
    const [nx, , nz] = wallFaceNormal(side);
    const span = openSpanOf(context.info.edges[side].shape);
    for (const along of gridCenters(context.size, 2)) {
        const stretch: Vec2 = [along - 0.35, along + 0.35];
        if (span && stretch[1] >= span[0] && stretch[0] <= span[1]) continue;

        const [x, , z] = wallFacePoint(side, along, 0, 0.45);
        // The spout's plate covers the wall from a little under its mouth to a little over it.
        if (!context.placement.claim(rectAround([x, z], 0.3))) continue;
        if (!context.mountOnWall(side, stretch, [height - 0.3, height + 0.35])) continue;

        const [wallX, , wallZ] = wallFacePoint(side, along, 0);
        addWallSpout(context, { position: [wallX, wallZ], turns: turnsToward([nx, nz]) }, height);
    }
};

/**
 * One thing along the walls, evenly spaced and all alike, the same all over a wing: benches, stools, towel stands,
 * plants, slipper racks, showers, or spouts all running from the wall. In as many wings the walls are bare.
 */
export const furnishWalls = (context: ChunkContext): void => {
    const kind = wingRandom(context.info, 'bathWalls').weighted({
        nothing: 3,
        benches: 2,
        stools: 1,
        towels: 1.2,
        plants: 1.2,
        slippers: 0.6,
        showers: 0.6,
        spouts: 1.4,
    });
    if (kind === 'nothing') return;

    if (kind === 'spouts') {
        for (const side of sides) lineSpouts(context, side);
        return;
    }
    const { half, add } = wallThings[kind];
    const alike = twinsIn(context);
    for (const side of sides) {
        const [nx, , nz] = wallFaceNormal(side);
        for (const along of gridCenters(context.size, 4)) {
            const [x, , z] = wallFacePoint(side, along, 0, 0.45);
            if (!context.placement.claim(rectAround([x, z], nx ? 0.3 : half, nz ? 0.3 : half))) continue;

            alike(() => add(context, { position: [x, z], turns: turnsToward([nx, nz]) }));
        }
    }
};

/**
 * Loungers set across the frame's axis at one across position, feet towards the water on the side
 * `towards` (1 or -1 across), in pairs with now and then a little table between the two, as pool staff lay
 * them out: side by side down the pool's length, a walk left along the edge at their feet.
 */
export const loungerRow = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    towards: 1 | -1,
    alongRange: Vec2,
): void => {
    const { random } = context;
    const turns = frame.facingAcross(towards);
    const footprint = (along: number) => frame.rect([along - 0.4, along + 0.4], [across - 1, across + 1]);
    for (let along = alongRange[0]; along <= alongRange[1] - 0.4; ) {
        const pair = random.chance(0.75);
        const table = pair && random.chance(0.45);
        const second = along + (table ? 1.45 : 0.95);
        const spots = pair && second <= alongRange[1] ? [along, second] : [along];
        for (const spot of spots) {
            if (random.chance(0.85) && context.placement.claim(footprint(spot)))
                addLounger(context, nudged(random, { position: frame.point(spot, across), turns }, 0.04, 0.05));
        }
        if (table && spots.length === 2) {
            const [tx, tz] = frame.point((along + second) / 2, across - towards * 0.45);
            if (context.placement.claim(rectAround([tx, tz], 0.25)))
                addPoolsideTable(context, { position: [tx, tz], turns: randomTurns(random) });
        }
        along = spots[spots.length - 1] + random.range(1.5, 2.4);
    }
};

/** The whole chunk as one room, for fitting things against its walls. */
export const wholeRoom = (context: ChunkContext): Rect => rectOf(0, 0, context.size, context.size);

/** Fits `place` against `side` of the whole chunk with a footprint of `size`, where the wall is free. */
export const againstWall = (
    context: ChunkContext,
    side: Side,
    size: Vec2,
    place: (placement: PropPlacement) => void,
    options: { stand?: number; offset?: number } = {},
): boolean => {
    const placement = claimAgainstRoomWall(
        context,
        wholeRoom(context),
        side,
        size,
        options.stand ?? size[1] / 2,
        options.offset ?? 0,
    );
    if (placement) place(placement);
    return Boolean(placement);
};

/**
 * A sculpted animal (or a pair) standing at `at` on dry floor, where its footprint is free. Returns whether
 * one went up.
 */
export const placeAnimal = (context: ChunkContext, at: Vec2, kind: 'animal' | 'animalPair' = 'animal'): boolean => {
    const piece = pieceOf(context, context.random, kind);
    if (!piece) return false;

    const [halfX, halfZ] = piece.half;
    const reach = Math.max(halfX, halfZ) + 0.25;
    if (
        !context.isClear(rectAround(at, reach)) ||
        !context.placement.claim(rectAround(at, reach), { ignoreCorners: true })
    )
        return false;

    piece.draw({ position: at, turns: randomTurns(context.random) });
    return true;
};

/** Against one side wall of `room`, a little nearer its door than its back: where the stove goes. */
export const stoveSpot = (room: Rect, back: Side, random: ChunkContext['random']): PropPlacement => {
    const [x, z] = rectCenter(room);
    const [ux, , uz] = wallFaceNormal(back);
    const side = random.pick(sides.filter((candidate) => candidate !== back && candidate !== oppositeSide[back]));
    const [nx, , nz] = wallFaceNormal(side);
    const half = nx ? (room.x1 - room.x0) / 2 : (room.z1 - room.z0) / 2;
    const inset = half - 0.75;
    return { position: [x + ux * 0.6 - nx * inset, z + uz * 0.6 - nz * inset], turns: turnsToward([nx, nz]) };
};

/** What else a sauna room holds beside its benches and stove: a bucket or two, a stool, a towel stand. */
export const addSaunaExtras = (context: ChunkContext, room: Rect, buckets: number): void => {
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

/**
 * A sauna in `room`: tiered benches across the back wall, and down a side wall too in a big one, the stove
 * against the other side near the door, a bucket by it and a dish of light overhead.
 */
export const fitSauna = (context: ChunkContext, room: PlanRoom): void => {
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
 * A barrel vault down the middle of the room along `frame`, 6.8 m across, carried on a marble arcade under each
 * side, with an aisle beyond each arcade. Returns false, and builds nothing, where a stair stands in the way.
 */
export const addVaultOnArcades = (context: ChunkContext, frame: AxisFrame): boolean => {
    const { size, ceilingHeight } = context;
    const middle = size / 2;
    const radius = 3.4;
    if (!context.clearOfStairs(frame.rect([0, size], [middle - radius - 0.3, middle + radius + 0.3]))) return false;

    const springing = ceilingHeight - radius;
    addBarrelVault(context, frame.rect([0, size], [middle - radius, middle + radius]), frame.axis, {
        springHeight: springing,
        material: 'hammamPlaster',
        capEnds: true,
    });
    // The arches crown under the vault's springing, so it rises from solid wall along the top of each arcade.
    const bays = 5;
    const pierWidth = 0.6;
    const archRadius = (size / bays - pierWidth) / 2;
    for (const across of [middle - radius, middle + radius])
        addArcade(context, frame.point(0, across), frame.point(size, across), {
            bays,
            pierWidth,
            springHeight: springing - archRadius - 0.2,
            top: ceilingHeight,
            thickness: 0.4,
            material: 'marbleWhite',
        });
    return true;
};

/** The wall stretch `along` at `side` and its point on the wall's face, where nothing opens it and the spout's plate may hang. */
const wallMount = (context: ChunkContext, side: Side, along: number, heights: Vec2): PropPlacement | null => {
    const span = openSpanOf(context.info.edges[side].shape);
    const stretch: Vec2 = [along - 0.35, along + 0.35];
    if (span && stretch[1] >= span[0] && stretch[0] <= span[1]) return null;
    if (!context.mountOnWall(side, stretch, heights)) return null;

    const [x, , z] = wallFacePoint(side, along, 0);
    const [nx, , nz] = wallFaceNormal(side);
    return { position: [x, z], turns: turnsToward([nx, nz]) };
};

/**
 * A row of wash stations along the wall at `side`, as a bathhouse has them: at each a low stool, a bucket, and
 * a tap on the wall over them, to sit and scrub before the water. A ceiling is lowered over the row.
 * Returns how many stations stand.
 */
export const addWashRow = (context: ChunkContext, side: Side, spacing = 1.1): number => {
    const { random, size } = context;
    const [nx, , nz] = wallFaceNormal(side);
    const turns = turnsToward([nx, nz]);
    let stations = 0;
    for (let along = 1.6; along <= size - 1.6; along += spacing) {
        const [x, , z] = wallFacePoint(side, along, 0, 0.55);
        if (!context.placement.claim(rectAround([x, z], nx ? 0.5 : 0.45, nz ? 0.5 : 0.45), { borderMargin: 0 }))
            continue;

        const tap = wallMount(context, side, along, [0.55, 1.2]);
        if (tap) addWallSpout(context, tap, 0.9);
        addSpaStool(context, nudged(random, { position: [x, z], turns }, 0.02));
        const [bx, , bz] = wallFacePoint(side, along + 0.3, 0, 0.45);
        addBucket(context, { position: [bx, bz], turns: randomTurns(random) });
        stations++;
    }
    return stations;
};

/**
 * Pools set in bays along the wall at `side`, off a walk they share: each `depth` metres from the wall, its width
 * in `width`, with a pier of the wall between bays and a lowered ceiling over them all. `bay` draws the pool in the
 * rect it is given, and where it cannot stand beside a doorway that bay is left out. Returns the pools' rects.
 */
export const addPoolBays = (
    context: ChunkContext,
    side: Side,
    options: { count: number; width: Vec2; depth: Vec2; soffit: number; bay: (rect: Rect, index: number) => void },
): Rect[] => {
    const { random, size } = context;
    const widths = Array.from({ length: options.count }, () => random.range(...options.width));
    const depth = random.range(...options.depth);
    const pier = 0.7;
    const length = widths.reduce((sum, width) => sum + width, 0) + pier * (options.count - 1);
    let along = (size - length) / 2 + random.range(-1, 1);
    const pools: Rect[] = [];
    const reach = depth + 0.7;
    const alongSide = side === 'n' || side === 's';
    for (const [index, width] of widths.entries()) {
        const rect = sideStrip(context, side, depth, [along, along + width], 0.7);
        const start = along;
        along += width + pier;
        if (
            !context.placement.isFree(expandRect(rect, 0.6)) ||
            !context.isClear(expandRect(rect, 0.6)) ||
            !context.clearOfStairs(rect)
        )
            continue;

        options.bay(rect, index);
        pools.push(rect);
        const post = sideStrip(context, side, reach, [start + width + 0.1, start + width + pier - 0.1]);
        if (index < options.count - 1 && context.placement.claim(post)) {
            context.mesh.box(
                'marbleWhite',
                [post.x0, 0, post.z0],
                [post.x1, options.soffit, post.z1],
                ['bottom', 'top'],
            );
            context.addBoxCollider(post);
        }
    }
    if (pools.length === 0) return pools;

    const from = Math.min(...pools.map((pool) => (alongSide ? pool.x0 : pool.z0)));
    const to = Math.max(...pools.map((pool) => (alongSide ? pool.x1 : pool.z1)));
    const under = sideStrip(context, side, reach + 1, [from, to]);
    if (context.clearOfStairs(under)) addDropCeiling(context, under, options.soffit);
    return pools;
};

/** A stool or a little table on the walk, at the middle of the front of a pool in a bay along the wall at `side`, now and then. */
export const poolsideSeat = (context: ChunkContext, pool: Rect, side: Side): void => {
    const { random } = context;
    if (!random.chance(0.6)) return;

    const [middleX, middleZ] = rectCenter(pool);
    const points: Record<Side, Vec2> = {
        n: [middleX, pool.z1 + 0.6],
        s: [middleX, pool.z0 - 0.6],
        w: [pool.x1 + 0.6, middleZ],
        e: [pool.x0 - 0.6, middleZ],
    };
    const at = points[side];
    if (!context.placement.claim(rectAround(at, 0.35))) return;

    if (random.chance(0.6)) addSpaStool(context, { position: at, turns: randomTurns(random) });
    else addPoolsideTable(context, { position: at, turns: randomTurns(random) });
};

/**
 * The sides of a municipal pool hall: on one long wall a spectator deck of boards raised on a platform, up a few
 * steps from the end, with parents' benches along its rail, and on the other a low strip of changing cabins and a
 * bench under a lowered ceiling. Each is left out where a doorway or stair takes its floor. The deck is boards
 * unless `materials` says otherwise.
 */
export const municipalSides = (
    context: ChunkContext,
    frame: AxisFrame,
    materials: { top: MaterialKey; side: MaterialKey } = { top: 'pineWood', side: 'plasterWall' },
): void => {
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
        addPlatform(context, deck, { height, material: materials.top, sideMaterial: materials.side, stairs: [steps] });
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

/**
 * A row of changing cubicles along a pool hall `across` metres in, their backs to the walk behind and their doors
 * onto the pool as `facing` says, as a Victorian bath lines its sides. A gap of `gap` along the row lets a way cross it.
 */
export const addCubicleRow = (
    context: ChunkContext,
    frame: AxisFrame,
    { across, facing, gap }: { across: number; facing: 1 | -1; gap: Vec2 },
): void => {
    const { size, random } = context;
    const [front, back] = facing === 1 ? [across + 1.3, across] : [across, across - 1.3];
    for (let along = 1.2; along < size - 1.2; along += 1.15) {
        if (along + 0.55 > gap[0] && along - 0.55 < gap[1]) continue;
        if (random.chance(0.08) || !context.placement.claim(frame.rect([along - 0.55, along + 0.55], [back, front])))
            continue;

        addChangingCabin(
            context,
            { position: frame.point(along, across), turns: frame.facingAcross(facing) },
            1.1,
            1.3,
        );
    }
};

/**
 * What a racing pool is ruled with, lying `along` the frame with its `lanes` over `width` either side of `across`: a
 * rope down each line between lanes, a starting block on the coping at the start end of each, and with `flags`
 * the backstroke flags across the pool near each end, where no stair stands under their posts.
 */
export const addRaceFittings = (
    context: ChunkContext,
    frame: AxisFrame,
    {
        along: [start, end],
        across,
        width,
        lanes,
        flags = false,
    }: { along: Vec2; across: number; width: number; lanes: number; flags?: boolean },
): void => {
    const { random } = context;
    for (let rope = 1; rope < lanes; rope++)
        addLaneRope(
            context,
            {
                position: frame.point((start + end) / 2, across - width / 2 + (rope * width) / lanes),
                turns: frame.axis === 'x' ? 0 : 1,
                elevation: worldConfig.waterLevel,
            },
            end - start - 1.4,
        );
    for (let lane = 0; lane < lanes; lane++) {
        if (!random.chance(0.85)) continue;

        const laneMiddle = across - width / 2 + ((lane + 0.5) * width) / lanes;
        addStartingBlock(context, {
            position: frame.point(start - 0.3, laneMiddle),
            turns: frame.facingAlong(1),
            elevation: 0.03,
        });
    }
    if (!flags) return;

    const span = width + 2;
    for (const along of [start + 2.5, end - 2.5]) {
        const line = frame.rect([along - 0.2, along + 0.2], [across - span / 2 - 0.2, across + span / 2 + 0.2]);
        if (!context.clearOfStairs(line)) continue;

        context.placement.reserve(line);
        const [x, z] = frame.point(along, across);
        addBackstrokeFlags(context, { position: [x, z], turns: frame.axis === 'x' ? 1 : 0 }, span);
    }
};

/** A pace clock high on the solid wall at `side`, at `along` metres, facing into the room; nothing where the wall is open. */
export const addPaceClockOn = (context: ChunkContext, side: Side, along: number): void => {
    if (!solidSides(context).includes(side)) return;

    const height = Math.min(context.ceilingHeight - 1, 3.4);
    const [x, , z] = wallFacePoint(side, along, height);
    const [nx, , nz] = wallFaceNormal(side);
    addPaceClock(context, { position: [x, z], turns: turnsToward([nx, nz]), elevation: height });
};
