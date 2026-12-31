import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { type RaisedOpening, raisedOpenings, wallFrame } from '../../construction/elements/levels';
import { addEdgeGuard, type GuardOptions } from '../../construction/elements/organic';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, middleOfSpan } from '../../shared/math';
import { rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, sides } from '../../types/world';
import { type StairLook, stairOf } from '../stairLooks';
import { buildStairHall, raisedOpeningWithin } from './levels';

/**
 * One flight straight from the floor to a platform before a doorway a storey up: the stair a temple, a steep lane and a
 * sewer have in common, each built round it in its own way.
 */

/** Steps and platforms are laid before the furniture, and may stand against the walls. */
export const structure = { borderMargin: -1, ignoreCorners: true };

/** The tread of the wide flight, and how far the floor before the doorway reaches out from its wall. */
export const flightTread = 0.32;
export const headDepth = 3.4;
/** Metres up a doorway may be for one straight flight to reach it with floor left at its foot. */
export const flightReach: Vec2 = [1.2, 5.2];

/** The ground a wide flight up to `opening` stands on: the platform before the doorway and the steps below it. */
const flightGround = (
    context: ChunkContext,
    { side, level, span }: RaisedOpening,
    { width, shift, beyond }: { width: number; shift: number; beyond: number },
) => {
    const { size } = context;
    const middle = clamp(middleOfSpan(span) + shift, width / 2 + 2.4, size - width / 2 - 2.4);
    const along: Vec2 = [
        Math.max(0, Math.min(span[0] - 0.4, middle - width / 2 - beyond)),
        Math.min(size, Math.max(span[1] + 0.4, middle + width / 2 + beyond)),
    ];
    const frame = wallFrame(side);
    const run = flightLength(level, flightTread);
    return {
        frame,
        width,
        middle,
        along,
        run,
        platform: frame.rect(along, [-0.1, headDepth]),
        steps: frame.rect([middle - width / 2 - 0.3, middle + width / 2 + 0.3], [headDepth, headDepth + run + 0.4]),
    };
};

/**
 * Whether the platform at the head of a flight shuts no way out beside it. Under the sky a side open all along its length
 * may lose the corner the platform stands in, as it does to a terrace.
 */
const headIsClear = (context: ChunkContext, { side }: RaisedOpening, platform: Rect): boolean => {
    if (context.placement.isFree(platform, structure)) return true;
    if (!context.isOutdoor) return false;

    const isFar = side === 's' || side === 'e';
    return sides.every((each) => {
        const { shape } = context.info.edges[each];
        const span = each === side || each === oppositeSide[side] || shape.kind === 'open' ? null : openSpanOf(shape);
        return !span || (isFar ? span[1] < context.size - headDepth - 0.4 : span[0] > headDepth + 0.4);
    });
};

/** Whether a wide flight to `opening` stands clear of the doorways, and of the floor before every other raised one. */
const flightFits = (
    context: ChunkContext,
    opening: RaisedOpening,
    { platform, steps }: ReturnType<typeof flightGround>,
): boolean => {
    const others = raisedOpenings(context)
        .filter((other) => other.side !== opening.side)
        .map(({ side, span }) => wallFrame(side).rect([span[0] - 0.6, span[1] + 0.6], [0, headDepth]));
    // With two more to reach, the hall keeps its floor for their stairs.
    return (
        others.length < 2 &&
        context.placement.isFree(steps, structure) &&
        headIsClear(context, opening, platform) &&
        ![platform, steps].some((rect) => others.some((other) => rectsOverlap(rect, other)))
    );
};

/**
 * The widest flight to `opening` that fits the room, of the `widths` it may have: narrower, or moved along its wall, or with less of
 * its platform either side, where a doorway stands too near.
 */
export const layFlight = (
    context: ChunkContext,
    opening: RaisedOpening,
    widths: readonly number[] = [clamp(opening.span[1] - opening.span[0] + 2.4, 5.5, 8), 4.4],
) =>
    widths
        .flatMap((width) =>
            [1.5, 0.3].flatMap((beyond) =>
                [0, 1.5, -1.5, 3, -3].map((shift) => flightGround(context, opening, { width, shift, beyond })),
            ),
        )
        .find((ground) => flightFits(context, opening, ground));

export type FlightGround = NonNullable<ReturnType<typeof layFlight>>;

/**
 * The doorway and the ground of the one flight a room is built round, where a single doorway stands within its reach.
 * Anywhere else it builds the zone's stair hall in the room's place, and returns nothing.
 */
