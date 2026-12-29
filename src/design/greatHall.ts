import type { Vec2 } from '../types/geometry';
import { type Side, sides } from '../types/world';

/** How many rooms wide and deep the hall of the lion is, where it is as large as it comes. */
export const greatHallRooms = 3;

/** A room of the hall of the lion: which way the lion looks and, in the greatest hall, the room's `cell`, from its north-west one. */
export type HallPlace = { looks: Side; cell?: Vec2 };

/**
 * The `variant` that tells a room of the hall of the lion its place. Variants count along `sides`. The first four are those of the
 * smaller halls, whose rooms know their place by the sides the hall runs on past.
 */
export const hallVariantOf = ({ looks, cell }: HallPlace): number =>
    sides.indexOf(looks) + (cell ? sides.length * (1 + cell[0] + greatHallRooms * cell[1]) : 0);

/** The place a `variant` tells a room of the hall of the lion: the inverse of {@link hallVariantOf}. */
export const hallPlaceOf = (variant: number): HallPlace => {
    const looks = sides[variant % sides.length];
    const place = Math.floor(variant / sides.length) - 1;
    return place < 0 ? { looks } : { looks, cell: [place % greatHallRooms, Math.floor(place / greatHallRooms)] };
};
