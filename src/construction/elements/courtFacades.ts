import type { ArchetypeId } from '../../design/archetypes';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import {
    type ArchKind,
    archHead,
    archOpening,
    type Bay,
    type FacadeBuilder,
    type FacadeSite,
    glazingBars,
    voussoirs,
} from './facadeSite';

/**
 * The fronts a building turns to its own court: every bay the same from one end to the other, in the brick, the stone or
 * the glass of the building the court belongs to. What tells one court from the next is its windows.
 */

type CourtWindow = {
    /** Its width as a share of its bay, its sill over the floor, and how tall it stands up to the spring of its head. */
    width: number;
    sill: number;
    height: number;
    head: ArchKind;
    panes: Vec2;
    frame: MaterialKey;
    /** The share of them with a light on. */
    lit: number;
    /** What hangs in the ones that are lit, if anything. */
    drape?: MaterialKey;
};

type CourtFront = {
    facing: MaterialKey;
    trim: MaterialKey;
    /** The height of the ground floor, and from floor to floor over it. */
    ground: number;
    storey: number;
    window?: CourtWindow;
    /** Whether the ground floor has windows too, or a walk runs along before it. */
    groundWindows?: true;
    /** Whether pilasters stand between the bays, and whether every window over the ground floor has a balcony. */
    pilasters?: true;
    balconies?: true;
};

const schoolFront: CourtFront = {
    facing: 'brickRed',
    trim: 'concrete',
    ground: 3.9,
    storey: 3.6,
    groundWindows: true,
    window: { width: 0.82, sill: 0.95, height: 2, head: 'flat', panes: [4, 3], frame: 'paintCream', lit: 0.3 },
};

const fronts: Partial<Record<ArchetypeId, CourtFront>> = {
    schoolYard: schoolFront,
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
        balconies: true,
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
    deskCourt: {
        facing: 'metalDark',
        trim: 'metalPaint',
        ground: 3.1,
        storey: 2.7,
        groundWindows: true,
        window: { width: 0.94, sill: 0.35, height: 2.1, head: 'flat', panes: [2, 1], frame: 'metalDark', lit: 0.5 },
    },
};

/** Glass over the whole of a window under its arch, a surround standing out round it and bars across it. */
const drawWindow = (site: FacadeSite, [x0, x1]: Vec2, floor: number, front: CourtFront, look: CourtWindow): void => {
    const { mesh, random } = site;
    const middle = (x0 + x1) / 2;
    const half = ((x1 - x0) * look.width) / 2;
    const span: Vec2 = [middle - half, middle + half];
    const [sill, springing] = [floor + look.sill, floor + look.sill + look.height];
    const crown = Math.max(...archHead(look.head, span, springing, 8).map(([, y]) => y));
    if (crown + 0.25 > site.top) return;
    if (!site.isClearOfOpening({ span: [span[0] - 0.15, span[1] + 0.15], heights: [sill - 0.1, crown + 0.2] })) return;

    const isLit = random.chance(look.lit);
    const pane = isLit ? 'litWindow' : 'darkWindow';
    if (look.head === 'flat') mesh.box(pane, [span[0], sill, 0.05], [span[1], springing, 0.066], ['n']);
    else {
        site.shape(pane, archOpening(look.head, span, [sill, springing], 8), [0.05, 0.066]);
        voussoirs(site, archHead(look.head, span, springing, 8), 0.16, [0.05, 0.14], [front.trim]);
    }
    for (const [a, b] of [
        [span[0] - 0.1, span[0]],
        [span[1], span[1] + 0.1],
    ])
        mesh.box(front.trim, [a, sill, 0.05], [b, springing, 0.13], ['n']);
    mesh.box(front.trim, [span[0] - 0.16, sill - 0.09, 0.05], [span[1] + 0.16, sill, 0.2], ['n']);
    if (look.head === 'flat')
        mesh.box(front.trim, [span[0] - 0.1, springing, 0.05], [span[1] + 0.1, springing + 0.14, 0.13], ['n']);
    glazingBars(site, look.frame, span, [sill, look.height], 0.062, look.panes);
    if (isLit && look.drape)
        for (const [a, b] of [
            [span[0], span[0] + half * 0.42],
            [span[1] - half * 0.42, span[1]],
        ])
            mesh.box(look.drape, [a, sill, 0.066], [b, springing, 0.072], ['n']);
};

