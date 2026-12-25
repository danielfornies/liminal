import { worldConfig } from '../../design/worldConfig';
import { type MaterialKey, repeatMetersOf } from '../../materials/materialCatalog';
import type { Axis, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf } from '../edgeFrame';
import type { Quad } from '../quads';
import { edgeOpeningTop } from '../walls';

/** Maps `(along, height, across)` to chunk space for a construction running along `axis`. */
const framePoint =
    (axis: Axis) =>
    (along: number, height: number, across: number): Vec3 =>
        axis === 'x' ? [along, height, across] : [across, height, along];

const frameNormal = (axis: Axis, along: number, height: number, across: number): Vec3 =>
    axis === 'x' ? [along, height, across] : [across, height, along];

export type ArcadeOptions = {
    bays: number;
    /** Where the arches spring from their piers. */
    springHeight: number;
    /** The top of the wall the arches are cut through. */
    top: number;
    thickness?: number;
    pierWidth?: number;
    material?: MaterialKey;
    segments?: number;
};

type ArcadeFrame = {
    axis: Axis;
    across: number;
    half: number;
    material: MaterialKey;
    point: (along: number, height: number, across: number) => Vec3;
};

/** The spandrel faces and curved soffit of one round arch spanning `[start, start + 2 * radius]`. */
const addArch = (context: ChunkContext, frame: ArcadeFrame, start: number, radius: number, options: ArcadeOptions) => {
    const { axis, across, half, material, point } = frame;
    const segments = options.segments ?? 14;
    const arc = (angle: number): Vec2 => [
        start + radius - Math.cos(angle) * radius,
        options.springHeight + Math.sin(angle) * radius,
    ];
    for (let segment = 0; segment < segments; segment++) {
        const [a0, b0] = arc((segment / segments) * Math.PI);
        const [a1, b1] = arc(((segment + 1) / segments) * Math.PI);
        for (const sign of [-1, 1]) {
            const face = across + sign * half;
            const quad: Quad = [
                point(a0, b0, face),
                point(a1, b1, face),
                point(a1, options.top, face),
                point(a0, options.top, face),
            ];
            context.mesh.quad(material, quad, frameNormal(axis, 0, 0, sign));
        }
        const middle = ((segment + 0.5) / segments) * Math.PI;
        const soffit: Quad = [
            point(a0, b0, across - half),
            point(a1, b1, across - half),
            point(a1, b1, across + half),
            point(a0, b0, across + half),
        ];
        context.mesh.quad(material, soffit, frameNormal(axis, Math.cos(middle), -Math.sin(middle), 0));
    }
};

/** How far to move `at` in from the chunk edge `border` on `side` so as to stop at the face of the edge wall there. */
const edgeWallInset = (context: ChunkContext, side: Side, at: number, border: number): number =>
    Math.abs(at - border) < 1e-6 && context.info.edges[side].shape.kind !== 'open'
        ? Math.sign(context.size / 2 - border) * worldConfig.wallHalfThickness
        : 0;

/**
 * A wall pierced by a row of round arches, from `from` to `to` (axis-aligned). Faces follow the arc
 * exactly, with a curved soffit under each arch; only the piers collide.
 */
