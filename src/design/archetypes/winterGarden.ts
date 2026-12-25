import type { Archetype } from './archetype';
import { cactusHouse, fernHouse, figHouse, orchidHouse } from './climateHouses';
import { underGlass } from './gardenKit';
import { lilyHouse } from './lilyHouse';
import { nestedHouses } from './nestedHouses';
import { openCage } from './openCage';
import { crownWalk, palmCourt, palmHouse, shadeHouse } from './palmHouse';

/** The botanical gardens: glasshouse after glasshouse, each kept at a climate of its own and full of what grows in it. */
export const winterGardenArchetypes = {
    palmHouse: underGlass(palmHouse, { roof: 'dome' }),
    palmCourt: underGlass(palmCourt),
    shadeHouse: underGlass(shadeHouse, { roof: 'slats' }),
    fernHouse: underGlass(fernHouse, { climate: 'dripping' }),
    cactusHouse: underGlass(cactusHouse, { climate: 'arid' }),
    orchidHouse: underGlass(orchidHouse),
    figHouse: underGlass(figHouse, { climate: 'dripping' }),
    lilyHouse: underGlass(lilyHouse, { roof: 'dome' }),
    openCage: underGlass(openCage, { roof: 'dome' }),
    nestedHouses: underGlass(nestedHouses),
    crownWalk: underGlass(crownWalk, { roof: 'triangles' }),
} satisfies Record<string, Archetype>;
