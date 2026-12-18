import type { FootstepSurface } from '../types/world';
import type { MaterialKey } from './materialCatalog';

/**
 * How a step sounds on each material one can stand on. Materials left out (glass, lights, walls, cloth
 * hangings) are never taken for the ground: the floor below them is heard instead.
 */
export const footstepSurfaceOf: Partial<Record<MaterialKey, FootstepSurface>> = {
    spaFloor: 'tile',
    poolTile: 'tile',
    poolLane: 'tile',
    fountainTile: 'tile',
    coping: 'tile',
    columnTile: 'tile',
    serviceFloor: 'tile',
    nightTile: 'tile',
    nightPoolTile: 'tile',
    grimeTile: 'tile',
    marbleChecker: 'tile',
    marbleWhite: 'tile',
    dreamFloor: 'tile',
    dreamPoolTile: 'tile',
    terracotta: 'tile',

    nightDeck: 'wood',
    saunaWood: 'wood',
    saunaBench: 'wood',
    saunaFloor: 'wood',
    teak: 'wood',
    laminate: 'wood',
    woodPanel: 'wood',
    floorboards: 'wood',
    doorFrame: 'wood',
    cardboard: 'wood',

    carpet: 'carpet',
    hotelCarpet: 'carpet',
    bedroomRug: 'carpet',
    fabric: 'carpet',
    fabricDark: 'carpet',
    velvet: 'carpet',
    rubber: 'carpet',
    /** Soft mineral board, where an office lies upside down. */
    ceilingTile: 'carpet',

    concrete: 'concrete',
    plaster: 'concrete',
    wetAsphalt: 'concrete',
    alleyAsphalt: 'concrete',
    garageFloor: 'concrete',
    garageConcrete: 'concrete',
    grimeConcrete: 'concrete',
    concreteBlock: 'concrete',
    boardConcrete: 'concrete',
    polishedConcrete: 'concrete',
    panelConcrete: 'concrete',
    sandstone: 'concrete',
    curb: 'concrete',
    roadPaint: 'concrete',
    paintYellow: 'concrete',
    brickDark: 'concrete',
    brickRed: 'concrete',
    stoveStone: 'concrete',

    metalPaint: 'metal',
    metalDark: 'metal',
    metalRust: 'metal',
    frame: 'metal',
    chrome: 'metal',
    brass: 'metal',
    gold: 'metal',

    sand: 'sand',
    gravel: 'gravel',
    grass: 'grass',
    leaf: 'grass',

    water: 'water',
    darkWater: 'water',
    dreamWater: 'water',
};
