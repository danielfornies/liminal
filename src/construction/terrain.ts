import { coastLand, readCoast } from '../design/coastLand';
import { landHeight } from '../design/elevation';
import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import { closestOnSegment } from '../shared/geometry';
import { clamp, smoothstep } from '../shared/math';
import { hash, valueNoise } from '../shared/random';
import type { GroundInfo, Soils } from '../types/chunk';
import type { Rect, Vec2 } from '../types/geometry';

/** Ground kept level with the floor plane, but for what already stood beside `rect` when it was levelled. */
export type FlatArea = {
    rect: Rect;
    /** What stood by, on ground that stays as it was `held` metres round it and is level again at `freed`. */
    standing: readonly { at: Vec2; held: number; freed: number }[];
};

/**
 * What shapes one chunk's open ground. The ground is one surface over the world (the land's relief,
 * settling to the floors of built places at their openings, with dunes on top), so neighbouring chunks
 * of it meet wherever they touch; each chunk only flattens pads of its own, well inside its border.
 */
export type TerrainShape = {
    /** Open ground, if the chunk's floor is the land; a level floor otherwise. */
    ground?: GroundInfo;
    seed: number;
    /** The chunk's corner in world metres. */
    origin: Vec2;
    /** World height of the chunk's floor plane: local heights are measured from it. */
    elevation: number;
    /** Chunk-local areas kept level with the floor plane, such as around pools and ruins. */
    flatAreas: readonly FlatArea[];
    /** Knolls, hollows and banks of the chunk's own on top of the land (see {@link Relief}); none when left out. */
    relief?: Relief;
};

/**
 * How far the ground rises or sinks at each point of a square grid over the chunk, `reliefSteps` cells each way
 * and row by row from its corner, in metres. It is 0 along the border, where the ground meets the next chunk's.
 */
export type Relief = readonly number[];

/** Cells of a {@link Relief} along each side of a chunk: as many as the ground is drawn in. */
export const reliefSteps = 32;

/**
 * How far one ground wanders across the border into the next, in metres: broad tongues and islands
 * `wavelength` across, ragged at their edges.
 */
const soilWander = { reach: 5, wavelength: 7.5, ragged: 1.2, raggedWavelength: 1.7 } as const;

/** How far from the chunk's border a pad's level fades out, so the ground still meets its neighbours. */
const borderMeters = 4;
const flattenMeters = 3.5;
/** Ground right by an opening stays level with its floor this far before sloping away. */
const apronMeters = 1.4;

/** Rolling dunes in `[0, 1]`: broad swells with sharper wind-cut crests. */
export const duneNoise = (x: number, z: number, seed: number): number => {
    const swell = 0.5 + 0.5 * valueNoise(x * 0.045, z * 0.045, seed);
    const crest = 1 - Math.abs(valueNoise(x * 0.085 + swell * 0.9, z * 0.11, seed + 1));
    const ripple = 0.5 + 0.5 * valueNoise(x * 0.35, z * 0.35, seed + 2);
    return Math.min(1, 0.55 * swell + 0.4 * crest ** 3 + 0.05 * ripple);
};

/** How far round a thing the ground it stands on is held, and how far on from there it has come level. */
const standing = { held: 1.2, easing: 1.6 } as const;

/**
 * `rect` levelled among things already standing at `stood`: each keeps the ground under it, so none is left
 * hanging in the air or buried, as far as leaves `rect` itself level.
 */
export const levelledAmong = (rect: Rect, stood: readonly Vec2[]): FlatArea => ({
    rect,
    standing: stood.flatMap((at) => {
        const distance = distanceOutside(rect, at);
        if (distance <= 0 || distance > flattenMeters + standing.held + standing.easing) return [];

        return [
            {
                at,
                held: Math.min(standing.held, distance * 0.5),
                freed: Math.min(standing.held + standing.easing, distance),
            },
        ];
    }),
});

const distanceOutside = (rect: Rect, [x, z]: Vec2): number =>
    Math.hypot(Math.max(rect.x0 - x, 0, x - rect.x1), Math.max(rect.z0 - z, 0, z - rect.z1));

export const isFlat = (shape: TerrainShape): boolean => !shape.ground;

/**
 * Where a chunk-local point falls once nudged by a slow noise, in the same chunk-local metres: the line
 * between two grounds runs along the chunk border in this nudged space, and wanders in the real one.
 */
const nudged = (shape: TerrainShape, [x, z]: Vec2): Vec2 => {
    const [wx, wz] = [x + shape.origin[0], z + shape.origin[1]];
    const seed = hash(shape.seed, 'soil');
    const { reach, wavelength, ragged, raggedWavelength } = soilWander;
    const nudge = (offset: number) =>
        reach * valueNoise(wx / wavelength, wz / wavelength, seed + offset) +
        ragged * valueNoise(wx / raggedWavelength, wz / raggedWavelength, seed + offset + 2);
    return [x + nudge(0), z + nudge(1)];
};

/** The ground of whichever of the nine chunks a nudged point falls in. */
const soilOfNudged = (soils: Soils, [x, z]: Vec2): MaterialKey | undefined => {
    const size = worldConfig.chunkSize;
    const column = clamp(Math.floor(x / size) + 1, 0, 2);
    const row = clamp(Math.floor(z / size) + 1, 0, 2);
    return soils[column + row * 3] ?? soils[4];
};

