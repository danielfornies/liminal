import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import { type ArchKind, archHead, archOpening, type Bay, type FacadeSite, glazingBars, voussoirs } from './facadeSite';

/** The fronts of great buildings: floors of windows all alike, a light on in some of them, one look to a building. */

type FrontWindow = {
    /** Its width as a share of its bay, its sill over the floor, and how tall it stands up to the spring of its head. */
    width: number;
    sill: number;
    height: number;
    head: ArchKind;
    panes: Vec2;
    frame: MaterialKey;
    /** What the ones with no light in them are glazed with, where it is not the dark. */
    pane?: MaterialKey;
    /** The share of them with a light on. */
    lit: number;
    /** What hangs in the ones that are lit, if anything. */
    drape?: MaterialKey;
};

export type WindowedFront = {
    facing: MaterialKey;
    trim: MaterialKey;
    /** The height of the ground floor, and from floor to floor over it. */
    ground: number;
    storey: number;
    window?: FrontWindow;
    /** Whether the ground floor has windows too, or a walk runs along before it. */
    groundWindows?: true;
    /** Whether pilasters stand between the bays. */
    pilasters?: true;
    /** An iron balcony to every window over the ground floor, or a deck of cast concrete all along each floor. */
    balconies?: 'iron' | 'decks';
};

/** Glass over the whole of a window under its arch, a surround standing out round it and bars across it. */
const drawWindow = (site: FacadeSite, [x0, x1]: Vec2, floor: number, front: WindowedFront, look: FrontWindow): void => {
    const { mesh, random } = site;
    const middle = (x0 + x1) / 2;
    const half = ((x1 - x0) * look.width) / 2;
    const span: Vec2 = [middle - half, middle + half];
    const [sill, springing] = [floor + look.sill, floor + look.sill + look.height];
    const crown = Math.max(...archHead(look.head, span, springing, 8).map(([, y]) => y));
    if (crown + 0.25 > site.top) return;
    if (!site.isClearOfOpening({ span: [span[0] - 0.15, span[1] + 0.15], heights: [sill - 0.1, crown + 0.2] })) return;

    const isLit = random.chance(look.lit);
    const pane = isLit ? 'litWindow' : (look.pane ?? 'darkWindow');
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

/** One bay of a deck that runs along the whole floor: its parapet rounded under like a keel. */
const drawDeck = (site: FacadeSite, span: Vec2, floor: number, facing: MaterialKey): void => {
    const patch = { span, heights: [floor - 0.6, floor + 1.1] } satisfies { span: Vec2; heights: Vec2 };
    if (!site.isClearOfOpening(patch) || !site.mount(patch)) return;

    const out = 1.15;
    const [low, high] = [floor - 0.42, floor + 0.98];
    const keel = Array.from({ length: 5 }, (_, step): Vec2 => {
        const angle = (step / 4) * (Math.PI / 2);
        return [low + 0.5 - Math.sin(angle) * 0.5, out - 0.5 + Math.cos(angle) * 0.5];
    });
    const profile: Vec2[] = [[high, out - 0.16], [high, out], ...keel, [low, 0]];
    site.mesh.strip(
        facing,
        profile.map(([y, z]) => [span[0], y, z]),
        profile.map(([y, z]) => [span[1], y, z]),
        [0, 0.4, 1],
    );
};

/** The way in under the front: a plain stone surround, square to it. */
export const drawWayIn = (
    site: FacadeSite,
    { span, heights }: NonNullable<Bay['passage']>,
    trim: MaterialKey,
): void => {
    const { mesh, casing } = site;
    const [x0, x1, top] = [span[0] - casing.reach, span[1] + casing.reach, heights[1] + casing.rise];
    for (const [a, b] of [
        [x0 - 0.24, x0],
        [x1, x1 + 0.24],
    ])
        mesh.box(trim, [a, heights[0] - 0.3, 0], [b, top, 0.16], ['n']);
    mesh.box(trim, [x0 - 0.3, top, 0], [x1 + 0.3, top + 0.26, 0.2], ['n']);
};

/** What runs on from bay to bay: `span` drawn out to the end of the chunk, where the next stretch of the front takes over. */
export const runningOn = ({ span: [start, end] }: FacadeSite, [x0, x1]: Vec2): Vec2 => [
    x0 < start + 0.01 && start < 0.1 ? 0 : x0,
    x1 > end - 0.01 && end > worldConfig.chunkSize - 0.1 ? worldConfig.chunkSize : x1,
];

/** One bay of a windowed front, from the ground to the top of its wall; returns how far it stands out. */
export const drawWindowedBay = (site: FacadeSite, bay: Bay, front: WindowedFront): number => {
    const { mesh, top } = site;
    const { span, street, base, passage } = bay;
    const first = street + front.ground;
    const run = runningOn(site, span);
    site.slab(front.facing, { span: run, heights: [base - 0.5, top] }, [0, 0.05]);
    site.slab(front.trim, { span: run, heights: [base - 0.5, street + 0.32] }, [0, 0.1]);
    mesh.box(front.trim, [run[0], top - 0.3, 0], [run[1], top + 0.12, 0.26], ['n']);
    if (passage) drawWayIn(site, passage, front.trim);
    if (front.pilasters)
        for (const x of span)
            site.slab(front.trim, { span: [x - 0.17, x + 0.17], heights: [street, top - 0.3] }, [0, 0.17]);
    if (front.window && front.groundWindows && !passage) drawWindow(site, span, street, front, front.window);
    for (let floor = first; floor + 2 < top; floor += front.storey) {
        const isClear = !passage || floor > passage.heights[1] + 0.5;
        if (!isClear) continue;

        site.slab(front.trim, { span: run, heights: [floor - 0.24, floor - 0.08] }, [0, 0.12]);
        if (front.window) drawWindow(site, span, floor, front, front.window);
        if (front.balconies === 'iron') drawBalcony(site, span, floor, front.trim);
        if (front.balconies === 'decks') drawDeck(site, run, floor, front.facing);
    }
    return 0.1;
};
