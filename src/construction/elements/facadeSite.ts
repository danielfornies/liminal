import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { distanceBetween, headingTo, polar } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { rectOf, rectsOverlap, subtractRects } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type CornerPlan, straightSpan } from '../perimeter';
import { edgeDoorway, edgeOpeningLevel, edgeOpeningTop, edgeWallHeight } from '../walls';
import { casingExtent } from './casings';

const { chunkSize: size, wallHalfThickness } = worldConfig;

/**
 * Each side's frame: its quarter turns, so that the frame's +z points into the room, and whether its x runs
 * against the edge's own coordinate.
 */
const sideFrames: Record<Side, { turns: QuarterTurns; mirrored: boolean }> = {
    n: { turns: 0, mirrored: false },
    e: { turns: 3, mirrored: false },
    s: { turns: 2, mirrored: true },
    w: { turns: 1, mirrored: true },
};

/**
 * Draws `drawing` in the frame of a vertical face parallel to the edge wall at `side`, `depth` metres into
 * the room: x runs along the face, y up and z out of it.
 */
export const drawInWallFrame = (mesh: MeshBatcher, side: Side, depth: number, drawing: () => void): void => {
    const [x, , z] = wallFacePoint(side, sideFrames[side].mirrored ? size : 0, 0, depth);
    mesh.withFrame({ position: [x, z], turns: sideFrames[side].turns }, drawing);
};

/** Where `along` the edge at `side` lies on the x of a face drawn with {@link drawInWallFrame}. */
export const alongToFaceX = (side: Side, along: number): number => (sideFrames[side].mirrored ? size - along : along);

/** What a façade keeps clear round an opening, along the wall and above its head. */
const openingMargin = { side: 0.35, head: 0.4 } as const;

/** A piece of the façade's plane: `span` along it, `heights` up it. */
export type FacadePatch = { span: Vec2; heights: Vec2 };

/**
 * One building along the façade, `span` metres along it. `street` is the highest ground in front of it,
 * where its door sills sit, and `base` the lowest, which its plinth reaches down past. A bay over the
 * wall's opening carries `passage`: the way through, which it builds round and over.
 */
export type Bay = { span: Vec2; street: number; base: number; passage?: FacadePatch };

/**
 * The inner face of one outdoor edge wall, as a façade is drawn on it: x runs along the wall, y up from the
 * floor plane and z out of the wall's face into the room. Everything is drawn in that frame.
 */
export class FacadeSite {
    readonly random: SeededRandom;
    readonly mesh: MeshBatcher;
    /** Where the wall runs straight, along x: the façade's extent. */
    readonly span: Vec2;
    /** The top of the wall, above the floor plane. */
    readonly top: number;
    /**
     * How far behind the wall's face whatever rises above its top may reach: a dome or a tower stands back
     * into the wall only over a roof lower than the wall, never over open ground beyond.
     */
    readonly backRoom: number;
    /** The wall's opening, if it has one: along x, and from the wall's foot to its head. */
    readonly opening: FacadePatch | null;
    /** How far the casing of the door in the opening reaches past its jambs and above its head; none without one. */
    readonly casing: { reach: number; rise: number };
    /** What the façade keeps clear round the opening: its margin, widened to clear a door's casing. */
    private readonly keepOut: { side: number; head: number };

