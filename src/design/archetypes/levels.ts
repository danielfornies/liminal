import type { ChunkContext } from '../../construction/ChunkContext';
import { type CarveOptions, type Carving, carveClimbs } from '../../construction/elements/carvedStairs';
import { gallerySides } from '../../construction/elements/galleries';
import {
    addRingTiers,
    addTerraces,
    type LevelStyle,
    type RaisedOpening,
    type ReachOptions,
    raisedOpenings,
    reachRaisedOpenings,
    type TerraceStyle,
    wallFrame,
    wallStretch,
} from '../../construction/elements/levels';
import { addBulb, addPendant } from '../../construction/elements/lighting';
import { addPool } from '../../construction/elements/pool';
import { reachBySpiral, type SpiralForm } from '../../construction/elements/spiralClimb';
import { addSkylight } from '../../construction/elements/structure';
import { addWallGallery } from '../../construction/elements/wallGallery';
import { climbsBeforeGivingUp } from '../../construction/joinedUp';
import { addStreetLamp } from '../../construction/props/cityProps';
import { edgeOpeningLevel, edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import { hash, hashUnit, SeededRandom } from '../../shared/random';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { ChunkInfo } from '../../types/chunk';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides, type ZoneId } from '../../types/world';
import { isModernThrough } from '../metroLines';
import { solidForms, stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { fixtureState, gridCenters } from './recipes';
import { fillWell } from './stairWells';
import { addTerraceHeart, leaveOnTerraces } from './terraceHearts';

/**
 * Rooms that climb. Where a wing of the world stands a storey or several above its neighbour, the layout
 * puts a room that climbs on the low side, and the edge between them opens high in its wall: any indoor
 * room, its stair cut into its walls or set against them under a balcony, or one built for it: a stair hall,
 * a spa hall ringed by tiers of galleries, terraces under the open sky. Every stair leads to a way on.
 */

/** How far apart the floors of the world lie. */
export const storey = 4.5;

/** The ways above the clouds, fair or fallen. */
const skywayLevel: Partial<Omit<LevelStyle, 'guard'>> = {
    floor: 'skyPaving',
    fascia: 'heavenWhite',
    underside: 'heavenWhite',
    stair: { width: 1.6, material: 'skyPaving' },
    depth: 2.6,
};

/** In a station of the metro built lately the rest is as its walls and its floor are. */
const modernLevels: Partial<Omit<LevelStyle, 'guard'>> = { stair: { width: 1.4, material: 'galleryGranite' } };

/** Balconies and stairs in a zone's own finish; zones without one take their floor, walls and ceiling. */
const levelStyles: Partial<Record<ZoneId, Partial<Omit<LevelStyle, 'guard'>>>> = {
    spa: {
        floor: 'spaFloor',
        fascia: 'marbleWhite',
        underside: 'plaster',
        stair: { width: 1.4, material: 'marbleWhite' },
    },
    service: {
        floor: 'concrete',
        fascia: 'concrete',
        stair: { width: 1.2, material: 'concrete' },
        depth: 1.8,
    },
    nightPools: { stair: { width: 1.4, material: 'nightDeck' } },
    houses: {
        fascia: 'plankOld',
        underside: 'plankOld',
        stair: { width: 1.2, material: 'plankOld' },
        depth: 1.6,
        thickness: 0.3,
    },
    flats: { fascia: 'schoolDistemper', stair: { width: 1.3, material: 'grimeConcrete' }, depth: 1.8 },
    office: {
        fascia: 'plaster',
        stair: { width: 1.3, material: 'concrete' },
    },
    school: {
        fascia: 'schoolBlockCream',
        stair: { width: 1.6, material: 'schoolTerrazzo' },
    },
    gallery: {
        floor: 'galleryOak',
        fascia: 'galleryWhite',
        underside: 'galleryCeiling',
        stair: { width: 1.8, material: 'galleryWhite' },
        depth: 2.6,
    },
    hotel: {
        fascia: 'woodPanel',
        stair: { width: 1.3, material: 'woodPanel' },
    },
    palace: {
        fascia: 'marbleWhite',
        stair: { width: 1.6, material: 'marbleWhite' },
        depth: 2.8,
    },
    brutalist: {
        stair: { width: 1.5, material: 'boardConcrete' },
        depth: 2.8,
        thickness: 0.6,
    },
    cathedral: {
        fascia: 'gothicStone',
        stair: { width: 1.4, material: 'gothicStone' },
        depth: 2.6,
    },
    skyway: skywayLevel,
    fallenSky: skywayLevel,
    celestial: {
        floor: 'spireFloor',
        fascia: 'spireMarble',
        underside: 'spireVault',
        stair: { width: 1.8, material: 'spireMarble' },
        depth: 3,
    },
    parking: { stair: { width: 1.2, material: 'concrete' } },
    poolrooms: { stair: { width: 1.4, material: 'dreamFloor' } },
    sewer: {
        floor: 'sewerConcrete',
        fascia: 'sewerBrick',
        stair: { width: 1.2, material: 'sewerConcrete' },
    },
    metro: {
        floor: 'metroPaving',
        fascia: 'metroIron',
        stair: { width: 1.4, material: 'metroPaving' },
    },
    // Ledges of the rock itself, a waist-high lip of it at their edge, steps worn into it.
    cave: {
        floor: 'caveFloor',
        fascia: 'caveRock',
        underside: 'caveRock',
        stair: { width: 1.5, material: 'caveRock' },
        thickness: 0.7,
    },
    catacombs: {
        floor: 'catacombFloor',
        fascia: 'catacombRock',
        underside: 'catacombRock',
        stair: { width: 1.1, material: 'catacombRock' },
        thickness: 0.6,
    },
    hell: {
        floor: 'hellFloor',
        fascia: 'hellBasalt',
        underside: 'hellBasalt',
        stair: { width: 1.5, material: 'hellBasalt' },
        thickness: 0.7,
    },
    winter: {
        floor: 'plankOld',
        fascia: 'cabinLog',
        underside: 'plankOld',
        stair: { width: 1.3, material: 'plankOld' },
    },
    canyon: {
        floor: 'canyonSand',
        fascia: 'canyonRock',
        underside: 'canyonRock',
        stair: { width: 1.5, material: 'canyonRock' },
        thickness: 0.7,
    },
};

/**
 * How often a zone's rooms cut their stairs into their own mass rather than set them before a wall, the mass
 * they cut them from, and how often the cut is a tunnel or the stair rises to a bridge across the room.
 * Only stairs of solid steps are cut; steel and floating ones stand free. A zone not listed takes the
 * defaults and cuts its stairs from their own sides. A zone that `hews` its stairs leaves them in the rock of
 * its caves, cheeks and landings and all, and its wall towers and balconies with them (see
 * `construction/elements/hewn.ts`).
 */
type CarvingOdds = { odds: number; mass?: MaterialKey; tunnels: number; bridges: number; hews?: boolean };

const carvingDefaults: CarvingOdds = { odds: 0.9, tunnels: 0.35, bridges: 0.25 };

const carvings: Partial<Record<ZoneId, Partial<CarvingOdds>>> = {
    spa: { odds: 1, mass: 'marbleWhite', tunnels: 0.6, bridges: 0.1 },
    nightPools: { odds: 1, mass: 'nightTile', bridges: 0.35 },
    poolrooms: { odds: 1, mass: 'dreamWall', tunnels: 0.5, bridges: 0.35 },
    service: { odds: 0.85, mass: 'serviceWall' },
    office: { odds: 0.8, mass: 'plaster' },
    school: { odds: 0.8, mass: 'schoolBlockCream', tunnels: 0.2 },
    gallery: { odds: 0.95, mass: 'galleryWhite', tunnels: 0.25, bridges: 0.45 },
    hotel: { odds: 0.85, mass: 'woodPanel', tunnels: 0.15 },
    palace: { odds: 0.95, mass: 'marbleWhite', tunnels: 0.25, bridges: 0.4 },
    cathedral: { odds: 1, mass: 'gothicStone', tunnels: 0.45, bridges: 0.2 },
    celestial: { odds: 0.9, mass: 'spireMarble', tunnels: 0.15, bridges: 0.5 },
    brutalist: { odds: 1, mass: 'boardConcrete', tunnels: 0.45, bridges: 0.4 },
    megastructure: { odds: 1, mass: 'megaConcrete', tunnels: 0.4, bridges: 0.45 },
    mainframe: { odds: 0.7, mass: 'framePanel', tunnels: 0.3 },
    works: { odds: 1, mass: 'worksConcrete', tunnels: 0.3, bridges: 0.5 },
    amberHalls: { odds: 1, mass: 'amberStone' },
    parking: { mass: 'garageConcrete' },
    sewer: { odds: 1, mass: 'sewerBrick', tunnels: 0.5 },
    metro: { odds: 0.8, mass: 'metroTile', tunnels: 0.7 },
    cave: { odds: 1, mass: 'caveRock', tunnels: 0.5, bridges: 0.15 },
    hell: { odds: 1, mass: 'hellBasalt', tunnels: 0.5, bridges: 0, hews: true },
    catacombs: { odds: 1, mass: 'catacombRock', tunnels: 0.7, bridges: 0 },
    // A tenement's stairs stand open round the well its lift goes up, and a house's are joinery.
    flats: { odds: 0 },
    houses: { odds: 0 },
};

const carvingOf = (info: ChunkInfo): CarvingOdds => ({
    ...carvingDefaults,
    ...carvings[info.record.zone],
    ...(isModernThrough(info) ? { mass: 'panelConcrete' } : {}),
});

/**
 * How often a zone's rooms climb to their raised openings by spiral stairs, and the forms they take: free
 * round a slim newel, wound round a core of the zone's mass, or inside a round drum of it. Zones not listed
 * take the defaults.
 */
type SpiralOdds = { odds: number; forms: Partial<Record<SpiralForm, number>> };

const spiralDefaults: SpiralOdds = { odds: 0.3, forms: { newel: 2, core: 1, drum: 1 } };

const spirals: Partial<Record<ZoneId, Partial<SpiralOdds>>> = {
    spa: { odds: 0.25, forms: { core: 2, drum: 2 } },
    poolrooms: { odds: 0.45, forms: { core: 2, drum: 2 } },
    office: { forms: { newel: 3, core: 1 } },
    school: { odds: 0.15, forms: { newel: 1, core: 1 } },
    gallery: { odds: 0.35, forms: { drum: 2, core: 2, newel: 1 } },
    hotel: { odds: 0.4, forms: { newel: 3, drum: 1 } },
    palace: { odds: 0.45, forms: { drum: 2, core: 1, newel: 1 } },
    cathedral: { odds: 0.6, forms: { drum: 3, core: 2 } },
    celestial: { odds: 0.8, forms: { newel: 3, core: 1 } },
    brutalist: { odds: 0.45, forms: { core: 2, drum: 2 } },
    megastructure: { odds: 0.4, forms: { core: 2, drum: 1 } },
    amberHalls: { odds: 0.4, forms: { core: 1, drum: 1 } },
    service: { forms: { newel: 2, drum: 1 } },
    parking: { forms: { drum: 2, core: 1 } },
    sewer: { odds: 0.2, forms: { drum: 1 } },
    cave: { odds: 0.1, forms: { core: 1 } },
    catacombs: { odds: 0.35, forms: { core: 2, drum: 1 } },
    flats: { odds: 0 },
    houses: { odds: 0 },
    hell: { odds: 0 },
    canyon: { odds: 0 },
    winter: { odds: 0 },
    swamp: { odds: 0 },
    works: { forms: { newel: 3, core: 1 } },
    gasworks: { odds: 0 },
    downs: { odds: 0 },
    cornfield: { odds: 0 },
    backyards: { odds: 0 },
};

/**
 * How a room climbs along its walls: as `ReachOptions` asks, rising out to bridges where it is built round its
 * climb (`bridges`), and always by spirals where it `winds`.
 */
type ClimbOptions = ReachOptions & Pick<CarveOptions, 'bridges' | 'winding'> & { winds?: boolean };

/** What sets the streams of a room's stairs apart where they are laid again. */
const again = ({ climbsFailed }: ChunkContext): number[] => (climbsFailed ? [climbsFailed] : []);

/**
 * Reaches what raised openings it can by spiral stairs, where a room built round its climb winds its way up: drawn from a stream
 * of its own, so deciding disturbs nothing else. Returns the openings it reached.
 */
const windUp = (context: ChunkContext, style: LevelStyle, options: ClimbOptions): RaisedOpening[] => {
    const { info } = context;
    const random = new SeededRandom(
        hash(
            info.sameInEveryWorld ? 0 : info.worldSeed,
            info.coordinates.x,
            info.coordinates.z,
            'spiral',
            ...again(context),
        ),
    );
    const odds = { ...spiralDefaults, ...spirals[info.record.zone] };
    const winds = random.chance(odds.odds) || options.winds === true;
    if (options.hug || !winds) return [];

    const form = random.weighted(odds.forms);
    const mass = carvingOf(info).mass ?? style.fascia;
    const openings = raisedOpenings(context);
    const raisedSides = new Set([...openings.map((opening) => opening.side), ...(options.crowded ?? [])]);
    // The walls of the other raised openings keep a strip for their own balconies.
    const besideOthers = (opening: RaisedOpening) =>
        [...raisedSides]
            .filter((side) => side !== opening.side)
            .map((side) => wallFrame(side).rect([0, context.size], [0, style.depth + 0.4]));
    return openings.filter(
        (opening) =>
            !options.skip?.(opening) &&
            reachBySpiral(context, opening, {
                form,
                mass,
                style,
                bounds: wallStretch(context, opening, style, raisedSides),
                avoid: [...(options.avoid ?? []), ...context.stairwells, ...besideOthers(opening)],
                random,
            }),
    );
};

/** Whether and how a room cuts its stairs, drawn from a stream of its own so deciding disturbs nothing else. */
const carvingFor = (context: ChunkContext, style: LevelStyle): Carving | undefined => {
    const { info } = context;
    const random = new SeededRandom(
        hash(
            info.sameInEveryWorld ? 0 : info.worldSeed,
            info.coordinates.x,
            info.coordinates.z,
            'carving',
            ...again(context),
        ),
    );
    const odds = carvingOf(info);
    const form = style.stair.finish?.form ?? 'block';
    if (!solidForms.some((each) => each === form) || !random.chance(odds.odds)) return undefined;

    return {
        mass: odds.mass ?? style.stair.sideMaterial ?? style.fascia,
        cheek: random.chance(odds.tunnels) ? 'tunnel' : 'raking',
        bridge: random.chance(odds.bridges),
        hewn: odds.hews ?? false,
        random,
    };
};

const levelStyleFor = (context: ChunkContext): LevelStyle => {
    const { materials } = context.info.zone;
    const look = stairLookFor(context);
    const base: LevelStyle = {
        floor: materials.floor,
        fascia: materials.wallUpper,
        underside: materials.ceiling,
        // Each room's stairs take one of its zone's looks, and its balconies the same guard.
        guard: look.guard,
        stair: { width: 1.3, material: materials.floor },
        depth: 2.2,
        thickness: 0.45,
        ...(isModernThrough(context.info) ? modernLevels : levelStyles[context.info.record.zone]),
        hewn: carvings[context.info.record.zone]?.hews,
    };
    return { ...base, stair: { ...base.stair, ...stairOf(look) } };
};

/**
 * Lifts the room's ceiling a full storey over its highest floor (`highest`), and clear of the raised
 * openings in its walls. Those openings answer only to the neighbour's ceiling, so this reads none of its own.
 */
const raiseOver = (context: ChunkContext, highest: number, headroom: number): void => {
    const tops = sides.map((side) => (edgeOpeningLevel(context, side) > 0.05 ? edgeOpeningTop(context, side) : 0));
    context.raiseCeiling(Math.max(highest + headroom, ...tops.map((top) => top + 0.5)));
};

/** Lifts the room's ceiling as {@link buildStairHall} will, for windows cut before the hall is built to be as tall as it. */
export const raiseOverOpenings = (context: ChunkContext): void =>
    raiseOver(context, raisedOpenings(context)[0]?.level ?? storey, Math.max(context.info.zone.ceilingHeight, 3.6));

/** Pendants hung in the open middle of a tall hall, their globes staggered down through its floors. */
const hangPendants = (context: ChunkContext, heights: Vec2, count: number): void => {
    const { random, size } = context;
    const spots = gridCenters(size, size / 3).flatMap((x) => gridCenters(size, size / 3).map((z): Vec2 => [x, z]));
    let hung = 0;
    for (const spot of random.shuffle(spots)) {
        if (hung >= count) break;
        if (!context.isClear(rectAround(spot, 0.5))) continue;

        const state = fixtureState(random, { flickering: 0.06, dead: 0.08 }, context.blackoutAt(spot));
        if (state === 'dead') continue;
        addPendant(context, spot, random.range(heights[0], heights[1]));
        hung++;
    }
};

/** A lamp in the zone's fitting over each balcony, near the wall, so every floor of the hall has its own light. */
const lightBalconies = (context: ChunkContext, openings: readonly RaisedOpening[], style: LevelStyle): void => {
    for (const { side, level, span } of openings.slice(0, 4)) {
        const [x, z] = wallFrame(side).point(middleOfSpan(span), style.depth * 0.5);
        const state = fixtureState(context.random, { flickering: 0.15, dead: 0.1 }, context.blackoutAt([x, z]));
        addBulb(context, [x, level + 2.6, z], { state, cableTop: level + 3.2 });
    }
};

/** How wide a walk is left along a cut stair. */
const walkMeters = 0.9;

/** The style of a tower and balcony standing where no cut fits: cast in the mass the room cuts its stairs from. */
const castIn = (style: LevelStyle, { mass, hewn }: Carving): LevelStyle =>
    hewn
        ? style
        : {
              ...style,
              fascia: mass,
              guard: { style: 'parapet', material: mass },
              stair: { ...style.stair, sideMaterial: mass },
          };

/**
 * One gallery round the walls to every raised opening, for a room whose stairs left one cut off when each had
 * its own. Drawn anew each time the stairs are laid again. Returns the openings it reached.
 */
const joinWithGallery = (
    context: ChunkContext,
    style: LevelStyle,
    { skip, avoid }: ClimbOptions = {},
): RaisedOpening[] => {
    const { info, climbsFailed } = context;
    const carving = carvingFor(context, style);
    return addWallGallery(context, {
        style: carving ? castIn(style, carving) : style,
        random: new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'gallery', climbsFailed)),
        skip: skip ?? (() => false),
        avoid: avoid ?? [],
    });
};

