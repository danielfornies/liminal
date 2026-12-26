import type { Archetype } from './archetype';

/**
 * The yards the night's places come out into: the open deck of a car park, and the back of a club.
 */

export const openDeck: Archetype = {
    zone: 'courtyard',
    label: 'Open deck',
    weight: 1,
    courtOf: ['parking'],
    build: (context) => {
        context.finishIn({ floor: 'wetAsphalt' });
        context.standFronts(14.6);
        context.standAlone();
    },
};

export const clubYard: Archetype = {
    zone: 'courtyard',
    label: 'Behind the club',
    weight: 1,
    courtOf: ['club', 'arcade'],
    build: (context) => {
        context.finishIn({ floor: 'wetAsphalt' });
        context.standFronts(12);
        context.standAlone();
    },
};
