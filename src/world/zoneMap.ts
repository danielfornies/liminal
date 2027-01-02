import type { ArchetypeId } from '../design/archetypes';
import { cliffZone } from '../design/cliffs';
import { hillEstateConfig, keepsItsGround } from '../design/hillEstate';
import { railTunnelAt } from '../design/homeRailway';
import {
    bandRoomBeside,
    besideHomeStreets,
    climatesOf,
    dealsPlaces,
    drawTheme,
    hasHomeStreets,
    homeStreetsAt,
    isConventGround,
    journeyConfig,
    journeyEditionOf,
    keepsLevels,
    laysKindredBands,
    middleAt,
    placeOnWalk,
    type Stretch,
    seasideThemes,
    skyLinesOf,
    stretchMixAt,
    worldKey,
} from '../design/journey';
import { wingMood } from '../design/moods';
import { pocketsIn } from '../design/placeOrder';
import { blockAt, heldIn, precinctsOf } from '../design/precincts';
import { dreamOf, type WorldPreset, worldPreset } from '../design/presets';
import { deepPlaces } from '../design/seaLock';
import { chunkStrangeness } from '../design/strangeness';
import { bandOdds, countryBetween, kinship, transitionConfig, yieldsTo } from '../design/transitions';
import { villaBuildingAt } from '../design/villaBuildings';
import { type FamilyId, regionConfig, type ZoneOdds } from '../design/worldConfig';
import { zones } from '../design/zones';
import { typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom, valueNoise } from '../shared/random';
import type { ChunkCoordinates, ZoneId } from '../types/world';

/** The jittered point of a grid cell, in the grid's own units scaled by `cellSize`. */
export const cellPoint = (cell: ChunkCoordinates, cellSize: number, seed: number): ChunkCoordinates => ({
    x: (cell.x + 0.15 + hashUnit(seed, cell.x, cell.z, 0) * 0.7) * cellSize,
    z: (cell.z + 0.15 + hashUnit(seed, cell.x, cell.z, 1) * 0.7) * cellSize,
});

/**
 * The jittered grid cell whose point lies nearest `(x, z)`: a Voronoi cell, in grid coordinates, with its
 * point and how far `(x, z)` lies inside it, as half the gap between its nearest and second-nearest points.
 */
export const voronoiCell = (
    x: number,
    z: number,
    cellSize: number,
    seed: number,
): { cell: ChunkCoordinates; point: ChunkCoordinates; depth: number } => {
    const gridX = Math.floor(x / cellSize);
    const gridZ = Math.floor(z / cellSize);
    let best: ChunkCoordinates = { x: gridX, z: gridZ };
    let bestPoint = cellPoint(best, cellSize, seed);
    let [first, second] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
            const cell = { x: gridX + dx, z: gridZ + dz };
            const point = cellPoint(cell, cellSize, seed);
            const distance = Math.hypot(point.x - x, point.z - z);
            if (distance < first) {
                second = first;
                first = distance;
                best = cell;
                bestPoint = point;
            } else if (distance < second) {
                second = distance;
            }
        }
    }
    return { cell: best, point: bestPoint, depth: (second - first) / 2 };
};

/** The jittered grid cell whose point lies nearest `(x, z)`: a Voronoi cell, in grid coordinates. */
export const nearestCell = (x: number, z: number, cellSize: number, seed: number): ChunkCoordinates => {
    const gridX = Math.floor(x / cellSize);
    const gridZ = Math.floor(z / cellSize);
    let best: ChunkCoordinates = { x: gridX, z: gridZ };
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
            const cell = { x: gridX + dx, z: gridZ + dz };
            const point = cellPoint(cell, cellSize, seed);
            const distance = Math.hypot(point.x - x, point.z - z);
            if (distance < bestDistance) {
                bestDistance = distance;
                best = cell;
            }
        }
    }
    return best;
};