export const layOnlyFlight = (
    context: ChunkContext,
    widths: readonly number[],
): { opening: RaisedOpening; ground: FlightGround } | undefined => {
    const opening = raisedOpeningWithin(context, flightReach);
    const ground = opening && raisedOpenings(context).length === 1 ? layFlight(context, opening, widths) : undefined;
    if (opening && ground) return { opening, ground };

    buildStairHall(context);
    return undefined;
};

/** The platform at the head of a way up, of `stone`, guarded all along its front but where the way comes up, `open` along its wall. */
export const layHead = (
    context: ChunkContext,
    { level }: RaisedOpening,
    { frame, along, platform }: FlightGround,
    { stone, guard, open }: { stone: MaterialKey; guard: GuardOptions; open: Vec2 },
): void => {
    context.mesh.box(stone, [platform.x0, 0, platform.z0], [platform.x1, level, platform.z1], ['bottom']);
    context.addFloorRegion(platform, level);
    context.addBoxCollider(platform, { bottom: 0, top: level - 0.02 });
    context.placement.reserve(platform);
    for (const [index, at] of along.entries()) {
        const corner = frame.point(at, headDepth);
        addEdgeGuard(context, corner, frame.point(open[index], headDepth), level, guard);
        if (at > 0.01 && at < context.size - 0.01) addEdgeGuard(context, frame.point(at, 0), corner, level, guard);
    }
};

/** The flight itself up to the platform, of `stone`, guarded as the stair's `look` has it. */
export const laySteps = (
    context: ChunkContext,
    { level }: RaisedOpening,
    { frame, width, middle, run }: FlightGround,
    { stone, look }: { stone: MaterialKey; look: StairLook },
): void => {
    addFlight(context, {
        ...stairOf(look),
        material: stone,
        sideMaterial: stone,
        start: frame.point(middle, headDepth + run),
        heading: frame.heading + Math.PI,
        width,
        from: 0,
        to: level,
        tread: flightTread,
        left: look.guard,
        right: look.guard,
    });
};

/** Builds the flight on its `ground`, and the platform at its head, all of `stone`. */
export const buildFlight = (
    context: ChunkContext,
    opening: RaisedOpening,
    ground: FlightGround,
    { stone, look }: { stone: MaterialKey; look: StairLook },
): void => {
    const { width, middle } = ground;
    const open: Vec2 = [middle - width / 2, middle + width / 2];
    layHead(context, opening, ground, { stone, guard: look.guard, open });
    laySteps(context, opening, ground, { stone, look });
};

/** How far a great step stands out from the flight beneath it, so no two faces lie at one depth. */
const proud = 0.015;

/** The steps of the flight, from the foot up: the top of each, and how far from the doorway's wall its front and back are. */
export const stepsOf = (
    { level }: RaisedOpening,
    { run }: FlightGround,
): { top: number; front: number; back: number }[] => {
    const count = Math.round(run / flightTread);
    return Array.from({ length: count }, (_, step) => ({
        top: (level * (step + 1)) / count,
        front: headDepth + run - step * flightTread,
        back: headDepth + run - (step + 1) * flightTread,
    }));
};

/**
 * Steps as tall as a seat laid over the flight, from `across[0]` to `across[1]` along its wall, `count` of them, each as
 * high at its front as the flight is at its back. Calls `finish` with each one's `top` and the `foot`
 * it rises from, the lowest first. Nobody climbs them.
 */
export const layGreatSteps = (
    context: ChunkContext,
    { level }: RaisedOpening,
    { frame, run }: FlightGround,
    { across, count, stone }: { across: Vec2; count: number; stone: MaterialKey },
    finish: (step: { rect: Rect; foot: number; top: number; front: number; back: number }) => void,
): void => {
    const steps = Math.round(run / flightTread);
    let foot = 0;
    for (let step = 0; step < count; step++) {
        const [front, back] = [step, step + 1].map((at) => headDepth + run * (1 - at / count) + proud);
        // As high as the highest step it lies over, so none shows behind it.
        const top = (level * Math.ceil(((step + 1) * steps) / count - 1e-6)) / steps + proud;
        const rect = frame.rect(across, [back, front]);
        context.mesh.box(stone, [rect.x0, 0, rect.z0], [rect.x1, top, rect.z1], ['bottom']);
        context.addBoxCollider(rect, { bottom: 0, top });
        finish({ rect, foot, top, front, back });
        foot = top;
    }
};
