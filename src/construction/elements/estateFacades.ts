import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import { type Bay, drainpipe, type FacadeBuilder, type FacadeSite, glazingBars } from './facadeSite';
import { addPaintedDoor, doorwayOnFace } from './paintedDoors';

/**
 * The blocks round the empty lots, after the large-panel estates built from Berlin to Pripyat: one storey-high
 * panel to a room, tarred joints between them, and every bay the same from the plinth to the roof. A bay is a
 * room's wide window, a kitchen's narrow pair, a stack of balconies or the stair with its door at the foot.
 */

/** Floor to floor, and how far the first floor stands over the street, above the cellar's vents. */
const storey = 2.7;
const raisedGround = 0.6;

type BayKind = 'room' | 'kitchen' | 'balcony' | 'stair';

const balconyFronts = ['blockPanelBlue', 'renderOchre', 'renderSage', 'corrugatedGrey', 'panelConcrete'] as const;

export const doorPaints = ['paintGreen', 'metalRust', 'darkPaint'] as const satisfies readonly MaterialKey[];

/** A window over `span` from `sill`, its casements in white: dark, or lit behind a curtain by someone still in. */
const drawWindow = (site: FacadeSite, span: Vec2, [sill, height]: Vec2, casements: number): void => {
    const { mesh, random } = site;
    const [x0, x1] = span;
    const head = sill + height;
    if (!site.isClearOfOpening({ span: [x0 - 0.1, x1 + 0.1], heights: [sill - 0.1, head + 0.1] })) return;

    const fate = random.weighted({ dark: 14, lit: 0.8, boarded: 0.9 });
    const pane: MaterialKey = fate === 'lit' ? 'litWindow' : fate === 'boarded' ? 'plankOld' : 'darkWindow';
    mesh.box(pane, [x0, sill, 0], [x1, head, 0.012], ['n']);
    for (const [a, b] of [
        [x0, x0 + 0.07],
        [x1 - 0.07, x1],
    ])
        mesh.box('plasticWhite', [a, sill, 0], [b, head, 0.045], ['n']);
    for (const y of [sill, head - 0.07]) mesh.box('plasticWhite', [x0, y, 0], [x1, y + 0.07, 0.045], ['n']);
    mesh.box('metalPaint', [x0 - 0.05, sill - 0.04, 0], [x1 + 0.05, sill, 0.11], ['n']);
    if (fate === 'boarded') return;

    for (let casement = 1; casement < casements; casement++) {
        const x = x0 + ((x1 - x0) * casement) / casements;
        mesh.box('plasticWhite', [x - 0.045, sill + 0.07, 0], [x + 0.045, head - 0.07, 0.04], ['n']);
    }
    if (fate === 'lit' || random.chance(0.4)) {
        const drawn = (x1 - x0) * random.range(0.15, 0.4);
        mesh.box(
            random.pick(['linen', 'fabric', 'paintCream'] as const),
            [x0 + 0.07, sill + 0.07, 0.012],
            [x0 + 0.07 + drawn, head - 0.07, 0.018],
            ['n'],
        );
    }
    glazingBars(site, 'plasticWhite', span, [sill, height], 0, [1, 1]);
};