    constructor(
        readonly context: ChunkContext,
        readonly side: Side,
        corners: CornerPlan,
    ) {
        const { info } = context;
        this.random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'facade', side));
        this.mesh = context.mesh;
        const [from, to] = straightSpan(corners, side);
        this.span = this.toFacadeSpan([from + 0.05, to - 0.05]);
        this.top = edgeWallHeight(context, side);
        const { neighbor, rise } = info.edges[side];
        const beyond = zones[neighbor.zone];
        this.backRoom =
            beyond.enclosure === 'indoor' && rise + beyond.ceilingHeight < this.top - 0.3 ? 3.2 : wallHalfThickness;
        const open = openSpanOf(info.edges[side].shape);
        this.opening = open
            ? {
                  span: this.toFacadeSpan(open),
                  heights: [edgeOpeningLevel(context, side), edgeOpeningTop(context, side)],
              }
            : null;
        const doorway = edgeDoorway(context, side);
        this.casing = doorway ? casingExtent(context, doorway) : { reach: 0, rise: 0 };
        this.keepOut = {
            side: Math.max(openingMargin.side, this.casing.reach + 0.05),
            head: Math.max(openingMargin.head, this.casing.rise + 0.05),
        };
    }

    /** Draws `drawing` in the façade's frame. */
    draw(drawing: () => void): void {
        drawInWallFrame(this.mesh, this.side, 0, drawing);
    }

    /**
     * How the front ends at x = 0 (`start`) or at the far side of the chunk (`end`): at a corner of the building, or against
     * the next stretch of it, whose floors stand `over` metres above these.
     */
    endOf(end: 'start' | 'end'): { kind: 'corner' } | { kind: 'runsOn'; over: number } {
        const { info } = this.context;
        const [x, , z] = wallFacePoint(this.side, this.alongEdge(end === 'start' ? 0 : size), 0, 0);
        const [cornerX, cornerZ] = [
            Math.round(x / size) + info.coordinates.x,
            Math.round(z / size) + info.coordinates.z,
        ];
        const isAlongX = this.side === 'n' || this.side === 's';
        const building = info.edges[this.side].neighbor;
        for (const { from, to, between } of info.ground?.corners ?? []) {
            const meets = [from, to].some(
                ([px, pz]) => Math.abs(px / size - cornerX) < 0.01 && Math.abs(pz / size - cornerZ) < 0.01,
            );
            if (!meets || Math.abs(from[1] - to[1]) < 0.1 !== isAlongX) continue;

            const next = between.find(({ zone }) => zone === building.zone);
            const isOnOpenGround = between.some(({ zone }) => zone === info.record.zone);
            if (next && isOnOpenGround)
                return { kind: 'runsOn', over: (next.elevation ?? 0) - (building.elevation ?? 0) };
        }
        return { kind: 'corner' };
    }

    /** Metres along the edge, from its lower coordinate, of `x` along the façade. */
    private alongEdge(x: number): number {
        return sideFrames[this.side].mirrored ? size - x : x;
    }

    private toFacadeSpan([a, b]: Vec2): Vec2 {
        const [x0, x1] = [this.alongEdge(a), this.alongEdge(b)];
        return [Math.min(x0, x1), Math.max(x0, x1)];
    }

    /** The floor in front of `span`, out to `depth` from the face, in chunk coordinates. */
    protected floorRect([x0, x1]: Vec2, depth: number): Rect {
        const [ax, , az] = wallFacePoint(this.side, this.alongEdge(x0), 0, 0.02);
        const [bx, , bz] = wallFacePoint(this.side, this.alongEdge(x1), 0, depth);
        return rectOf(ax, az, bx, bz);
    }

    /** The ground just in front of the face at `x`. */
    private groundAt(x: number): number {
        const [px, , pz] = wallFacePoint(this.side, this.alongEdge(x), 0, 0.3);
        return this.context.groundHeight([px, pz]);
    }

    /** The lowest and highest ground in front of `span`. */
    groundRange([x0, x1]: Vec2): Vec2 {
        const steps = Math.max(1, Math.ceil((x1 - x0) / 0.25));
        const heights = Array.from({ length: steps + 1 }, (_, step) => this.groundAt(x0 + ((x1 - x0) * step) / steps));
        return [Math.min(...heights), Math.max(...heights)];
    }

    /**
     * Whether nothing stands in front of `span`, out to `depth` from the face: no furniture, structure, stair,
     * floor above or below, or way kept clear. Whatever juts that far out goes only where this holds.
     */
    isFreeInFront(span: Vec2, depth: number): boolean {
        const rect = this.floorRect(span, depth);
        return (
            this.context.isClear(rect) && this.context.placement.isFree(rect, { borderMargin: 0, ignoreDoorways: true })
        );
    }

    /** Whether the patch keeps clear of the opening and its margin. */
    isClearOfOpening(patch: FacadePatch): boolean {
        const parts = this.parts(patch);
        return parts.length === 1 && parts[0] === patch;
    }

    /** The pieces of `patch` left clear of the opening and its margin. */
    private parts(patch: FacadePatch): FacadePatch[] {
        const rect: Rect = { x0: patch.span[0], z0: patch.heights[0], x1: patch.span[1], z1: patch.heights[1] };
        if (!this.opening) return [patch];

        const { span, heights } = this.opening;
        const keepOut: Rect = {
            x0: span[0] - this.keepOut.side,
            z0: Number.NEGATIVE_INFINITY,
            x1: span[1] + this.keepOut.side,
            z1: heights[1] + this.keepOut.head,
        };
        if (!rectsOverlap(rect, keepOut)) return [patch];

        return subtractRects(rect, [keepOut]).map((piece) => ({
            span: [piece.x0, piece.x1],
            heights: [piece.z0, piece.z1],
        }));
    }

    /** Takes the patch of wall for something that juts out, unless something else is fixed there already. */
    mount({ span, heights }: FacadePatch): boolean {
        return this.context.mountOnWall(this.side, this.toFacadeSpan(span), heights);
    }

    /** Whether nothing is fixed over the patch of wall yet, without taking it. */
    isBare({ span, heights }: FacadePatch): boolean {
        return this.context.isWallFree(this.side, this.toFacadeSpan(span), heights);
    }

    /** A box over `patch`, from `depth[0]` to `depth[1]` out of the face, cut round the opening. */
    slab(material: MaterialKey, patch: FacadePatch, [front, back]: Vec2 = [0, 0.03]): void {
        for (const { span, heights } of this.parts(patch)) {
            if (span[1] - span[0] < 0.02 || heights[1] - heights[0] < 0.02) continue;

            this.mesh.box(material, [span[0], heights[0], front], [span[1], heights[1], back]);
        }
    }

    /**
     * A flat outline in the façade's plane (`[x, y]` points) given depth from `depth[0]` to `depth[1]` out of
     * the face: an arch, a gable, a door's head.
     */
    shape(material: MaterialKey, outline: readonly Vec2[], depth: Vec2): void {
        extrudeOutline(this.mesh, material, outline, depth);
    }
}

