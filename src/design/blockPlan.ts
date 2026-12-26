import { typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import type { EdgeOdds } from './worldConfig';

/**
 * Where a chunk of the neon rain lies among its blocks: in a `plaza` two chunks square under a hanging tower,
 * among the `lanes` cut through solid blocks, or on a street `stacked` with walkways and bridges.
 */
export type BlockPlace = 'plaza' | 'lanes' | 'stacked';

/**
 * How the neon rain is laid out. Every world cuts it into precincts. Most hold one plaza, open from end to
 * end, and what is left between the plazas falls into patches of tight lanes and patches of stacked streets,
 * so a walk keeps going from the tight to the enormous and back.
 */
export const blockPlanConfig = {
    /** The zone laid out so. */
    zone: 'megablock' satisfies ZoneId as ZoneId,
    /** Chunks along a precinct, and the share of precincts that hold a plaza. */
    precinct: 3,
    plazaShare: 0.62,
    /** Chunks along a patch, and the share of patches that are lanes rather than stacked streets. */
    patch: 2,
    laneShare: 0.55,
    edges: {
        withinPlaza: { open: 1 },
        plazaRim: { open: 0.3, wide: 0.5, wall: 0.2 },
        amongLanes: { open: 0.72, wide: 0.1, door: 0.04, wall: 0.14 },
        elsewhere: { open: 0.55, wide: 0.28, wall: 0.17 },
    } satisfies Record<string, EdgeOdds>,
    /** How much likelier a room is where the plan has a place for it, beside the zone's other rooms. */
    favour: 2.5,
} as const;

/** The plaza a chunk lies in: its name, and which quarter the chunk is, 0 or 1 along x and along z. */
export type PlazaQuarter = { name: string; quarter: Vec2 };

export const plazaAt = (seed: number, { x, z }: ChunkCoordinates): PlazaQuarter | undefined => {
    const { precinct, plazaShare } = blockPlanConfig;
    const [px, pz] = [Math.floor(x / precinct), Math.floor(z / precinct)];
    if (hashUnit(seed, 'plaza', px, pz) >= plazaShare) return undefined;

    const roomToMove = precinct - 1;
    const quarter: Vec2 = [
        x - px * precinct - (hash(seed, 'plazaX', px, pz) % roomToMove),
        z - pz * precinct - (hash(seed, 'plazaZ', px, pz) % roomToMove),
    ];
    return quarter.every((index) => index === 0 || index === 1) ? { name: `${px}:${pz}`, quarter } : undefined;
};

export const blockPlaceAt = (seed: number, chunk: ChunkCoordinates): BlockPlace => {
    if (plazaAt(seed, chunk)) return 'plaza';

    const { patch, laneShare } = blockPlanConfig;
    const roll = hashUnit(seed, 'lanes', Math.floor(chunk.x / patch), Math.floor(chunk.z / patch));
    return roll < laneShare ? 'lanes' : 'stacked';
};

/** The patch of lanes or stacked streets a chunk lies in, if it is one of the `share` built over and no plaza cuts into it. */
export const patchBesidePlazas = (
    seed: number,
    { x, z }: ChunkCoordinates,
    share: number,
): ChunkCoordinates | undefined => {
    const { patch } = blockPlanConfig;
    const first = { x: Math.floor(x / patch) * patch, z: Math.floor(z / patch) * patch };
    if (hashUnit(seed, 'builtPatch', first.x, first.z) >= share) return undefined;

    const isCut = [0, 1].some((dx) => [0, 1].some((dz) => plazaAt(seed, { x: first.x + dx, z: first.z + dz })));
    return isCut ? undefined : first;
};

/** The odds of an edge between two chunks of `zone` as its blocks lie, or undefined in any other zone. */
export const blockEdgeOdds = (
    seed: number,
    zone: ZoneId,
    [a, b]: [ChunkCoordinates, ChunkCoordinates],
): EdgeOdds | undefined => {
    const { edges } = blockPlanConfig;
    if (zone !== blockPlanConfig.zone) return undefined;

    const [plazaA, plazaB] = [plazaAt(seed, a), plazaAt(seed, b)];
    if (plazaA && plazaA.name === plazaB?.name) return edges.withinPlaza;
    if (plazaA || plazaB) return edges.plazaRim;

    const lanes = blockPlaceAt(seed, a) === 'lanes' && blockPlaceAt(seed, b) === 'lanes';
    return lanes ? edges.amongLanes : edges.elsewhere;
};

/**
 * `odds` for a new chunk of `zone`, leaning to the rooms built for its place among the blocks, as `placeOf`
 * names it. A plaza takes only its own rooms, one kind of them for all four of its quarters, or it would not be one
 * floor; elsewhere the zone's other rooms
 * still turn up between them.
 */
export const blockOdds = <Id extends string>(
    seed: number,
    chunk: ChunkCoordinates,
    zone: ZoneId,
    odds: Partial<Record<Id, number>>,
    placeOf: (id: Id) => BlockPlace | undefined,
): Partial<Record<Id, number>> => {
    if (zone !== blockPlanConfig.zone) return odds;

    const place = blockPlaceAt(seed, chunk);
    const plaza = plazaAt(seed, chunk);
    const plazas = Object.fromEntries(typedEntries(odds).filter(([id]) => placeOf(id) === 'plaza')) as Partial<
        Record<Id, number>
    >;
    const kind = plaza && new SeededRandom(hash(seed, 'plaza kind', plaza.name)).weighted(plazas);
    const lean = (id: Id): number => {
        if (place === 'plaza') return id === kind ? 1 : 0;

        const own = placeOf(id);
        if (own) return own === place ? blockPlanConfig.favour : 0;
        return 1;
    };
    const shaped = Object.fromEntries(
        typedEntries(odds).map(([id, weight]) => [id, ((weight as number | undefined) ?? 0) * lean(id)]),
    ) as Partial<Record<Id, number>>;
    return Object.values<number | undefined>(shaped).some((weight) => (weight ?? 0) > 0) ? shaped : odds;
};
