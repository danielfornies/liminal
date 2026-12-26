import { rollGround } from '../../construction/elements/relief';
import { strewClinker } from '../../construction/props/wasteProps';
import type { Archetype } from './archetype';
import { layWreck } from './industryKit';

/**
 * Ash from one side to the other, trodden by nobody, under a sky (`design/openYards.ts`), and all round it, up on the roofs, the
 * chimneys it came down from. The clinker under it shows where the wind has been. Now and then a machine lies in it.
 */
const ashField: Archetype = {
    zone: 'gasworks',
    label: 'Field of ash',
    weight: 1.8,
    holdsOddities: false,
    build: (context) => {
        context.standAlone();
        rollGround(context, 0.35);
        layWreck(context, 0.3);
        strewClinker(context);
    },
};

export const openYardArchetypes = { ashField } satisfies Record<string, Archetype>;
