import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround, rectOf, rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { edgeOpeningTop } from '../walls';
import { wallFrame } from './levels';
import { addEdgeGuard, addSlab, type GuardOptions, orientedRect } from './organic';
import { addSpiralStair, addSwitchback, type StairFinish } from './stairs';

export type GalleryOptions = {
    /** The walls the gallery runs along. */
    sides: Side[];
    /** Height of its floor. */
    height: number;
    /** How far it reaches out from the walls. */
    depth: number;
    thickness?: number;
    floor: MaterialKey;
    /** The slab's edge, seen from the hall. */
    fascia: MaterialKey;
    underside: MaterialKey;
    guard: GuardOptions;
    stair: {
        width: number;
        material: MaterialKey;
        guard: GuardOptions;
        sideMaterial?: MaterialKey;
        finish?: StairFinish;
        /** Set for a spiral stair winding round a post of this material, in place of a switchback. */
        winds?: MaterialKey;
    };
    /** Square piers carrying the gallery's edge. */
    piers?: { material: MaterialKey; half: number; spacing: number };
};

export type Gallery = {
    /** The open middle of the hall, from floor to ceiling. */
    well: Rect;
    /** The gallery's floor, as rects along each of its walls. */
    strips: { side: Side; rect: Rect }[];
    /** Where the stair stands in the hall. */
    stair: Rect;
};

/** The edge of the well on `side`: a line from `from` to `to`, and the heading pointing into the hall. */
const wellEdge = (well: Rect, side: Side): { from: Vec2; to: Vec2; heading: number } => {
    switch (side) {
        case 'n':
            return { from: [well.x0, well.z0], to: [well.x1, well.z0], heading: Math.PI / 2 };
        case 's':
            return { from: [well.x0, well.z1], to: [well.x1, well.z1], heading: -Math.PI / 2 };
        case 'w':
            return { from: [well.x0, well.z0], to: [well.x0, well.z1], heading: 0 };
        case 'e':
            return { from: [well.x1, well.z0], to: [well.x1, well.z1], heading: Math.PI };
    }
};

/** The gallery's strips: one along each of its walls, the corners belonging to the north and south ones. */
const stripsOf = (context: ChunkContext, options: GalleryOptions, well: Rect): { side: Side; rect: Rect }[] => {
    const edge = worldConfig.wallHalfThickness;
    const { size } = context;
    const has = (side: Side) => options.sides.includes(side);
    const end = (side: Side) => (context.info.edges[side].shape.kind === 'open' ? 0.6 : edge);
    const rects: Record<Side, Rect> = {
        n: { x0: end('w'), x1: size - end('e'), z0: edge, z1: well.z0 },
        s: { x0: end('w'), x1: size - end('e'), z0: well.z1, z1: size - edge },
        w: { x0: edge, x1: well.x0, z0: has('n') ? well.z0 : end('n'), z1: has('s') ? well.z1 : size - end('s') },
        e: {
            x0: well.x1,
            x1: size - edge,
            z0: has('n') ? well.z0 : end('n'),
            z1: has('s') ? well.z1 : size - end('s'),
        },
    };
    return options.sides.map((side) => ({ side, rect: rects[side] }));
};

const outlineOf = ({ x0, z0, x1, z1 }: Rect): Vec2[] => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
];

/** The slab of one strip: floor, fascia and soffit, walkable on top, solid at its own height. */
const addStrip = (context: ChunkContext, rect: Rect, options: GalleryOptions): void => {
    const thickness = options.thickness ?? 0.4;
    const { height } = options;
    context.mesh.prism(options.fascia, outlineOf(rect), [height - thickness, height], { hidden: ['top', 'bottom'] });
    context.mesh.level(options.floor, rect, height);
    context.mesh.level(options.underside, rect, height - thickness, 'down');
    context.addFloorRegion(rect, height);
    context.addBoxCollider(rect, { bottom: height - thickness, top: height - 0.02 });
};

/** How far a gallery's spiral turns on its way up: enough that whoever climbs clears the turn above them. */
const spiralSweep = Math.PI * 2.7;

/**
 * A spiral up to the gallery on `side`, standing in the hall clear of its edge, with a bridge from its last step onto the
 * gallery. Returns where the bridge arrives along the edge and the floor it all takes.
 */