/**
 * Reaches the room's raised openings: by spiral stairs where it winds its way up, along its walls by stairs
 * cut into its mass where it cuts them, with a lamp in each tunnel, and by balconies and stair towers to the rest. A room built round its climb says so
 * with `bridges`, and its stairs may rise out in it to bridges. Returns the openings it reached.
 */
const climbAlongWalls = (context: ChunkContext, style: LevelStyle, asked: ClimbOptions = {}): RaisedOpening[] => {
    const joined = context.climbsFailed ? joinWithGallery(context, style, asked) : [];
    if (joined.length) return joined;

    const before = context.stairwells.length;
    const wound = windUp(context, style, asked);
    const options = {
        ...asked,
        skip: (opening: RaisedOpening) =>
            (asked.skip?.(opening) ?? false) || wound.some((each) => each.side === opening.side),
        avoid: [...(asked.avoid ?? []), ...context.stairwells.slice(before)],
    };
    const carving = carvingFor(context, style);
    if (!carving) return [...wound, ...reachRaisedOpenings(context, style, options)];

    const carvedFrom = context.stairwells.length;
    const solidFrom = context.solidStairs.length;
    const carved = carveClimbs(context, style, carving, options);
    for (const lamp of carved.lamps) {
        const state = fixtureState(
            carving.random,
            { flickering: 0.2, dead: 0.15 },
            context.blackoutAt([lamp[0], lamp[2]]),
        );
        addBulb(context, lamp, { state, cableTop: lamp[1] + 0.35 });
    }
    const skip = (opening: RaisedOpening) =>
        options.skip(opening) || carved.reached.some((each) => each.side === opening.side);
    const avoid = [...options.avoid, ...context.stairwells.slice(carvedFrom)];
    const cuts = context.solidStairs.slice(solidFrom);
    const towered = reachRaisedOpenings(context, castIn(style, carving), { ...options, skip, avoid });
    // A walk along every cut stair, so nothing set down against its flank shuts in its foot.
    for (const rect of cuts) context.placement.reserve(expandRect(rect, walkMeters));
    return [...wound, ...carved.reached, ...towered];
};

