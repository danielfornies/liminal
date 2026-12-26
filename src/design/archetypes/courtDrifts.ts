import type { Archetype } from './archetype';

/**
 * Second courts of the school and the office, each with one thing in it that belongs indoors, and far too much of it.
 */

export const examField: Archetype = {
    zone: 'courtyard',
    label: 'Exam field',
    weight: 1,
    courtOf: ['school'],
    courtSince: 21,
    build: (context) => {
        context.finishIn({ floor: 'grass' });
        context.standAlone();
    },
};

export const paperDrift: Archetype = {
    zone: 'courtyard',
    label: 'Paper drift',
    weight: 1,
    courtOf: ['office'],
    courtSince: 21,
    build: (context) => {
        context.finishIn({ floor: 'concrete' });
        context.standFronts(14.4);
        context.standAlone();
    },
};
