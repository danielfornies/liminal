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
    const { springHeight } = options;
    const arc = (angle: number): Vec2 => [center - Math.cos(angle) * radius, springHeight + Math.sin(angle) * radius];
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
            context.mesh.quad(material, quad, frameNormal(axis, 0, -Math.sin(middle), Math.cos(middle)), [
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
    const circle = (angle: number, round: number): Vec2 => [
        centre - Math.cos(angle) * round,
        springHeight + Math.sin(angle) * round,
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
                frameNormal(axis, 0, -Math.sin(middle), Math.cos(middle)),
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
