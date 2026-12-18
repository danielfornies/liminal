import { doorConfig, planDoor } from '../../design/doors';
import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { leafSegment, swingToward } from '../../shared/doorMath';
import type { Door, DoorLeaf, DoorStyle } from '../../types/doors';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { chunksOfEdge } from '../../world/chunkKeys';
import { closestOnSegment } from '../../world/WorldPhysics';
import type { ChunkContext } from '../ChunkContext';
import { edgeAxis, openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';

/** How thick each kind of leaf is, in metres. */
const thicknesses: Record<DoorStyle, number> = {
    panel: 0.045,
    grand: 0.055,
    flush: 0.045,
    glass: 0.04,
    metal: 0.05,
    sauna: 0.045,
    gate: 0.04,
    dream: 0.045,
};

const doorLayout = {
    /** How far the leaf's room-side face sits behind the wall face, in the depth of the wall. */
    recess: 0.012,
    /** The sill under a door, and the strip where two floors meet in a wide opening. */
    sillHeight: 0.01,
    sillLip: 0.02,
    stripWidth: 0.03,
    /** Gaps round a leaf: under it, over it, at the latch and between a pair. */
    underGap: 0.015,
    overGap: 0.006,
    latchGap: 0.008,
    /** The stops the shut leaf rests against, round the opening on its far side. */
    stopWidth: 0.03,
} as const;

/**
 * What lies across the floor of an opening between two chunks. Under a door, a sill through the depth of
 * the wall; where a wide opening joins two different floors, a thin metal strip on the line where they
 * meet. Each chunk lays its own half, both in the same finish.
 */
export const addThreshold = (context: ChunkContext, side: Side): void => {
    const { shape, neighbor } = context.info.edges[side];
    const span = openSpanOf(shape);
    if (!span || shape.kind === 'open') return;

    const { sillHeight, sillLip, stripWidth } = doorLayout;
    const point = (along: number, height: number, depth: number) => wallFacePoint(side, along, height, depth);
    const back = -worldConfig.wallHalfThickness;
    if (shape.kind === 'door') {
        const outdoors = context.isOutdoor || zones[neighbor.zone].enclosure === 'outdoor';
        const material: MaterialKey = outdoors ? 'concrete' : 'marbleWhite';
        context.mesh.box(material, point(span[0], 0, back), point(span[1], sillHeight, sillLip), ['bottom']);
        return;
    }
    if (neighbor.zone === context.info.record.zone) return;
    context.mesh.box('metalPaint', point(span[0], 0, back), point(span[1], 0.006, back + stripWidth), ['bottom']);
};

/** Whether this chunk is the first of the two an edge separates, in the edge's own order. */
const isFirstOf = (context: ChunkContext, edgeKey: string): boolean => {
    const [first] = chunksOfEdge(edgeKey);
    const { x, z } = context.info.coordinates;
    return first.x === x && first.z === z;
};

const distanceToSegment = (point: Vec2, from: Vec2, to: Vec2): number => {
    const [x, z] = closestOnSegment(point, from, to);
    return Math.hypot(point[0] - x, point[1] - z);
};

const along2 = (side: Side): Vec2 => (edgeAxis(side) === 'x' ? [1, 0] : [0, 1]);

const toPlan = ([x, , z]: Vec3): Vec2 => [x, z];

/** Where the leaves of doors already hung rest, shut and fully open, as segments a new leaf must miss. */
const restingLeaves = (context: ChunkContext): [Vec2, Vec2][] =>
    context.hungDoors.flatMap((door) =>
        door.leaves.flatMap((leaf) => [0, leaf.maxAngle].map((angle) => leafSegment(leaf, door.thickness, angle))),
    );

/** How far a leaf may swing before it meets anything in the room, from shut; 0 if it cannot open at all. */
const freeSwing = (context: ChunkContext, door: Door, leaf: DoorLeaf): number => {
    const radius = door.thickness / 2 + 0.03;
    const span = { bottom: door.bottom + 0.05, top: door.bottom + door.height };
    const others = restingLeaves(context);
    const clearOf = (point: Vec2) =>
        context.isFloorClear(point, radius, span) &&
        others.every(([from, to]) => distanceToSegment(point, from, to) > radius + 0.05);
    const clearAt = (angle: number) => {
        const [from, to] = leafSegment(leaf, door.thickness, angle);
        return [0.3, 0.55, 0.8, 1].every((t) =>
            clearOf([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]),
        );
    };
    let reached = 0;
    for (let angle = 0.26; angle <= doorConfig.widestSwing + 1e-6; angle += 0.08) {
        if (!clearAt(angle)) break;
        reached = angle;
    }
    return reached;
};

/** The stops round the opening, on the far side of the shut leaf, so no light shows round it. */
const addStops = (context: ChunkContext, side: Side, [start, end]: Vec2, top: number, behind: number) => {
    const { stopWidth } = doorLayout;
    const back = -worldConfig.wallHalfThickness;
    const box = (alongRange: Vec2, heights: Vec2) =>
        context.mesh.box(
            'doorFrame',
            wallFacePoint(side, alongRange[0], heights[0], back),
            wallFacePoint(side, alongRange[1], heights[1], behind),
        );
    box([start, start + stopWidth * 2], [0, top]);
    box([end - stopWidth * 2, end], [0, top]);
    box([start, end], [top - stopWidth, top]);
};

/**
 * The door in the doorway at `side`, if the plan hangs one there and this chunk is the room it swings
 * into: one leaf, or a pair across a wide doorway, each swinging as far as the room lets it. Run once the
 * room and its shell are built, so the leaves know what stands in their way.
 */
const addEdgeDoor = (context: ChunkContext, side: Side, height: number): void => {
    const { key, shape, neighbor } = context.info.edges[side];
    if (shape.kind !== 'door') return;

    const first = isFirstOf(context, key);
    const own = context.info.record.zone;
    const plan = planDoor(context.info.worldSeed, key, first ? own : neighbor.zone, first ? neighbor.zone : own);
    if (!plan || plan.owner !== (first ? 0 : 1)) return;

    const thickness = thicknesses[plan.style];
    const { recess, underGap, overGap, latchGap } = doorLayout;
    const normal = toPlan(wallFaceNormal(side));
    const along = along2(side);
    const back: Vec2 = [-along[0], -along[1]];
    const inset = thickness + 0.006;
    const hingeAt = (position: number) => toPlan(wallFacePoint(side, position, 0, -recess));
    const leaf = (position: number, closed: Vec2, width: number): DoorLeaf => ({
        hinge: hingeAt(position),
        closed,
        width,
        swing: swingToward(closed, normal),
        maxAngle: 0,
    });
    const clear = shape.end - shape.start;
    const leaves =
        clear > doorConfig.pairFrom
            ? [
                  leaf(shape.start + inset, along, (clear - 2 * inset - latchGap) / 2),
                  leaf(shape.end - inset, back, (clear - 2 * inset - latchGap) / 2),
              ]
            : plan.hingeAtStart
              ? [leaf(shape.start + inset, along, clear - inset - latchGap)]
              : [leaf(shape.end - inset, back, clear - inset - latchGap)];
    const door: Door = {
        key,
        style: plan.style,
        leaves,
        height: height - underGap - overGap,
        thickness,
        bottom: underGap,
        center: toPlan(wallFacePoint(side, (shape.start + shape.end) / 2, 0, -worldConfig.wallHalfThickness)),
        normal,
        halfWidth: clear / 2,
        initial: plan.initial,
    };
    for (const each of leaves) each.maxAngle = freeSwing(context, door, each);
    if (leaves.some((each) => each.maxAngle < doorConfig.narrowestSwing)) return;

    addStops(context, side, [shape.start, shape.end], height, -recess - thickness - 0.004);
    context.addDoor(door);
};

/** Hangs the doors this chunk owns in its edge doorways. `heights` gives each side's opening height. */
export const addEdgeDoors = (context: ChunkContext, heights: Record<Side, number>): void => {
    for (const side of sides) addEdgeDoor(context, side, heights[side]);
};

/** What a false door opens onto: bricks laid in its frame, a painted sky, or a flat black nothing. */
export type FalseDoorBehind = 'brick' | 'sky' | 'dark';

/** The casing and architraves round a door standing proud of the wall face at `side` by `proudBy`. */
const addFalseCasing = (context: ChunkContext, side: Side, [a0, a1]: Vec2, height: number, proudBy: number) => {
    const { mesh } = context;
    const point = (position: number, y: number, depth: number) => wallFacePoint(side, position, y, depth);
    const casing = 0.07;
    const outer = casing + 0.06;
    mesh.box('doorFrame', point(a0 - casing, 0, 0), point(a0, height + casing, proudBy));
    mesh.box('doorFrame', point(a1, 0, 0), point(a1 + casing, height + casing, proudBy));
    mesh.box('doorFrame', point(a0, height, 0), point(a1, height + casing, proudBy));
    mesh.box('doorFrame', point(a0 - outer, 0, 0), point(a0 - casing, height + outer, 0.02));
    mesh.box('doorFrame', point(a1 + casing, 0, 0), point(a1 + outer, height + outer, 0.02));
    mesh.box('doorFrame', point(a0 - outer, height + casing, 0), point(a1 + outer, height + outer, 0.02));
};

const falseFills: Record<FalseDoorBehind, MaterialKey> = { brick: 'brickRed', sky: 'paintedSky', dark: 'screen' };

/** What fills the frame behind the leaf, flat on the wall. */
const addFalseFill = (context: ChunkContext, side: Side, [a0, a1]: Vec2, height: number, behind: FalseDoorBehind) => {
    const point = (position: number, y: number) => wallFacePoint(side, position, y, 0.004);
    const [u, v] = [(a1 - a0) / 9, height / 9];
    context.mesh.quad(
        falseFills[behind],
        [point(a0, 0), point(a1, 0), point(a1, height), point(a0, height)],
        wallFaceNormal(side),
        [
            [0.2, 0.25],
            [0.2 + u, 0.25],
            [0.2 + u, 0.25 + v],
            [0.2, 0.25 + v],
        ],
    );
};

/**
 * A real door, cased and hung on a solid wall at `side`, `along` metres down it. It opens like any other,
 * into the room, and behind it there is only what `behind` says. The caller keeps clear the floor its
 * leaf sweeps.
 */
export const addFalseDoor = (
    context: ChunkContext,
    side: Side,
    along: number,
    options: { style: DoorStyle; behind: FalseDoorBehind; width?: number; height?: number },
): void => {
    const width = options.width ?? 0.92;
    const height = options.height ?? 2.1;
    const thickness = thicknesses[options.style];
    const span: Vec2 = [along - width / 2, along + width / 2];
    const proudBy = thickness + 0.03;
    addFalseCasing(context, side, span, height, proudBy);
    addFalseFill(context, side, span, height, options.behind);
    const normal = toPlan(wallFaceNormal(side));
    const closed = along2(side);
    const inset = thickness + 0.006;
    // The stop on the hinge side, behind the leaf, so the fill never shows through the gap there.
    const behindLeaf = proudBy - 0.012 - thickness - 0.003;
    context.mesh.box(
        'doorFrame',
        wallFacePoint(side, span[0], 0, 0),
        wallFacePoint(side, span[0] + inset + 0.02, height, behindLeaf),
    );
    context.addDoor({
        key: `${context.info.coordinates.x},${context.info.coordinates.z}:${side}:${along.toFixed(2)}:false`,
        style: options.style,
        leaves: [
            {
                hinge: toPlan(wallFacePoint(side, span[0] + inset, 0, proudBy - 0.012)),
                closed,
                width: width - inset - doorLayout.latchGap,
                swing: swingToward(closed, normal),
                maxAngle: doorConfig.widestSwing - 0.1,
            },
        ],
        height: height - 0.02,
        thickness,
        bottom: 0.01,
        center: toPlan(wallFacePoint(side, along, 0, 0)),
        normal,
        halfWidth: width / 2,
        initial: 0,
    });
};

// ── the leaves ────────────────────────────────────────────────────────────────

/**
 * A leaf in its own frame: `x` from the hinge (0) to the latch edge (`width`), `y` up from its bottom
 * edge, its body between `z0` and `z1`.
 */
type LeafFrame = { width: number; height: number; z0: number; z1: number };

/** One face of the leaf: where it is and which way it looks. */
type Face = { z: number; out: 1 | -1 };

const facesOf = ({ z0, z1 }: LeafFrame): Face[] => [
    { z: z1, out: 1 },
    { z: z0, out: -1 },
];

const slab = (mesh: MeshBatcher, material: MaterialKey, [x0, x1]: Vec2, [y0, y1]: Vec2, [z0, z1]: Vec2) => {
    if (x1 - x0 > 0.002 && y1 - y0 > 0.002) mesh.box(material, [x0, y0, z0], [x1, y1, z1]);
};

/** Something standing proud of a face by `depth`. */
const proud = (mesh: MeshBatcher, material: MaterialKey, face: Face, xs: Vec2, ys: Vec2, depth: number) =>
    slab(mesh, material, xs, ys, face.out > 0 ? [face.z, face.z + depth] : [face.z - depth, face.z]);

/** The body of the leaf with a window cut through it, glazed. */
const glazedBody = (
    mesh: MeshBatcher,
    leaf: LeafFrame,
    material: MaterialKey,
    [wx0, wx1]: Vec2,
    [wy0, wy1]: Vec2,
): void => {
    const { width, height, z0, z1 } = leaf;
    const depth: Vec2 = [z0, z1];
    slab(mesh, material, [0, wx0], [0, height], depth);
    slab(mesh, material, [wx1, width], [0, height], depth);
    slab(mesh, material, [wx0, wx1], [0, wy0], depth);
    slab(mesh, material, [wx0, wx1], [wy1, height], depth);
    const middle = (z0 + z1) / 2;
    mesh.box('glass', [wx0, wy0, middle - 0.005], [wx1, wy1, middle + 0.005]);
};

/** The knuckles of three hinges down the hinge edge. */
const hinges = (mesh: MeshBatcher, leaf: LeafFrame, material: MaterialKey): void => {
    for (const y of [0.22, leaf.height / 2, leaf.height - 0.28])
        mesh.tube(material, [0, y, 0], [0, y + 0.11, 0], 0.011, mesh.segments(8, 5), true);
};

const knob = (mesh: MeshBatcher, material: MaterialKey, face: Face, x: number, y: number): void => {
    proud(mesh, material, face, [x - 0.03, x + 0.03], [y - 0.03, y + 0.03], 0.008);
    const reach = face.z + face.out * 0.06;
    mesh.tube(material, [x, y, face.z], [x, y, reach], 0.011, mesh.segments(8, 5));
    mesh.sphere(material, [x, y, reach + face.out * 0.012], 0.028, mesh.segments(10, 6));
};

const lever = (mesh: MeshBatcher, material: MaterialKey, face: Face, x: number, y: number): void => {
    proud(mesh, material, face, [x - 0.025, x + 0.025], [y - 0.08, y + 0.08], 0.008);
    const reach = face.z + face.out * 0.055;
    mesh.tube(material, [x, y, face.z], [x, y, reach], 0.01, mesh.segments(8, 5));
    mesh.tube(material, [x + 0.01, y, reach], [x - 0.12, y, reach], 0.011, mesh.segments(8, 5), true);
};

const pushBar = (mesh: MeshBatcher, material: MaterialKey, face: Face, [x0, x1]: Vec2, y: number): void => {
    const reach = face.z + face.out * 0.065;
    mesh.tube(material, [x0, y, reach], [x1, y, reach], 0.017, mesh.segments(10, 6), true);
    for (const x of [x0 + 0.03, x1 - 0.03])
        proud(mesh, material, face, [x - 0.02, x + 0.02], [y - 0.03, y + 0.03], 0.065);
};

/** Raised fields in two rows, two abreast on a wide enough leaf, as on a panelled door. */
const fields = (leaf: LeafFrame): [Vec2, Vec2][] => {
    const { width, height } = leaf;
    const margin = Math.min(0.11, width * 0.14);
    const columns: Vec2[] =
        width > 0.75
            ? [
                  [margin, width / 2 - 0.045],
                  [width / 2 + 0.045, width - margin],
              ]
            : [[margin, width - margin]];
    const rows: Vec2[] = [
        [0.14, height * 0.43],
        [height * 0.5, height - 0.13],
    ];
    return columns.flatMap((column) => rows.map((row): [Vec2, Vec2] => [column, row]));
};

const leafStyles: Record<DoorStyle, (mesh: MeshBatcher, leaf: LeafFrame) => void> = {
    /** Dark wood, raised and fielded panels, a brass knob. */
    panel: (mesh, leaf) => {
        slab(mesh, 'woodPanel', [0, leaf.width], [0, leaf.height], [leaf.z0, leaf.z1]);
        for (const face of facesOf(leaf)) {
            for (const [xs, ys] of fields(leaf)) proud(mesh, 'woodPanel', face, xs, ys, 0.009);
            knob(mesh, 'brass', face, leaf.width - 0.075, 1);
        }
        hinges(mesh, leaf, 'brass');
    },
    /** Cream paint with gilded beads round its panels, a gilt lever. */
    grand: (mesh, leaf) => {
        slab(mesh, 'doorFrame', [0, leaf.width], [0, leaf.height], [leaf.z0, leaf.z1]);
        for (const face of facesOf(leaf)) {
            for (const [[x0, x1], [y0, y1]] of fields(leaf)) {
                proud(mesh, 'doorFrame', face, [x0, x1], [y0, y1], 0.01);
                const bead = 0.012;
                proud(mesh, 'gold', face, [x0 - bead, x1 + bead], [y0 - bead, y0], 0.014);
                proud(mesh, 'gold', face, [x0 - bead, x1 + bead], [y1, y1 + bead], 0.014);
                proud(mesh, 'gold', face, [x0 - bead, x0], [y0, y1], 0.014);
                proud(mesh, 'gold', face, [x1, x1 + bead], [y0, y1], 0.014);
            }
            lever(mesh, 'gold', face, leaf.width - 0.08, 1.02);
        }
        hinges(mesh, leaf, 'gold');
    },
    /** A veneered office door with a slit of glass, a steel lever and a kick plate. */
    flush: (mesh, leaf) => {
        const middle = leaf.width * 0.42;
        glazedBody(mesh, leaf, 'laminate', [middle - 0.07, middle + 0.07], [1.2, Math.min(1.95, leaf.height - 0.2)]);
        for (const face of facesOf(leaf)) {
            proud(mesh, 'metalPaint', face, [0.03, leaf.width - 0.03], [0.02, 0.24], 0.002);
            lever(mesh, 'chrome', face, leaf.width - 0.08, 1);
        }
        hinges(mesh, leaf, 'chrome');
    },
    /** A pane of glass in a slim dark frame, a chrome bar across it. */
    glass: (mesh, leaf) => {
        const { width, height, z0, z1 } = leaf;
        const stile = 0.07;
        const depth: Vec2 = [z0, z1];
        slab(mesh, 'frame', [0, stile], [0, height], depth);
        slab(mesh, 'frame', [width - stile, width], [0, height], depth);
        slab(mesh, 'frame', [stile, width - stile], [0, 0.22], depth);
        slab(mesh, 'frame', [stile, width - stile], [height - 0.09, height], depth);
        const middle = (z0 + z1) / 2;
        mesh.box('glass', [stile, 0.22, middle - 0.006], [width - stile, height - 0.09, middle + 0.006]);
        for (const face of facesOf(leaf)) pushBar(mesh, 'chrome', face, [0.16, width - 0.1], 1.02);
        hinges(mesh, leaf, 'frame');
    },
    /** A painted steel fire door: wired glass, a push bar and a kick plate. */
    metal: (mesh, leaf) => {
        const middle = leaf.width * 0.45;
        glazedBody(mesh, leaf, 'metalPaint', [middle - 0.12, middle + 0.12], [1.35, 1.75]);
        for (const face of facesOf(leaf)) {
            proud(mesh, 'metalDark', face, [0.02, leaf.width - 0.02], [0.02, 0.3], 0.002);
            pushBar(mesh, 'metalDark', face, [0.12, leaf.width - 0.06], 0.98);
        }
        hinges(mesh, leaf, 'metalDark');
    },
    /** Pine boards round a big window, a wooden grip. */
    sauna: (mesh, leaf) => {
        const top = leaf.height - 0.16;
        glazedBody(mesh, leaf, 'saunaWood', [0.13, leaf.width - 0.13], [leaf.height * 0.42, top]);
        for (const face of facesOf(leaf)) {
            const x = leaf.width - 0.065;
            proud(mesh, 'saunaBench', face, [x - 0.02, x + 0.02], [0.78, 0.82], 0.05);
            proud(mesh, 'saunaBench', face, [x - 0.02, x + 0.02], [1.24, 1.28], 0.05);
            proud(mesh, 'saunaBench', face, [x - 0.022, x + 0.022], [0.76, 1.3], 0.075);
        }
        hinges(mesh, leaf, 'metalDark');
    },
    /** A steel gate of upright bars between rails, a latch at its edge. */
    gate: (mesh, leaf) => {
        const { width, height, z0, z1 } = leaf;
        const depth: Vec2 = [z0, z1];
        slab(mesh, 'metalDark', [0, 0.05], [0, height], depth);
        slab(mesh, 'metalDark', [width - 0.05, width], [0, height], depth);
        for (const y of [0.08, height * 0.5, height - 0.05])
            slab(mesh, 'metalDark', [0.05, width - 0.05], [y - 0.025, y + 0.025], depth);
        const bars = Math.max(2, Math.round((width - 0.1) / 0.12));
        const middle = (z0 + z1) / 2;
        for (let bar = 1; bar < bars; bar++) {
            const x = 0.05 + ((width - 0.1) * bar) / bars;
            slab(mesh, 'metalDark', [x - 0.011, x + 0.011], [0.08, height - 0.05], [middle - 0.011, middle + 0.011]);
        }
        for (const face of facesOf(leaf)) proud(mesh, 'metalRust', face, [width - 0.1, width], [1.0, 1.08], 0.03);
        hinges(mesh, leaf, 'metalDark');
    },
    /** A door tiled like the walls round it, with a small brass knob. */
    dream: (mesh, leaf) => {
        slab(mesh, 'dreamWall', [0, leaf.width], [0, leaf.height], [leaf.z0, leaf.z1]);
        for (const face of facesOf(leaf)) knob(mesh, 'brass', face, leaf.width - 0.07, 1);
        hinges(mesh, leaf, 'chrome');
    },
};

/**
 * Draws one leaf of `door` in its own frame, its hinge at the origin and +x along the leaf, ready to turn
 * about +y. Its body lies away from the room it swings into.
 */
export const drawLeaf = (mesh: MeshBatcher, door: Door, leaf: DoorLeaf): void => {
    const far = leaf.swing * door.thickness;
    leafStyles[door.style](mesh, {
        width: leaf.width,
        height: door.height,
        z0: Math.min(0, far),
        z1: Math.max(0, far),
    });
};