/**
 * For a room not built to climb, where the layout raised openings in its walls: lifts its ceiling over
 * them and, before the room claims its floor, climbs to each along its walls (see {@link climbAlongWalls}),
 * `winding` round their corners where the room leaves floor for it.
 */
export const climbToRaisedOpenings = (context: ChunkContext, winding = true): void => {
    const openings = raisedOpenings(context);
    if (context.isOutdoor || !openings.length) return;

    const style = levelStyleFor(context);
    raiseOver(context, openings[0].level, Math.max(context.info.zone.ceilingHeight, 3.2));
    lightBalconies(context, climbAlongWalls(context, style, { hug: true, winding }), style);
};

/** The lowest raised opening between `low` and `high` metres up, for a room whose own stair can climb that far. */
export const raisedOpeningWithin = (context: ChunkContext, [low, high]: Vec2): RaisedOpening | undefined =>
    raisedOpenings(context)
        .filter((opening) => opening.level > low - 0.05 && opening.level < high + 0.05)
        .sort((a, b) => a.level - b.level)[0];

/** The height a room must reach to clear all its raised openings with `headroom` to spare: 0 without any. */
export const raisedCeiling = (context: ChunkContext, headroom: number): number => {
    const highest = raisedOpenings(context)[0];
    return highest ? Math.max(highest.level + headroom, edgeOpeningTop(context, highest.side) + 0.5) : 0;
};