/**
 * A flat outline in the current frame's x and y plane (`[x, y]` points) given depth from `depth[0]` to
 * `depth[1]` along z: an arch, a gable, a spandrel.
 */
export const extrudeOutline = (
    mesh: MeshBatcher,
    material: MaterialKey,
    outline: readonly Vec2[],
    depth: Vec2,
): void => {
    const left = Math.min(...outline.map(([x]) => x));
    const bottom = Math.min(...outline.map(([, y]) => y));
    // Drawn relative to its own corner, rounded to the centimetre, so equal shapes share one mesh.
    const local = outline.map(
        ([x, y]): Vec2 => [-Math.round((x - left) * 100) / 100, Math.round((y - bottom) * 100) / 100],
    );
    mesh.withFrame({ position: [left, 0], turns: 3 }, () => mesh.extrudeSide(material, local, depth), bottom);
};

/**
 * How a style dresses a wall: the widths its bays come in, all alike where it keeps an `even` rhythm, how
 * far beyond the opening the bay over it reaches (0.6 m when left out), and how it draws each bay,
 * returning how far its front stands out of the wall. Between two neighbours at `x`, whatever runs down
 * the joint stands on `face`, the further out of their two fronts.
 */
export type FacadeBuilder<Site extends FacadeSite = FacadeSite> = {
    bayWidths: Vec2;
    even?: boolean;
    gatewayReach?: number;
    drawBay: (site: Site, bay: Bay) => number;
    drawJoint?: (site: Site, x: number, bays: readonly [Bay, Bay], face: number) => void;
    /** What the whole of the front carries over its bays, such as a roof. */
    drawOver?: (site: Site) => void;
};