/** A chunk's centre, bent by slow noise so every border wanders instead of running straight. */
const warped = (seed: number, { x, z }: ChunkCoordinates): ChunkCoordinates => {
    const { amount, frequency } = regionConfig.warp;
    const fine = frequency * 3.1;
    const bend = (axis: string) =>
        valueNoise(x * frequency, z * frequency, hash(seed, 'warp', axis)) * amount +
        valueNoise(x * fine, z * fine, hash(seed, 'warp', 'fine', axis)) * amount * 0.25;
    return { x: x + 0.5 + bend('x'), z: z + 0.5 + bend('z') };
};

/** The preset a world is laid by, or undefined for a custom dream. */
const presetOf = (seed: number): WorldPreset | undefined => {
    const dream = dreamOf(seed);
    return dream.kind === 'preset' ? worldPreset(dream.preset) : undefined;
};

/** How much likelier each theme is at a district's point than its family has it: by the world's preset, and by the sea. */
const leanedThemes = (seed: number, point: ChunkCoordinates): Partial<Record<ZoneId, number>> | undefined => {
    const own = presetOf(seed)?.themes;
    const { cliffTerraces: bySea } = seasideThemes(seed, point);
    return bySea === undefined ? own : { ...own, cliffTerraces: (own?.cliffTerraces ?? 1) * bySea };
};

type Theme = { stretch: Stretch; zone: ZoneId };

/** Themes already drawn for districts, by world and district cell; the rules are pure, so they never go stale. */
const districtThemes = new Map<string, Theme>();

/**
 * The theme of a district, drawn at its point by the stretches the journey holds there (see
 * {@link stretchMixAt}), so a whole district shares one theme, and districts where one stretch gives way
 * to the next take either, or a theme both share.
 */
const districtTheme = (seed: number, cell: ChunkCoordinates, point: ChunkCoordinates): Theme => {
    const key = `${worldKey(seed)},${cell.x},${cell.z}`;
    let theme = districtThemes.get(key);
    if (!theme) {
        if (districtThemes.size > 50_000) districtThemes.clear();
        theme = drawTheme(
            stretchMixAt(seed, point),
            new SeededRandom(hash(seed, 'district', cell.x, cell.z)),
            leanedThemes(seed, point),
        );
        districtThemes.set(key, theme);
    }
    return theme;
};

/**
 * The district around a point: its cell, its theme, and how far inside it the point lies. In a custom
 * dream the theme is drawn at the point itself, on its district's stream, so every step holds its own
 * stretch of the way even where no district's centre falls inside it. On a walk through every place there is, each place is
 * a district.
 */
const districtAt = (seed: number, point: ChunkCoordinates): Theme & { depth: number } => {
    const convent: Partial<Theme> = isConventGround(seed, point) ? { zone: cliffZone } : {};
    const place = placeOnWalk(seed, point);
    if (place) return { ...place, ...convent };

    const { districts } = regionConfig;
    const district = voronoiCell(point.x, point.z, districts.cellSize, hash(seed, 'district'));
    const theme =
        dreamOf(seed).kind === 'custom'
            ? drawTheme(
                  stretchMixAt(seed, point),
                  new SeededRandom(hash(seed, 'district', district.cell.x, district.cell.z)),
              )
            : districtTheme(seed, district.cell, district.point);
    return { ...theme, ...convent, depth: district.depth };
};

/** The cell of the district a chunk lies in, and the point it is drawn round, whatever its theme. */
export const districtCellOf = (seed: number, coordinates: ChunkCoordinates) => {
    const { x, z } = warped(seed, coordinates);
    const place = placeOnWalk(seed, { x, z });
    if (place) return { cell: { x: place.index, z: 0 }, point: middleAt(seed, place.middle), depth: place.depth };

    return voronoiCell(x, z, regionConfig.districts.cellSize, hash(seed, 'district'));
};

