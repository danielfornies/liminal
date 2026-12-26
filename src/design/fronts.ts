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
    /**
     * What the wall itself is of, in place of the wall the place would raise: of its `facing`, or of what the building is built
     * of inside.
     */
    wall?: 'facing' | 'ownStone';
};

/** What a cathedral shows to a place in the wild: its own stone, buttressed and gabled. */
const minster: Front = { style: 'minster', wall: 'ownStone' };

/** What the great houses of a resort show to the sea: rendered terraces, storey over storey. */
const seasideTerrace: Front = { style: 'city', height: 12, facing: 'fieldRender', wall: 'facing' };

/** What the last blocks of a town show to the sea. */
const townBlock: Front = { style: 'city', height: 14, facing: 'seaConcrete', wall: 'facing' };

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
    desert: { amberHalls: { style: 'temple', height: 16, wall: 'ownStone' } },
    // Whichever shore a building stands on, it is that building from the beach, and no cliff with a doorway in it. No sheet of
    // concrete stands over the works: they come down to the beach in a face of their own plant.
    sea: {
        fairHall: { style: 'fair', facing: 'fairBoards', wall: 'facing' },
        cathedral: minster,
        celestial: minster,
        amberHalls: { style: 'temple', height: 16, wall: 'ownStone' },
        houses: { style: 'suburb', height: 7.2, facing: 'brickRed', wall: 'facing' },
        furnitureStore: { style: 'store', height: 8.4, facing: 'corrugatedGrey', wall: 'facing' },
        sauna: { style: 'cabin', height: 3.9, facing: 'cabinLog' },
        office: { style: 'office', height: 21.6, facing: 'skylineGlass' },
        winterGarden: { height: 9.6, facing: 'hothouseGlass' },
        hotel: { style: 'lodge', height: 9.9, facing: 'fieldStone' },
        school: { style: 'estate', height: 14, facing: 'fieldRender', wall: 'facing' },
        spa: seasideTerrace,
        nightPools: seasideTerrace,
        poolrooms: seasideTerrace,
        palace: seasideTerrace,
        gallery: seasideTerrace,
        arcade: townBlock,
        club: townBlock,
        parking: townBlock,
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
