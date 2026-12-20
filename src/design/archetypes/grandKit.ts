import type { ChunkContext } from '../../construction/ChunkContext';
import { type BacklitGlass, type DaylightLayout, letDaylightIn } from '../../construction/elements/backlit';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { alongWall, anyWay, claimFreeSpot } from './recipes';

/** The whole chunk as one room. */
export const fullRect = (context: ChunkContext): Rect => ({ x0: 0, z0: 0, x1: context.size, z1: context.size });

/**
 * With odds `chance`, lets the day in through the room's solid walls (see `letDaylightIn`), and says whether
 * it did, so the room can leave out most of its lamps. Call it before any lamp goes up.
 */
export const maybeDaylight = (
    context: ChunkContext,
    chance: number,
    options: {
        walls?: number;
        glass?: BacklitGlass | readonly BacklitGlass[];
        layout?: DaylightLayout;
        layouts?: Partial<Record<DaylightLayout, number>>;
        frame?: MaterialKey;
        strength?: number;
        /** How high the glass reaches, when the ceiling is higher. */
        top?: number;
        /** The only walls to glaze. */
        sides?: readonly Side[];
    } = {},
): boolean => {
    const { random } = context;
    if (!random.chance(chance)) return false;

    const glass = Array.isArray(options.glass)
        ? random.pick(options.glass as BacklitGlass[])
        : (options.glass as BacklitGlass | undefined);
    return letDaylightIn(context, random, { ...options, glass }) > 0;
};

/**
 * Up to `count` things set down on free floor with `clearance` about each, anywhere in any attitude: `place`
 * gets the spot as a placement. Returns how many went in.
 */
export const scatter = (
    context: ChunkContext,
    count: number,
    half: Vec2,
    place: (placement: PropPlacement) => void,
    clearance = 0.5,
): number => {
    let placed = 0;
    for (let item = 0; item < count; item++) {
        const position = claimFreeSpot(context, context.random, half, { clearance, margin: 1.2 });
        if (!position) break;

        place(anyWay(context.random, position));
        placed++;
    }
    return placed;
};

/** `place` along every solid wall of the room, `spacing` apart, wherever `footprint` (along the wall, out from it) is free. */
export const alongSolidWalls = (
    context: ChunkContext,
    spacing: number,
    footprint: Vec2,
    place: (position: Vec2, turns: QuarterTurns, side: Side) => void,
    only: readonly Side[] = sides,
    originDepth?: number,
): void => {
    for (const side of only) {
        if (context.info.edges[side].shape.kind !== 'wall') continue;

        alongWall(context, side, spacing, footprint, (position, turns) => place(position, turns, side), originDepth);
    }
};

/** Raised floor `height` over `rect`, a step or two up from its neighbours: walked on, never guarded. */
export const addTier = (
    context: ChunkContext,
    rect: Rect,
    height: number,
    material: MaterialKey,
    borderMargin?: number,
): boolean => {
    if (!context.clearOfStairs(rect) || !context.placement.claim(rect, { borderMargin })) return false;

    context.mesh.box(material, [rect.x0, 0, rect.z0], [rect.x1, height, rect.z1], ['bottom']);
    context.addFloorRegion(rect, height);
    return true;
};