/** A pocket of a related theme, if the small cell around the point holds one: as often as the world's preset says. */
const pocketAt = (seed: number, point: ChunkCoordinates, odds: ZoneOdds): ZoneId | undefined => {
    if (Object.keys(odds).length === 0) return undefined;

    const pocket = nearestCell(point.x, point.z, regionConfig.pockets.cellSize, hash(seed, 'pocket'));
    const random = new SeededRandom(hash(seed, 'pocket', pocket.x, pocket.z));
    const chance = presetOf(seed)?.pockets ?? regionConfig.pockets.chance;
    return random.chance(chance) ? random.weighted(odds) : undefined;
};

/**
 * The district around a chunk: its family and theme, how many chunks in from its nearest border it lies,
 * and the archetype a custom dream asks of every room of that theme there.
 */
export type District = { family: FamilyId; zone: ZoneId; depth: number; archetype?: ArchetypeId };

/**
 * Whether the bedroom opens into the spa, inside its ring of service corridors: only in a dream that starts
 * in the baths. Any other dream's own places reach right up to the bedroom door.
 */
const opensIntoSpa = (seed: number): boolean => presetOf(seed)?.start === 'baths' && !hasHomeStreets(seed);

/** What the streets of home are a district of. */
const homeDistrict = (): District => ({ family: 'land', zone: hillEstateConfig.zone, depth: 1 });

/** How far from the bedroom a pocket may first stand: past the spa and its ring, or as far out where there are none. */
const pocketsFrom = regionConfig.spaRadius + regionConfig.serviceBandWidth + 2;

/**
 * The district a chunk lies in, ignoring pockets and the back-of-house between unrelated places: the
 * theme of the district, and how deep inside it the chunk is, in chunks to the nearest border of its
 * district. The spa round the origin, where there is one, is a district of its own, the service band a seam.
 */
export const districtOf = (seed: number, coordinates: ChunkCoordinates): District => {
    const point = warped(seed, coordinates);
    const district = (outside = Number.POSITIVE_INFINITY): District => {
        const { stretch, zone, depth } = districtAt(seed, point);
        return {
            family: stretch.family,
            zone,
            depth: Math.min(depth, outside),
            ...(stretch.archetype ? { archetype: stretch.archetype } : {}),
        };
    };
    if (homeStreetsAt(seed, coordinates)) return homeDistrict();
    if (!opensIntoSpa(seed)) return district();

    const { spaRadius, serviceBandWidth } = regionConfig;
    const distance = Math.hypot(point.x - 0.5, point.z - 0.5);
    if (distance < spaRadius) return { family: 'baths', zone: 'spa', depth: spaRadius - distance };
    const outside = distance - spaRadius - serviceBandWidth;
    if (outside < 0) return { family: 'work', zone: 'service', depth: 0 };

    return district(outside);
};

/**
 * The archetype a custom dream asks of a chunk: its step's, where the step names one and the chunk kept
 * the step's zone, rather than becoming back-of-house or a neighbour's theme.
 */
export const askedArchetype = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): ArchetypeId | undefined => {
    const dream = dreamOf(seed);
    if (dream.kind !== 'custom' || !dream.steps.some(({ archetype }) => archetype)) return undefined;

    const district = districtOf(seed, coordinates);
    return district.zone === zone ? district.archetype : undefined;
};

/** Raw zones already worked out, by world and chunk; the rules are pure, so they never go stale. */
const rawZones = new Map<string, ZoneId>();
const rawZoneCacheLimit = 200_000;

/** The zone the rules give a chunk before stray single chunks are smoothed away. */
const rawZone = (seed: number, coordinates: ChunkCoordinates): ZoneId => {
    const key = `${worldKey(seed)},${coordinates.x},${coordinates.z}`;
    let zone = rawZones.get(key);
    if (!zone) {
        if (rawZones.size >= rawZoneCacheLimit) rawZones.clear();
        zone = computeRawZone(seed, coordinates);
        rawZones.set(key, zone);
    }
    return zone;
};

/** What the railway of the streets of home is a line of, where it goes on under the ground. */
const railwayZone: ZoneId = 'metro';