/** The kinds of arch over a door or a window. */
export type ArchKind = 'round' | 'pointed' | 'horseshoe' | 'flat';

/**
 * Points along an arch's head over `span`, springing at `springing`, from its left foot to its right: a
 * half circle, two arcs meeting in a point, a horseshoe whose curve runs on past the half circle, or a
 * flat lintel.
 */
export const archHead = (kind: ArchKind, [x0, x1]: Vec2, springing: number, segments: number): Vec2[] => {
    const half = (x1 - x0) / 2;
    const middle = (x0 + x1) / 2;
    switch (kind) {
        case 'flat':
            return [
                [x0, springing],
                [x1, springing],
            ];
        case 'round':
            return Array.from({ length: segments + 1 }, (_, index): Vec2 => {
                const angle = Math.PI - (index / segments) * Math.PI;
                return polar([middle, springing], angle, half);
            });
        case 'horseshoe': {
            // The circle runs a sixth of a turn past each springing, pinching in at the foot.
            const over = Math.PI / 6;
            const radius = half / Math.cos(over);
            const center = springing + Math.sin(over) * radius;
            return Array.from({ length: segments + 1 }, (_, index): Vec2 => {
                const angle = Math.PI + over - (index / segments) * (Math.PI + 2 * over);
                return polar([middle, center], angle, radius);
            });
        }
        case 'pointed': {
            // Two arcs, each centred on the far springing's side, meeting over the middle.
            const radius = half * 1.6;
            const rise = Math.sqrt(radius * radius - (radius - half) ** 2);
            const steps = Math.max(2, Math.ceil(segments / 2));
            const leftArc = Array.from({ length: steps + 1 }, (_, index): Vec2 => {
                const along = (index / steps) * half;
                const fromCenter = x0 + radius - (x0 + along);
                return [x0 + along, springing + Math.sqrt(Math.max(0, radius * radius - fromCenter * fromCenter))];
            });
            leftArc[steps] = [middle, springing + rise];
            const rightArc = leftArc
                .slice(0, steps)
                .reverse()
                .map(([x, y]): Vec2 => [2 * middle - x, y]);
            return [...leftArc, ...rightArc];
        }
    }
};

/**
 * The opening under an arch: its jambs up from `bottom` to the springing, then the head, as one outline,
 * in the façade's plane.
 */
export const archOpening = (kind: ArchKind, span: Vec2, [bottom, springing]: Vec2, segments: number): Vec2[] => [
    [span[0], bottom],
    ...archHead(kind, span, springing, segments),
    [span[1], bottom],
];

/**
 * A ring of voussoirs round the head of an arch, `ring` metres deep and standing `depth` out of the face,
 * the stones alternating between `materials`.
 */
export const voussoirs = (
    site: FacadeSite,
    head: readonly Vec2[],
    ring: number,
    depth: Vec2,
    materials: readonly MaterialKey[],
): void => {
    const middle = (head[0][0] + head[head.length - 1][0]) / 2;
    const lowest = Math.min(...head.map(([, y]) => y));
    for (let index = 0; index + 1 < head.length; index++) {
        const [a, b] = [head[index], head[index + 1]];
        const angle = headingTo(a, b);
        const length = distanceBetween(a, b);
        // Outwards from the opening: away from the middle and up.
        let [nx, ny] = [-Math.sin(angle), Math.cos(angle)];
        const toward = [(a[0] + b[0]) / 2 - middle, (a[1] + b[1]) / 2 - lowest];
        if (nx * toward[0] + ny * toward[1] < 0) [nx, ny] = [-nx, -ny];
        site.mesh.orientedBox(
            materials[index % materials.length],
            [(a[0] + b[0]) / 2 + (nx * ring) / 2, (a[1] + b[1]) / 2 + (ny * ring) / 2, middleOfSpan(depth)],
            [length + 0.015, ring, depth[1] - depth[0]],
            [0, 0, angle],
        );
    }
};