/**
 * For a room built to climb that reached `reached` by its own stair: a way along the walls up to every other
 * raised opening (see {@link climbAlongWalls}), round what it built.
 */
export const climbToTheRest = (
    context: ChunkContext,
    reached: readonly RaisedOpening[],
    avoid: readonly Rect[] = [],
): void => {
    const style = levelStyleFor(context);
    const skip = (opening: RaisedOpening) => reached.some((each) => each.side === opening.side);
    lightBalconies(context, climbAlongWalls(context, style, { hug: true, skip, avoid }), style);
};

/**
 * For a hall whose gallery, `depth` deep at `height`, is its way up: stairs to every raised opening off
 * the gallery's height, clear of the walls whose openings it meets; then those walls, which it must run
 * along, and the others it may, untouched by those stairs.
 */
export const planGalleryClimb = (
    context: ChunkContext,
    height: number,
    depth: number,
    thickness: number,
): { onGallery: Side[]; others: Side[] } => {
    const strip = (side: Side) => wallFrame(side).rect([0, context.size], [0, depth + 0.4]);
    const meets = raisedOpenings(context).filter((opening) => Math.abs(opening.level - height) < 0.05);
    const onGallery = meets.map((opening) => opening.side);
    climbToTheRest(context, meets, onGallery.map(strip));
    const others = gallerySides(context, height, thickness, depth).filter((side) => !onGallery.includes(side));
    return { onGallery, others };
};