/** What lies between the streets of home, on the way back to them, and a place no street could run on into: open ground. */
const wayHomeZone: ZoneId = 'meadow';

/** What may turn up as a pocket in any place at all. */
const leaksIn: readonly ZoneId[] = [...transitionConfig.connective, ...journeyConfig.leaksAnywhere];

const computeRawZone = (seed: number, coordinates: ChunkCoordinates): ZoneId => {
    if (homeStreetsAt(seed, coordinates)) return hillEstateConfig.zone;

    const { spaRadius, serviceBandWidth } = regionConfig;
    const point = warped(seed, coordinates);
    const distance = Math.hypot(point.x - 0.5, point.z - 0.5);
    if (opensIntoSpa(seed)) {
        if (distance < spaRadius) return 'spa';
        if (distance < spaRadius + serviceBandWidth) return 'service';
    }

    const { stretch, zone } = districtAt(seed, point);
    if (keepsItsGround(seed, coordinates, zone)) return zone;

    // Nothing of another kind is let into the convent's ground behind its cliff but what its own precinct holds.
    const pockets = dealsPlaces(seed) ? pocketsIn(zone, stretch.pockets, leaksIn) : stretch.pockets;
    const pocket = isConventGround(seed, point) ? undefined : pocketAt(seed, point, pockets);
    const own = fallen(seed, coordinates, pocket && pocket !== zone && distance > pocketsFrom ? pocket : zone);
    const held = blockHeldAt(seed, coordinates, own, distance) ?? own;
    const isCutOff = zones[held].aloft || deepPlaces.includes(held);
    return isCutOff && besideHomeStreets(seed, coordinates) === 'returning' ? wayHomeZone : held;
};

/**
 * What stands over a chunk in place of its `own` zone, where its precinct puts a block there (see
 * `design/precincts.ts`). The whole block takes what its first chunk's district holds, and nothing where that
 * district holds none, or too near the bedroom, `distance` chunks away.
 */
const blockHeldAt = (
    seed: number,
    coordinates: ChunkCoordinates,
    own: ZoneId,
    distance: number,
): ZoneId | undefined => {
    const precincts = precinctsOf(own, journeyEditionOf(seed));
    if (distance <= (opensIntoSpa(seed) ? pocketsFrom : (precincts?.from ?? pocketsFrom))) return undefined;

    const block = precincts && blockAt(seed, coordinates, precincts);
    return block && heldIn(seed, block, districtAt(seed, warped(seed, block)).zone, precincts);
};

/**
 * A wing of the ways above the clouds whose mood is menacing is hell on earth: the same ways, gone dark. The sky off the
 * band, where nobody walks, is as the band's own room beside it, or a storm out there would stand in a fair sky as a dark
 * stripe.
 */
const fallen = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): ZoneId => {
    if (zone !== 'skyway') return zone;

    const isLaned = skyLinesOf(journeyEditionOf(seed)) === 'lanes';
    const room = (isLaned && bandRoomBeside(seed, coordinates)) || coordinates;
    return wingMood(seed, room, zone, false) === 'menacing' ? 'fallenSky' : zone;
};

/** The zone after stray single chunks are smoothed away: a chunk alone joins the theme most neighbours share. */
const settledZone = (seed: number, coordinates: ChunkCoordinates): ZoneId => {
    const zone = rawZone(seed, coordinates);
    const { x, z } = coordinates;
    const around = [
        rawZone(seed, { x: x + 1, z }),
        rawZone(seed, { x: x - 1, z }),
        rawZone(seed, { x, z: z + 1 }),
        rawZone(seed, { x, z: z - 1 }),
    ];
    if (around.includes(zone)) return zone;

    const count = (candidate: ZoneId) => around.filter((other) => other === candidate).length;
    return around.reduce((best, candidate) => (count(candidate) > count(best) ? candidate : best));
};

const ringOffsets = [-1, 0, 1]
    .flatMap((dz) => [-1, 0, 1].map((dx) => [dx, dz] as const))
    .filter(([dx, dz]) => dx || dz);

