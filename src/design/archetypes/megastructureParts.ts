import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addBulb, type FixtureState } from '../../construction/elements/lighting';
import { addEdgeGuard, type GuardOptions } from '../../construction/elements/organic';
import { signedArea } from '../../construction/MeshBatcher';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { fixtureState, solidSides } from './recipes';

export const guard = { style: 'seamed', material: 'megaConcrete' } as const;
export const railing = { style: 'railing', material: 'metalDark', height: 1.05 } as const;

/**
 * How far down the walls of a void with no bottom go: far enough that the haze closes over them and the
 * structure beyond (`Atmosphere.beyond`) carries on below.
 */
export const endlessDepth = 60;

/**
 * How thick the slab over a hall is where an opening is cut through it. Above an opening there is nothing
 * but the structure going on overhead, storey after storey, into the haze.
 */
const roofSlab = 2.4;

/** A stream of its own for where a room opens onto the structure beyond, so the room's own draws stay as they were. */
export const openingRandom = (context: ChunkContext): SeededRandom => {
    const { worldSeed, coordinates, record } = context.info;
    return new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'beyond'));
};

/** How far over the roof the cables hung through an opening onto the structure come from: well out of sight. */
export const overOpening = 60;

/** An opening cut through the slab over the hall at `rect`, with the storeys of the structure going on above it. */
export const openOntoStructure = (context: ChunkContext, rect: Rect): void => {
    const { ceilingHeight } = context;
    context.ceilingHoles.push(rect);
    const outline = cornersOf(rect);
    context.mesh.wall(
        'megaConcrete',
        outline,
        [ceilingHeight, ceilingHeight + roofSlab],
        signedArea(outline) > 0 ? 1 : -1,
        {
            closed: true,
        },
    );
};

/** A cold bulb somewhere in the structure, more likely dead or failing than not. */
export const coldBulb = (
    context: ChunkContext,
    position: Vec3,
    cableTop?: number,
    options: { candela?: number; neverDead?: boolean } = {},
): void => {
    const state: FixtureState = fixtureState(context.random, {
        flickering: 0.25,
        dead: options.neverDead ? 0 : 0.3,
    });
    addBulb(context, position, { material: 'coldLight', candela: options.candela ?? 7, state, cableTop });
};

/**
 * The face of a solid wall above head height, honeycombed with dark cells like dwellings cut into a cliff,
 * each with a lip of a ledge, one in a great many still lit.
 */
export const cellWall = (context: ChunkContext, side: Side, [bottom, top]: Vec2): void => {
    const { random, mesh, size } = context;
    const [width, height] = [random.range(0.9, 1.4), random.range(1.4, 2)];
    const [columnGap, rowGap] = [random.range(0.5, 1.2), random.range(0.7, 1.4)];
    for (let y = bottom; y + height < top; y += height + rowGap) {
        const shift = random.range(0, columnGap);
        for (let along = 0.6 + shift; along + width < size - 0.6; along += width + columnGap) {
            if (random.chance(0.18)) continue;

            const lit = random.chance(0.025);
            mesh.box(
                lit ? 'litWindow' : 'darkPaint',
                wallFacePoint(side, along, y, -0.01),
                wallFacePoint(side, along + width, y + height, 0.02),
            );
            mesh.box(
                'megaConcrete',
                wallFacePoint(side, along - 0.08, y - 0.12, 0),
                wallFacePoint(side, along + width + 0.08, y, 0.3),
            );
        }
    }
};

/** How far up a wall its cells climb before the bare structure takes over. */
const cellBand = 14;

/**
 * A band of slit windows across the wall at `side` from `y`, `height` tall: a dark recessed strip under a
 * sill, a lit slit here and there, and in a few bands, where someone still seems to be, many.
 */
const windowBand = (context: ChunkContext, side: Side, y: number, height: number): void => {
    const { random, mesh, size } = context;
    const [from, to] = [0.4, size - 0.4];
    mesh.box('darkPaint', wallFacePoint(side, from, y + 0.25, -0.01), wallFacePoint(side, to, y + height - 0.3, 0.04));
    mesh.box('megaConcrete', wallFacePoint(side, from, y, 0), wallFacePoint(side, to, y + 0.25, 0.45));
    const lit = random.chance(0.12) ? 0.45 : random.range(0.04, 0.12);
    const [width, gap] = [random.range(0.35, 0.9), random.range(0.25, 0.7)];
    for (let along = from + random.range(0, gap); along + width < to; along += width + gap) {
        if (!random.chance(lit)) continue;

        mesh.box(
            'paleWindow',
            wallFacePoint(side, along, y + 0.4, 0.04),
            wallFacePoint(side, along + width, y + height - 0.45, 0.06),
            ['top', 'bottom'],
        );
    }
};

