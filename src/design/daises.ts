import type { ChunkContext } from '../construction/ChunkContext';
import { addDais } from '../construction/elements/dais';
import { hash, SeededRandom } from '../shared/random';
import { expandRect, rectAround } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import type { ZoneId } from '../types/world';
import { gridCenters } from './archetypes/recipes';
import { furniturePoolOf } from './dressing';
import { furnishSpot } from './furnishings';
import { homeZones } from './zones/home';

/**
 * Low platforms a step or two up that most places raise somewhere on their floor: a round or rounded
 * dais in a hall, a paved terrace out in the open, now and then with a piece of the place's furniture
 * standing on it.
 */
export const daisConfig = {
    /** Odds that a room raises one, indoors and under the sky. */
    chance: { indoor: 0.6, outdoor: 0.5 },
    /** Places whose floors are rock or water, never laid. */
    never: ['cave', 'canyon', 'sewer'] as readonly ZoneId[],
    /** Metres each step rises, and how deep the lower of two steps is. */
    rise: [0.14, 0.17] as Vec2,
    tread: 0.38,
    /** Odds of a second step, and of a piece of furniture on top. */
    twoSteps: 0.45,
    furnished: 0.55,
    /** How far the ground may fall away under a terrace in the open before it is not raised there. */
    slope: 0.25,
    /** What a terrace in the open is paved with. */
    paving: ['stonePath', 'coping', 'blockPaving'] as const,
} as const;

/** How much smaller each fresh try at a dais is when the last found no room, and how many tries there are. */
const shrink = 0.8;
const sizes = 3;
/** Metres between the spots a dais may be centred on. */
const spacing = 0.5;

/** The lowest and highest ground within `reach` of `center`, sampled on a grid. */
const groundUnder = (context: ChunkContext, center: Vec2, reach: number): Vec2 => {
    const heights = [-1, 0, 1].flatMap((dx) =>
        [-1, 0, 1].map((dz) => context.groundHeight([center[0] + dx * reach, center[1] + dz * reach])),
    );
    return [Math.min(...heights), Math.max(...heights)];
};

/** Whether a dais reaching `reach` from `spot` stands on free, level floor with a little room around it. */
const fits = (context: ChunkContext, spot: Vec2, reach: number): boolean => {
    const around = expandRect(rectAround(spot, reach + 0.1), 0.3);
    if (!context.placement.isFree(around) || !context.clearOfStairs(around) || !context.isClear(around)) return false;

    const [lowest, highest] = groundUnder(context, spot, reach);
    return highest - lowest <= daisConfig.slope;
};

/**
 * Raises a dais somewhere on the room's free floor, now and then, after the room is built and before it is
 * dressed: never at home or in the exit, and never where it would stand in a doorway, a stairwell or a way
 * kept clear. Draws from a stream of its own, so the room itself is untouched.
 */
export const raiseDais = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record, zone } = context.info;
    if (record.zone in homeZones || record.archetype === 'exitDoor' || daisConfig.never.includes(record.zone)) return;
    if (coordinates.x === 0 && coordinates.z === 0) return;

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'dais'));
    if (!random.chance(daisConfig.chance[zone.enclosure])) return;

    const steps = random.chance(daisConfig.twoSteps) ? 2 : 1;
    const outdoor = zone.enclosure === 'outdoor';
    const lobes = { count: random.integer(2, 4), depth: random.range(0, 0.12), phase: random.range(0, Math.PI * 2) };
    const drawn: Vec2 = [random.range(1, 2), random.range(0.8, 1.6)];
    const spots = random.shuffle(
        gridCenters(context.size, spacing).flatMap((x) => gridCenters(context.size, spacing).map((z): Vec2 => [x, z])),
    );
    for (let size = 0; size < sizes; size++) {
        const radii: Vec2 = [drawn[0] * shrink ** size, drawn[1] * shrink ** size];
        // No point of a superellipse lies further out than the corner of the rect round it.
        const reach = Math.hypot(...radii) * (1 + lobes.depth) + (steps - 1) * daisConfig.tread;
        const center = spots.find((spot) => fits(context, spot, reach));
        if (!center) continue;
        const room = rectAround(center, reach + 0.1);
        const [lowest, highest] = groundUnder(context, center, reach);

        context.placement.reserve(room);
        const paving = outdoor ? random.pick(daisConfig.paving) : undefined;
        const { floor, wallLower } = zone.materials;
        addDais(
            context,
            { center, radii, squareness: random.range(2, 5), lobes, turn: random.range(0, Math.PI) },
            {
                steps,
                rise: random.range(...daisConfig.rise),
                tread: daisConfig.tread,
                floor: highest,
                base: Math.min(0, lowest) - 0.08,
                top: paving ?? floor,
                sides: paving ?? wallLower,
            },
        );
        const pool = furniturePoolOf(record.zone);
        const inner = 2 * Math.min(...radii) * (1 - lobes.depth);
        if (pool && random.chance(daisConfig.furnished)) furnishSpot(context, random, pool, center, inner * 0.85);
        return;
    }
};
