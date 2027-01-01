/**
 * The grid the streets of an estate are ruled by where they all join up, in chunks, for the streets of home above all
 * (`hillEstate.ts` lays every estate by it, and `homeRailway.ts` the one railway of those streets).
 */
export const streetPlan = {
    /** From one street to the next, and from one side street to the next. */
    blocks: { across: 2, along: 6 },
    /** How far along and across its streets the grid is shifted, so that the home stands on a plot between two of them. */
    shift: { along: 2, across: 1 },
    /** One street in so many is the avenue. */
    avenueEvery: 3,
    /** The first row from the avenue that a railway may run along, which neither of the streets beside it is. */
    railway: 3,
} as const;
