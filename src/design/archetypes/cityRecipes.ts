import type { ChunkContext } from '../../construction/ChunkContext';
import { addDropCeiling } from '../../construction/elements/vaults';
import { addParkedCar } from '../../construction/props/car';
import { hash, SeededRandom } from '../../shared/random';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { pieceOf } from '../artworks';
import { wingRandom } from '../moods';
import { solidSides } from './recipes';

/**
 * Helpers the city and sprawl rooms share. Every room keeps a ring of floor clear round the chunk, so each
 * opening can reach every other whatever stands inside; deeper structure only leans on walls that are solid.
 */

/** The floor inside a ring `margin` metres wide, left clear all round the chunk. */
export const innerRect = (context: ChunkContext, margin = 2): Rect =>
    rectOf(margin, margin, context.size - margin, context.size - margin);

/** How low a close room's ceiling comes down now and then, in metres: a hand or two over a head. */
const crushingCeiling: Vec2 = [2.4, 2.55];

/**
 * Drops the ceiling to `height` over the whole chunk, so the room is low and close, and returns where the
 * ceiling is now. As often as `crushing` says it comes down to {@link crushingCeiling} instead, drawn from a
 * stream of its own. Where a stair climbs through the room the real ceiling stays.
 */
export const lowerCeiling = (context: ChunkContext, height: number, crushing = 0): number => {
    if (context.stairwells.length || context.ceilingHoles.length) return context.ceilingHeight;

    const { worldSeed, coordinates, record } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'crushing'));
    const low = random.chance(crushing) ? random.range(...crushingCeiling) : height;
    if (low >= context.ceilingHeight) return context.ceilingHeight;

    addDropCeiling(context, rectOf(0, 0, context.size, context.size), low);
    context.dropCeiling(low);
    return low;
};

/** Claims the floor `half` either side of `position` (a number, or half the width and depth), true if it was free. */
export const claimSpot = (context: ChunkContext, position: Vec2, half: number | Vec2, borderMargin = 0.25): boolean => {
    const [halfX, halfZ] = typeof half === 'number' ? [half, half] : half;
    return context.placement.claim(rectAround(position, halfX, halfZ), { borderMargin });
};

/**
 * Tries `attempts` spots in `area`, asking `place` to draw something at each one whose footprint (`half`)
 * is free, until `count` have gone down. Returns how many did.
 */
export const scatterIn = (
    context: ChunkContext,
    area: Rect,
    count: number,
    half: number | Vec2,
    place: (position: Vec2) => void,
    attempts = count * 6,
): number => {
    let placed = 0;
    for (let attempt = 0; attempt < attempts && placed < count; attempt++) {
        const position: Vec2 = [context.random.range(area.x0, area.x1), context.random.range(area.z0, area.z1)];
        if (!claimSpot(context, position, half)) continue;

        place(position);
        placed++;
    }
    return placed;
};

/**
 * The strip `depth` deep along the inside of the edge at `side`, between `from` and `to` along it, standing
 * `inset` metres off the wall (a raised strip's guard must not lie on the chunk's border).
 */
export const sideStrip = (
    context: ChunkContext,
    side: Side,
    depth: number,
    [from, to]: Vec2 = [0, context.size],
    inset = 0,
): Rect => {
    const { size } = context;
    switch (side) {
        case 'n':
            return rectOf(from, inset, to, inset + depth);
        case 's':
            return rectOf(from, size - inset - depth, to, size - inset);
        case 'w':
            return rectOf(inset, from, inset + depth, to);
        case 'e':
            return rectOf(size - inset - depth, from, size - inset, to);
    }
};

/** A random wall of the room with no opening in it, if it has one. */
export const randomSolidSide = (context: ChunkContext): Side | undefined => {
    const solid = solidSides(context);
    return solid.length ? context.random.pick(solid) : undefined;
};

