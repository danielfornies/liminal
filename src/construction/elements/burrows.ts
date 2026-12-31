import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { onAxis } from '../../shared/geometry';
import { rectSpan } from '../../shared/rect';
import type { Axis, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';

/**
 * A chunk built as a solid mass with spaces hollowed out of it: tall halls, and low or narrow passages
 * between them. Whatever is not hollowed stays solid from floor to ceiling, so the only ways on are the
 * passages. A passage is roofed with a barrel vault or a flat soffit; below `headroom` nobody walks
 * upright, so a passage lower than a body is passed crouched, or wading, where its floor is sunk under
 * water.
 */

/** A space hollowed out of the mass: a `hall` up to the hall height, or a `passage` along `axis`. */
export type BurrowSpace = { rect: Rect } & ({ kind: 'hall' } | { kind: 'passage'; axis: Axis });

/**
 * Floor sunk to `floor` (below 0) over `rect`, under water if `water`: a flooded passage, or the
 * channel leading down into one. With `stepsFrom`, steps climb out of it towards that end.
 */
export type BurrowPit = {
    rect: Rect;
    floor: number;
    water: boolean;
    stepsFrom?: { axis: Axis; towards: -1 | 1 };
};

export type BurrowFinish = {
    /** Hall walls, below and above `wainscot`. */
    hallLower: MaterialKey;
    hallUpper: MaterialKey;
    wainscot: number;
    /** Passage walls, and their vault or soffit. */
    passage: MaterialKey;
    roof: MaterialKey;
    /** Sunk floors and the walls below the floor plane. */
    basin: MaterialKey;
    water: MaterialKey;
    /** The halls' ceiling, where they stand lower than the zone's. */
    ceiling: MaterialKey;
};

export type BurrowShape = {
    roof: 'vault' | 'flat';
    /** Height of a passage's walls: where its vault springs, or its soffit. */
    spring: number;
    /** Below this height no body stands upright in a passage. */
    headroom: number;
    /** How tall the halls stand, at most the zone's ceiling. */
    hallHeight: number;
};

export type Burrow = { spaces: BurrowSpace[]; pits: BurrowPit[] };

/** What was hollowed, for the archetype to light and furnish: halls and passages as merged rectangles. */
export type Hollowed = { halls: Rect[]; passages: Rect[] };

const cell = 0.1;
const count = Math.round(worldConfig.chunkSize / cell);

const solid = 0;
const hall = 1;
const passage = 2;

/** Snaps a length to the carving grid, so faces meet exactly. */
export const snapToBurrow = (value: number): number => Math.round(value / cell) * cell;

const toCells = (rect: Rect) => ({
    i0: Math.max(0, Math.round(rect.x0 / cell)),
    j0: Math.max(0, Math.round(rect.z0 / cell)),
    i1: Math.min(count, Math.round(rect.x1 / cell)),
    j1: Math.min(count, Math.round(rect.z1 / cell)),
});

/** The carving: what each cell is and how high its floor lies. */
type Grid = { kinds: Uint8Array; floors: Float32Array };

const carve = ({ spaces, pits }: Burrow): Grid => {
    const kinds = new Uint8Array(count * count);
    const floors = new Float32Array(count * count);
    // Halls win where a passage runs into one.
    for (const kind of [passage, hall]) {
        for (const space of spaces) {
            if ((space.kind === 'hall' ? hall : passage) !== kind) continue;
            const { i0, j0, i1, j1 } = toCells(space.rect);
            for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) kinds[j * count + i] = kind;
        }
    }
    for (const pit of pits) {
        const { i0, j0, i1, j1 } = toCells(pit.rect);
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) floors[j * count + i] = pit.floor;
    }
    return { kinds, floors };
};

/** Cells passing `test`, merged into as few rectangles as rows allow. */
const mergeCells = (test: (index: number) => boolean): Rect[] => {
    const rects: Rect[] = [];
    const taken = new Uint8Array(count * count);
    for (let j = 0; j < count; j++) {
        for (let i = 0; i < count; i++) {
            const index = j * count + i;
            if (taken[index] || !test(index)) continue;

            let i1 = i;
            while (i1 < count && !taken[j * count + i1] && test(j * count + i1)) i1++;
            let j1 = j + 1;
            const rowFits = (row: number) => {
                for (let k = i; k < i1; k++) if (taken[row * count + k] || !test(row * count + k)) return false;
                return true;
            };
            while (j1 < count && rowFits(j1)) j1++;
            for (let row = j; row < j1; row++) for (let k = i; k < i1; k++) taken[row * count + k] = 1;
            rects.push({ x0: i * cell, z0: j * cell, x1: i1 * cell, z1: j1 * cell });
        }
    }
    return rects;
};

/**
 * A stretch of wall between two cells, facing into the hollow one: along `axis` at `line`, running over
 * the cells `from` to `to`, from `bottom` to `top`. Stretches alike and end to end are joined.
 */
type Face = { axis: Axis; line: number; from: number; to: number; bottom: number; top: number; facing: 1 | -1 };