export const addArcade = (context: ChunkContext, from: Vec2, to: Vec2, options: ArcadeOptions): void => {
    const axis: Axis = Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]) ? 'x' : 'z';
    const [alongIndex, acrossIndex] = axis === 'x' ? [0, 1] : [1, 0];
    const start = Math.min(from[alongIndex], to[alongIndex]);
    const end = Math.max(from[alongIndex], to[alongIndex]);
    const frame: ArcadeFrame = {
        axis,
        across: from[acrossIndex],
        half: (options.thickness ?? 0.5) / 2,
        material: options.material ?? context.info.zone.materials.wallUpper,
        point: framePoint(axis),
    };
    const pier = options.pierWidth ?? 0.6;
    const bay = (end - start) / options.bays;
    // A pier against an edge wall where a door opens in it starts above the door and its casing.
    const footOf = (a: number, b: number): number => {
        const side: Side | null =
            a <= 1e-6 ? (axis === 'x' ? 'w' : 'n') : b >= context.size - 1e-6 ? (axis === 'x' ? 'e' : 's') : null;
        if (!side) return 0;
        const { shape } = context.info.edges[side];
        const span = shape.kind === 'door' ? openSpanOf(shape) : null;
        const { across, half } = frame;
        if (!span || span[0] - 0.25 > across + half || span[1] + 0.25 < across - half) return 0;
        return edgeOpeningTop(context, side) + 0.17;
    };
    const pierBox = (start: number, end: number) => {
        const { across, half } = frame;
        const foot = footOf(start, end);
        // A pier against an edge wall stands at its face rather than in it.
        const [startSide, endSide]: [Side, Side] = axis === 'x' ? ['w', 'e'] : ['n', 's'];
        const a = start + edgeWallInset(context, startSide, start, 0);
        const b = end + edgeWallInset(context, endSide, end, context.size);
        context.mesh.box(
            frame.material,
            frame.point(a, foot, across - half),
            frame.point(b, options.top, across + half),
            foot > 0 ? [] : ['bottom'],
        );
        context.addBoxCollider(
            axis === 'x'
                ? { x0: a, z0: across - half, x1: b, z1: across + half }
                : { x0: across - half, z0: a, x1: across + half, z1: b },
            foot > 0 ? { bottom: foot } : {},
        );
    };
    for (let index = 0; index < options.bays; index++) {
        const bayStart = start + index * bay;
        pierBox(bayStart, bayStart + pier / 2);
        pierBox(bayStart + bay - pier / 2, bayStart + bay);
        addArch(context, frame, bayStart + pier / 2, (bay - pier) / 2, options);
    }
};

export type VaultOptions = {
    springHeight: number;
    material?: MaterialKey;
    segments?: number;
    capEnds?: boolean;
    /** How far the crown rises over the springing: half the span, a half circle, unless given. */
    rise?: number;
    /** Half the width of a slot left open along the crown, for a skylight to be set over. */
    slot?: number;
};

/** The angles, from one springing to the other, of the arcs a vault is drawn in: one, or two either side of a slot. */
const vaultArcs = (segments: number, radius: number, slot = 0): { from: number; to: number; steps: number }[] => {
    if (slot <= 0) return [{ from: 0, to: Math.PI, steps: segments }];

    const gap = Math.asin(Math.min(0.95, slot / radius));
    const steps = Math.max(2, Math.round(segments / 2));
    return [
        { from: 0, to: Math.PI / 2 - gap, steps },
        { from: Math.PI / 2 + gap, to: Math.PI, steps },
    ];
};

/** The way the underside of a vault faces at `angle` round it, as `[up, across]`: `radius` half its span, `rise` its height. */
const vaultNormal = (angle: number, radius: number, rise: number): Vec2 => {
    const [up, across] = [-Math.sin(angle) / rise, Math.cos(angle) / radius];
    const length = Math.hypot(up, across);
    return [up / length, across / length];
};

/**
 * A barrel vault over `rect`, its length along `axis` and its half-circle across the other side, seen from
 * below. With `capEnds`, the lunettes at both ends close the gap up to the ceiling.
 */
