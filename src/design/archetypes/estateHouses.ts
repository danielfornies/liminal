import {
    addFinHouse,
    addSlateHouse,
    addSteppedHouse,
    finHouseSize,
    type SteppedLook,
    slateHouseSize,
    steppedHouseSize,
} from '../../construction/elements/estateLateHouses';
import { addCypress, addGardenTree, addLemonTree } from '../../construction/props/estateProps';
import { addAleppoPine, addHedgeBlock, addYucca } from '../../construction/props/estateTrees';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { layPath, plantPlot, settleHouse } from './hillEstate';

/** The plots of the estate on the hill (`hillEstate.ts`) that were built on last. */

const steppedLooks = [
    { base: 'crazyPaving', middle: 'estateBrick', top: 'estateCream', balusters: true },
    { base: 'crazyPaving', middle: 'estateBrick', top: 'schoolPlasterWhite', balusters: true },
    { base: 'estateBrick', middle: 'estateBrick', top: 'estateBrick', balusters: false },
] as const satisfies readonly SteppedLook[];

/** A house in three steps up the hill, a terrace before each: stone, then brick, then cream, or brick from top to bottom. */
const steppedHouse: Archetype = {
    zone: 'backyards',
    label: 'House in steps',
    weight: 1.7,
    build: (context) => {
        const { size, random } = context;
        const at: Vec2 = [size / 2 + random.range(-1, 1), size / 2];
        const { frame, front, placement, right } = settleHouse(context, steppedHouseSize, at);
        addSteppedHouse(context, placement, random.pick(steppedLooks));
        layPath(context, frame, { along: at[0] + right * 3, from: at[1] + front * 3.3, front });
        plantPlot(context, 2, 0.7, (spot) =>
            addLemonTree(context, { position: spot, turns: 0 }, random.range(2.4, 3.2)),
        );
        plantPlot(context, 2, 0.7, (spot) =>
            addGardenTree(
                context,
                { position: spot, turns: 0 },
                random.range(2.4, 3.6),
                random.pick(['foliageOlive', 'azalea', 'leaf'] as const),
            ),
        );
        context.addSight([size / 2, size / 2], 5, 'tender');
    },
};

/** The white house under slate, its garden cut square: blocks of hedge, and a cypress or two as straight as rulers. */
const slateHouse: Archetype = {
    zone: 'backyards',
    label: 'House under slate',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const at: Vec2 = [size / 2, size / 2];
        const { frame, front, placement, right } = settleHouse(context, slateHouseSize, at);
        addSlateHouse(context, placement);
        layPath(context, frame, { along: at[0] + right * 2.1, from: at[1] + front * 3.5, front });
        plantPlot(context, 3, 0.75, (spot) =>
            addHedgeBlock(context, { position: spot, turns: 0 }, [1.1, 1.1, random.range(0.9, 1.3)]),
        );
        plantPlot(context, 2, 0.6, (spot) => addCypress(context, { position: spot, turns: 0 }, random.range(3, 6)));
    },
};

/** The house an architect has been at, all orange brick and white bands, a pine left standing beside it. */
const finHouse: Archetype = {
    zone: 'backyards',
    label: 'House with fins',
    weight: 1.1,
    build: (context) => {
        const { size, random } = context;
        const at: Vec2 = [size / 2 + random.range(-0.8, 0.8), size / 2];
        const { frame, front, placement, right } = settleHouse(context, finHouseSize, at);
        addFinHouse(context, placement);
        layPath(context, frame, { along: at[0] + right * 0.9, from: at[1] + front * 3.2, front });
        plantPlot(context, 1, 1.4, (spot) => addAleppoPine(context, { position: spot, turns: 0 }, random.range(7, 9)));
        plantPlot(context, 2, 0.7, (spot) => addYucca(context, { position: spot, turns: 0 }, random.range(1.8, 2.8)));
        plantPlot(context, 1, 0.7, (spot) => addLemonTree(context, { position: spot, turns: 0 }, random.range(2.3, 3)));
    },
};

export const estateHouseArchetypes = { steppedHouse, slateHouse, finHouse } satisfies Record<string, Archetype>;
