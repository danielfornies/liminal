import type { MaterialKey } from '../materials/materialCatalog';
import type { ChunkInfo } from '../types/chunk';
import type { ChunkRecord, Side, ZoneId } from '../types/world';
import type { FacadeStyle, LandWall } from '../types/zones';
import { isStreetHome } from './homeWindows';
import { zones } from './zones';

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
    /** What land the wall is, where no building stands there but a way in under the ground (`construction/landCrest.ts`). */
    land?: LandWall;
};

/** What a cathedral shows to a place in the wild: its own stone, buttressed and gabled. */
const minster: Front = { style: 'minster', wall: 'ownStone' };

/** The front of a great building, floors of windows all alike (`courtFacades.ts`), its wall of the same stone or brick. */
const great = (height: number, facing: MaterialKey): Front => ({ style: 'court', height, facing, wall: 'facing' });

/** What a block of a town shows where no town stands round it. */
const townBlock: Front = { style: 'city', height: 14, facing: 'brickDark', wall: 'facing' };

/**
 * What each building is, from the open country it stands in: that building, and never a rock, a hedge or a bank of the land
 * with a doorway in it. Those are for caves and vaults, which are in the land.
 */
const inTheWild: Partial<Record<ZoneId, Front>> = {
    cathedral: minster,
    celestial: minster,
    amberHalls: { style: 'temple', height: 16, wall: 'ownStone' },
    palace: great(15.6, 'limestone'),
    gallery: great(11.4, 'limestone'),
    school: great(15.2, 'brickRed'),
    spa: great(9.8, 'spaWall'),
    nightPools: great(14.6, 'boardConcrete'),
    poolrooms: great(7.6, 'dreamWall'),
    hotel: great(16.6, 'houseCream'),
    office: { style: 'office', height: 21.6, facing: 'skylineGlass' },
    houses: { style: 'suburb', height: 7.2, facing: 'fieldBrick', wall: 'facing' },
    furnitureStore: { style: 'store', height: 8.4, facing: 'corrugatedGrey', wall: 'facing' },
    sauna: { style: 'cabin', height: 3.9, facing: 'cabinLog' },
    winterGarden: { height: 9.6, facing: 'hothouseGlass' },
    fairHall: { style: 'fair', facing: 'fairBoards', wall: 'facing' },
    arcade: townBlock,
    club: townBlock,
    parking: townBlock,
    // A block with no windows: nobody was ever meant to look into it, or out.
    mainframe: { height: 9, facing: 'boardConcrete', wall: 'facing' },
    // The foot of a road going up, cast all in one.
    viaduct: { height: 12, facing: 'panelConcrete', wall: 'facing' },
    airport: { style: 'office', height: 9.6, facing: 'skylineGlass' },
    mall: { style: 'store', height: 9.6, facing: 'showroomWall' },
    // No sheet of concrete stands over the works: they come out in a face of their own plant.
    works: { style: 'plant', height: 14.5, facing: 'worksPlate' },
};

/** The way into a deep place from open country that has no rock of its own: an outcrop of rock, with the opening in it. */
const outcrop = (facing: MaterialKey): Front => ({ facing, wall: 'facing', land: 'rock' });

const outcrops: Partial<Record<ZoneId, Front>> = {
    cave: outcrop('outcropRock'),
    catacombs: outcrop('outcropRock'),
    hell: outcrop('outcropRock'),
};

/** The cliffs a canyon is cut through, and whatever lies under the sand, from the dunes. */
const redCliff = outcrop('canyonRock');

/** Whether a room of `zone` lies in rock, which shows wherever the room stands over the land beside it. */
export const isOutcrop = (zone: ZoneId): boolean => !!outcrops[zone];

