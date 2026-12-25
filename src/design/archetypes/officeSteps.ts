import type { ChunkContext } from '../../construction/ChunkContext';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addTroffer } from '../../construction/elements/lighting';
import { polar } from '../../construction/elements/organic';
import { addDrawerBlock, addOpenDrawer, drawerFace } from '../../construction/props/officeHallProps';
import type { Vec2 } from '../../types/geometry';
import { solidForms, stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { raisedCeiling } from './levels';
import { turnsToward } from './recipes';
import { buildFlight, type FlightGround, headDepth, layOnlyFlight } from './straightFlight';

/** The way left up between the cabinets. */
const aisle = 2.2;

/**
 * Filing cabinets up both sides of the flight, each rank of them one drawer higher than the rank before. One drawer in all of
 * them is open.
 */
const bankCabinets = (context: ChunkContext, { level }: RaisedOpening, ground: FlightGround): void => {
    const { random } = context;
    const { frame, middle, width, run } = ground;
    const ranks = Math.round(level / drawerFace[1]);
    const wide = Math.floor((width - aisle) / 2 / drawerFace[0]) * drawerFace[0];
    const banks: Vec2[] = [
        [middle - aisle / 2 - wide, middle - aisle / 2],
        [middle + aisle / 2, middle + aisle / 2 + wide],
    ];
    const frontOf = (rank: number) => headDepth + run * (1 - rank / ranks);
    for (let rank = 0; rank < ranks; rank++)
        for (const bank of banks)
            addDrawerBlock(context, frame.rect(bank, [frontOf(rank + 1) + 0.03, frontOf(rank) + 0.01]), rank + 1);

    const [rank, bank] = [random.integer(2, ranks - 2), random.pick(banks)];
    const drawer = random.integer(0, Math.round(wide / drawerFace[0]) - 1);
    context.outOfReach(() =>
        addOpenDrawer(
            context,
            {
                position: frame.point(bank[0] + (drawer + 0.5) * drawerFace[0], frontOf(rank) + 0.01),
                turns: turnsToward(polar([0, 0], frame.heading, 1)),
            },
            rank,
            0.5,
        ),
    );
};

/**
 * The records of somebody very thorough: a flight up to the next floor between two hills of filing cabinets, one drawer higher
 * with every rank, the same label on all of them. One has been left open.
 */
const cabinetSteps: Archetype = {
    zone: 'office',
    label: 'Cabinet steps',
    weight: 0,
    connector: 2.6,
    takesStairs: false,
    build: (context) => {
        const flight = layOnlyFlight(context, [8.4, 7.2, 6.2]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, run } = ground;
        context.raiseCeiling(raisedCeiling(context, 2.9));
        const look = stairLookFor(context, { allowed: solidForms });
        const { floor } = context.info.zone.materials;
        buildFlight(context, opening, { ...ground, width: aisle }, { stone: floor, look });
        bankCabinets(context, opening, ground);
        for (const depth of [headDepth / 2, headDepth + run * 0.35, headDepth + run * 0.9])
            addTroffer(context, frame.point(middle, depth), 'x');
        context.addSight(frame.point(middle, headDepth + run / 2), 2.5, 'sombre');
    },
};

export const officeStepArchetypes = { cabinetSteps } satisfies Record<string, Archetype>;