/** A shallow iron balcony before a window, too high to reach. */
const drawBalcony = (site: FacadeSite, [x0, x1]: Vec2, floor: number, trim: MaterialKey): void => {
    const { mesh } = site;
    const middle = (x0 + x1) / 2;
    const [a, b, out] = [middle - 0.95, middle + 0.95, 0.62];
    const patch = { span: [a, b], heights: [floor - 0.2, floor + 1.1] } satisfies { span: Vec2; heights: Vec2 };
    if (!site.isClearOfOpening(patch) || !site.mount(patch)) return;

    mesh.box(trim, [a, floor - 0.14, 0], [b, floor, out], ['n']);
    for (const y of [floor + 0.1, floor + 1]) mesh.box('metalDark', [a, y, out - 0.05], [b, y + 0.03, out - 0.02], []);
    for (let x = a; x <= b + 0.001; x += (b - a) / 12)
        mesh.box('metalDark', [x - 0.008, floor, out - 0.045], [x + 0.008, floor + 1, out - 0.025], ['bottom']);
    for (const x of [a, b - 0.03]) mesh.box('metalDark', [x, floor + 1, 0], [x + 0.03, floor + 1.03, out], ['n']);
};

/** The way in under the front: a plain stone surround, square to it. */
const drawWayIn = (site: FacadeSite, { span, heights }: NonNullable<Bay['passage']>, trim: MaterialKey): void => {
    const { mesh, casing } = site;
    const [x0, x1, top] = [span[0] - casing.reach, span[1] + casing.reach, heights[1] + casing.rise];
    for (const [a, b] of [
        [x0 - 0.24, x0],
        [x1, x1 + 0.24],
    ])
        mesh.box(trim, [a, heights[0] - 0.3, 0], [b, top, 0.16], ['n']);
    mesh.box(trim, [x0 - 0.3, top, 0], [x1 + 0.3, top + 0.26, 0.2], ['n']);
};

const drawCourtBay = (site: FacadeSite, bay: Bay): number => {
    const { mesh, top } = site;
    const front = fronts[site.context.info.record.archetype] ?? schoolFront;
    const { span, street, base, passage } = bay;
    const first = street + front.ground;
    site.slab(front.facing, { span, heights: [base - 0.5, top] }, [0, 0.05]);
    site.slab(front.trim, { span, heights: [base - 0.5, street + 0.32] }, [0, 0.1]);
    mesh.box(front.trim, [span[0], top - 0.3, 0], [span[1], top + 0.12, 0.26], ['n']);
    if (passage) drawWayIn(site, passage, front.trim);
    if (front.pilasters)
        for (const x of span)
            site.slab(front.trim, { span: [x - 0.17, x + 0.17], heights: [street, top - 0.3] }, [0, 0.17]);
    if (front.window && front.groundWindows && !passage) drawWindow(site, span, street, front, front.window);
    for (let floor = first; floor + 2 < top; floor += front.storey) {
        const isClear = !passage || floor > passage.heights[1] + 0.5;
        if (!isClear) continue;

        site.slab(front.trim, { span, heights: [floor - 0.24, floor - 0.08] }, [0, 0.12]);
        if (front.window) drawWindow(site, span, floor, front, front.window);
        if (front.balconies) drawBalcony(site, span, floor, front.trim);
    }
    return 0.1;
};

export const courtFacade: FacadeBuilder = { bayWidths: [2.9, 3.6], even: true, drawBay: drawCourtBay };