/**
 * A run of greebled plant across the wall at `side` from `y`, `height` tall: blocks of different lengths
 * and depths standing out of it, ducts laid along it and now and then a seam of cold light under a block.
 */
const plantBand = (context: ChunkContext, side: Side, y: number, height: number): void => {
    const { random, mesh, size } = context;
    let along = random.range(0.2, 1.4);
    while (along < size - 1) {
        const end = Math.min(size - 0.3, along + random.range(0.8, 4.5));
        const depth = random.range(0.25, 1.4);
        const [low, high] = [y + random.range(0, height * 0.3), y + height - random.range(0, height * 0.3)];
        mesh.box('megaConcrete', wallFacePoint(side, along, low, 0), wallFacePoint(side, end, high, depth));
        if (random.chance(0.12))
            mesh.box(
                'lightSeam',
                wallFacePoint(side, along + 0.1, low - 0.06, depth - 0.12),
                wallFacePoint(side, end - 0.1, low, depth - 0.04),
            );
        along = end + random.range(0.1, 1.2);
    }
    if (random.chance(0.5)) {
        const at = y + random.range(0.3, height - 0.3);
        const [a, b] = [wallFacePoint(side, 0.2, at, 0.3), wallFacePoint(side, size - 0.2, at, 0.3)];
        mesh.tube('metalDark', a, b, random.range(0.1, 0.22), 6);
    }
};

/**
 * The bare structure of a wall above its cells, up into the haze: colossal ribs standing out of it, and
 * between them storey after storey laid in bands, rows of slit windows a few of them lit, deep ledges each
 * with a seam of cold light under its lip (some of them dead), and runs of greebled plant.
 */
const structureFace = (context: ChunkContext, side: Side, [bottom, top]: Vec2): void => {
    const { random, mesh, size } = context;
    const ribs = random.integer(2, 4);
    for (let rib = 1; rib <= ribs; rib++) {
        const along = (size * rib) / (ribs + 1);
        mesh.box(
            'megaConcrete',
            wallFacePoint(side, along - 0.45, bottom, 0),
            wallFacePoint(side, along + 0.45, top, 1.6),
            ['top', 'bottom'],
        );
    }
    for (let y = bottom + random.range(0.3, 1.2); y < top - 1.2; ) {
        const kind = random.weighted({ windows: 4, ledge: 2, plant: 3, plain: 1 });
        const height = kind === 'ledge' ? 0.6 : random.range(1.2, 2.6);
        if (y + height > top) break;

        if (kind === 'windows') windowBand(context, side, y, height);
        else if (kind === 'plant') plantBand(context, side, y, height);
        else if (kind === 'ledge') {
            mesh.box('megaConcrete', wallFacePoint(side, 0.3, y, 0), wallFacePoint(side, size - 0.3, y + height, 0.9));
            if (random.chance(0.7))
                mesh.box(
                    'lightSeam',
                    wallFacePoint(side, 0.6, y - 0.05, 0.7),
                    wallFacePoint(side, size - 0.6, y, 0.78),
                );
        }
        y += height + random.range(0.15, 0.7);
    }
};

/**
 * A solid wall's face from `bottom` up to `top`: cells for the first storeys, then the bare structure
 * above them, so the tallest walls read as the faces of something built at no human scale.
 */
const towerFace = (context: ChunkContext, side: Side, [bottom, top]: Vec2): void => {
    const cellsEnd = Math.min(top, bottom + cellBand);
    cellWall(context, side, [bottom, cellsEnd]);
    if (top - cellsEnd > 4) structureFace(context, side, [cellsEnd, top]);
};

/** Cells on every solid wall of the chunk, from `bottom` up, and the structure above them to near the ceiling. */
export const cellWalls = (context: ChunkContext, bottom = 4.4): void => {
    for (const side of solidSides(context)) towerFace(context, side, [bottom, context.ceilingHeight - 1]);
};