/** Ways along the walls up to the raised openings on `wanted` sides, for a room whose own way up failed. */
export const climbTo = (context: ChunkContext, wanted: readonly Side[]): void =>
    climbToTheRest(
        context,
        raisedOpenings(context).filter((opening) => !wanted.includes(opening.side)),
    );

/** A stair hall in the zone's own finish, for a room built to climb whose own stair reaches none of its openings. */
export const buildStairHall = (context: ChunkContext): void => stairHall.build(context);

/** The climb of a tall hall by itself, a lamp over each balcony, for a room that is something else round it. */
export const climbHall = (context: ChunkContext): void => {
    const style = levelStyleFor(context);
    raiseOverOpenings(context);
    lightBalconies(context, climbAlongWalls(context, style, { bridges: true }), style);
};

/**
 * A tall hall built round its way up, to bridges and balconies, with one thing in its well that goes the whole way up
 * (`stairWells.ts`), lit by pendants hung down its middle and by daylight where it has any; its stairs `winds` up in spirals where asked.
 */
const buildHall =
    (winds: boolean) =>
    (context: ChunkContext): void => {
        const style = levelStyleFor(context);
        raiseOverOpenings(context);
        const reached = climbAlongWalls(context, style, { bridges: true, winds });
        const hasSun = context.info.zone.atmosphere.sun.intensity > 0;
        const middle = expandRect({ x0: 0, z0: 0, x1: context.size, z1: context.size }, -5.5);
        if (hasSun && context.isClear(middle)) addSkylight(context, middle, { mullionSpacing: 1.2 });
        fillWell(context);
        hangPendants(context, [2.6, Math.max(2.8, context.ceilingHeight - 2.4)], hasSun ? 2 : 4);
        lightBalconies(context, reached, style);
    };