/**
 * Whether a chunk gives way to the band between unrelated places: an indoor chunk touching, even at a corner, an unrelated
 * indoor zone that outranks its own. Corners count so the band never breaks into a chequerboard along a
 * diagonal border. Where the world frays the band is left out and the two places meet head on.
 */
const isBuffer = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): boolean => {
    const { buffer, surrealFrom } = transitionConfig;
    if (zone === buffer || zones[zone].enclosure !== 'indoor') return false;
    if (chunkStrangeness(seed, coordinates) >= surrealFrom) return false;

    return ringOffsets.some(([dx, dz]) => {
        const other = settledZone(seed, { x: coordinates.x + dx, z: coordinates.z + dz });
        return zones[other].enclosure === 'indoor' && kinship(zone, other) === 'foreign' && yieldsTo(seed, zone, other);
    });
};

/**
 * The relative that would stand on a border chunk between unrelated places, kin to every indoor place round it, or
 * the back-of-house. The draw is shared over a stretch of the border, so the band runs on as one place. Where the world keeps
 * to the ground, a deep place only stands beside another: nobody goes down into a sewer and up again between two offices.
 */
const kindredBand = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): ZoneId => {
    const { bandStretch, buffer } = transitionConfig;
    const around = ringOffsets
        .map(([dx, dz]) => settledZone(seed, { x: coordinates.x + dx, z: coordinates.z + dz }))
        .filter((other) => zones[other].enclosure === 'indoor' && other !== buffer);
    const places = [...new Set([zone, ...around])];
    const mayBeDeep = !keepsLevels(journeyEditionOf(seed)) || places.some((place) => deepPlaces.includes(place));
    const odds: Partial<Record<ZoneId, number>> = Object.fromEntries(
        typedEntries(bandOdds(places)).filter(([band]) => mayBeDeep || !deepPlaces.includes(band)),
    );
    const { x, z } = nearestCell(coordinates.x + 0.5, coordinates.z + 0.5, bandStretch, hash(seed, 'band'));
    return new SeededRandom(hash(seed, 'band', x, z)).weighted({ [buffer]: 1, ...odds });
};

/**
 * What stands on the border chunk at `coordinates`, whose own zone gives way (see {@link isBuffer}): a relative of
 * the places it parts, where the world's edition lays them, or the back-of-house. Of two unrelated bands
 * that would touch, one falls back to the back-of-house, as one side of any other border does.
 */
const bandAt = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): ZoneId => {
    const { buffer } = transitionConfig;
    if (!laysKindredBands(journeyEditionOf(seed))) return buffer;

    const band = kindredBand(seed, coordinates, zone);
    const clashes = ringOffsets.some(([dx, dz]) => {
        const beside = { x: coordinates.x + dx, z: coordinates.z + dz };
        const other = settledZone(seed, beside);
        if (!isBuffer(seed, beside, other)) return false;

        const next = kindredBand(seed, beside, other);
        return kinship(band, next) === 'foreign' && yieldsTo(seed, band, next);
    });
    return clashes ? buffer : band;
};

/** Whether a chunk's ground is laid out as a whole, so that nothing else may stand on it: the estate on the hill, and the convent's. */
const isHeldGround = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): boolean =>
    keepsItsGround(seed, coordinates, zone) || (zone === cliffZone && isConventGround(seed, warped(seed, coordinates)));

/**
 * What would stand on a chunk of open country at the border of other country that does not belong under one sky with it,
 * where one of the two gives way as unrelated places indoors do (see {@link isBuffer}), or undefined. Held ground never does.
 */
