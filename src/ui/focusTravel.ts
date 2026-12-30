import type { Vec2 } from '../types/geometry';

export type Heading = 'up' | 'down' | 'left' | 'right';

type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

const ways = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const satisfies Record<Heading, Vec2>;

/** How much further off something counts for each pixel it lies aside of the way asked for. */
const asideWeight = 2.5;

const middleOf = ({ left, right, top, bottom }: Box): Vec2 => [(left + right) / 2, (top + bottom) / 2];

/** The pixels between two stretches of a line, or none where they overlap. */
const gapBetween = (from: Vec2, to: Vec2): number => Math.max(0, to[0] - from[1], from[0] - to[1]);

/**
 * Which of `boxes` lies next in the way asked for from the box `from`, as an index, or undefined at the edge. What lies
 * straight ahead comes before what is nearer but aside, and left and right never leave the row.
 */
export const nextIn = (heading: Heading, from: Box, boxes: readonly Box[]): number | undefined => {
    const [dx, dy] = ways[heading];
    const [x, y] = middleOf(from);
    let nearest: { index: number; distance: number } | undefined;
    boxes.forEach((box, index) => {
        const [toX, toY] = middleOf(box);
        const ahead = (toX - x) * dx + (toY - y) * dy;
        if (ahead <= 1) return;

        const aside = dx
            ? gapBetween([from.top, from.bottom], [box.top, box.bottom])
            : gapBetween([from.left, from.right], [box.left, box.right]);
        // Along a row it stays in the row; from row to row it may come out aside.
        if (dx && aside) return;

        const drift = dx ? Math.abs(toY - y) : Math.abs(toX - x);
        const distance = ahead + aside * asideWeight + drift * 0.1;
        if (!nearest || distance < nearest.distance) nearest = { index, distance };
    });
    return nearest?.index;
};