const stairHall: Archetype = {
    zone: 'service',
    label: 'Stair hall',
    weight: 0,
    connector: 1,
    build: buildHall(false),
};

/** A hall that winds up to its doorways by spirals: round newels, cores of its own mass, or inside drums of it. */
const spiralHall: Archetype = {
    zone: 'service',
    label: 'Spiral hall',
    weight: 0,
    connector: 0.8,
    build: buildHall(true),
};

/** A spiral hall in the zone's own finish, for a room of a place built round its own stair. */
export const buildSpiralHall = (context: ChunkContext): void => spiralHall.build(context);

/** Runs of neighbouring walls round a hall, every one of `sides` order, longest first. */
const wallRuns = (allowed: readonly Side[]): Side[][] => {
    const order: Side[] = ['n', 'e', 's', 'w'];
    if (allowed.length === 4) return [order];
    const runs: Side[][] = [];
    for (let start = 0; start < 4; start++) {
        for (let length = Math.min(3, allowed.length); length >= 1; length--) {
            const run = Array.from({ length }, (_, index) => order[(start + index) % 4]);
            if (run.every((side) => allowed.includes(side))) runs.push(run);
        }
    }
    return runs.sort((a, b) => b.length - a.length);
};

/** Whether galleries at `tiers` can run along the wall at `side` without cutting across its opening. */
const takesGalleries = (context: ChunkContext, side: Side, tiers: readonly number[], thickness: number): boolean => {
    const { shape } = context.info.edges[side];
    if (shape.kind === 'wall') return true;
    if (shape.kind === 'open') return false;
    const [bottom, top] = [edgeOpeningLevel(context, side), edgeOpeningTop(context, side)];
    return tiers.every((tier) => tier <= bottom + 0.05 || tier - thickness >= top + 0.1);
};

