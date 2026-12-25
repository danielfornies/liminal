import { worldConfig } from '../design/worldConfig';
import { rectOf, rectsOverlap } from '../shared/rect';
import type { ChunkEdge } from '../types/chunk';
import type { Rect } from '../types/geometry';
import { type Side, sides } from '../types/world';
import { openSpanOf } from './edgeFrame';

export type PlacementOptions = {
    /** Clearance from the chunk border. */
    borderMargin?: number;
    /** Allow standing in front of openings, as columns may. */
    ignoreDoorways?: boolean;
    /** Sides whose doorway may be stood before, as a stair may that leaves a passage through to it. */
    passableDoorways?: readonly Side[];
    /**
     * Allow standing in the strip kept clear along open edges, but not in front of doors: for things that
     * belong against the border, such as cars nosed into bays, where the rest of the edge stays open.
     */
    ignoreOpenEdges?: boolean;
    /**
     * Allow standing on the floor a rounded corner would take, as structure laid before the furniture may:
     * the corner then rounds tighter or stays sharp (see `softening.ts`).
     */
    ignoreCorners?: boolean;
    /** Allow standing on a way through the room: for what stands beside one, or what the way goes round. */
    ignoreWays?: boolean;
};

type Doorway = { side: Side; rect: Rect; isOpenEdge: boolean };

const doorwayDepth = 2.2;
const openEdgeDepth = 1;

const doorwayRect = (side: Side, [start, end]: [number, number], depth: number): Rect => {
    const size = worldConfig.chunkSize;
    switch (side) {
        case 'n':
            return rectOf(start, 0, end, depth);
        case 's':
            return rectOf(start, size - depth, end, size);
        case 'w':
            return rectOf(0, start, depth, end);
        case 'e':
            return rectOf(size - depth, start, size, end);
    }
};

/** Tracks floor space taken by furniture and keeps doorways walkable. */
export class Placement {
    private readonly claimed: Rect[] = [];
    /** The floor the ways through the room run over. */
    private readonly ways: Rect[] = [];
    /** The floor the room's rounded corners will take, unless structure stands there first. */
    private readonly corners: Rect[] = [];
    private readonly doorways: Doorway[];

    constructor(edges: Record<Side, ChunkEdge>) {
        this.doorways = sides.flatMap((side) => {
            const span = openSpanOf(edges[side].shape);
            // An opening above or below the floor is reached by a stair, not across the floor in front of it.
            if (!span || Math.abs(edges[side].level) > 0.05) return [];

            const isOpen = edges[side].shape.kind === 'open';
            const padded: [number, number] = isOpen ? span : [span[0] - 0.4, span[1] + 0.4];
            const rect = doorwayRect(side, padded, isOpen ? openEdgeDepth : doorwayDepth);
            return [{ side, rect, isOpenEdge: isOpen }];
        });
    }

    isFree(rect: Rect, options: PlacementOptions = {}): boolean {
        const margin = options.borderMargin ?? 0.25;
        const size = worldConfig.chunkSize;
        if (rect.x0 < margin || rect.z0 < margin || rect.x1 > size - margin || rect.z1 > size - margin) return false;
        if (this.claimed.some((other) => rectsOverlap(rect, other))) return false;
        if (!options.ignoreWays && this.ways.some((other) => rectsOverlap(rect, other))) return false;
        if (!options.ignoreCorners && this.corners.some((other) => rectsOverlap(rect, other))) return false;
        if (options.ignoreDoorways) return true;

        return !this.doorways.some(
            (doorway) =>
                !(options.ignoreOpenEdges && doorway.isOpenEdge) &&
                !options.passableDoorways?.includes(doorway.side) &&
                rectsOverlap(rect, doorway.rect),
        );
    }

    /** Takes `rect` if it is free. */
    claim(rect: Rect, options: PlacementOptions = {}): boolean {
        if (!this.isFree(rect, options)) return false;

        this.claimed.push(rect);
        return true;
    }

    /** How many rects have been taken so far: where to read {@link takenSince} from. */
    get taken(): number {
        return this.claimed.length;
    }

    /** The rects taken since `taken` stood at `count`. */
    takenSince(count: number): readonly Rect[] {
        return this.claimed.slice(count);
    }

    /** Takes `rect` unconditionally, for structure that was decided before furniture. */
    reserve(rect: Rect): void {
        this.claimed.push(rect);
    }

    /** Keeps furniture off a way through the room. */
    reserveWay(rect: Rect): void {
        this.ways.push(rect);
    }

    /** Keeps furniture off the floor a rounded corner will take. */
    reserveCorner(rect: Rect): void {
        this.corners.push(rect);
    }
}
