import { courtRunsOn } from '../../design/archetypes/courtKit';
import { worldConfig } from '../../design/worldConfig';
import { middleOfSpan } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { alongToFaceX, type Bay, drainpipe, type FacadeSite } from './facadeSite';
import { drawWayIn, runningOn } from './windowedFront';

/**
 * The fronts of the yards of the night's places: a multi-storey car park seen from inside its own well, and the blind
 * brick back of a club.
 */

/** The car park's levels: from floor to floor, how thick a slab is, and how far the decks stand out from the wall. */
export const deck = { storey: 3, slab: 0.35, out: 0.95, parapet: 1.05, levels: 4 } as const;

/** The seven strokes of a level's number, by where each lies in a box one wide and two high. */
const strokes = {
    top: [0, 1, 1.86, 2],
    middle: [0, 1, 0.93, 1.07],
    bottom: [0, 1, 0, 0.14],
    upperLeft: [0, 0.14, 1, 2],
    upperRight: [0.86, 1, 1, 2],
    lowerLeft: [0, 0.14, 0, 1],
    lowerRight: [0.86, 1, 0, 1],
} as const satisfies Record<string, readonly number[]>;

const digits: readonly (readonly (keyof typeof strokes)[])[] = [
    ['upperRight', 'lowerRight'],
    ['top', 'upperRight', 'middle', 'lowerLeft', 'bottom'],
    ['top', 'upperRight', 'middle', 'lowerRight', 'bottom'],
    ['upperLeft', 'middle', 'upperRight', 'lowerRight'],
];

/** The number of a level painted large on its parapet, `number` from 1. */
const paintLevel = ({ mesh }: FacadeSite, number: number, x: number, foot: number): void => {
    const [wide, high] = [0.42, 0.34];
    for (const stroke of digits[number - 1]) {
        const [a, b, c, d] = strokes[stroke];
        mesh.box(
            'roadPaint',
            [x + (a - 0.5) * wide, foot + c * high, deck.out],
            [x + (b - 0.5) * wide, foot + d * high, deck.out + 0.006],
            ['n'],
        );
    }
};

/** Where the decks of this side stop: short of the deck of the wall it meets at a corner, or they would cross. */
const deckRun = (site: FacadeSite, span: Vec2): Vec2 => {
    const { side, context } = site;
    let [x0, x1] = runningOn(site, span);
    if (side === 'n' || side === 's') return [x0, x1];

    const size = worldConfig.chunkSize;
    for (const beside of ['n', 's'] satisfies Side[]) {
        if (courtRunsOn(context, beside)) continue;

        const corner = alongToFaceX(side, beside === 'n' ? 0 : size);
        if (corner < size / 2) x0 = Math.max(x0, deck.out);
        else x1 = Math.min(x1, size - deck.out);
    }
    return [x0, x1];
};

/** The slab a level stands on and the parapet along it. */
const drawParapet = ({ mesh }: FacadeSite, [x0, x1]: Vec2, floor: number): void => {
    const { slab, out, parapet } = deck;
    mesh.box('concrete', [x0, floor - slab, 0.05], [x1, floor, out], ['n']);
    mesh.box('streakedConcrete', [x0, floor, out - 0.18], [x1, floor + parapet, out], ['bottom']);
    mesh.box('concrete', [x0, floor + parapet, out - 0.22], [x1, floor + parapet + 0.07, out + 0.03], []);
};

/** What is inside one level: the dim lit depth under the slab over it, and a lamp up there, now and then dead. */
const drawInside = ({ mesh, random }: FacadeSite, [x0, x1]: Vec2, floor: number): void => {
    const soffit = floor + deck.storey - deck.slab;
    mesh.box('deckSoffit', [x0, soffit - 0.012, 0.06], [x1, soffit, deck.out - 0.25], ['top', 'n']);
    const middle = (x0 + x1) / 2;
    const isLit = random.chance(0.8);
    mesh.box('metalDark', [middle - 0.66, soffit - 0.09, 0.3], [middle + 0.66, soffit - 0.012, 0.46], ['top']);
    mesh.box(isLit ? 'sodium' : 'darkWindow', [middle - 0.6, soffit - 0.12, 0.33], [middle + 0.6, soffit - 0.09, 0.43]);
};

/** A column at `x`, up through every level behind the parapets, its foot striped against bumpers. */
const drawColumn = (site: FacadeSite, x: number, street: number): void => {
    const { mesh } = site;
    const size = worldConfig.chunkSize;
    const [a, b] = [Math.max(0, x - 0.2), Math.min(size, x + 0.2)];
    mesh.box('garageConcrete', [a, street - 0.3, 0.05], [b, deck.storey - deck.slab, 0.34], ['n', 'bottom']);
    mesh.box('megaHazard', [a - 0.01, street, 0.05], [b + 0.01, street + 0.9, 0.36], ['n', 'bottom']);
    for (let level = 1; level < deck.levels + 1; level++) {
        const floor = level * deck.storey;
        mesh.box('garageConcrete', [a, floor, 0.3], [b, floor + deck.storey - deck.slab, 0.66], ['top', 'bottom']);
    }
};