const placeSpiral = (
    context: ChunkContext,
    options: GalleryOptions,
    well: Rect,
    side: Side,
    post: MaterialKey,
): { arrival: Vec2; footprint: Rect } | undefined => {
    const { width, material, guard, finish, sideMaterial = options.fascia } = options.stair;
    const inner = 0.12;
    const outer = inner + width;
    const { from, to, heading } = wellEdge(well, side);
    const along = side === 'n' || side === 's' ? 0 : 1;
    const [inX, inZ] = [Math.round(Math.cos(heading)), Math.round(Math.sin(heading))];
    const bridge = outer + 0.3;
    for (let attempt = 0; attempt < 16; attempt++) {
        const hand = context.random.pick([-1, 1]);
        const at = context.random.range(from[along] + outer + 0.8, to[along] - outer - 0.8);
        const foot: Vec2 = along === 0 ? [at, from[1]] : [from[0], at];
        const center: Vec2 = [foot[0] + inX * bridge, foot[1] + inZ * bridge];
        const footprint = rectAround(center, outer + 0.85);
        if (!context.placement.isFree(footprint)) continue;

        // The way its last step points out from the post, so that climbing on leads straight onto the gallery.
        const last: Vec2 = [-inZ * hand, inX * hand];
        const end = Math.atan2(last[1], last[0]);
        addSpiralStair(context, {
            center,
            inner,
            outer,
            startAngle: end - spiralSweep * hand,
            sweep: spiralSweep * hand,
            from: 0,
            to: options.height,
            material,
            post,
            guard,
            finish,
        });
        const middle = inner + width / 2;
        const landing: Vec2 = [center[0] + last[0] * middle, center[1] + last[1] * middle];
        addSlab(context, orientedRect(landing, heading + Math.PI, bridge, width), options.height, {
            thickness: Math.min(0.12, options.thickness ?? 0.12),
            material: options.floor,
            sideMaterial,
            underside: options.underside,
            guard,
            openEdges: [1, 3],
        });
        context.placement.reserve(footprint);
        return { arrival: [landing[0] - inX * bridge, landing[1] - inZ * bridge], footprint };
    }
    return undefined;
};

/**
 * A switchback up to the gallery on `side`, its first flight leaving the floor beneath the gallery's edge
 * and its second arriving back at the edge. Returns where it arrives along the edge and its footprint.
 */
const placeStair = (
    context: ChunkContext,
    options: GalleryOptions,
    well: Rect,
    side: Side,
): { arrival: Vec2; footprint: Rect } | undefined => {
    if (options.stair.winds) return placeSpiral(context, options, well, side, options.stair.winds);

    const { width } = options.stair;
    const gap = 0.3;
    const { from, to, heading } = wellEdge(well, side);
    const along = side === 'n' || side === 's' ? 0 : 1;
    const steps = Math.ceil(options.height / 2 / 0.18);
    const reach = steps * 0.3 + width + 0.5;
    const [inX, inZ] = [Math.round(Math.cos(heading)), Math.round(Math.sin(heading))];
    for (let attempt = 0; attempt < 12; attempt++) {
        const at = context.random.range(from[along] + width + 0.8, to[along] - width * 2 - gap - 0.8);
        const start: Vec2 = along === 0 ? [at, from[1]] : [from[0], at];
        const far: Vec2 = [start[0] + inX * reach, start[1] + inZ * reach];
        const sideways: Vec2 = along === 0 ? [width * 2 + gap, 0] : [0, width * 2 + gap];
        const footprint = rectOf(
            start[0] - (along === 0 ? width / 2 : 0),
            start[1] - (along === 1 ? width / 2 : 0),
            far[0] + sideways[0],
            far[1] + sideways[1],
        );
        if (!context.placement.isFree(footprint)) continue;

        const hand = side === 'n' || side === 'e' ? -1 : 1;
        const { end } = addSwitchback(context, {
            start,
            heading,
            width,
            heights: [0, options.height / 2, options.height],
            gap,
            hand,
            material: options.stair.material,
            sideMaterial: options.stair.sideMaterial ?? options.fascia,
            guard: options.stair.guard,
            finish: options.stair.finish,
        });
        context.placement.reserve(footprint);
        return { arrival: end, footprint };
    }
    return undefined;
};

/** Square piers under the well's edge on `side`, wherever they keep clear of the stair and the doorways. */
const addPiers = (context: ChunkContext, options: GalleryOptions, well: Rect, side: Side, avoid?: Rect) => {
    const piers = options.piers;
    if (!piers) return;

    const thickness = options.thickness ?? 0.4;
    const { from, to, heading } = wellEdge(well, side);
    const along = from[0] === to[0] ? 1 : 0;
    const length = to[along] - from[along];
    const count = Math.max(1, Math.round(length / piers.spacing));
    const inset: Vec2 = [-Math.cos(heading) * (piers.half + 0.05), -Math.sin(heading) * (piers.half + 0.05)];
    for (let k = 0; k <= count; k++) {
        const t = from[along] + (length * k) / count;
        const point: Vec2 = along === 0 ? [t + inset[0], from[1] + inset[1]] : [from[0] + inset[0], t + inset[1]];
        const footprint = rectAround(point, piers.half);
        if (avoid && footprint.x1 > avoid.x0 - 0.4 && footprint.x0 < avoid.x1 + 0.4) {
            if (footprint.z1 > avoid.z0 - 0.4 && footprint.z0 < avoid.z1 + 0.4) continue;
        }
        if (!context.placement.isFree(footprint, { borderMargin: 0 })) continue;

        const top = options.height - thickness;
        context.mesh.roundedPillar(piers.material, footprint, [0, top], context.edgeRadius, ['top', 'bottom']);
        context.addBoxCollider(footprint, { top: top - 0.02 });
        context.placement.reserve(rectAround(point, piers.half + 0.3));
    }
};