export const addBarrelVault = (context: ChunkContext, rect: Rect, axis: Axis, options: VaultOptions): void => {
    const point = framePoint(axis);
    const [alongStart, alongEnd] = axis === 'x' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
    const [acrossStart, acrossEnd] = axis === 'x' ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
    const radius = (acrossEnd - acrossStart) / 2;
    const center = acrossStart + radius;
    const material = options.material ?? context.info.zone.materials.ceiling;
    const segments = options.segments ?? 18;
    const { springHeight, rise = radius } = options;
    const arc = (angle: number): Vec2 => [center - Math.cos(angle) * radius, springHeight + Math.sin(angle) * rise];
    // The texture runs round the curve by arc length, so it lies evenly from the springing to the crown.
    const [repeatAlong, repeatRound] = repeatMetersOf(material);
    for (const { from, to, steps } of vaultArcs(segments, radius, options.slot)) {
        for (let segment = 0; segment < steps; segment++) {
            const angles = [segment, segment + 1].map((step) => from + (step / steps) * (to - from));
            const [[c0, h0], [c1, h1]] = angles.map(arc);
            const [v0, v1] = angles.map((angle) => (angle * radius) / repeatRound);
            const [u0, u1] = [alongStart / repeatAlong, alongEnd / repeatAlong];
            const middle = (angles[0] + angles[1]) / 2;
            const quad: Quad = [
                point(alongStart, h0, c0),
                point(alongStart, h1, c1),
                point(alongEnd, h1, c1),
                point(alongEnd, h0, c0),
            ];
            context.mesh.quad(material, quad, frameNormal(axis, 0, ...vaultNormal(middle, radius, rise)), [
                [u0, v0],
                [u0, v1],
                [u1, v1],
                [u1, v0],
            ]);
            if (!options.capEnds) continue;

            const top = context.ceilingHeight;
            for (const [along, sign] of [
                [alongStart, -1],
                [alongEnd, 1],
            ] as const) {
                const cap: Quad = [
                    point(along, h0, c0),
                    point(along, h1, c1),
                    point(along, top, c1),
                    point(along, top, c0),
                ];
                context.mesh.quad(material, cap, frameNormal(axis, sign, 0, 0));
            }
        }
    }
    context.ceilingHoles.push(rect);
};

export type RibOptions = {
    /** The vault's springing height and the half of its span: the arc the rib follows. */
    springHeight: number;
    radius: number;
    /** How far the vault's crown rises over its springing: `radius` unless given. */
    rise?: number;
    /** Where the rib's middle crosses the vault, along `axis`, and how wide it is. */
    along: number;
    width: number;
    /** How far it stands out under the vault. */
    drop: number;
    material: MaterialKey;
    /** The across coordinate of the vault's middle. */
    centre: number;
    /** Half the slot left open at the crown, which the rib stops short of. */
    slot?: number;
    segments?: number;
};

/** A band standing out under a barrel vault, running across it from springing to springing, as the rib that divides a long hall into bays. */
export const addVaultRib = (context: ChunkContext, axis: Axis, options: RibOptions): void => {
    const point = framePoint(axis);
    const { radius, drop, springHeight, centre, material } = options;
    const [a0, a1] = [options.along - options.width / 2, options.along + options.width / 2];
    const inner = radius - drop;
    const rise = options.rise ?? radius;
    const circle = (angle: number, round: number): Vec2 => [
        centre - Math.cos(angle) * round,
        springHeight + Math.sin(angle) * (rise - (radius - round)),
    ];
    for (const { from, to, steps } of vaultArcs(options.segments ?? 18, radius, options.slot)) {
        for (let segment = 0; segment < steps; segment++) {
            const angles = [segment, segment + 1].map((step) => from + (step / steps) * (to - from));
            const [[c0, h0], [c1, h1]] = angles.map((angle) => circle(angle, inner));
            const [[o0, g0], [o1, g1]] = angles.map((angle) => circle(angle, radius));
            const middle = (angles[0] + angles[1]) / 2;
            context.mesh.quad(
                material,
                [point(a0, h0, c0), point(a0, h1, c1), point(a1, h1, c1), point(a1, h0, c0)],
                frameNormal(axis, 0, ...vaultNormal(middle, radius, rise)),
            );
            for (const [along, sign] of [
                [a0, -1],
                [a1, 1],
            ] as const)
                context.mesh.quad(
                    material,
                    [point(along, h0, c0), point(along, h1, c1), point(along, g1, o1), point(along, g0, o0)],
                    frameNormal(axis, sign, 0, 0),
                );
        }
    }
};

/** The arc a barrel vault follows: its springing height, half-span and the across coordinate of its middle. */
export type VaultSurface = { springHeight: number; radius: number; centre: number };