const joinFaces = (faces: Face[]): Face[] => {
    const groups = new Map<string, Face[]>();
    for (const face of faces) {
        const key = `${face.axis}|${face.line}|${face.bottom}|${face.top}|${face.facing}`;
        const group = groups.get(key) ?? [];
        group.push(face);
        groups.set(key, group);
    }
    const joined: Face[] = [];
    for (const group of groups.values()) {
        group.sort((a, b) => a.from - b.from);
        let current = { ...group[0] };
        for (const face of group.slice(1)) {
            if (face.from <= current.to) current.to = Math.max(current.to, face.to);
            else {
                joined.push(current);
                current = { ...face };
            }
        }
        joined.push(current);
    }
    return joined;
};

/** Draws `face` in bands of material between the heights `bands` gives, `[top of band, material]` in turn. */
const drawFace = (context: ChunkContext, face: Face, bands: readonly [number, MaterialKey][]): void => {
    const [a, b] = [face.from * cell, face.to * cell];
    const line = face.line * cell;
    const point = (along: number, height: number): Vec3 =>
        face.axis === 'x' ? [along, height, line] : [line, height, along];
    const normal: Vec3 = face.axis === 'x' ? [0, 0, face.facing] : [face.facing, 0, 0];
    let bottom = face.bottom;
    for (const [top, material] of bands) {
        const [low, high] = [Math.max(bottom, face.bottom), Math.min(top, face.top)];
        if (high - low > 1e-3) {
            const quad: Quad = [point(a, low), point(b, low), point(b, high), point(a, high)];
            context.mesh.quad(material, quad, normal);
        }
        bottom = Math.max(bottom, top);
    }
};

const neighbours: readonly { di: number; dj: number; axis: Axis }[] = [
    { di: 1, dj: 0, axis: 'z' },
    { di: -1, dj: 0, axis: 'z' },
    { di: 0, dj: 1, axis: 'x' },
    { di: 0, dj: -1, axis: 'x' },
];

/**
 * The stretches of wall round the hollow cell `(i, j)`: up against the mass beside it, to `top`, and up
 * the riser to a neighbour's higher floor.
 */
const facesOfCell = ({ kinds, floors }: Grid, i: number, j: number, top: number): Face[] => {
    const floor = floors[j * count + i];
    const faces: Face[] = [];
    for (const { di, dj, axis } of neighbours) {
        const [ni, nj] = [i + di, j + dj];
        if (ni < 0 || nj < 0 || ni >= count || nj >= count) continue;

        const other = kinds[nj * count + ni];
        const otherFloor = floors[nj * count + ni];
        // The face lies on the line between the two cells, facing back into this one.
        const line = axis === 'z' ? Math.max(i, ni) : Math.max(j, nj);
        const facing = (axis === 'z' ? -di : -dj) as 1 | -1;
        const along = axis === 'z' ? j : i;
        const face = { axis, line, from: along, to: along + 1, facing };
        if (other === solid) faces.push({ ...face, bottom: floor, top });
        else if (otherFloor > floor + 1e-3) faces.push({ ...face, bottom: floor, top: otherFloor });
    }
    return faces;
};

/** The walls round every hollow: against the mass, down into sunk floors, and up the risers between floors. */
const buildWalls = (context: ChunkContext, grid: Grid, finish: BurrowFinish, shape: BurrowShape): void => {
    const faces: Face[] = [];
    for (let j = 0; j < count; j++) {
        for (let i = 0; i < count; i++) {
            const kind = grid.kinds[j * count + i];
            if (kind === solid) continue;
            faces.push(...facesOfCell(grid, i, j, kind === hall ? shape.hallHeight : shape.spring));
        }
    }
    for (const face of joinFaces(faces)) {
        const sunk: [number, MaterialKey] = [0, finish.basin];
        const low = face.top <= shape.spring + 1e-3;
        const bands: [number, MaterialKey][] = low
            ? [sunk, [shape.spring, finish.passage]]
            : [sunk, [finish.wainscot, finish.hallLower], [shape.hallHeight, finish.hallUpper]];
        drawFace(context, face, bands);
    }
};

/** Maps `(along, height, across)` to chunk space for something running along `axis`. */
const framed =
    (axis: Axis) =>
    (along: number, height: number, across: number): Vec3 =>
        axis === 'x' ? [along, height, across] : [across, height, along];

