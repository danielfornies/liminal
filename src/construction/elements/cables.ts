import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, hashUnit } from '../../shared/random';
import { minus, times } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Drive } from '../../types/machinery';
import type { Blows } from '../../types/samples';
import { sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { edgeOpeningTop } from '../walls';

/** How heavy a line is: a thin one, or a thick cable that barely gives. */
type Line = Extract<Drive, { sag: number }>['kind'];

/**
 * Draws `draw`, a cable slung from `from` to `to` with its middle `sag` metres low and whatever hangs along it, so that
 * it swings in the wind about the line between its ends, and jolts with the blows of `beat` if a machine holds it.
 */
export const slung = (
    mesh: MeshBatcher,
    from: Vec3,
    to: Vec3,
    sag: number,
    draw: () => void,
    beat?: Blows,
    line: Line = 'strung',
): void => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    if (long < 0.05) {
        draw();
        return;
    }
    const axis = times(minus(to, from), 1 / long);
    mesh.driven({ kind: line, pivot: from, axis, sag: Math.max(sag, 0.02), ...(beat ?? { rate: 0, phase: 0 }) }, draw);
};

/**
 * Draws `draw`, a line hanging loose `length` metres down from `from`, so that it swings from there in the wind.
 */
export const dangling = (
    mesh: MeshBatcher,
    from: Vec3,
    length: number,
    draw: () => void,
    line: Line = 'strung',
): void => {
    const heading = from[0] * 1.7 + from[2] * 2.3;
    const axis: Vec3 = [Math.cos(heading), 0, Math.sin(heading)];
    mesh.driven({ kind: line, pivot: from, axis, sag: length, rate: 0, phase: 0 }, draw);
};

/**
 * A cable hanging slack from `from` to `to`, `sag` metres low at its middle, moving as {@link slung} says. Three-sided and in a few pieces, as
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
        beat,
        line,
    }: { sag: number; radius?: number; material?: MaterialKey; round?: boolean; beat?: Blows; line?: Line },
): void => {
    const pieces = round ? mesh.segments(10, 5) : mesh.segments(8, 4);
    const at = (t: number): Vec3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
        from[2] + (to[2] - from[2]) * t,
    ];
    slung(
        mesh,
        from,
        to,
        sag,
        () => {
            for (let piece = 0; piece < pieces; piece++)
                mesh.tube(material, at(piece / pieces), at((piece + 1) / pieces), radius, round ? 5 : 3);
        },
        beat,
        line,
    );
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

/** A bundle of `strands` cables from `from` to `to`, strapped together every so often, as thick as a body where it leaves. */
const drawTrunk = (context: ChunkContext, from: Vec3, to: Vec3, strands: number, sag: number): void =>
    slung(
        context.mesh,
        from,
        to,
        sag,
        () => drawStrands(context, from, to, strands, sag),
        context.beatFelt(from, to),
        'hawser',
    );

/** The strands of a trunk, and the straps that hold them together. */
const drawStrands = (context: ChunkContext, from: Vec3, to: Vec3, strands: number, sag: number): void => {
    const { mesh, random } = context;
    const along = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const straps = Math.max(2, Math.round(along / 2.4));
    const middle = (t: number): Vec3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
        from[2] + (to[2] - from[2]) * t,
    ];
    for (let strand = 0; strand < strands; strand++) {
        const angle = (strand / strands) * Math.PI * 2;
        const radius = random.range(0.022, 0.05);
        const material = random.pick(['cable', 'cable', 'greasyIron'] as const);
        // Between its straps each strand hangs out of the bundle as it likes.
        let last = middle(0);
        for (let piece = 1; piece <= straps * 2; piece++) {
            const loose = piece % 2 ? random.range(0.1, 0.34) : 0.055;
            const [x, y, z] = middle(piece / (straps * 2));
            const next: Vec3 = [
                x + Math.cos(angle) * loose,
                y - (piece % 2 ? loose * 0.8 : 0),
                z + Math.sin(angle) * loose,
            ];
            mesh.tube(material, last, next, radius, 3);
            last = next;
        }
    }
    for (let strap = 1; strap < straps; strap++) {
        const [a, b] = [middle((strap - 0.03) / straps), middle((strap + 0.03) / straps)];
        mesh.tube('rustDeep', a, b, 0.12, 6, true);
    }
};