const surfacePoint = (axis: Axis, surface: VaultSurface, along: number, angle: number, round: number): Vec3 =>
    framePoint(axis)(along, surface.springHeight + Math.sin(angle) * round, surface.centre - Math.cos(angle) * round);

/** A strip running along the vault at `angle`, `width` wide, standing `drop` out under it. */
const addLongitudinalBand = (
    context: ChunkContext,
    axis: Axis,
    surface: VaultSurface,
    band: { angle: number; along: Vec2; width: number; drop: number; material: MaterialKey },
): void => {
    const { angle, along, width, drop, material } = band;
    const half = width / 2 / surface.radius;
    const inner = surface.radius - drop;
    const corners = (round: number, at: number): [Vec3, Vec3] => [
        surfacePoint(axis, surface, along[0], at, round),
        surfacePoint(axis, surface, along[1], at, round),
    ];
    const [a0, a1] = corners(inner, angle - half);
    const [b0, b1] = corners(inner, angle + half);
    context.mesh.quad(material, [a0, b0, b1, a1], frameNormal(axis, 0, -Math.sin(angle), Math.cos(angle)));
    for (const [at, sign] of [
        [angle - half, -1],
        [angle + half, 1],
    ] as const) {
        const [i0, i1] = corners(inner, at);
        const [o0, o1] = corners(surface.radius, at);
        context.mesh.quad(
            material,
            [i0, i1, o1, o0],
            frameNormal(axis, 0, -Math.cos(angle) * sign, -Math.sin(angle) * sign),
        );
    }
};

/**
 * Coffers over a barrel vault: bands standing out under it along its length and across it, between the
 * ribs, leaving the panels between them recessed. Bands keep out of the `skylights` (spans along the vault).
 */
export const addVaultCoffers = (
    context: ChunkContext,
    axis: Axis,
    surface: VaultSurface,
    options: { along: Vec2; material: MaterialKey; skylights: readonly Vec2[]; spacing?: number; lines?: number },
): void => {
    const lines = options.lines ?? 8;
    const [start, end] = options.along;
    for (let line = 1; line < lines; line++) {
        const angle = (line / lines) * Math.PI;
        if (Math.abs(angle - Math.PI / 2) < 0.01 && options.skylights.length) continue;

        addLongitudinalBand(context, axis, surface, {
            angle,
            along: [start, end],
            width: 0.16,
            drop: 0.07,
            material: options.material,
        });
    }
    const spacing = options.spacing ?? 1;
    for (let along = start + spacing / 2; along < end; along += spacing) {
        if (options.skylights.some(([from, to]) => along > from - 0.2 && along < to + 0.2)) continue;

        addVaultRib(context, axis, {
            springHeight: surface.springHeight,
            radius: surface.radius,
            centre: surface.centre,
            along,
            width: 0.16,
            drop: 0.07,
            material: options.material,
            segments: 12,
        });
    }
};

/**
 * Lunettes: half-oval panes of daylight set in the vault over each of `centres` along it, `halfWidth` wide at
 * the foot and narrowing to a point higher up, one on each side of the crown.
 */