/** Cables hanging from the dark overhead at `top`, down to `lowest` or a little above it, slightly askew. */
export const hangingCables = (
    context: ChunkContext,
    area: Rect,
    count: number,
    lowest: number,
    top = context.ceilingHeight,
): void => {
    const { random, mesh } = context;
    for (let cable = 0; cable < count; cable++) {
        const [x, z] = [random.range(area.x0, area.x1), random.range(area.z0, area.z1)];
        const bottom = lowest + random.range(0, 5);
        const drift: Vec2 = [random.range(-0.6, 0.6), random.range(-0.6, 0.6)];
        mesh.tube('cable', [x, top, z], [x + drift[0], bottom, z + drift[1]], random.range(0.03, 0.11), 5);
    }
};

/** Cables slung between two points, sagging into a catenary `sag` metres deep. */
export const slungCable = (context: ChunkContext, from: Vec3, to: Vec3, sag: number, radius: number): void => {
    const pieces = context.mesh.segments(10, 5);
    const at = (t: number): Vec3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
        from[2] + (to[2] - from[2]) * t,
    ];
    for (let piece = 0; piece < pieces; piece++)
        context.mesh.tube('cable', at(piece / pieces), at((piece + 1) / pieces), radius, 5);
};

/** A rectangle's corners, in order round it. */
export const cornersOf = (rect: Rect): Vec2[] => [
    [rect.x0, rect.z0],
    [rect.x1, rect.z0],
    [rect.x1, rect.z1],
    [rect.x0, rect.z1],
];

/**
 * Cells above every opening in every wall of the chunk, and the structure above them to near the ceiling:
 * the monolithic faces of a tall hall, wherever the room opens onto its neighbours below them.
 */
export const highCells = (context: ChunkContext, minimum = 4.4): void => {
    const top = context.ceilingHeight - 1;
    for (const side of sides) {
        const bottom = Math.max(minimum, edgeOpeningTop(context, side) + 0.7);
        if (top - bottom > 2) towerFace(context, side, [bottom, top]);
    }
};

/**
 * A flat face somewhere in the room, for dressing with windows: `at` gives the point `along` it from its
 * start, `height` up and `out` metres off it into the air, `normal` the way it faces, `length` its width.
 */
export type Face = { at: (along: number, height: number, out: number) => Vec3; normal: Vec3; length: number };

/** The four faces of `rect`, facing out from a solid block or, with `in`, into a hole cut in the floor. */
export const rectFaces = (rect: Rect, direction: 'out' | 'in'): Face[] => {
    const sign = direction === 'out' ? 1 : -1;
    const [width, depth] = [rect.x1 - rect.x0, rect.z1 - rect.z0];
    return [
        { at: (a, y, o) => [rect.x0 + a, y, rect.z0 - sign * o], normal: [0, 0, -sign], length: width },
        { at: (a, y, o) => [rect.x0 + a, y, rect.z1 + sign * o], normal: [0, 0, sign], length: width },
        { at: (a, y, o) => [rect.x0 - sign * o, y, rect.z0 + a], normal: [-sign, 0, 0], length: depth },
        { at: (a, y, o) => [rect.x1 + sign * o, y, rect.z0 + a], normal: [sign, 0, 0], length: depth },
    ];
};

/**
 * `face` between heights `bottom` and `top` honeycombed with dark cells under little ledges, `lit` of them
 * (as a fraction) still burning pale. The cells of a chasm's wall or a tower of cells in a street of blocks.
 */
export const cellFace = (context: ChunkContext, face: Face, [bottom, top]: Vec2, lit: number): void => {
    const { random, mesh } = context;
    const [width, height] = [random.range(0.9, 1.4), random.range(1.4, 2)];
    const [columnGap, rowGap] = [random.range(0.5, 1.2), random.range(0.7, 1.4)];
    for (let y = bottom; y + height < top; y += height + rowGap) {
        const shift = random.range(0, columnGap);
        for (let along = 0.5 + shift; along + width < face.length - 0.5; along += width + columnGap) {
            if (random.chance(0.15)) continue;

            mesh.box(
                random.chance(lit) ? 'paleWindow' : 'darkPaint',
                face.at(along, y, -0.01),
                face.at(along + width, y + height, 0.02),
            );
            mesh.box('megaConcrete', face.at(along - 0.08, y - 0.12, 0), face.at(along + width + 0.08, y, 0.28));
        }
    }
};

