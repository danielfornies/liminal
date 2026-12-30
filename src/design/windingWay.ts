import { clamp, lerp } from '../shared/math';

/**
 * The way down a cliff that is wound down, in the shape of the ground itself: legs of one path laid back and forth across the
 * face, each under the last, and level at every turn. It is the same all along the shore, so it is a net of ways rather than
 * one: a turn is shared by the ways on both sides of it, and whoever goes down may come up somewhere else.
 */
export const windingWay = {
    /** How many legs it has, how `wide` each is, and how far apart the turns are along the shore, each level so far either way. */
    legs: 4,
    wide: 2.6,
    turns: 18,
    level: 1.9,
    /** How far the rock runs out from the brink to the first leg, from each leg to the one under it, and from the last to its foot. */
    rock: { first: 2.2, between: 2.6, last: 3.6 },
    /** How high over the sea the last leg comes to its end. */
    lowest: 5.6,
} as const;

/** How far from the brink a leg lies, at its edge towards the rock and at its edge towards the sea. */
export const legAcross = (leg: number): readonly [number, number] => {
    const { wide, rock } = windingWay;
    const from = rock.first + leg * (wide + rock.between);
    return [from, from + wide];
};

/** How far the whole face runs out, from its brink to its foot. */
export const windingFace = legAcross(windingWay.legs - 1)[1] + windingWay.rock.last;

/** How much of the way down a leg has come `along` the shore, from 0 at the brink to 1 where the last ends. */
export const downBy = (leg: number, along: number): number => {
    const { legs, turns, level } = windingWay;
    const turn = along / turns;
    // From 0 at every second turn to 1 at those between them.
    const over = 1 - Math.abs((((turn % 2) + 2) % 2) - 1);
    const share = clamp((over * turns - level) / (turns - 2 * level), 0, 1);
    return (leg + (leg % 2 ? 1 - share : share)) / legs;
};

/** Where the ground of the face lies: how far down the way it is, and past the last leg how far on it is to the foot. */
export const windingDown = (along: number, across: number): { down: number; toFoot: number } => {
    const { legs, wide, rock } = windingWay;
    if (across <= 0) return { down: 0, toFoot: 0 };

    const past = across - rock.first;
    if (past < 0) return { down: downBy(0, along) * (across / rock.first), toFoot: 0 };

    const leg = Math.min(legs - 1, Math.floor(past / (wide + rock.between)));
    const over = across - legAcross(leg)[1];
    const down = downBy(leg, along);
    if (over <= 0) return { down, toFoot: 0 };
    if (leg === legs - 1) return { down, toFoot: Math.min(1, over / rock.last) };

    return { down: lerp(down, downBy(leg + 1, along), over / rock.between), toFoot: 0 };
};

/** Whether anyone walks at a point of the face: on a leg, or at a turn between two. */
export const isOnWay = (along: number, across: number): boolean => {
    const { legs, wide, rock } = windingWay;
    const past = across - rock.first;
    if (past < 0) return across > 0 && downBy(0, along) < 0.02;

    const leg = Math.floor(past / (wide + rock.between));
    if (leg >= legs) return false;
    if (across <= legAcross(leg)[1]) return true;

    return leg + 1 < legs && downBy(leg + 1, along) - downBy(leg, along) < 0.02;
};
