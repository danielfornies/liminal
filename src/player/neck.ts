import type { Vec2 } from '../types/geometry';

/** How the head of someone on their feet bends, in radians from the horizon. */
export const neckConfig = {
    /** The furthest it bends back. */
    up: 1.45,
    /** The furthest it bends over an open drop, as far as leaning on a rail. */
    overDrop: 1.35,
    /** The least it bends down, however much the view takes in below its middle. */
    leastDown: Math.PI / 4,
    /** How long before the end of its reach the head begins to grow heavy. */
    heavyFrom: 0.3,
    /** How quickly it comes up again from further down than it may stay, as a share of the way a second. */
    comesUp: 3,
    /**
     * An open drop: how far ahead of the body it is felt for, how far down it falls at the least, and how near the two points on
     * the way there a rail or a wall may stand before it is no longer open, in metres.
     */
    drop: { ahead: 0.6, deep: 2.5, feels: 0.16 },
} as const;

/**
 * How far down the head bends on foot, below the horizon, for a view of `fieldOfView` degrees from top to bottom: until the
 * lower edge of the view comes to where the feet would be, since there are none to see.
 */
export const lowestOnFoot = (fieldOfView: number): number =>
    Math.max(neckConfig.leastDown, ((180 - fieldOfView) * Math.PI) / 360);

/**
 * Where a head at `angle` comes to when asked to turn `by`, between the two ends of its `reach`. Near the end it is turned
 * towards it grows heavy and slows, and never quite gets there. However the turn is cut into frames, it ends in the same place.
 */
export const bentTo = (angle: number, by: number, reach: Readonly<Vec2>): number => {
    const way = Math.sign(by);
    const end = way < 0 ? reach[0] : reach[1];
    const left = (end - angle) * way;
    if (left <= 0) return angle;

    const { heavyFrom } = neckConfig;
    const freely = Math.max(0, left - heavyFrom);
    const asked = Math.abs(by);
    if (asked <= freely) return angle + by;

    return end - way * Math.min(left, heavyFrom) * Math.exp(-(asked - freely) / heavyFrom);
};