const countryFor = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): ZoneId | undefined => {
    const climates = climatesOf(journeyEditionOf(seed));
    if (!climates || zones[zone].enclosure !== 'outdoor') return undefined;
    if (chunkStrangeness(seed, coordinates) >= transitionConfig.surrealFrom) return undefined;

    const holds = (chunk: ChunkCoordinates, its: ZoneId) => climates === 'passages' && isHeldGround(seed, chunk, its);
    for (const [dx, dz] of ringOffsets) {
        const beside = { x: coordinates.x + dx, z: coordinates.z + dz };
        const other = settledZone(seed, beside);
        const country = countryBetween(zone, other, climates);
        if (!country || holds(coordinates, zone)) continue;
        if (holds(beside, other) || yieldsTo(seed, zone, other)) return country;
    }
    return undefined;
};

/** What took the place of the last of its own theme beside a chunk, where all of it round the chunk gave way: a scrap of country left alone goes too. */
const countryRound = (seed: number, { x, z }: ChunkCoordinates, zone: ZoneId): ZoneId | undefined => {
    if (climatesOf(journeyEditionOf(seed)) !== 'passages' || isHeldGround(seed, { x, z }, zone)) return undefined;

    const sides = [
        { x: x + 1, z },
        { x: x - 1, z },
        { x, z: z + 1 },
        { x, z: z - 1 },
    ].filter((beside) => settledZone(seed, beside) === zone);
    const countries = sides.flatMap((beside) => countryFor(seed, beside, zone) ?? []);
    return countries.length === sides.length ? countries[0] : undefined;
};

/**
 * What stands on a chunk of open country at such a border (see {@link countryFor}): a building there is the back-of-house
 * where it would come up against an indoor place unrelated to it, or against the building of another border.
 */
const countryAt = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): ZoneId | undefined => {
    const country = countryFor(seed, coordinates, zone) ?? countryRound(seed, coordinates, zone);
    if (!country || zones[country].enclosure !== 'indoor') return country;

    const clashes = ringOffsets.some(([dx, dz]) => {
        const beside = { x: coordinates.x + dx, z: coordinates.z + dz };
        const settled = settledZone(seed, beside);
        const other = isBuffer(seed, beside, settled)
            ? kindredBand(seed, beside, settled)
            : (countryFor(seed, beside, settled) ?? settled);
        return zones[other].enclosure === 'indoor' && kinship(country, other) === 'foreign';
    });
    return clashes ? transitionConfig.buffer : country;
};

/**
 * Which zone a chunk belongs to by the rules alone: in a dream that starts in the baths, the spa around
 * the origin inside a band of service corridors; then districts of one theme each, drawn from the families of themes that follow one another
 * along the journey (see `design/journey.ts`), with now and then a pocket of a relative. A chunk left alone, its theme shared by none of
 * its four neighbours, joins the theme most of them share. Where two unrelated indoor themes meet, one
 * side's border chunks become a relative of both or service corridors ({@link bandAt}), so you pass through
 * somewhere that belongs between them, and so with open country under skies that never meet ({@link countryAt}). Last of all, a
 * plot of the estate on the hill may be a building in place of a house (`design/villaBuildings.ts`), and the railway of the streets
 * of home goes on under the ground past the end of them, whatever lies there (`design/homeRailway.ts`).
 */
export const proceduralZone = (seed: number, coordinates: ChunkCoordinates): ZoneId => {
    const key = `${worldKey(seed)},${coordinates.x},${coordinates.z}`;
    let zone = finalZones.get(key);
    if (!zone) {
        if (finalZones.size >= rawZoneCacheLimit) finalZones.clear();
        const settled = settledZone(seed, coordinates);
        const ruled = isBuffer(seed, coordinates, settled)
            ? bandAt(seed, coordinates, settled)
            : (countryAt(seed, coordinates, settled) ?? settled);
        const onRailway = railTunnelAt(seed, coordinates) && railwayZone;
        zone = onRailway || (ruled === hillEstateConfig.zone && villaBuildingAt(seed, coordinates)?.zone) || ruled;
        finalZones.set(key, zone);
    }
    return zone;
};

/** Zones already worked out, back-of-house and all, by world and chunk. */
const finalZones = new Map<string, ZoneId>();
