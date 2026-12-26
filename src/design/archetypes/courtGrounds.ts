import type { Archetype } from './archetype';

/**
 * The open ground under places nobody thinks of as having any: a garden inside a furniture store, and a sewer with its lid off.
 */

export const gardenDepartment: Archetype = {
    zone: 'courtyard',
    label: 'Garden department',
    weight: 1,
    courtOf: ['furnitureStore'],
    build: (context) => {
        context.finishIn({ floor: 'grass' });
        context.standFronts(9);
        context.standAlone();
    },
};

export const stormChannel: Archetype = {
    zone: 'courtyard',
    label: 'Storm channel',
    weight: 1,
    courtOf: ['sewer'],
    build: (context) => {
        context.finishIn({ floor: 'concrete' });
        context.standFronts(12);
        context.standAlone();
    },
};
