import type { ArchetypeId } from '../../design/archetypes';
import type { FacadeBuilder } from './facadeSite';
import { drawChannelBay, drawDepartmentBay } from './groundFronts';
import { drawWindowedBay, type WindowedFront } from './windowedFront';
import { drawBackBay, drawDeckBay } from './yardFronts';

/**
 * The fronts a building turns to its own court: every bay the same from one end to the other, in the brick, the stone or
 * the glass of the building the court belongs to. What tells one court from the next is its windows.
 */

const schoolFront: WindowedFront = {
    facing: 'brickRed',
    trim: 'concrete',
    ground: 3.9,
    storey: 3.6,
    groundWindows: true,
    window: { width: 0.82, sill: 0.95, height: 2, head: 'flat', panes: [4, 3], frame: 'paintCream', lit: 0.3 },
};

const officeFront: WindowedFront = {
    facing: 'metalDark',
    trim: 'metalPaint',
    ground: 3.1,
    storey: 2.7,
    groundWindows: true,
    window: { width: 0.94, sill: 0.35, height: 2.1, head: 'flat', panes: [2, 1], frame: 'metalDark', lit: 0.5 },
};

const fronts: Partial<Record<ArchetypeId, WindowedFront>> = {
    schoolYard: schoolFront,
    examField: schoolFront,
    deskCourt: officeFront,
    paperDrift: officeFront,
    cloisterGarth: {
        facing: 'gothicStone',
        trim: 'gothicStone',
        ground: 5.6,
        storey: 6,
        pilasters: true,
        window: { width: 0.42, sill: 0.5, height: 3, head: 'pointed', panes: [2, 4], frame: 'gothicStone', lit: 0.4 },
    },
    poolCourt: {
        facing: 'houseCream',
        trim: 'limestone',
        ground: 3.7,
        storey: 3.1,
        groundWindows: true,
        balconies: 'iron',
        window: {
            width: 0.44,
            sill: 0.05,
            height: 2.25,
            head: 'flat',
            panes: [2, 3],
            frame: 'plasticWhite',
            lit: 0.35,
            drape: 'linen',
        },
    },
    parterre: {
        facing: 'limestone',
        trim: 'marbleWhite',
        ground: 5,
        storey: 5,
        groundWindows: true,
        pilasters: true,
        window: {
            width: 0.5,
            sill: 0.6,
            height: 2.6,
            head: 'round',
            panes: [2, 4],
            frame: 'paintCream',
            lit: 0.55,
            drape: 'velvet',
        },
    },
    courtPiece: { facing: 'galleryWhite', trim: 'galleryWhite', ground: 20, storey: 20 },
    springCourt: {
        facing: 'spaWall',
        trim: 'limestone',
        ground: 5.2,
        storey: 3.8,
        groundWindows: true,
        pilasters: true,
        window: { width: 0.56, sill: 0.5, height: 2.2, head: 'round', panes: [3, 5], frame: 'paintCream', lit: 0.8 },
    },
    lakeCourt: {
        facing: 'boardConcrete',
        trim: 'concrete',
        ground: 4.6,
        storey: 3.2,
        balconies: 'decks',
        window: { width: 0.86, sill: 0.1, height: 2.3, head: 'flat', panes: [3, 1], frame: 'metalDark', lit: 0.35 },
    },
    skyCourt: {
        facing: 'dreamWall',
        trim: 'dreamWall',
        ground: 4.4,
        storey: 4.4,
        window: { width: 0.42, sill: 0.4, height: 1.9, head: 'round', panes: [1, 1], frame: 'dreamWall', lit: 0 },
    },
};

/** The courts whose fronts are no windowed wall. */
const builtFronts: Partial<Record<ArchetypeId, FacadeBuilder['drawBay']>> = {
    openDeck: drawDeckBay,
    clubYard: drawBackBay,
    gardenDepartment: drawDepartmentBay,
    stormChannel: drawChannelBay,
};

export const courtFacade: FacadeBuilder = {
    bayWidths: [2.9, 3.6],
    even: true,
    drawBay: (site, bay) => {
        const { archetype } = site.context.info.record;
        return builtFronts[archetype]?.(site, bay) ?? drawWindowedBay(site, bay, fronts[archetype] ?? schoolFront);
    },
};
