import type { ChunkContext } from '../../construction/ChunkContext';
import { hangRoomDoor } from '../../construction/elements/doors';
import { frontCeilingOf, isSeafrontEdge } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import { onCircle } from '../../shared/vectors';
import type { DoorStyle } from '../../types/doors';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides, type ZoneId } from '../../types/world';
import { finishedZone } from '../finishes';
import { zones } from '../zones';
import type { Archetype } from './archetype';
import { type AxisFrame, alongHeading, axisFrameTowards, solidSides } from './recipes';

/**
 * What the rooms with their front on the sea share (`Archetype.seafront`): the frame that runs towards the water, and
 * the front itself, glass between piers with a way out onto the beach that is never locked.
 */

/** How a room's front on the sea is built. Widths are along the wall and heights from the floor, in metres. */
export type SeafrontStyle = {
    /** What the piers and the wall over the glass are of. */
    wall: MaterialKey;
    /** How wide each bay is against the others, and which of them is the way out. */
    bays: readonly number[];
    wayOut: number;
    /** How wide the piers between the bays are. */
    pier: number;
    /** Where the bays begin and end. */
    heights: Vec2;
    /** What closes the bays; they stand open to the wind without it. */
    glazing?: {
        frame: MaterialKey;
        /** Panes across a bay and up it. */
        panes: Vec2;
        /** How wide a glazing bar is. */
        bar: number;
    };
    /** The door in the way out, and how far it was left open, from 0 to 1; it is a bare doorway without one. */
    door?: { style: DoorStyle; left: number };
};

/** The front's thickness, and how far it stands out past the chunk's edge, over the ends of the walls beside it. */
const thickness = 0.36;
const proud = 0.05;
const doorway = { width: 1.3, height: 2.4 } as const;
/** How deep in front of the way out the floor is kept clear. */
const wayOutDepth = 2.4;

/**
 * A room as it runs towards the sea: `along` its frame grows towards the water, `front` is where the face of the front
 * stands along it, and `bays` are what each of its bays spans across it. Off any coast, `isOnSea` is false.
 */
export type Seafront = {
    side: Side;
    frame: AxisFrame;
    front: number;
    isOnSea: boolean;
    bays: readonly Vec2[];
    wayOut: Vec2;
};

const baysOf = (size: number, { bays, pier }: SeafrontStyle): Vec2[] => {
    const share = (size - pier * (bays.length + 1)) / bays.reduce((sum, width) => sum + width, 0);
    let from = 0;
    return bays.map((width) => {
        const start = from + pier;
        from = start + width * share;
        return [start, from];
    });
};

/** What the beach outside a front is of. */
const beachBeyond = (context: ChunkContext, side: Side): MaterialKey =>
    finishedZone(zones.sea, context.info.edges[side].neighbor.finish).materials.floor;

/** The front being raised: its room, and a box of it between two depths, across the wall and up it. */
type Site = Seafront & {
    context: ChunkContext;
    style: SeafrontStyle;
    box: (material: MaterialKey, depths: Vec2, across: Vec2, heights: Vec2) => void;
    /** Stops a body, and lamps too unless it is of glass. */
    stop: (across: Vec2, ofGlass: boolean) => void;
};

/** Glass over `across` and `heights`, in a frame of its own with its bars. */
const glaze = (site: Site, [from, to]: Vec2, [low, high]: Vec2, [columns, rows]: Vec2): void => {
    const { context, frame, front, style, box } = site;
    if (!style.glazing || to - from < 0.05 || high - low < 0.05) return;

    const { frame: material, bar } = style.glazing;
    const middle = front + thickness / 2;
    const [edge, rim, thin] = [bar * 1.5, 0.045, 0.03];
    const piece = (across: Vec2, heights: Vec2, deep: number) =>
        box(material, [middle - deep, middle + deep], across, heights);
    piece([from, from + edge], [low, high], rim);
    piece([to - edge, to], [low, high], rim);
    piece([from, to], [low, low + edge], rim);
    piece([from, to], [high - edge, high], rim);
    for (let column = 1; column < columns; column++) {
        const at = from + ((to - from) * column) / columns;
        piece([at - bar / 2, at + bar / 2], [low, high], thin);
    }
    for (let row = 1; row < rows; row++) {
        const at = low + ((high - low) * row) / rows;
        piece([from, to], [at - bar / 2, at + bar / 2], thin);
    }
    const [[x0, z0], [x1, z1]] = [frame.point(middle, from + edge), frame.point(middle, to - edge)];
    const heading = alongHeading(frame);
    for (const facing of [1, -1])
        context.mesh.quad(
            'glass',
            [
                [x0, low + edge, z0],
                [x1, low + edge, z1],
                [x1, high - edge, z1],
                [x0, high - edge, z0],
            ],
            onCircle(heading, facing, 0),
        );
};

