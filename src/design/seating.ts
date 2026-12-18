import type { ChunkContext } from '../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import type { SeededRandom } from '../shared/random';
import { expandRect, rectAround, rectCenter } from '../shared/rect';
import type { PropPlacement, QuarterTurns, Rect, Vec2 } from '../types/geometry';
import { type FloorRegion, type Side, sides } from '../types/world';
import { footprintOf, turnsToward } from './archetypes/recipes';

/**
 * Where seats go when nothing else decides: somewhere one would want to sit. A chair is put where it
 * looks at something: out over the water, at a statue or a painting, at a television; failing that, its
 * back to a wall, looking into the room. Only then anywhere, facing the middle. A seat is never set down
 * facing a wall a step away, or with its back to the only thing worth seeing.
 */

/** What a seat could be turned to. */
type ViewKind = 'water' | 'sight' | 'wall';

/** How much each kind of view draws a seat, when the room has one. */
const viewWeights: Record<ViewKind, number> = { water: 3, sight: 2, wall: 1 };

/** How far back from what it looks at a seat stands: from the water's edge, or from a sight's own reach. */
const viewDistance = { water: [0.9, 1.8] as Vec2, sight: [1.6, 3] as Vec2 };

/** Room left round a seat by the water: the side towards the pool is the open walk along its edge. */
const waterClearance = 0.25;

/** Quarter turns and a free turn on top of them that point a prop's front (+z) along `direction`. */
export const facingAlong = ([dx, dz]: Vec2): Pick<PropPlacement, 'turns' | 'pose'> => {
    const turns = turnsToward([dx, dz]);
    const angle = Math.atan2(dx, dz) - (turns * Math.PI) / 2;
    const yaw = Math.atan2(Math.sin(angle), Math.cos(angle));
    return Math.abs(yaw) < 0.02 ? { turns } : { turns, pose: { yaw } };
};

/** The floor a prop of `size` covers once placed: exact when square to the grid, or the circle round it. */
const coverOf = (placement: PropPlacement, size: Vec2): Rect =>
    placement.pose?.yaw ? rectAround(placement.position, Math.hypot(...size) / 2) : footprintOf(placement, size);

/** Takes the floor `placement` covers, if nothing stands there and it leaves `clearance` to walk round it. */
const claim = (context: ChunkContext, placement: PropPlacement, size: Vec2, clearance: number): boolean => {
    const cover = coverOf(placement, size);
    if (!context.isClear(expandRect(cover, 0.1)) || !context.placement.isFree(expandRect(cover, clearance)))
        return false;

    context.placement.reserve(cover);
    return true;
};

/** The pools of the room worth sitting by, widest first: each basin, not the steps down into it. */
const poolsOf = (context: ChunkContext): FloorRegion[] =>
    context.waterFloors
        .filter((region) => (region.x1 - region.x0) * (region.z1 - region.z0) > 2.5)
        .sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0));

/** A seat by `pool`, `gap` metres back from its edge, looking straight across it. */
const byWater = (random: SeededRandom, pool: FloorRegion, gap: number): PropPlacement => {
    const center = rectCenter(pool);
    if (pool.polygon) {
        const angle = random.range(0, Math.PI * 2);
        const radius = Math.max(pool.x1 - pool.x0, pool.z1 - pool.z0) / 2 + gap;
        const position: Vec2 = [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius];
        return { position, ...facingAlong([-Math.cos(angle), -Math.sin(angle)]) };
    }
    const side = random.pick(sides);
    const [nx, , nz] = wallFaceNormal(side);
    const along = nz ? random.range(pool.x0 + 0.4, pool.x1 - 0.4) : random.range(pool.z0 + 0.4, pool.z1 - 0.4);
    // Outside the side of the basin that faces the way `side` does, looking back in.
    const edge = { n: pool.z0, s: pool.z1, w: pool.x0, e: pool.x1 }[side];
    const position: Vec2 = nz ? [along, edge - nz * gap] : [edge - nx * gap, along];
    return { position, turns: turnsToward([nx, nz]) };
};