/** The turns that face into the room from `side`. */
export const facingInto = (side: Side): 0 | 1 | 2 | 3 => ({ n: 0, e: 3, s: 2, w: 1 })[side] as 0 | 1 | 2 | 3;

/** A point `depth` out from the wall at `side`, `along` it. */
export const pointOnSide = (context: ChunkContext, side: Side, along: number, depth: number): Vec2 => {
    const { size } = context;
    switch (side) {
        case 'n':
            return [along, depth];
        case 's':
            return [along, size - depth];
        case 'w':
            return [depth, along];
        case 'e':
            return [size - depth, along];
    }
};

/** Keeps `area` free of anything placed later, widened by `margin`. */
export const keepClear = (context: ChunkContext, area: Rect, margin = 0): void =>
    context.placement.reserve(expandRect(area, margin));

/**
 * Claims `width` of floor along the wall at `side`, `depth` deep, centred on `along`, and returns the
 * placement of something standing `originDepth` off the wall facing into the room; nothing if it is taken.
 */
export const claimAlongSide = (
    context: ChunkContext,
    side: Side,
    along: number,
    width: number,
    depth: number,
    originDepth: number,
): PropPlacement | undefined => {
    const strip = sideStrip(context, side, depth, [along - width / 2, along + width / 2]);
    if (!context.placement.claim(strip, { borderMargin: 0 })) return undefined;

    return { position: pointOnSide(context, side, along, originDepth), turns: facingInto(side) };
};

/**
 * A sculpted animal (or a pair of them, as at a gate) standing at `position` facing `turns`, on whatever is
 * under it at `elevation`, if one fits the room and its floor is free. Returns whether it went up.
 */
export const placeBeast = (
    context: ChunkContext,
    position: Vec2,
    turns: PropPlacement['turns'],
    options: { elevation?: number; pair?: boolean; reserved?: boolean } = {},
): boolean => {
    const piece = pieceOf(context, context.random, options.pair ? 'animalPair' : 'animal');
    if (!piece) return false;

    const footprint = rectAround(position, piece.half[0] + 0.2, piece.half[1] + 0.2);
    if (!options.reserved && !context.placement.claim(footprint, { borderMargin: 0.1 })) return false;

    piece.draw({ position, turns, ...(options.elevation ? { elevation: options.elevation } : {}) });
    return true;
};

/** A sculpted animal somewhere in `area`, trying `attempts` spots; returns whether one went up. */
export const placeBeastIn = (
    context: ChunkContext,
    area: Rect,
    options: { pair?: boolean; attempts?: number } = {},
): boolean => {
    for (let attempt = 0; attempt < (options.attempts ?? 8); attempt++) {
        const position: Vec2 = [context.random.range(area.x0, area.x1), context.random.range(area.z0, area.z1)];
        if (placeBeast(context, position, context.random.pick([0, 1, 2, 3] as const), options)) return true;
    }
    return false;
};

/** Draws something exactly as every other room of the wing draws it, `salt` naming what it is. */
export const alikeInWing = (context: ChunkContext, salt: string, draw: () => void): void =>
    context.withRandom(wingRandom(context.info, `${salt}Look`), draw);

/**
 * What has become of the cars in each stretch of streets or car park: parked as anywhere, every place taken and every
 * car under a dust sheet, the same car over and over, or hardly a car left.
 */
export const carIdeaOf = ({ info }: ChunkContext): 'usual' | 'shrouded' | 'sameCar' | 'deserted' =>
    wingRandom(info, 'carIdea').weighted({ usual: 3, shrouded: 1.5, sameCar: 1.5, deserted: 1 });

/** Parks a car at `placement` as the stretch would have it (see {@link carIdeaOf}). */
export const parkCar = (context: ChunkContext, placement: PropPlacement): void => {
    const { random, info } = context;
    const idea = carIdeaOf(context);
    const look = idea === 'sameCar' ? wingRandom(info, 'sameCarLook') : random;
    addParkedCar(context, placement, look, idea === 'shrouded' ? 1 : undefined);
};