/** The guard along one strip's edge of the well, broken where the stair arrives on it. */
const guardWellEdge = (
    context: ChunkContext,
    options: GalleryOptions,
    well: Rect,
    strip: { side: Side; rect: Rect },
    arrival?: Vec2,
) => {
    const has = (side: Side) => options.sides.includes(side);
    const gapHalf = options.stair.width / 2 + 0.05;
    const { rect } = strip;
    const { from, to } = wellEdge(well, strip.side);
    const along = from[0] === to[0] ? 1 : 0;
    const [lineFrom, lineTo]: Vec2 =
        along === 0
            ? [has('w') ? well.x0 : rect.x0, has('e') ? well.x1 : rect.x1]
            : [has('n') ? well.z0 : rect.z0, has('s') ? well.z1 : rect.z1];
    const point = (t: number): Vec2 => (along === 0 ? [t, from[1]] : [from[0], t]);
    const onThisEdge = arrival && Math.abs(arrival[1 - along] - from[1 - along]) < 0.05;
    const cuts: Vec2[] = onThisEdge
        ? [
              [lineFrom, arrival[along] - gapHalf],
              [arrival[along] + gapHalf, lineTo],
          ]
        : [[lineFrom, lineTo]];
    for (const [a, b] of cuts)
        if (b - a > 0.1) addEdgeGuard(context, point(a), point(b), options.height, options.guard);
};

/** Guards across a strip's ends where it stops in mid-air, over an open edge of the chunk. */
const guardStripEnds = (context: ChunkContext, options: GalleryOptions, strip: { side: Side; rect: Rect }) => {
    const ends: Side[] = strip.side === 'n' || strip.side === 's' ? ['w', 'e'] : ['n', 's'];
    for (const end of ends) {
        if (options.sides.includes(end) || context.info.edges[end].shape.kind !== 'open') continue;
        const outline = outlineOf(strip.rect);
        const index = { n: 0, e: 1, s: 2, w: 3 }[end];
        addEdgeGuard(context, outline[index], outline[(index + 1) % 4], options.height, options.guard);
    }
};

/** Guards along the well's edges and wherever a strip stops short in mid-air, leaving the stair's arrival open. */
const guardGallery = (
    context: ChunkContext,
    options: GalleryOptions,
    well: Rect,
    strips: { side: Side; rect: Rect }[],
    arrival?: Vec2,
) => {
    for (const strip of strips) {
        guardWellEdge(context, options, well, strip, arrival);
        guardStripEnds(context, options, strip);
    }
};

/**
 * A gallery round a hall at `height`: a slab along each of `sides`, guarded at its edge, carried on
 * piers, with a switchback or a spiral climbing to it from the hall. Returns nothing if no stair fits, and builds
 * nothing then.
 */
export const addGallery = (context: ChunkContext, options: GalleryOptions): Gallery | undefined => {
    const edge = worldConfig.wallHalfThickness;
    const { size } = context;
    const reach = (side: Side) => (options.sides.includes(side) ? edge + options.depth : edge);
    const well: Rect = { x0: reach('w'), z0: reach('n'), x1: size - reach('e'), z1: size - reach('s') };
    const ranked = [...options.sides].sort((a, b) => {
        const length = (side: Side) => (side === 'n' || side === 's' ? well.x1 - well.x0 : well.z1 - well.z0);
        return length(b) - length(a);
    });
    let stair: { arrival: Vec2; footprint: Rect } | undefined;
    for (const side of ranked) {
        stair = placeStair(context, options, well, side);
        if (stair) break;
    }
    if (!stair) return undefined;

    const strips = stripsOf(context, options, well);
    for (const { rect } of strips) addStrip(context, rect, options);
    guardGallery(context, options, well, strips, stair.arrival);
    for (const side of options.sides) addPiers(context, options, well, side, stair.footprint);
    return { well, strips, stair: stair.footprint };
};

/**
 * The walls a gallery `depth` deep at `height` can run along: solid ones whose openings stay under its slab,
 * and those whose raised opening stands at its height, where the gallery is the way to it. Never one a
 * stair already climbs, which the gallery would run through.
 */
export const gallerySides = (context: ChunkContext, height: number, thickness: number, depth: number): Side[] =>
    sides.filter((side) => {
        const { shape, level } = context.info.edges[side];
        if (shape.kind === 'open') return false;
        const strip = wallFrame(side).rect([0, context.size], [0, depth + 0.4]);
        if (context.stairwells.some((stairwell) => rectsOverlap(stairwell, strip))) return false;
        return (
            edgeOpeningTop(context, side) < height - thickness - 0.25 ||
            (shape.kind !== 'wall' && Math.abs(level - height) < 0.05)
        );
    });