export const addVaultLunettes = (
    context: ChunkContext,
    axis: Axis,
    surface: VaultSurface,
    options: { centres: readonly number[]; halfWidth: number; material: MaterialKey; angles?: Vec2 },
): void => {
    const [low, high] = options.angles ?? [0.3, 0.95];
    const [columns, rows] = [6, 4];
    for (const centre of options.centres)
        for (const mirrored of [false, true]) {
            const at = (u: number, v: number): Vec3 => {
                const angle = low + (high - low) * v;
                return surfacePoint(
                    axis,
                    surface,
                    centre + u * options.halfWidth * Math.sqrt(1 - v * v),
                    mirrored ? Math.PI - angle : angle,
                    surface.radius - 0.03,
                );
            };
            for (let column = 0; column < columns; column++)
                for (let row = 0; row < rows; row++) {
                    const [u0, u1] = [-1 + (2 * column) / columns, -1 + (2 * (column + 1)) / columns];
                    const [v0, v1] = [row / rows, (row + 1) / rows];
                    const angle = mirrored ? Math.PI - (low + high) / 2 : (low + high) / 2;
                    context.mesh.quad(
                        options.material,
                        mirrored
                            ? [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
                            : [at(u1, v0), at(u0, v0), at(u0, v1), at(u1, v1)],
                        frameNormal(axis, 0, -Math.sin(angle), Math.cos(angle)),
                    );
                }
        }
};

export type GridOptions = { spacing: number; width: number; depth: number; material?: MaterialKey };

/** Deep beams under the ceiling across `rect`, running along `axis` (or both ways, as coffers). */
export const addCeilingBeams = (
    context: ChunkContext,
    rect: Rect,
    axes: readonly Axis[],
    options: GridOptions,
): void => {
    const top = context.ceilingHeight;
    const bottom = top - options.depth;
    const material = options.material ?? context.info.zone.materials.ceiling;
    const half = options.width / 2;
    // A beam reaching an edge wall stops at its face, not running on into the reveals of its openings.
    const { size } = context;
    const x0 = rect.x0 + edgeWallInset(context, 'w', rect.x0, 0);
    const x1 = rect.x1 + edgeWallInset(context, 'e', rect.x1, size);
    const z0 = rect.z0 + edgeWallInset(context, 'n', rect.z0, 0);
    const z1 = rect.z1 + edgeWallInset(context, 's', rect.z1, size);
    for (const axis of axes) {
        const [acrossStart, acrossEnd] = axis === 'x' ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
        for (let across = acrossStart + options.spacing / 2; across < acrossEnd; across += options.spacing) {
            const [a, b]: [Vec3, Vec3] =
                axis === 'x'
                    ? [
                          [x0, bottom, across - half],
                          [x1, top, across + half],
                      ]
                    : [
                          [across - half, bottom, z0],
                          [across + half, top, z1],
                      ];
            context.mesh.box(material, a, b, ['top']);
        }
    }
};

/** A lowered ceiling over `rect` at `height`, with its sides closed up to the room's ceiling. */
export const addDropCeiling = (context: ChunkContext, rect: Rect, height: number, material?: MaterialKey): void => {
    const key = material ?? context.info.zone.materials.ceiling;
    // Like a beam, it stops at an edge wall's face rather than reaching on into the reveal of a tall opening.
    const { size } = context;
    context.mesh.box(
        key,
        [rect.x0 + edgeWallInset(context, 'w', rect.x0, 0), height, rect.z0 + edgeWallInset(context, 'n', rect.z0, 0)],
        [
            rect.x1 + edgeWallInset(context, 'e', rect.x1, size),
            context.ceilingHeight,
            rect.z1 + edgeWallInset(context, 's', rect.z1, size),
        ],
        ['top'],
    );
};

export type CrossVaultOptions = {
    /** Height of the capitals the vaults spring from. */
    spring: number;
    material: MaterialKey;
    /** The stone of the ribs: the transverse arches both ways and the groins across each bay. */
    rib: MaterialKey;
    /** Bays across the chunk. The piers stand between them, so the chunk's edges run through the middle of bays. */
    bays?: number;
};

/** The rib's thickness in metres. */
const ribRadius = 0.09;

/** The height under a groin vault at `[x, z]`: the higher of the two barrel vaults that cross there. */
const crossVaultHeight = (size: number, bays: number, spring: number) => {
    const pitch = size / bays;
    const radius = pitch / 2;
    const rise = (along: number): number => {
        const offset = ((((along + radius) % pitch) + pitch) % pitch) - radius;
        return Math.sqrt(Math.max(0, radius * radius - offset * offset));
    };
    return (x: number, z: number): number => spring + Math.max(rise(x), rise(z));
};

/** Ribs along every line of piers, both ways, and along the two groins of every bay, as far as they lie in the chunk. */
const addCrossVaultRibs = (
    context: ChunkContext,
    height: (x: number, z: number) => number,
    options: Required<CrossVaultOptions>,
): void => {
    const { size, mesh } = context;
    const pitch = size / options.bays;
    const radius = pitch / 2;
    const rib = (from: Vec2, to: Vec2, segments: number) => {
        for (let segment = 0; segment < segments; segment++) {
            const [p, q] = [segment / segments, (segment + 1) / segments].map((t): Vec3 => {
                const [x, z] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
                return [x, height(x, z) - ribRadius * 0.6, z];
            });
            mesh.tube(options.rib, p, q, ribRadius, 5);
        }
    };
    for (let index = 0; index < options.bays; index++) {
        const line = radius + index * pitch;
        rib([line, 0], [line, size], options.bays * 16);
        rib([0, line], [size, line], options.bays * 16);
    }
    for (let i = 0; i <= options.bays; i++)
        for (let j = 0; j <= options.bays; j++)
            for (const slant of [1, -1]) {
                const centre: Vec2 = [i * pitch, j * pitch];
                const from: Vec2 = [centre[0] - radius, centre[1] - slant * radius];
                const to: Vec2 = [centre[0] + radius, centre[1] + slant * radius];
                const [t0, t1] = clipToChunk(from, to, size);
                if (t1 - t0 < 0.05) continue;

                const at = (t: number): Vec2 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
                rib(at(t0), at(t1), 12);
            }
};

/**
 * A crypt's ceiling: groin vaults over a square grid of bays, each the crossing of two round barrel vaults,
 * with a rib along every line of piers and along every groin. The chunk's edges pass through the crowns of
 * bays, so the vaults run on unbroken into a neighbour built alike. Returns where the piers stand, which the
 * caller builds, and the height of the crowns.
 */
export const addCrossVaults = (context: ChunkContext, given: CrossVaultOptions): { piers: Vec2[]; crown: number } => {
    const { size } = context;
    const options = { bays: 3, ...given };
    const pitch = size / options.bays;
    const height = crossVaultHeight(size, options.bays, options.spring);
    const cells = options.bays * 8;
    const step = size / cells;
    const slope = (x: number, z: number): Vec3 => {
        const e = step / 2;
        const dx = (height(x + e, z) - height(x - e, z)) / (2 * e);
        const dz = (height(x, z + e) - height(x, z - e)) / (2 * e);
        const length = Math.hypot(dx, 1, dz);
        return [dx / length, -1 / length, dz / length];
    };
    for (let i = 0; i < cells; i++)
        for (let j = 0; j < cells; j++) {
            const spots: Vec2[] = [
                [i * step, j * step],
                [(i + 1) * step, j * step],
                [(i + 1) * step, (j + 1) * step],
                [i * step, (j + 1) * step],
            ];
            const [a, b, c, d] = spots.map(([x, z]): Vec3 => [x, height(x, z), z]);
            const [na, nb, nc, nd] = spots.map(([x, z]) => slope(x, z));
            context.mesh.smoothQuad(options.material, [a, b, c, d], [na, nb, nc, nd]);
        }
    addCrossVaultRibs(context, height, options);
    const lines = Array.from({ length: options.bays }, (_, index) => pitch / 2 + index * pitch);
    return { piers: lines.flatMap((x) => lines.map((z): Vec2 => [x, z])), crown: options.spring + pitch / 2 };
};

/** The part of the line from `from` to `to`, as fractions of it, that lies inside the chunk. */
const clipToChunk = (from: Vec2, to: Vec2, size: number): Vec2 => {
    let [low, high] = [0, 1];
    for (const axis of [0, 1] as const) {
        const delta = to[axis] - from[axis];
        if (Math.abs(delta) < 1e-9) continue;

        const [a, b] = [(0 - from[axis]) / delta, (size - from[axis]) / delta];
        low = Math.max(low, Math.min(a, b));
        high = Math.min(high, Math.max(a, b));
    }
    return [low, high];
};