/** Whether a raised opening meets one of the tiers on a wall the galleries run along. */
const onTier = (opening: RaisedOpening, ring: readonly Side[], tiers: readonly number[]): boolean =>
    ring.includes(opening.side) && tiers.some((tier) => Math.abs(tier - opening.level) < 0.05);

/** A pool in the well, clear of the stair towers, with daylight over it. */
const poolInWell = (context: ChunkContext, well: Rect): void => {
    const { random } = context;
    const whole = expandRect(well, -1.4);
    const [mx, mz] = rectCenter(whole);
    const candidates: Rect[] = [
        whole,
        { ...whole, x1: mx - 0.6 },
        { ...whole, x0: mx + 0.6 },
        { ...whole, z1: mz - 0.6 },
        { ...whole, z0: mz + 0.6 },
    ];
    const fits = (rect: Rect) =>
        rect.x1 - rect.x0 >= 2.6 &&
        rect.z1 - rect.z0 >= 2.6 &&
        context.placement.isFree(expandRect(rect, 0.6)) &&
        context.isClear(expandRect(rect, 0.6));
    const pool = candidates.find(fits);
    if (!pool) return;

    addPool(context, pool, {
        depth: random.range(1.2, 1.8),
        stepsFrom: random.pick(sides),
        underwaterLights: random.chance(0.6),
        shape: 'varied',
    });
    addSkylight(context, expandRect(pool, 0.2), { mullionSpacing: 1.2, shaftHeight: 2 });
    context.placement.reserve(expandRect(pool, 0.6));
};

/**
 * The spa's tall halls: galleries round a pool, tier over tier, each a full storey above the last, one
 * stair climbing through them all, and wherever a neighbouring hall stands higher, its doorway opens
 * onto one of them.
 */
