import type { ChunkContext } from '../construction/ChunkContext';
import { addDais } from '../construction/elements/dais';
import { hash, SeededRandom } from '../shared/random';
import { expandRect, rectAround } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import type { ArchetypeId } from './archetypes';
import { gridCenters } from './archetypes/recipes';
import { furniturePoolOf } from './dressing';
import { furnishSpot } from './furnishings';

/**
 * The rooms where a raised platform belongs, with the odds that one is raised there: a dais for a throne,
 * an altar or a bed of state, a stage for a band, a speaker or a lecturer, a podium in a showroom, a deck
 * or a paved terrace beside a lido, a monument or a picnic.
 */
const daisRooms: Partial<Record<ArchetypeId, number>> = {
    throneHall: 0.9,
    chapel: 0.85,
    stateBedroom: 0.8,
    musicSalon: 0.8,
    library: 0.4,
    orangery: 0.4,
    sunChapel: 0.85,
    stoppedSun: 0.6,
    councilChamber: 0.85,
    lectureTheatre: 0.8,
    brutalistLectureTheatre: 0.8,
    exhibitionHall: 0.6,
    barLounge: 0.7,
    lobby: 0.5,
    conservatory: 0.5,
    receptionLobby: 0.5,
    dreamOffice: 0.7,
    atrium: 0.4,
    restGallery: 0.6,
    reception: 0.4,
    caldarium: 0.5,
    dreamShowroom: 0.8,
    bedDepartment: 0.6,
    kitchenShowroom: 0.5,
    showroomPath: 0.4,
    karaokeRow: 0.5,
    foodCourt: 0.4,
    parkPlaza: 0.5,
    blockPlaza: 0.4,
    obeliskCourt: 0.6,
    lido: 0.7,
    monument: 0.8,
    picnicSite: 0.6,
    coolingTerrace: 0.6,
};

/**
 * Low platforms a step or two up, raised only in the rooms where one belongs (see {@link daisRooms}): a
 * rounded dais in a hall, a paved terrace out in the open, now and then with a piece of the place's
 * furniture standing on it.
 */
export const daisConfig = {
    rooms: daisRooms,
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
 * Raises a dais somewhere on the free floor of a room where one belongs, after the room is built and before
 * it is dressed, never where it would stand in a doorway, a stairwell or a way kept clear. Draws from a
 * stream of its own, so the room itself is untouched.
 */
export const raiseDais = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record, zone } = context.info;
    const odds = daisConfig.rooms[record.archetype];
    if (odds === undefined) return;

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'dais'));
    if (!random.chance(odds)) return;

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
