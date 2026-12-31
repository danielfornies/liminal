import type { ArchetypeId } from '../../design/archetypes';
import { courtOf } from '../../design/archetypes/courtKit';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { ChunkInfo } from '../../types/chunk';
import { steadyLight } from '../../types/lights';
import type { Side, ZoneId } from '../../types/world';
import type { Bay, FacadeBuilder, FacadeSite } from './facadeSite';
import { drawChannelBay, drawDepartmentBay } from './groundFronts';
import { addLooseSheet } from './looseSheets';
import { drawWindowedBay, type WindowedFront } from './windowedFront';
import { deck, drawBackBay, drawDeckBay } from './yardFronts';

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

const officeWindow = {
    width: 0.94,
    sill: 0.35,
    height: 2.1,
    head: 'flat',
    panes: [2, 1],
    frame: 'metalDark',
    lit: 0.5,
} satisfies WindowedFront['window'];

const officeFront: WindowedFront = {
    facing: 'metalDark',
    trim: 'metalPaint',
    ground: 3.1,
    storey: 2.7,
    groundWindows: true,
    window: officeWindow,
};

/** The same offices with every light out, over the court their paper has come down into. */
const emptiedFront: WindowedFront = { ...officeFront, window: { ...officeWindow, lit: 0 } };

const fronts: Partial<Record<ArchetypeId, WindowedFront>> = {
    schoolYard: schoolFront,
    examField: schoolFront,
    deskCourt: officeFront,
    paperDrift: emptiedFront,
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

/** The front the same buildings turn to open country, where they stand in the wild or by the sea (`design/fronts.ts`). */
const wildFronts: Partial<Record<ZoneId, WindowedFront>> = {
    school: schoolFront,
    palace: fronts.parterre,
    hotel: fronts.poolCourt,
    spa: fronts.springCourt,
    nightPools: fronts.lakeCourt,
    gallery: {
        facing: 'limestone',
        trim: 'limestone',
        ground: 5.4,
        storey: 5,
        pilasters: true,
        window: { width: 0.4, sill: 0.9, height: 2, head: 'round', panes: [2, 3], frame: 'metalDark', lit: 0.12 },
    },
    // Nothing on it says what is in there: a block of tiles in the open.
    poolrooms: { facing: 'dreamWall', trim: 'dreamWall', ground: 20, storey: 20 },
};

/** A front that is no windowed wall, and what is made out of it from too far off to build. */
type BuiltFront = { drawBay: FacadeBuilder['drawBay']; afar: WindowedFront };

const blind = (facing: MaterialKey): WindowedFront => ({ facing, trim: 'concrete', ground: 20, storey: 20 });

const builtFronts: Partial<Record<ArchetypeId, BuiltFront>> = {
    openDeck: {
        drawBay: drawDeckBay,
        afar: {
            facing: 'streakedConcrete',
            trim: 'concrete',
            ground: deck.storey,
            storey: deck.storey,
            window: {
                width: 1,
                sill: deck.parapet,
                height: deck.storey - deck.slab - deck.parapet,
                head: 'flat',
                panes: [1, 1],
                frame: 'concrete',
                pane: 'deckDepth',
                lit: 0,
            },
        },
    },
    clubYard: { drawBay: drawBackBay, afar: blind('brickDark') },
    gardenDepartment: { drawBay: drawDepartmentBay, afar: blind('showroomWall') },
    stormChannel: { drawBay: drawChannelBay, afar: blind('boardConcrete') },
};

/** The windowed front the building beyond `side` turns to the room of `info`. */
const windowedFrontOn = ({ record, edges }: ChunkInfo, side: Side): WindowedFront =>
    fronts[record.archetype] ?? wildFronts[edges[side].neighbor.zone] ?? schoolFront;

/** The same front as it is made out from far off. */
export const courtFrontAfar = (info: ChunkInfo, side: Side): WindowedFront =>
    builtFronts[info.record.archetype]?.afar ?? windowedFrontOn(info, side);

/** The one window still open and lit over the paper drift: how far along its wall from the corner, and how many floors up. */
const openWindow = { along: 12.5, floors: 2 } as const;

/** One leaf of the open casement, swung out from the jamb at `hinge`; `hand` is which jamb, -1 the lower. */
const swingLeaf = ({ mesh }: FacadeSite, hinge: number, sill: number, wide: number, hand: number): void =>
    mesh.withFrame(
        { position: [hinge, 0.1], turns: 0, pose: { yaw: hand * 1.85 } },
        () => {
            const [a, b] = [Math.min(0, -hand * wide), Math.max(0, -hand * wide)];
            const { height } = officeWindow;
            for (const y of [0, height - 0.05]) mesh.box('metalPaint', [a, y, -0.02], [b, y + 0.05, 0.02]);
            for (const x of [a, b - 0.05]) mesh.box('metalPaint', [x, 0.05, -0.02], [x + 0.05, height - 0.05, 0.02]);
            mesh.box('darkWindow', [a + 0.05, 0.05, -0.004], [b - 0.05, height - 0.05, 0.004]);
        },
        sill,
    );

/** The sheets still on their way down from the window, thick at the sill and spreading as they fall. */
const spillSheets = (site: FacadeSite, middle: number, sill: number): void => {
    const { random } = site;
    for (let index = 0; index < 150; index++) {
        const fallen = random.next() ** 1.5;
        const spread = 0.25 + fallen * 1.1;
        addLooseSheet(
            site,
            [
                middle + Math.sin(fallen * 5.5) * fallen * 1.2 + random.range(-spread, spread),
                sill + 0.5 - fallen * (sill - 1) + random.range(-0.35, 0.35),
                0.3 + fallen * 3.4 + random.range(-0.2, spread),
            ],
            [random.range(-1, 1), random.range(0.1, 1), random.range(-1, 1)],
            random.range(0, Math.PI * 2),
        );
    }
};

/** Opens and lights the one window, if `bay` is the one of the court that holds it. */
const drawOpenWindow = (site: FacadeSite, { span: [start, end], street }: Bay): void => {
    const { context, mesh } = site;
    const court = courtOf(context);
    if (!court.first) return;

    const [tx, tz] = court.shared.chance(0.5) ? court.point(openWindow.along, 0) : court.point(0, openWindow.along);
    const middle = (start + end) / 2;
    const [x, , z] = mesh.toChunk([middle, 0, 0]);
    if (Math.max(Math.abs(x - tx), Math.abs(z - tz)) >= (end - start) / 2) return;

    const half = ((end - start) * officeWindow.width) / 2;
    const sill = street + officeFront.ground + openWindow.floors * officeFront.storey + officeWindow.sill;
    const top = sill + officeWindow.height;
    mesh.box('litWindow', [middle - half, sill, 0.068], [middle + half, top, 0.076], ['n']);
    for (const hand of [-1, 1]) swingLeaf(site, middle + hand * half, sill, half, hand);
    spillSheets(site, middle, sill);
    context.addLight([middle, sill + 0.8, 1.4], { color: 0xffd9a0, candela: 26, behavior: steadyLight });
};

export const courtFacade: FacadeBuilder = {
    bayWidths: [2.9, 3.6],
    even: true,
    drawBay: (site, bay) => {
        const { info } = site.context;
        const { archetype } = info.record;
        const out =
            builtFronts[archetype]?.drawBay(site, bay) ?? drawWindowedBay(site, bay, windowedFrontOn(info, site.side));
        if (archetype === 'paperDrift') drawOpenWindow(site, bay);
        return out;
    },
};
