import type { MaterialKey } from '../materials/materialCatalog';
import type { ZoneId } from '../types/world';
import type { FacadeStyle } from '../types/zones';

/** The front a building shows to the open place it stands in. */
export type Front = {
    /** How it is drawn. Left out, the building draws a front of its own wherever it stands. */
    style?: FacadeStyle;
    /** How high its wall stands from its own floor, where it is taller than its rooms. */
    height?: number;
    /** What it is faced with, as seen from too far off for anything else to show. */
    facing?: MaterialKey;
    /** Whether the wall itself is of what the building is built of inside, in place of the wall the place would raise. */
    ownStone?: true;
};

/** What a cathedral shows to a place in the wild: its own stone, buttressed and gabled. */
const minster: Front = { style: 'minster', ownStone: true };

/** The fronts of buildings that stand in a place whose own sides are something else, by that place and the building. */
const fronts: Partial<Record<ZoneId, Partial<Record<ZoneId, Front>>>> = {
    ghostPark: { fairHall: { style: 'fair' }, cathedral: minster },
    field: { fairHall: { style: 'fair' }, cathedral: minster },
    cemetery: { cathedral: minster },
    swamp: { cathedral: minster },
    backyards: { cathedral: minster },
    meadow: { cathedral: minster },
    winter: {
        cathedral: minster,
        hotel: { style: 'lodge', height: 9.9, facing: 'fieldStone' },
        sauna: { style: 'cabin', height: 3.9, facing: 'cabinLog' },
    },
    cornfield: {
        cathedral: minster,
        furnitureStore: { style: 'store', height: 8.4, facing: 'corrugatedGrey' },
        houses: { style: 'suburb', height: 7.2, facing: 'brickRed' },
    },
    downs: { cathedral: minster, office: { style: 'office', height: 21.6, facing: 'skylineGlass' } },
    forest: { cathedral: minster, winterGarden: { height: 9.6, facing: 'hothouseGlass' } },
    desert: { amberHalls: { style: 'temple', height: 16, ownStone: true } },
    // No sheet of concrete stands over the works: they come down to the beach in a face of their own plant.
    sea: {
        works: { style: 'plant', height: 14.5, facing: 'worksPlate' },
        gasworks: { style: 'plant', height: 12, facing: 'worksPlate' },
    },
    // The yards inside buildings draw their own fronts (`yardFronts.ts` and `groundFronts.ts` in `construction/elements/`).
    courtyard: {
        parking: { height: 16.1, facing: 'garageConcrete' },
        club: { height: 12, facing: 'brickDark' },
        arcade: { height: 12, facing: 'brickDark' },
        furnitureStore: { facing: 'showroomWall' },
        sewer: { facing: 'boardConcrete' },
    },
};

/** The front a building of `building` shows to open ground of `ground`, or undefined where it wears that place's own. */
export const frontOn = (ground: ZoneId, building: ZoneId): Front | undefined => fronts[ground]?.[building];