const balconyBaths: Archetype = {
    zone: 'spa',
    label: 'Balcony baths',
    weight: 0,
    connector: 1.5,
    build: (context) => {
        const { random } = context;
        const style = levelStyleFor(context);
        const openings = raisedOpenings(context);
        const highest = openings[0]?.level ?? 0;
        const count = Math.max(random.integer(1, 2), Math.round(highest / storey));
        const tiers = Array.from({ length: count }, (_, index) => storey * (index + 1));
        raiseOver(context, tiers[tiers.length - 1], storey);
        // Walls with a raised opening off the tiers keep clear of the galleries, for its own balcony.
        const offTier = new Set(
            openings
                .filter((opening) => !tiers.some((tier) => Math.abs(tier - opening.level) < 0.05))
                .map((o) => o.side),
        );
        const allowed = sides.filter(
            (side) => !offTier.has(side) && takesGalleries(context, side, tiers, style.thickness),
        );
        const runs = wallRuns(allowed);
        let ring: Side[] = [];
        let well: Rect | undefined;
        // Where no stair fits beside the tiers whatever is tried, the hall goes without them.
        for (const run of context.climbsFailed > climbsBeforeGivingUp ? [] : runs.slice(0, 4)) {
            for (const towerSide of random.shuffle([...run])) {
                well = addRingTiers(context, { sides: run, tiers, towerSide, style });
                if (well) break;
            }
            if (well) {
                ring = run;
                break;
            }
        }
        if (!well) {
            stairHall.build(context);
            return;
        }
        const reached = climbAlongWalls(context, style, {
            skip: (opening) => onTier(opening, ring, tiers),
            crowded: ring,
        });
        poolInWell(context, well);
        hangPendants(context, [storey + 1.5, context.ceilingHeight - 2.4], 3);
        lightBalconies(context, reached, style);
    },
};

/**
 * What else terraces are built of, steps and all, where the land steps so often that several stand in a row: one of them to
 * a room, as likely as the zone's own.
 */
const terraceFinishes: Partial<Record<ZoneId, readonly MaterialKey[]>> = {
    cornfield: ['mossStone', 'fieldBrick', 'fieldStone'],
    backyards: ['mossStone', 'fieldBrick'],
};

/** Terraces in the street's own stone, or a zone's walls where it has no terraces of its own. */
const terraceStyleFor = (context: ChunkContext): TerraceStyle => {
    const { zone, record, worldSeed, coordinates } = context.info;
    const { materials } = zone;
    const finishes = [undefined, ...(terraceFinishes[record.zone] ?? [])];
    const drawn = hashUnit(worldSeed, coordinates.x, coordinates.z, record.variant, 'terrace finish');
    const finish = finishes[Math.floor(drawn * finishes.length)];
    return {
        top: finish ?? (record.zone === 'street' ? 'concrete' : materials.floor),
        wall: finish ?? materials.wallLower,
        guard: stairLookFor(context).guard,
        depth: 2.6,
        stairWidth: 2.2,
    };
};

/**
 * Outdoors, a block standing on higher ground: terraces against its retaining walls, reached by steps, round a
 * square with lamps, at most one thing in the middle of it and on a farm some of its gear (see `terraceHearts.ts`).
 */
const terraces: Archetype = {
    zone: 'street',
    label: 'Terraces',
    weight: 0,
    connector: 1,
    build: (context) => {
        const { random, size } = context;
        const joined = context.climbsFailed ? joinWithGallery(context, levelStyleFor(context)) : [];
        if (!joined.length) addTerraces(context, terraceStyleFor(context));
        addTerraceHeart(context);
        for (const along of [size * 0.3, size * 0.7]) {
            const point = wallFrame(random.pick(sides)).point(along, size / 2 - 3);
            if (context.placement.claim(rectAround(point, 0.4)))
                addStreetLamp(
                    context,
                    { position: point, turns: random.integer(0, 3) as 0 | 1 | 2 | 3 },
                    { state: fixtureState(random, { flickering: 0.2, dead: 0.15 }) },
                );
        }
        leaveOnTerraces(context);
    },
};

/** The terraces a zone under the sky climbs by, for a room whose own way up has no space here. */
export const buildTerraces = (context: ChunkContext): void => terraces.build(context);

export const levelArchetypes = { stairHall, spiralHall, balconyBaths, terraces } satisfies Record<string, Archetype>;