/** A balcony on its slab before a door and a window: open over a painted front, or glazed in by whoever lives there. */
const drawBalcony = (site: FacadeSite, [x0, x1]: Vec2, floor: number, front: MaterialKey): void => {
    const { mesh, random } = site;
    const middle = (x0 + x1) / 2;
    const span: Vec2 = [x0 + 0.25, x1 - 0.25];
    if (!site.isClearOfOpening({ span, heights: [floor - 0.2, floor + 2.4] })) return;

    drawWindow(site, [middle - 0.95, middle + 0.25], [floor + 0.9, 1.35], 2);
    drawWindow(site, [middle + 0.27, middle + 1], [floor + 0.12, 2.13], 1);
    // The one on the ground floor would stand in the way of whoever walks along the block.
    if (floor < site.top - 3 * storey + 0.6) return;
    if (!site.mount({ span, heights: [floor - 0.2, floor + 1.1] })) return;

    const reach = 0.95;
    mesh.box('concrete', [span[0], floor - 0.16, 0], [span[1], floor, reach], ['n']);
    mesh.box(front, [span[0] + 0.05, floor + 0.08, reach - 0.06], [span[1] - 0.05, floor + 1, reach], []);
    mesh.box('metalDark', [span[0], floor + 1.02, reach - 0.07], [span[1], floor + 1.07, reach + 0.01]);
    for (const x of [span[0], span[1] - 0.05]) {
        mesh.box(front, [x, floor + 0.08, 0], [x + 0.05, floor + 1, reach - 0.06], ['n']);
        mesh.box('metalDark', [x, floor + 1.02, 0], [x + 0.05, floor + 1.07, reach], ['n']);
    }
    if (random.chance(0.3)) {
        mesh.box(
            'darkWindow',
            [span[0] + 0.03, floor + 1.07, reach - 0.05],
            [span[1] - 0.03, floor + 2.3, reach - 0.03],
        );
        const panes = 4;
        for (let pane = 0; pane <= panes; pane++) {
            const x = span[0] + ((span[1] - span[0]) * pane) / panes;
            mesh.box('plankOld', [x - 0.03, floor + 1.07, reach - 0.07], [x + 0.03, floor + 2.3, reach - 0.01]);
        }
        mesh.box(
            'corrugatedGrey',
            [span[0] - 0.05, floor + 2.3, 0],
            [span[1] + 0.05, floor + 2.35, reach + 0.1],
            ['n'],
        );
    } else if (random.chance(0.4)) {
        // Washing on a line, stiff with rain.
        for (let x = span[0] + 0.3; x < span[1] - 0.5; x += random.range(0.5, 0.8))
            mesh.box(
                random.pick(['linen', 'fabric', 'fabricDark'] as const),
                [x, floor + 1.1, reach + 0.08],
                [x + random.range(0.25, 0.42), floor + random.range(1.55, 1.8), reach + 0.09],
            );
    }
    if (random.chance(0.35))
        mesh.box(
            'metalRust',
            [span[1] - 0.3, floor - random.range(0.7, 1.6), 0],
            [span[1] - 0.24, floor - 0.16, 0.006],
            ['n'],
        );
};

/** The way in to a stair: a steel door under a concrete canopy on two fins, a step before it and a lamp over it. */
const drawEntrance = (site: FacadeSite, middle: number, street: number): void => {
    const { mesh, random, context } = site;
    const span: Vec2 = [middle - 1.1, middle + 1.1];
    const head = street + 2.15;
    if (!site.isClearOfOpening({ span, heights: [street, head + 0.4] })) return;

    const paint = random.pick(doorPaints);
    const doorway = doorwayOnFace([middle - 0.55, middle + 0.55], [street, head], 0);
    addPaintedDoor(context, doorway, { style: 'metal' }, () => {
        mesh.box(paint, [middle - 0.55, street, 0], [middle + 0.55, head, 0.05], ['n', 'bottom']);
        mesh.box('darkWindow', [middle - 0.4, street + 1.2, 0.05], [middle - 0.12, head - 0.25, 0.058], ['n']);
        mesh.box('metalPaint', [middle + 0.36, street + 0.95, 0.05], [middle + 0.4, street + 1.25, 0.1], ['n']);
    });
    // The plate of bells, a row to a floor.
    mesh.box('metalPaint', [middle + 0.68, street + 1.2, 0], [middle + 0.86, street + 1.55, 0.03], ['n']);
    if (!site.isFreeInFront(span, 0.8) || !site.mount({ span, heights: [street, head + 0.35] })) return;

    mesh.box('concrete', [span[0], head + 0.12, 0], [span[1], head + 0.28, 1.1], ['n']);
    mesh.box('frostedGlass', [middle - 0.12, head, 0.02], [middle + 0.12, head + 0.1, 0.16], ['n']);
};