/** A lamp on a pole leaning in over the roof, the only thing to stand against the sky. */
const drawRoofLamp = ({ mesh }: FacadeSite, x: number, foot: number): void => {
    const top = foot + 2.3;
    mesh.tube('metalDark', [x, foot, 0.5], [x, top, 0.5], 0.05, 6);
    mesh.tube('metalDark', [x, top, 0.5], [x, top + 0.08, 1.1], 0.035, 5);
    mesh.box('metalDark', [x - 0.16, top + 0.04, 0.95], [x + 0.16, top + 0.16, 1.4], ['bottom']);
    mesh.box('sodium', [x - 0.12, top, 1], [x + 0.12, top + 0.04, 1.35], ['top']);
};

/** One bay of a multi-storey car park: columns and dark at the foot, then deck over deck up to the lamps on its roof. */
export const drawDeckBay = (site: FacadeSite, bay: Bay): number => {
    const { mesh } = site;
    const { span, street, base, passage } = bay;
    const { storey, slab, out, levels, parapet } = deck;
    // The decks go up as high as they go, whatever the wall behind them does.
    const roof = (levels + 1) * storey;
    const top = Math.max(site.top, roof + parapet);
    const run = runningOn(site, span);
    const decks = deckRun(site, span);
    site.slab('garageConcrete', { span: run, heights: [base - 0.5, top] }, [0, 0.04]);
    site.slab('darkPaint', { span: run, heights: [street + 0.16, storey - slab] }, [0.04, 0.05]);
    for (let level = 1; level <= levels; level++)
        site.slab('deckDepth', { span: run, heights: [level * storey, level * storey + storey - slab] }, [0.04, 0.05]);
    site.slab('curb', { span: run, heights: [base - 0.5, street + 0.16] }, [0, 0.3]);
    if (passage) drawWayIn(site, passage, 'paintYellow');
    if (!passage) drawInside(site, decks, 0);
    for (let level = 1; level <= levels; level++) drawInside(site, decks, level * storey);
    for (let level = 1; level <= levels + 1; level++) drawParapet(site, decks, level * storey);
    drawColumn(site, span[0], street);
    if (span[1] > site.span[1] - 0.01) drawColumn(site, span[1], street);

    // Its levels are numbered once to a side, up one stack of parapets.
    const half = worldConfig.chunkSize / 2;
    if (span[0] <= half && span[1] > half)
        for (let level = 1; level <= levels; level++)
            paintLevel(site, level, middleOfSpan(span), level * storey + 0.18);
    if (span[0] <= 4 && span[1] > 4) drawRoofLamp(site, span[0] + 0.5, roof + parapet);
    mesh.box('concrete', [run[0], top - 0.06, 0], [run[1], top + 0.06, 0.12], ['n']);
    return out;
};

/** One high slot of a window on the back of the club, barred, the violet of the floor inside behind it. */
const drawSlot = ({ mesh }: FacadeSite, [x0, x1]: Vec2, sill: number, isLit: boolean): void => {
    mesh.box(isLit ? 'clubPane' : 'darkWindow', [x0, sill, 0.05], [x1, sill + 0.5, 0.07], ['n']);
    mesh.box('concrete', [x0 - 0.1, sill - 0.12, 0.05], [x1 + 0.1, sill, 0.18], ['n']);
    mesh.box('concrete', [x0 - 0.1, sill + 0.5, 0.05], [x1 + 0.1, sill + 0.64, 0.12], ['n']);
    for (let x = x0 + 0.3; x < x1 - 0.1; x += 0.3)
        mesh.box('metalDark', [x - 0.015, sill, 0.07], [x + 0.015, sill + 0.5, 0.1], ['n', 'top', 'bottom']);
};

/** One bay of the back of a club: blind dark brick, slots of violet far up, a pipe now and then, a red lamp over the door. */
export const drawBackBay = (site: FacadeSite, bay: Bay): number => {
    const { mesh, random } = site;
    const { span, street, base, passage } = bay;
    const top = Math.max(site.top, 12);
    const run = runningOn(site, span);
    site.slab('brickDark', { span: run, heights: [base - 0.5, top] }, [0, 0.05]);
    site.slab('grimeConcrete', { span: run, heights: [base - 0.5, street + 0.45] }, [0, 0.09]);
    mesh.box('concrete', [run[0], top - 0.22, 0], [run[1], top + 0.1, 0.22], ['n']);
    const inset: Vec2 = [span[0] + 0.5, span[1] - 0.5];
    drawSlot(site, inset, 4.3, random.chance(0.7));
    drawSlot(site, inset, 7.4, random.chance(0.25));
    if (random.chance(0.3)) drainpipe(site, span[0] + 0.2, street, 0.05);
    if (!passage) return 0.09;

    drawWayIn(site, passage, 'metalDark');
    const middle = middleOfSpan(passage.span);
    const lamp = passage.heights[1] + site.casing.rise + 0.42;
    mesh.box('metalDark', [middle - 0.2, lamp + 0.1, 0.05], [middle + 0.2, lamp + 0.16, 0.24], ['n']);
    mesh.box('clubRedLight', [middle - 0.13, lamp - 0.02, 0.07], [middle + 0.13, lamp + 0.1, 0.18], ['n']);
    return 0.09;
};