/**
 * What the open ground is at a chunk-local point: the ground of whichever chunk a point nudged by a slow
 * noise falls in, so sand and leaf litter run into one another in tongues and islands, not along the
 * chunk border. Every chunk works it out alike, so the line wanders on unbroken across the seam.
 */
export const soilAt = (shape: TerrainShape, point: Vec2): MaterialKey | undefined => {
    const soils = shape.ground?.soils;
    return soils && soilOfNudged(soils, nudged(shape, point));
};

/** The eight ways round a point that another ground is looked for in. */
const besides: Vec2[] = [-1, 0, 1]
    .flatMap((dz) => [-1, 0, 1].map((dx): Vec2 => [dx, dz]))
    .filter(([dx, dz]) => dx || dz);

/**
 * Another ground than the one at `point`, if one runs to within about `distance` metres of it, measured
 * across the same wandering line {@link soilAt} draws, so neighbouring chunks agree.
 */
export const soilBeside = (shape: TerrainShape, point: Vec2, distance: number): MaterialKey | undefined => {
    const soils = shape.ground?.soils;
    if (!soils) return undefined;

    const [x, z] = nudged(shape, point);
    const own = soilOfNudged(soils, [x, z]);
    for (const [dx, dz] of besides) {
        const other = soilOfNudged(soils, [x + dx * distance, z + dz * distance]);
        if (other !== own) return other;
    }
    return undefined;
};

/** The land under a world point: as it lies, or going down into the sea near a coast. */
const landUnder = (seed: number, origin: Vec2, { coast }: GroundInfo, point: Vec2): number => {
    const natural = landHeight(seed, point);
    return coast ? coastLand(natural, readCoast(coast, origin, point), point) : natural;
};

/**
 * The world height of the open ground at a world point: the land, bent towards the floors it meets
 * (the further the floor is from the land, the longer the slope to it), with dunes rising on top where
 * nothing holds them down. Every chunk works it out alike, from the anchors around it.
 */
export const worldGround = (seed: number, origin: Vec2, ground: GroundInfo, point: Vec2): number => {
    const natural = landUnder(seed, origin, ground, point);
    let weights = 0;
    let pull = 0;
    for (const anchor of ground.anchors) {
        const nearest = closestOnSegment(point, anchor.from, anchor.to);
        const distance = Math.hypot(point[0] - nearest[0], point[1] - nearest[1]);
        if (distance >= 15) continue;
        const gap = Math.abs(anchor.height - landUnder(seed, origin, ground, nearest));
        const reach = clamp(5 + gap * 1.6, 5, 15);
        if (distance >= reach) continue;

        const weight = 1 - smoothstep(apronMeters, reach, distance);
        weights += weight;
        pull += weight * (anchor.height - natural);
    }
    const settled = natural + (weights > 1 ? pull / weights : pull);
    const size = worldConfig.chunkSize;
    const u = smoothstep(0, 1, (point[0] - origin[0]) / size);
    const v = smoothstep(0, 1, (point[1] - origin[1]) / size);
    const [a, b, c, d] = ground.dunes;
    const amplitude = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    if (amplitude <= 0) return settled;

    const free = 1 - Math.min(1, weights);
    return settled + amplitude * free * duneNoise(point[0], point[1], hash(seed, 'terrain'));
};

/** How far a chunk's own relief lifts the ground at a chunk-local point. */
const reliefAt = (relief: Relief, [x, z]: Vec2): number => {
    const scale = reliefSteps / worldConfig.chunkSize;
    const [u, v] = [clamp(x * scale, 0, reliefSteps), clamp(z * scale, 0, reliefSteps)];
    const [i, j] = [Math.min(reliefSteps - 1, Math.floor(u)), Math.min(reliefSteps - 1, Math.floor(v))];
    const [s, t] = [u - i, v - j];
    const row = reliefSteps + 1;
    const at = j * row + i;
    return (
        (relief[at] * (1 - s) + relief[at + 1] * s) * (1 - t) +
        (relief[at + row] * (1 - s) + relief[at + row + 1] * s) * t
    );
};

/**
 * Ground height at a chunk-local point, from the chunk's floor plane: above or below it as the land
 * rolls, and level with it over the chunk's pads. 0 everywhere on a built floor.
 */
export const groundHeight = (shape: TerrainShape, point: Vec2): number => {
    const { ground, origin } = shape;
    if (!ground) return 0;

    const [x, z] = point;
    const land = worldGround(shape.seed, origin, ground, [x + origin[0], z + origin[1]]) - shape.elevation;
    const height = shape.relief ? land + reliefAt(shape.relief, point) : land;
    if (!shape.flatAreas.length) return height;

    const size = worldConfig.chunkSize;
    const flattened = shape.flatAreas.reduce((factor, area) => {
        const level = 1 - smoothstep(0, flattenMeters, distanceOutside(area.rect, point));
        if (level <= 0) return factor;

        const free = area.standing.reduce(
            (least, { at, held, freed }) => Math.min(least, smoothstep(held, freed, Math.hypot(x - at[0], z - at[1]))),
            1,
        );
        return factor * (1 - level * free);
    }, 1);
    const border = Math.min(x, z, size - x, size - z);
    return height * (1 - (1 - flattened) * smoothstep(0, borderMeters, border));
};

/** World height of the ground at a world point inside the chunk: the chunk's floor plane on a built floor. */
export const worldGroundHeight = (shape: TerrainShape, [x, z]: Vec2): number =>
    groundHeight(shape, [x - shape.origin[0], z - shape.origin[1]]) + shape.elevation;