/**
 * `face` from height `from` down to `to` pocked with small flat windows, `lit` of them (as a fraction)
 * lit: the sides of blocks seen from far off, where a window is only a speck. `scale` shrinks the windows
 * and the gaps between them alike, so there are more of them. Flat quads, cheap by the hundred.
 */
export const windowFace = (context: ChunkContext, face: Face, [from, to]: Vec2, lit: number, scale = 1): void => {
    const { random, mesh } = context;
    const [width, height] = [random.range(0.45, 0.7) * scale, random.range(0.7, 1.05) * scale];
    const [columnGap, rowGap] = [random.range(0.5, 0.9) * scale, random.range(0.7, 1.1) * scale];
    for (let y = from; y - height > to; y -= height + rowGap) {
        for (
            let along = 0.4 + random.range(0, columnGap);
            along + width < face.length - 0.3;
            along += width + columnGap
        ) {
            if (random.chance(0.2)) continue;

            mesh.quad(
                random.chance(lit) ? 'paleWindow' : 'darkPaint',
                [
                    face.at(along, y, 0.03),
                    face.at(along + width, y, 0.03),
                    face.at(along + width, y - height, 0.03),
                    face.at(along, y - height, 0.03),
                ],
                face.normal,
            );
        }
    }
};

/** The parts of `range` outside every one of `gaps`. */
export const outsideOf = ([start, end]: Vec2, gaps: readonly Vec2[]): Vec2[] => {
    const pieces: Vec2[] = [];
    let cursor = start;
    for (const [from, to] of [...gaps].sort((a, b) => a[0] - b[0])) {
        if (to <= cursor || from >= end) continue;
        if (from > cursor) pieces.push([cursor, from]);
        cursor = Math.max(cursor, to);
    }
    if (cursor < end) pieces.push([cursor, end]);
    return pieces.filter(([from, to]) => to - from > 0.05);
};

/**
 * A guard along the four edges of `rect` at `floor` height, but over `gaps` (ranges along each side, by the
 * side of the rect they open on) where a bridge or a stair arrives.
 */
export const guardRim = (
    context: ChunkContext,
    rect: Rect,
    floor: number,
    gaps: Partial<Record<Side, Vec2[]>> = {},
    options: GuardOptions = railing,
): void => {
    const edges: [Side, Vec2, (at: number) => Vec2][] = [
        ['n', [rect.x0, rect.x1], (at) => [at, rect.z0]],
        ['s', [rect.x0, rect.x1], (at) => [at, rect.z1]],
        ['w', [rect.z0, rect.z1], (at) => [rect.x0, at]],
        ['e', [rect.z0, rect.z1], (at) => [rect.x1, at]],
    ];
    for (const [side, range, point] of edges) {
        for (const [from, to] of outsideOf(range, gaps[side] ?? []))
            addEdgeGuard(context, point(from), point(to), floor, options);
    }
};

/**
 * Flights of steps zigzagging down `face` from `top` to `bottom`, with a landing at every turn: the stairs of
 * builders who went down into the depths, seen from above and out of reach.
 */
export const addWallFlights = (context: ChunkContext, face: Face, [top, bottom]: Vec2, material: MaterialKey): void => {
    const { mesh } = context;
    const [width, tread, rise, landing] = [1.2, 0.32, 0.22, 1.4];
    const run = face.length - 2 * landing - 0.4;
    let y = top;
    for (let flight = 0; y > bottom; flight++) {
        const forward = flight % 2 === 0;
        const start = forward ? 0.2 + landing : face.length - 0.2 - landing;
        const steps = Math.floor(run / tread);
        for (let step = 0; step < steps; step++) {
            const along = forward ? start + step * tread : start - (step + 1) * tread;
            const stepTop = y - step * rise;
            mesh.box(material, face.at(along, stepTop - 0.35, 0), face.at(along + tread, stepTop, width));
        }
        y -= steps * rise;
        const end = forward ? face.length - 0.2 : 0.2;
        mesh.box(
            material,
            face.at(Math.min(end, end - (forward ? landing : -landing)), y - 0.5, 0),
            face.at(Math.max(end, end - (forward ? landing : -landing)), y, width),
        );
    }
};
