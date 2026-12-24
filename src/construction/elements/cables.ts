import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, hashUnit } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import { sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { edgeOpeningTop } from '../walls';

/**
 * A cable hanging slack from `from` to `to`, `sag` metres low at its middle. Three-sided and in a few pieces, as
 * cables hung by the dozen overhead can be, unless it is `round`.
 */
export const addSlackCable = (
    mesh: MeshBatcher,
    from: Vec3,
    to: Vec3,
    {
        sag,
        radius = 0.022,
        material = 'cable',
        round = false,
    }: { sag: number; radius?: number; material?: MaterialKey; round?: boolean },
): void => {
    const pieces = round ? mesh.segments(10, 5) : mesh.segments(8, 4);
    const at = (t: number): Vec3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
        from[2] + (to[2] - from[2]) * t,
    ];
    for (let piece = 0; piece < pieces; piece++)
        mesh.tube(material, at(piece / pieces), at((piece + 1) / pieces), radius, round ? 5 : 3);
};

/** How many cables are hung from the roof where two halls run into one another. */
const cablesPerBorder = 4;

/**
 * Where cables hang from the roof over the open borders of a hall, the same from either side, so the cables of one
 * hall run on into the next. Under the sky there is nothing over a border to hang them from.
 */
const borderAnchors = (context: ChunkContext): Vec3[] => {
    const { edges, worldSeed, coordinates, zone } = context.info;
    if (context.isOutdoor) return [];

    return sides.flatMap((side) => {
        if (edges[side].shape.kind !== 'open') return [];

        // The border is named by the chunk to its south or east, whichever side it is seen from.
        const [x, z] = [coordinates.x + (side === 'e' ? 1 : 0), coordinates.z + (side === 's' ? 1 : 0)];
        const border = hash(worldSeed, 'borderCables', side === 'n' || side === 's' ? 'z' : 'x', x, z);
        return Array.from({ length: cablesPerBorder }, (_, index): Vec3 => {
            const along = 1.5 + hashUnit(border, index, 0) * (context.size - 3);
            return wallFacePoint(side, along, zone.ceilingHeight - 0.15, 0);
        });
    });
};

/** Where a cable may end when nothing it could be tied to is left: on a wall, over its opening, or indoors the roof. */
const looseEnds = (context: ChunkContext): (() => Vec3) | null => {
    const { random, size, isOutdoor, ceilingHeight, info } = context;
    const top = ceilingHeight - (isOutdoor ? 0.6 : 0.1);
    const walls = sides.filter(
        (side) => info.edges[side].shape.kind !== 'open' && edgeOpeningTop(context, side) < top - 1,
    );
    if (isOutdoor && !walls.length) return null;

    return () => {
        if (!walls.length || (!isOutdoor && random.chance(0.6)))
            return [random.range(0.6, size - 0.6), top, random.range(0.6, size - 0.6)];

        const side = random.pick(walls);
        const lowest = Math.max(top * 0.55, edgeOpeningTop(context, side) + 0.4);
        return wallFacePoint(side, random.range(1, size - 1), random.range(Math.min(lowest, top - 0.2), top), 0.02);
    };
};

/**
 * Cables strung from everything to everything: `count` of them, each between two of `anchors` (in chunk
 * coordinates) or from one of them up to the ceiling or a wall, besides one from every place a cable crosses an open
 * border. None hangs lower than `lowest`, clear of any head.
 */
export const addCableWeb = (
    context: ChunkContext,
    anchors: readonly Vec3[],
    count: number,
    { lowest = 3.2, material }: { lowest?: number; material?: MaterialKey } = {},
): void => {
    const { random, mesh } = context;
    const held = anchors.filter(([, y]) => y >= lowest);
    const looseEnd = looseEnds(context);
    const end = (): Vec3 | undefined =>
        held.length && (!looseEnd || random.chance(0.6)) ? random.pick(held) : looseEnd?.();
    const string = (from: Vec3 | undefined, to: Vec3 | undefined): void => {
        const [sag, thick] = [random.range(0.4, 2.4), random.next()];
        const metal = material ?? random.pick(['cable', 'cable', 'cable', 'greasyIron', 'rustDeep'] as const);
        if (!from || !to || from === to) return;

        addSlackCable(mesh, from, to, {
            sag: Math.min(sag, Math.min(from[1], to[1]) - lowest),
            radius: 0.014 + thick * thick * 0.05,
            material: metal,
        });
    };
    for (const crossing of borderAnchors(context)) string(crossing, end());
    for (let cable = 0; cable < count; cable++) string(held.length ? random.pick(held) : looseEnd?.(), end());
};