/** The roof over a passage, and the wall over each of its mouths up to the hall it opens into. */
const buildRoof = (
    context: ChunkContext,
    grid: Grid,
    space: BurrowSpace & { kind: 'passage' },
    finish: BurrowFinish,
    shape: BurrowShape,
): void => {
    const { rect, axis } = space;
    const point = framed(axis);
    const [start, end] = rectSpan(rect, axis);
    const [left, right] = axis === 'x' ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
    const radius = (right - left) / 2;
    const middle = left + radius;
    const segments = shape.roof === 'vault' ? 14 : 1;
    // The profile across the passage, from one wall over to the other.
    const profile = (step: number): Vec2 => {
        if (shape.roof === 'flat') return [step === 0 ? left : right, shape.spring];
        const angle = (step / segments) * Math.PI;
        return [middle - Math.cos(angle) * radius, shape.spring + Math.sin(angle) * radius];
    };
    for (let step = 0; step < segments; step++) {
        const [[a0, h0], [a1, h1]] = [profile(step), profile(step + 1)];
        const corners: Quad = [point(start, h0, a0), point(start, h1, a1), point(end, h1, a1), point(end, h0, a0)];
        if (shape.roof === 'flat') {
            context.mesh.quad(finish.roof, corners, [0, -1, 0]);
            continue;
        }
        const normalAt = (s: number): Vec3 => {
            const angle = (s / segments) * Math.PI;
            return point(0, -Math.sin(angle), Math.cos(angle));
        };
        const [n0, n1] = [normalAt(step), normalAt(step + 1)];
        context.mesh.smoothQuad(finish.roof, corners, [n0, n1, n1, n0]);
    }
    // Over each mouth that opens into a hall, the hall's wall comes down to the roof.
    const kindBeyond = (along: number): number => {
        const [x, z] = onAxis(axis, along, middle);
        const [i, j] = [Math.floor(x / cell), Math.floor(z / cell)];
        if (i < 0 || j < 0 || i >= count || j >= count) return solid;
        return grid.kinds[j * count + i];
    };
    for (const [along, outward] of [
        [start, -1],
        [end, 1],
    ] as const) {
        if (kindBeyond(along + outward * cell * 0.5) !== hall) continue;
        const normal = point(outward, 0, 0);
        for (let step = 0; step < segments; step++) {
            const [[a0, h0], [a1, h1]] = [profile(step), profile(step + 1)];
            const top = shape.hallHeight;
            const quad: Quad = [
                point(along, h0, a0),
                point(along, h1, a1),
                point(along, top, a1),
                point(along, top, a0),
            ];
            context.mesh.quad(finish.roof, quad, normal);
        }
    }
};

/** Floors sunk below the plane, their water, and steps climbing out of them. */
const buildPits = (context: ChunkContext, pits: readonly BurrowPit[], finish: BurrowFinish): void => {
    for (const pit of pits) {
        const { rect, floor, water } = pit;
        context.floorHoles.push(rect);
        context.mesh.level(finish.basin, rect, floor);
        if (water) context.mesh.level(finish.water, rect, worldConfig.waterLevel);
        context.addFloorRegion(rect, floor, water);
        if (!pit.stepsFrom) continue;

        const { axis, towards } = pit.stepsFrom;
        const steps = Math.max(2, Math.round(-floor / 0.22));
        const rise = -floor / (steps + 1);
        const tread = 0.34;
        const [start, end] = rectSpan(rect, axis);
        const [left, right] = axis === 'x' ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
        const edge = towards === 1 ? end : start;
        for (let step = 0; step < steps; step++) {
            const top = floor + (step + 1) * rise;
            // Each step reaches from the top of the flight down to its own riser.
            const reach = (steps - step) * tread;
            const [a, b] = towards === 1 ? [edge - reach, edge] : [edge, edge + reach];
            if (a < start - 1e-6 || b > end + 1e-6) continue;
            const band: Rect =
                axis === 'x' ? { x0: a, x1: b, z0: left, z1: right } : { x0: left, x1: right, z0: a, z1: b };
            context.mesh.box(finish.basin, [band.x0, floor, band.z0], [band.x1, top, band.z1], ['bottom']);
            context.addFloorRegion(band, top, water);
        }
    }
};

/**
 * Hollows `burrow` out of a mass filling the chunk: walls, roofs, sunk floors, colliders, and the floor
 * kept from furniture everywhere but in the halls. The shell adds the floor, the ceiling and the edge walls.
 */
export const buildBurrow = (
    context: ChunkContext,
    burrow: Burrow,
    finish: BurrowFinish,
    shape: BurrowShape,
): Hollowed => {
    const grid = carve(burrow);
    const { kinds } = grid;
    buildWalls(context, grid, finish, shape);
    for (const space of burrow.spaces) if (space.kind === 'passage') buildRoof(context, grid, space, finish, shape);
    buildPits(context, burrow.pits, finish);

    const halls = mergeCells((index) => kinds[index] === hall);
    const passages = mergeCells((index) => kinds[index] === passage);
    const mass = mergeCells((index) => kinds[index] === solid);
    for (const rect of mass) {
        context.addWallCollider(rect);
        context.placement.reserve(rect);
    }
    for (const rect of passages) {
        context.addBoxCollider(rect, { bottom: shape.headroom });
        context.placement.reserve(rect);
    }
    for (const pit of burrow.pits) context.placement.reserve(pit.rect);
    if (shape.hallHeight < context.ceilingHeight - 1e-3)
        for (const rect of halls) context.mesh.level(finish.ceiling, rect, shape.hallHeight, 'down');
    // Out of doors the mass is a block of buildings, roofed where it is seen from above.
    if (context.isOutdoor)
        for (const rect of mass) context.mesh.level(finish.hallUpper, rect, context.ceilingHeight, 'up');
    return { halls, passages };
};