/**
 * A pair of board shutters either side of a window over `span`, between `heights`, on a face `face` out
 * from the wall: each shut, folded back against the wall, hanging from one hinge, or gone. Their boards are
 * picked out with battens.
 */
export const shutters = (site: FacadeSite, paint: MaterialKey, span: Vec2, [bottom, top]: Vec2, face: number): void => {
    const { mesh, random } = site;
    const leaf = (span[1] - span[0]) / 2 + 0.02;
    const height = top - bottom - 0.04;
    for (const [index, edge] of [span[0], span[1]].entries()) {
        const outward = index === 0 ? -1 : 1;
        const state = random.weighted({ shut: 3, open: 3, hanging: 1, gone: 1 });
        if (state === 'gone') continue;

        const middle = (bottom + top) / 2;
        if (state === 'hanging') {
            mesh.orientedBox(
                paint,
                [edge - outward * leaf * 0.4, middle - 0.15, face + 0.06],
                [leaf, height, 0.03],
                [0, outward * 0.5, outward * random.range(0.2, 0.45)],
            );
            continue;
        }
        const [a, b] =
            state === 'shut'
                ? [Math.min(edge, edge - outward * leaf), Math.max(edge, edge - outward * leaf)]
                : outward < 0
                  ? [edge - leaf - 0.06, edge - 0.06]
                  : [edge + 0.06, edge + leaf + 0.06];
        const depth = state === 'shut' ? face + 0.02 : face;
        mesh.box(paint, [a, bottom + 0.02, depth], [b, top - 0.02, depth + 0.03]);
        for (const y of [bottom + 0.25, top - 0.25])
            mesh.box(paint, [a + 0.03, y - 0.04, depth + 0.03], [b - 0.03, y + 0.04, depth + 0.045]);
        louvres(site, paint, [a + 0.04, b - 0.04], [bottom + 0.3, top - 0.3], depth + 0.03);
        hingeStraps(site, [a, b], edge, [bottom + 0.25, top - 0.25], depth + 0.045);
    }
};

/** Slats across a shutter's board between its battens, each ledge catching the light. */
const louvres = (site: FacadeSite, paint: MaterialKey, span: Vec2, [bottom, top]: Vec2, depth: number): void => {
    if (span[1] - span[0] < 0.12) return;

    site.context.withDetail(
        'shutterLouvres',
        () => {
            const count = Math.max(1, Math.floor((top - bottom) / 0.13));
            for (let slat = 0; slat < count; slat++) {
                const y = bottom + ((slat + 0.5) * (top - bottom)) / count;
                site.mesh.box(paint, [span[0], y - 0.012, depth], [span[1], y + 0.022, depth + 0.018], ['n', 'e', 'w']);
            }
        },
        true,
    );
};

/** The iron strap of a shutter's hinge, from the pin at the window's edge across the board, with the pin's knuckle. */
const hingeStraps = (site: FacadeSite, [a, b]: Vec2, pin: number, heights: Vec2, depth: number): void => {
    const hinged = Math.abs(a - pin) < Math.abs(b - pin) ? a : b;
    const toward = hinged === a ? 1 : -1;
    const [from, to] = [Math.min(hinged, hinged + toward * 0.3), Math.max(hinged, hinged + toward * 0.3)];
    for (const y of heights) {
        site.mesh.box('metalDark', [from, y - 0.02, depth], [to, y + 0.02, depth + 0.008], ['n']);
        site.mesh.tube('metalDark', [hinged, y - 0.045, depth + 0.004], [hinged, y + 0.045, depth + 0.004], 0.01, 5);
    }
};