/** The fronts of buildings that stand in a place whose own sides are something else, by that place and the building. */
const fronts: Partial<Record<ZoneId, Partial<Record<ZoneId, Front>>>> = {
    ghostPark: { ...inTheWild, ...outcrops, fairHall: { style: 'fair' } },
    field: { fairHall: { style: 'fair' }, cathedral: minster },
    backyards: { cathedral: minster, school: inTheWild.school, winterGarden: inTheWild.winterGarden },
    cemetery: inTheWild,
    // The convent is one house, whatever is kept in this part of it: low, plastered and the colour of the cliff.
    cliffTerraces: {
        ...inTheWild,
        hotel: great(10.4, 'conventOchre'),
        spa: great(8.2, 'conventPlaster'),
        cathedral: great(11.2, 'conventWhite'),
        palace: great(12.4, 'conventOchre'),
    },
    swamp: inTheWild,
    meadow: { ...inTheWild, ...outcrops },
    forest: inTheWild,
    downs: { ...inTheWild, ...outcrops },
    // A great hotel in the snow is a lodge under a steep roof.
    winter: { ...inTheWild, hotel: { style: 'lodge', height: 9.9, facing: 'fieldStone' } },
    cornfield: {
        ...inTheWild,
        ...outcrops,
        furnitureStore: { style: 'store', height: 8.4, facing: 'corrugatedGrey' },
        houses: { style: 'suburb', height: 7.2, facing: 'brickRed' },
    },
    desert: {
        amberHalls: { style: 'temple', height: 16, wall: 'ownStone' },
        canyon: redCliff,
        cave: redCliff,
        catacombs: redCliff,
        hell: redCliff,
    },
    // Whichever shore a building stands on, it is that building from the beach.
    sea: { ...inTheWild, gasworks: { style: 'plant', height: 12, facing: 'worksPlate' } },
    // The yards inside buildings draw their own fronts (`yardFronts.ts` and `groundFronts.ts` in `construction/elements/`).
    courtyard: {
        parking: { height: 16.1, facing: 'garageConcrete' },
        club: { height: 12, facing: 'brickDark' },
        arcade: { height: 12, facing: 'brickDark' },
        furnitureStore: { facing: 'showroomWall' },
        sewer: { facing: 'boardConcrete' },
    },
};

/** The outdoor places that are built up all round, whose houses may well back onto a garden. */
const builtUp: ReadonlySet<ZoneId> = new Set([
    'street',
    'alley',
    'megablock',
    'oldTown',
    'courtyard',
    'gasworks',
    'sea',
]);

/** Whether a place is open country or a garden, which a street may run out into with nothing across its end. */
export const isOpenCountry = (zone: ZoneId): boolean =>
    zones[zone].enclosure === 'outdoor' && !zones[zone].aloft && !builtUp.has(zone);

/** What is seen over the edge of an estate whose streets all join up: a garden wall with the country over it, or that very building. */
const fromTheStreets = (building: ZoneId): Front | undefined =>
    isOpenCountry(building) && building !== 'backyards'
        ? { style: 'garden', height: 2.5 }
        : (inTheWild[building] ?? outcrops[building] ?? fronts.backyards?.[building]);

/** The player's own home on a street (`homeWindows.ts`): two floors under tiles, the one over theirs with its blinds down. */
const ownHome: Front = { style: 'home', height: 5.5, facing: 'estateCream', wall: 'facing' };

/** What stands among the villas in place of a house (`villaBuildings.ts`), a little higher than its rooms, in the colours of the street. */
const premises = (height: number, facing: MaterialKey) =>
    ({ style: 'premises', height, facing, wall: 'facing' }) satisfies Front;

const amongVillas: Partial<Record<ZoneId, ReturnType<typeof premises>>> = {
    parking: premises(4.7, 'estateCream'),
    arcade: premises(4.9, 'schoolPlasterWhite'),
    furnitureStore: premises(6.3, 'estateRose'),
    club: premises(6.3, 'estateCream'),
    service: premises(4.9, 'estateCream'),
    poolrooms: premises(4.9, 'schoolPlasterWhite'),
};

/** The front a building of `building` shows to open ground of `ground`, or undefined where it wears that place's own. */
export const frontOn = (
    ground: ZoneId,
    building: Pick<ChunkRecord, 'zone'> & Partial<Pick<ChunkRecord, 'variant'>>,
): Front | undefined => (isStreetHome({ variant: 0, ...building }) ? ownHome : fronts[ground]?.[building.zone]);

/** The front on `side` of a chunk, as {@link frontOn} says, or as the place past it looks from an estate whose streets all join up. */
export const frontOf = (
    {
        record,
        edges,
        joinsStreets,
        villaBuildings,
    }: Pick<ChunkInfo, 'record' | 'edges' | 'joinsStreets' | 'villaBuildings'>,
    side: Side,
): Front | undefined => {
    const { neighbor, rise } = edges[side];
    const among = villaBuildings?.[side] && amongVillas[neighbor.zone];
    // Its height is over its street, and a front is measured from the floor behind it, which may be a storey down.
    if (among) return { ...among, height: among.height - Math.min(0, rise) };

    const isFromStreets = joinsStreets && record.zone === 'backyards' && !isStreetHome(neighbor);
    return isFromStreets ? fromTheStreets(neighbor.zone) : frontOn(record.zone, neighbor);
};