/** The lit slots of a stair, set half a storey off the rooms' windows as its landings are. */
const drawStair = (site: FacadeSite, bay: Bay, floors: readonly number[]): void => {
    const middle = middleOfSpan(bay.span);
    if (!bay.passage) drawEntrance(site, middle, bay.street);
    for (const floor of floors) {
        const sill = floor + storey - 0.1;
        if (sill + 1 > site.top - 0.25) break;

        drawWindow(site, [middle - 0.6, middle + 0.6], [sill, 1], 2);
    }
};

/** The joints round a bay's panels, tarred over by hand, or the floor slabs showing between a block's brick. */
const drawJoints = (site: FacadeSite, bay: Bay, floors: readonly number[]): void => {
    const [x0, x1] = bay.span;
    const isBrick = site.context.info.zone.materials.wallUpper.endsWith('Brick');
    for (const floor of floors)
        site.slab(
            isBrick ? 'concrete' : 'grimeConcrete',
            { span: [x0, x1], heights: isBrick ? [floor - 0.2, floor] : [floor - 0.04, floor + 0.02] },
            isBrick ? [0, 0.03] : [0, 0.012],
        );
    if (!isBrick)
        site.slab('grimeConcrete', { span: [x1 - 0.03, x1 + 0.03], heights: [bay.street, site.top] }, [0, 0.012]);
};

/** A television aerial on the roof's edge, a little bent. */
const drawAerial = (site: FacadeSite, x: number): void => {
    const { mesh, random } = site;
    const height = random.range(1, 1.8);
    const lean = random.range(-0.15, 0.15);
    mesh.tube('metalDark', [x, site.top, -0.06], [x + lean, site.top + height, -0.06], 0.018, 4);
    for (let rung = 0; rung < 4; rung++) {
        const y = site.top + height - 0.08 - rung * 0.13;
        const half = 0.18 + rung * 0.05;
        mesh.box('metalDark', [x + lean - half, y, -0.068], [x + lean + half, y + 0.012, -0.056]);
    }
};

const drawEstateBay = (site: FacadeSite, bay: Bay): number => {
    const { mesh, random } = site;
    const [x0, x1] = bay.span;
    const middle = (x0 + x1) / 2;
    const first = bay.street + raisedGround;
    const floors: number[] = [];
    for (let floor = first; floor + 2.4 < site.top; floor += storey) floors.push(floor);

    site.slab('concrete', { span: bay.span, heights: [bay.base - 0.5, first] }, [0, 0.07]);
    mesh.box('concrete', [x0, site.top - 0.22, 0], [x1, site.top - 0.02, 0.1], ['n']);
    mesh.box('metalPaint', [x0, site.top - 0.02, -0.14], [x1, site.top + 0.05, 0.13]);
    drawJoints(site, bay, floors);

    const kind: BayKind = random.weighted({ room: 4, kitchen: 2, balcony: 3.2, stair: x1 - x0 > 2.6 ? 1.6 : 0 });
    if (kind === 'stair') drawStair(site, bay, floors);
    const front = random.pick(balconyFronts);
    for (const floor of kind === 'stair' ? [] : floors) {
        if (kind === 'room') drawWindow(site, [middle - 0.95, middle + 0.95], [floor + 0.9, 1.4], 3);
        else if (kind === 'balcony') drawBalcony(site, bay.span, floor, front);
        else {
            drawWindow(site, [middle - 1.05, middle - 0.25], [floor + 0.9, 1.4], 1);
            drawWindow(site, [middle + 0.35, middle + 0.85], [floor + 1.5, 0.8], 1);
        }
    }
    if (kind !== 'stair')
        site.slab(
            'darkWindow',
            { span: [middle - 0.25, middle + 0.25], heights: [first - 0.34, first - 0.14] },
            [0.07, 0.075],
        );
    if (random.chance(0.3)) drawAerial(site, random.range(x0 + 0.3, x1 - 0.3));
    return 0;
};

/** A panel estate's blocks, their bays all one width. */
export const estateFacade: FacadeBuilder = {
    bayWidths: [2.9, 3.5],
    even: true,
    drawBay: drawEstateBay,
    drawJoint: (site, x, [left, right], face) => {
        if (site.random.chance(0.16)) drainpipe(site, x, Math.max(left.street, right.street), face);
    },
};