/** Abstract letters on a sign, `span` wide, centred at `y`: no word is ever spelt. */
export const glyphs = (site: FacadeSite, material: MaterialKey, span: Vec2, y: number, depth: number): void => {
    const { mesh, random } = site;
    let x = span[0] + random.range(0.05, 0.3);
    while (x < span[1] - 0.12) {
        const width = random.range(0.07, 0.24);
        if (x + width > span[1]) break;

        const height = random.range(0.12, 0.24);
        if (!random.chance(0.12))
            mesh.box(material, [x, y - height / 2, depth], [x + width, y + height / 2, depth + 0.012]);
        x += width + random.range(0.04, 0.12) + (random.chance(0.15) ? 0.2 : 0);
    }
};

/**
 * A drainpipe down the joint between two houses, from a hopper under the roof; now and then broken off
 * partway, leaving a rust stain below.
 */
export const drainpipe = (site: FacadeSite, x: number, street: number, face: number): void => {
    const { mesh, random } = site;
    const top = site.top - 0.35;
    const material: MaterialKey = random.chance(0.6) ? 'metalDark' : 'metalRust';
    const broken = random.chance(0.25);
    const bottom = broken ? random.range(street + 1.5, top - 1) : street;
    if (!site.isClearOfOpening({ span: [x - 0.2, x + 0.2], heights: [street - 1, top] })) return;

    mesh.box(material, [x - 0.12, top - 0.05, face], [x + 0.12, top + 0.2, face + 0.2]);
    mesh.box(material, [x - 0.14, top + 0.2, face - 0.01], [x + 0.14, top + 0.23, face + 0.22]);
    mesh.taperedTube(material, [x, top - 0.05, face + 0.1], [x, top - 0.22, face + 0.1], [0.09, 0.05], 6);
    mesh.tube(material, [x, top - 0.2, face + 0.1], [x, bottom, face + 0.1], 0.045, 6);
    for (let bracket = bottom + 0.4; bracket < top; bracket += 1.6) {
        mesh.box(material, [x - 0.06, bracket, face], [x + 0.06, bracket + 0.04, face + 0.12]);
        mesh.tube(material, [x, bracket - 0.02, face + 0.1], [x, bracket + 0.06, face + 0.1], 0.058, 6);
    }
    if (!broken) mesh.taperedTube(material, [x, bottom + 0.2, face + 0.1], [x, bottom, face + 0.1], [0.045, 0.07], 6);
    if (broken) mesh.box('metalRust', [x - 0.06, street, face], [x + 0.06, bottom, face + 0.004]);
};

/**
 * Slim glazing bars dividing the glass over `span` into `columns` by `rows` lights, and a bead round the
 * glass inside the frame.
 */
export const glazingBars = (
    site: FacadeSite,
    material: MaterialKey,
    span: Vec2,
    [sill, height]: Vec2,
    face: number,
    [columns, rows]: Vec2,
): void => {
    site.context.withDetail(
        'glazingBars',
        () => {
            const { mesh } = site;
            const [x0, x1] = [span[0] + 0.06, span[1] - 0.06];
            const [y0, y1] = [sill + 0.06, sill + height - 0.06];
            if (x1 - x0 < 0.1 || y1 - y0 < 0.1) return;

            const [back, front] = [face + 0.012, face + 0.032];
            mesh.box(material, [x0, y0, back], [x1, y0 + 0.018, front], ['n']);
            mesh.box(material, [x0, y1 - 0.018, back], [x1, y1, front], ['n']);
            mesh.box(material, [x0, y0 + 0.018, back], [x0 + 0.018, y1 - 0.018, front], ['n', 'top', 'bottom']);
            mesh.box(material, [x1 - 0.018, y0 + 0.018, back], [x1, y1 - 0.018, front], ['n', 'top', 'bottom']);
            for (let column = 1; column < columns; column++) {
                const x = x0 + ((x1 - x0) * column) / columns;
                mesh.box(
                    material,
                    [x - 0.008, y0 + 0.018, back],
                    [x + 0.008, y1 - 0.018, front - 0.004],
                    ['n', 'top', 'bottom'],
                );
            }
            for (let row = 1; row < rows; row++) {
                const y = y0 + ((y1 - y0) * row) / rows;
                mesh.box(
                    material,
                    [x0 + 0.018, y - 0.008, back],
                    [x1 - 0.018, y + 0.008, front - 0.004],
                    ['n', 'e', 'w'],
                );
            }
        },
        true,
    );
};