/**
 * What feeds the machines of a works and ties them to one another: bundles of cable as thick as a body from `count` of
 * `anchors` up into the roof, or under the sky across to another of them.
 */
export const addCableTrunks = (context: ChunkContext, anchors: readonly Vec3[], count: number): void => {
    const { random, size, isOutdoor, ceilingHeight } = context;
    const lowest = 3.4;
    const from = random.shuffle(anchors.filter(([, y]) => y >= lowest)).slice(0, count);
    for (const [index, anchor] of from.entries()) {
        const strands = random.integer(4, 5);
        if (!isOutdoor) {
            const across = (at: number) => Math.min(size - 0.6, Math.max(0.6, at + random.range(-2.6, 2.6)));
            const top: Vec3 = [across(anchor[0]), ceilingHeight - 0.1, across(anchor[2])];
            drawTrunk(context, anchor, top, strands, Math.min(0.5, (anchor[1] - lowest) * 0.5));
            continue;
        }
        const other = from[(index + 1) % from.length];
        if (other === anchor) return;

        drawTrunk(
            context,
            anchor,
            other,
            strands,
            Math.min(random.range(0.6, 1.6), Math.min(anchor[1], other[1]) - lowest),
        );
    }
};

/**
 * Cables that have grown over the ground like roots: `count` runs of a few together, each let down from one of `anchors`
 * and wandering over the floor to the foot of another, or to a border. They lie flat enough to be walked over.
 */
export const addCableRoots = (context: ChunkContext, anchors: readonly Vec3[], count: number): void => {
    const { random, mesh, size, floorHoles } = context;
    if (!anchors.length) return;

    const inside = (at: number) => Math.min(size - 0.15, Math.max(0.15, at));
    const isOnFloor = ([x, , z]: Vec3) =>
        !floorHoles.some((hole) => x > hole.x0 - 0.3 && x < hole.x1 + 0.3 && z > hole.z0 - 0.3 && z < hole.z1 + 0.3);
    for (let run = 0; run < count; run++) {
        const [x, , z] = random.pick(anchors);
        const other = random.pick(anchors);
        const away = random.chance(0.35) || Math.hypot(other[0] - x, other[2] - z) < 2;
        const to: Vec2 = away
            ? random.pick<Vec2>([
                  [0.15, random.range(1, size - 1)],
                  [size - 0.15, random.range(1, size - 1)],
                  [random.range(1, size - 1), 0.15],
                  [random.range(1, size - 1), size - 0.15],
              ])
            : [other[0], other[2]];
        const [dx, dz] = [to[0] - x, to[1] - z];
        const long = Math.max(Math.hypot(dx, dz), 0.1);
        const pieces = Math.max(5, Math.round(long / 1.05));
        // It snakes in a long wave and a shorter one over that, and comes in to where it is tied at either end.
        const snakes = [0.45, 0.16].map((reach, index) => ({
            reach: random.range(reach * 0.4, reach),
            waves: (long / random.range(5, 8)) * (index * 1.7 + 1),
            phase: random.range(0, Math.PI * 2),
        }));
        const strayOf = (t: number, late: number): number =>
            Math.sin(t * Math.PI) *
            snakes.reduce(
                (sum, { reach, waves, phase }) => sum + reach * Math.sin(t * waves * Math.PI * 2 + phase + late),
                0,
            );
        for (let strand = random.integer(2, 3); strand > 0; strand--) {
            const [beside, radius, late] = [
                random.range(-0.24, 0.24),
                random.range(0.022, 0.055),
                random.range(-0.5, 0.5),
            ];
            const at = (piece: number): Vec3 => {
                const t = piece / pieces;
                const bend = strayOf(t, late) + beside;
                const spot: Vec2 = [inside(x + dx * t - (dz / long) * bend), inside(z + dz * t + (dx / long) * bend)];
                return [spot[0], context.groundHeight(spot) + radius * 0.7, spot[1]];
            };
            for (let piece = 0; piece < pieces; piece++) {
                const [a, b] = [at(piece), at(piece + 1)];
                if (isOnFloor(a) && isOnFloor(b)) mesh.tube('cable', a, b, radius, 3);
            }
        }
    }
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
            beat: context.beatFelt(from, to),
            line: 'hawser',
        });
    };
    for (const crossing of borderAnchors(context)) string(crossing, end());
    for (let cable = 0; cable < count; cable++) string(held.length ? random.pick(held) : looseEnd?.(), end());
};