/** The way out: a doorway with glass beside and over it, a threshold down to the beach, and its door. */
const openWayOut = (site: Site, head: number): void => {
    const { context, frame, front, wayOut: bay, style, box, stop } = site;
    const { size, random } = context;
    box(style.wall, [front - 0.02, size + proud], bay, [-0.35, 0.012]);
    if (!style.glazing) return;

    const centre = middleOfSpan(bay);
    const half = Math.min(doorway.width, bay[1] - bay[0]) / 2;
    const opening: Vec2 = [centre - half, centre + half];
    const [columns, rows] = style.glazing.panes;
    glaze(site, bay, [doorway.height, head], [columns, Math.max(1, rows - 1)]);
    for (const beside of [
        [bay[0], opening[0]],
        [opening[1], bay[1]],
    ] as Vec2[]) {
        if (beside[1] - beside[0] < 0.05) continue;

        glaze(site, beside, [0, doorway.height], [1, 2]);
        stop(beside, true);
    }
    if (!style.door) return;

    const [x, z] = frame.point(front + thickness / 2, centre);
    const alongX = frame.axis === 'z';
    hangRoomDoor(
        context,
        {
            axis: alongX ? 'x' : 'z',
            at: alongX ? z : x,
            span: opening,
            height: doorway.height,
            half: 0.05,
            into: frame.endSide === 's' || frame.endSide === 'e' ? -1 : 1,
        },
        {
            style: style.door.style,
            initial: style.door.left,
            hingeAtStart: random.chance(0.5),
            stops: style.glazing.frame,
        },
    );
};

/** Piers, a sill and a lintel, and what stands in each bay. The shore builds on over them (`frontCeilingOf`). */
const raiseFront = (context: ChunkContext, seafront: Seafront, style: SeafrontStyle): void => {
    const { mesh, size, ceilingHeight: top } = context;
    const { frame, front, bays, wayOut } = seafront;
    const site: Site = {
        ...seafront,
        context,
        style,
        box: (material, depths, across, [low, high]) => {
            const rect = frame.rect(depths, across);
            mesh.box(material, [rect.x0, low, rect.z0], [rect.x1, high, rect.z1]);
        },
        stop: (across, ofGlass) => context.addWallCollider(frame.rect([front, size], across), ofGlass),
    };
    const wall: Vec2 = [front, size + proud];
    const [sill, head] = [style.heights[0], Math.min(style.heights[1], top - 0.12)];
    site.box(style.wall, wall, [0, size], [head, top]);
    const piers: Vec2[] = [[0, bays[0][0]], ...bays.map(([, end], bay): Vec2 => [end, bays[bay + 1]?.[0] ?? size])];
    for (const pier of piers) {
        site.box(style.wall, wall, pier, [-0.02, head]);
        site.stop(pier, false);
    }
    for (const bay of bays) {
        if (bay === wayOut) {
            openWayOut(site, head);
            continue;
        }
        if (sill > 0.05) site.box(style.wall, wall, bay, [-0.35, sill]);
        if (style.glazing) glaze(site, bay, [sill, head], style.glazing.panes);
        if (style.glazing || sill > 0.05) site.stop(bay, true);
    }
};

/** Sand the wind has carried in at the way out: a low tongue of it over the floor, thinning into the room. */
const blowSandIn = (context: ChunkContext, { side, frame, front, wayOut }: Seafront): void => {
    const { mesh, random } = context;
    const sand = beachBeyond(context, side);
    for (const [inwards, length, height] of [
        [0.1, 1.5, 0.05],
        [0.9, 1.7, 0.03],
        [2, 1.3, 0.016],
    ]) {
        const across = middleOfSpan(wayOut) + random.range(-0.35, 0.35);
        const [x, z] = frame.point(front - inwards, across);
        const breadth = length * random.range(0.5, 0.8);
        mesh.ellipsoid(sand, [x, 0, z], [length, height, breadth], [0, 1, 0], -alongHeading(frame), 14);
    }
};

/**
 * The room as it runs towards the sea, the floor before the way out kept clear. Previewed off any coast it runs towards a
 * solid wall, and there is no front to raise.
 */
const layTowardsSea = (context: ChunkContext, style: SeafrontStyle): Seafront => {
    const side = sides.find((each) => isSeafrontEdge(context, each));
    const towards = side ?? solidSides(context)[0] ?? 's';
    const frame = axisFrameTowards(towards);
    const { size } = context;
    const bays = baysOf(size, style);
    const wayOut = bays[style.wayOut];
    const front = size - thickness;
    if (side) context.placement.reserve(frame.rect([front - wayOutDepth, size], wayOut));
    return { side: towards, frame, front, isOnSea: side !== undefined, bays, wayOut };
};

/** What sets one room with its front on the sea apart: its front, and what it does with the view. */
type SeafrontRoom = {
    label: string;
    front: SeafrontStyle;
    furnish: (context: ChunkContext, seafront: Seafront) => void;
};

/** A room of `zone` with its front on the sea, laid only where that zone meets a beach (`WorldLayout.seafrontRoom`). */
export const seafrontRoom = (zone: ZoneId, { label, front, furnish }: SeafrontRoom): Archetype => ({
    zone,
    label,
    weight: 0,
    seafront: true,
    build: (context) => {
        context.raiseCeiling(frontCeilingOf(zone));
        const seafront = layTowardsSea(context, front);
        furnish(context, seafront);
        if (!seafront.isOnSea) return;

        blowSandIn(context, seafront);
        raiseFront(context, seafront, front);
        context.addSight(seafront.frame.point(seafront.front - 0.5, context.size / 2), 3, 'wondrous');
    },
});