/** A seat some way off a sight, on the side towards the middle of the room, looking at it. */
const bySight = (context: ChunkContext, random: SeededRandom, depth: number): PropPlacement | undefined => {
    if (!context.sights.length) return undefined;

    const sight = random.pick(context.sights);
    const middle = context.size / 2;
    const toMiddle = Math.atan2(middle - sight.position[1], middle - sight.position[0]);
    const angle = toMiddle + random.range(-0.9, 0.9);
    const distance = sight.radius + random.range(...viewDistance.sight) + depth / 2;
    const position: Vec2 = [
        sight.position[0] + Math.cos(angle) * distance,
        sight.position[1] + Math.sin(angle) * distance,
    ];
    return { position, ...facingAlong([-Math.cos(angle), -Math.sin(angle)]) };
};

/**
 * Sides of the chunk with a wall to set a back against: indoors its walls and the walls beside its doors,
 * outdoors the façades along it.
 */
const wallSides = (context: ChunkContext): Side[] =>
    sides.filter((side) => {
        const kind = context.info.edges[side].shape.kind;
        return kind === 'wall' || (kind === 'door' && !context.isOutdoor);
    });

/** A piece of `size` with its back to one of the chunk's walls, looking into the room. */
export const againstAWall = (
    context: ChunkContext,
    random: SeededRandom,
    size: Vec2,
    clearance = 0.3,
): PropPlacement | undefined => {
    const walls = wallSides(context);
    if (!walls.length) return undefined;

    for (let attempt = 0; attempt < 6; attempt++) {
        const side = random.pick(walls);
        const along = random.range(1 + size[0] / 2, context.size - 1 - size[0] / 2);
        const [x, , z] = wallFacePoint(side, along, 0, size[1] / 2 + 0.04);
        const [nx, , nz] = wallFaceNormal(side);
        const placement: PropPlacement = { position: [x, z], turns: turnsToward([nx, nz]) };
        const cover = footprintOf(placement, size);
        // Room in front and beside it to walk up to it; behind it is the wall.
        const around = expandRect(cover, clearance);
        const edge = context.size - 0.06;
        const front = {
            x0: Math.max(around.x0, 0.06),
            z0: Math.max(around.z0, 0.06),
            x1: Math.min(around.x1, edge),
            z1: Math.min(around.z1, edge),
        };
        if (!context.isClear(cover) || !context.placement.isFree(front, { borderMargin: 0.05 })) continue;

        context.placement.reserve(cover);
        return placement;
    }
    return undefined;
};

/**
 * Somewhere to set down a seat of `size` (width along its x, depth along its z) that faces something worth
 * facing, as {@link seating} describes, with `clearance` left to walk round it; nothing when the room has
 * no such place free.
 */
export const placeSeat = (
    context: ChunkContext,
    random: SeededRandom,
    size: Vec2,
    clearance = 0.6,
): PropPlacement | undefined => {
    const pools = poolsOf(context);
    const weights: Partial<Record<ViewKind, number>> = {};
    if (pools.length) weights.water = viewWeights.water;
    if (context.sights.length) weights.sight = viewWeights.sight;
    if (wallSides(context).length) weights.wall = viewWeights.wall;
    if (!Object.keys(weights).length) return undefined;

    for (let attempt = 0; attempt < 12; attempt++) {
        const kind = random.weighted(weights);
        if (kind === 'wall') {
            const placement = againstAWall(context, random, size, clearance);
            if (placement) return placement;
            continue;
        }
        const placement =
            kind === 'water'
                ? byWater(random, pools[0], random.range(...viewDistance.water) + size[1] / 2)
                : bySight(context, random, size[1]);
        if (placement && claim(context, placement, size, kind === 'water' ? waterClearance : clearance))
            return placement;
    }
    return undefined;
};

/** Which way a piece at `position` faces to look at the middle of the room, in quarter turns. */
export const turnsToMiddle = (context: ChunkContext, [x, z]: Vec2): QuarterTurns =>
    turnsToward([context.size / 2 - x, context.size / 2 - z]);