/** A sill's two corbels and the drip bead under its nose, `sill` metres up and `depth` out of the face. */
export const sillCorbels = (site: FacadeSite, material: MaterialKey, span: Vec2, sill: number, depth: number): void => {
    const { mesh } = site;
    for (const x of [span[0] - 0.02, span[1] - 0.1])
        mesh.box(material, [x, sill - 0.2, 0], [x + 0.12, sill - 0.08, depth - 0.02], ['n', 'top']);
    mesh.box(
        material,
        [span[0] - 0.06, sill - 0.1, depth - 0.02],
        [span[1] + 0.06, sill - 0.08, depth + 0.01],
        ['n', 'top'],
    );
};

/** Dressed corner stones up `heights` at the bay's two edges, long and short in turn, `depth` out of the face. */
export const quoins = (
    site: FacadeSite,
    material: MaterialKey,
    [x0, x1]: Vec2,
    [bottom, top]: Vec2,
    depth: number,
): void => {
    const { mesh } = site;
    let long = true;
    for (let y = bottom; y + 0.4 < top; y += 0.5) {
        const reach = long ? 0.3 : 0.18;
        mesh.box(material, [x0, y, 0], [x0 + reach, y + 0.46, depth], ['n', 'w']);
        mesh.box(material, [x1 - reach, y, 0], [x1, y + 0.46, depth], ['n', 'e']);
        long = !long;
    }
};

/** A round-dished satellite dish on a short arm, standing at `base` and facing out and up of the façade. */
export const satelliteDish = (site: FacadeSite, [x, y, z]: Vec3): void => {
    const { mesh } = site;
    mesh.tube('metalDark', [x, y, z], [x, y + 0.14, z + 0.1], 0.012, 5);
    mesh.lathe(
        'plasticWhite',
        [x, y + 0.14, z + 0.1],
        [
            [0, 0],
            [0.12, 0.012],
            [0.22, 0.05],
            [0.215, 0.056],
            [0.115, 0.02],
            [0, 0.008],
        ],
        10,
    );
    mesh.tube('metalDark', [x, y + 0.14, z + 0.1], [x, y + 0.2, z + 0.34], 0.006, 4);
};

/** A window air-conditioning unit, a grille and a fan behind it in its front, on the ledge at `base`. */
export const airConditioner = (site: FacadeSite, [x, y, z]: Vec3, width = 0.6): void => {
    const { mesh } = site;
    mesh.box('plasticBeige', [x - width / 2, y, z], [x + width / 2, y + 0.38, z + 0.32], ['n', 'bottom']);
    mesh.box(
        'plasticWhite',
        [x - width / 2 + 0.03, y + 0.05, z + 0.32],
        [x + width / 2 - 0.03, y + 0.33, z + 0.34],
        ['n'],
    );
    for (let slat = 0; slat < 5; slat++)
        mesh.box(
            'metalDark',
            [x - width / 2 + 0.06, y + 0.08 + slat * 0.05, z + 0.34],
            [x + width / 2 - 0.06, y + 0.095 + slat * 0.05, z + 0.345],
            ['n'],
        );
    mesh.tube(
        'metalDark',
        [x + width / 2 - 0.08, y + 0.05, z + 0.34],
        [x + width / 2 - 0.08, y + 0.08, z + 0.34],
        0.01,
        5,
    );
    mesh.box(
        'metalDark',
        [x - width / 2 + 0.03, y - 0.05, z + 0.05],
        [x + width / 2 - 0.03, y, z + 0.28],
        ['n', 'top'],
    );
};
