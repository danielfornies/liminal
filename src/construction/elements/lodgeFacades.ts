import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import { wallFacePoint } from '../edgeFrame';
import { alongToFaceX, type Bay, type FacadeBuilder, type FacadeSite, glazingBars } from './facadeSite';
import { addGlow } from './lighting';
import { drawWindowedBay, type WindowedFront } from './windowedFront';

/**
 * The buildings that stand out in the snow: a great hotel of stone and dark boards under a roof as steep as a hill, half
 * its windows lit, and a bath house of logs. Their roofs are hipped where the building ends and run on where it does not.
 */

/** A roof over a front: how far its eaves hang out, how far back over the building it runs, and how high it climbs. */
type Roof = { material: MaterialKey; overhang: number; reach: number; rise: number };

/** A steep roof from the eaves back over the building, a hip at each end where the building stops. */
const raiseRoof = (site: FacadeSite, roof: Roof): void => {
    const { mesh, top } = site;
    const { material, overhang, reach, rise } = roof;
    const size = 16;
    const ends = (['start', 'end'] as const).map((end) => site.endOf(end));
    // Beside a lower stretch of the building the roof stops at a gable, down to the lower roof.
    for (const [index, end] of ends.entries())
        if (end.kind === 'runsOn' && end.over < -0.1) {
            const x = index ? size : 0;
            const low = Math.max(0, top + end.over);
            const gable: [Vec3, Vec3, Vec3, Vec3] = [
                [x, low, 0],
                [x, top, 0],
                [x, top + rise, -reach],
                [x, low, -reach],
            ];
            mesh.quad('charredWood', gable, [index ? 1 : -1, 0, 0]);
        }
    const [startsHere, endsHere] = ends.map(({ kind }) => kind === 'corner');
    const across = (z: number): Vec2 => [startsHere ? -z : 0, endsHere ? size + z : size];
    const [low, high] = [across(overhang), across(-reach)];
    const face: [Vec3, Vec3, Vec3, Vec3] = [
        [low[0], top, overhang],
        [low[1], top, overhang],
        [high[1], top + rise, -reach],
        [high[0], top + rise, -reach],
    ];
    mesh.quad(material, face, [0, reach + overhang, rise]);
    // The boards under the eaves, and the edge of the roof over them.
    const [x0, x1] = across(0);
    mesh.quad(
        'plankOld',
        [
            [low[0], top - 0.02, overhang],
            [low[1], top - 0.02, overhang],
            [x1, top - 0.02, 0],
            [x0, top - 0.02, 0],
        ],
        [0, -1, 0],
    );
    mesh.box('charredWood', [low[0], top - 0.2, overhang - 0.05], [low[1], top + 0.06, overhang]);
    mesh.box('charredWood', [high[0], top + rise - 0.1, -reach - 0.12], [high[1], top + rise + 0.16, -reach + 0.08]);
};

const lodgeRoof: Roof = { material: 'slate', overhang: 0.7, reach: 3.1, rise: 5.6 };

const lodge: WindowedFront = {
    facing: 'fieldStone',
    trim: 'charredWood',
    ground: 3.5,
    storey: 3.05,
    groundWindows: true,
    window: {
        width: 0.46,
        sill: 0.7,
        height: 1.75,
        head: 'flat',
        panes: [3, 3],
        frame: 'paintCream',
        lit: 0.55,
        drape: 'velvet',
    },
};

/** A window standing up out of the roof under a gable of its own, with a light in it more often than not. */
const raiseDormer = (site: FacadeSite, middle: number): void => {
    const { mesh, top, random } = site;
    const [half, foot, height, front] = [0.72, top + 0.75, 1.5, 0.12];
    const ridge = foot + height + 0.95;
    const back = -1.9;
    const outline: Vec2[] = [
        [middle - half, foot],
        [middle - half, foot + height],
        [middle, ridge - 0.12],
        [middle + half, foot + height],
        [middle + half, foot],
    ];
    site.shape('charredWood', outline, [back, front]);
    mesh.box(
        random.chance(0.6) ? 'litWindow' : 'darkWindow',
        [middle - 0.42, foot + 0.3, front],
        [middle + 0.42, foot + 1.45, front + 0.016],
        ['n'],
    );
    glazingBars(site, 'paintCream', [middle - 0.42, middle + 0.42], [foot + 0.3, 1.15], front + 0.012, [2, 3]);
    for (const hand of [-1, 1] as const) {
        const eave: Vec2 = [middle + hand * (half + 0.22), foot + height - 0.26];
        mesh.quad(
            lodgeRoof.material,
            [
                [eave[0], eave[1], front + 0.25],
                [middle, ridge, front + 0.25],
                [middle, ridge, back],
                [eave[0], eave[1], back],
            ],
            [hand * 0.8, 0.6, 0],
        );
    }
};

/** The way into the hotel: a deep timber porch on two posts, a lantern burning under it. */
const raisePorch = (site: FacadeSite, { span, heights }: NonNullable<Bay['passage']>): void => {
    const { mesh, casing, side, context } = site;
    const [x0, x1, head] = [
        span[0] - casing.reach - 0.35,
        span[1] + casing.reach + 0.35,
        heights[1] + casing.rise + 0.2,
    ];
    const middle = (x0 + x1) / 2;
    const out = 1.5;
    if (!site.mount({ span: [x0, x1], heights: [head, head + 1.3] })) return;

    for (const hand of [-1, 1] as const) {
        const eave = hand < 0 ? x0 - 0.2 : x1 + 0.2;
        const slope: [Vec3, Vec3, Vec3, Vec3] = [
            [eave, head, out],
            [middle, head + 1.2, out],
            [middle, head + 1.2, 0],
            [eave, head, 0],
        ];
        mesh.quad('slate', slope, [hand * 0.6, 0.8, 0]);
        mesh.quad('plankOld', slope.map(([x, y, z]): Vec3 => [x, y - 0.06, z]) as typeof slope, [-hand * 0.6, -0.8, 0]);
        // A bracket up out of the wall in place of a post, so nothing stands before the door.
        const foot = hand < 0 ? x0 : x1;
        mesh.tube('charredWood', [foot, head - 1.1, 0.05], [foot, head, out - 0.25], 0.07, 4);
        mesh.box('charredWood', [foot - 0.07, head - 0.05, 0], [foot + 0.07, head + 0.09, out]);
    }
    const lightPosition = wallFacePoint(side, alongToFaceX(side, middle), head + 0.2, 0.9);
    addGlow(context, 'bulbWarm', { lightPosition, candela: 12 }, (slot) =>
        mesh.sphere(slot, [middle, head + 0.35, 0.75], 0.09, 8),
    );
    mesh.tube('metalDark', [middle, head + 0.44, 0.75], [middle, head + 1.1, 0.75], 0.012, 4);
};

export const lodgeFacade: FacadeBuilder = {
    bayWidths: [3, 3.6],
    even: true,
    drawBay: (site, bay) => {
        const front = drawWindowedBay(site, bay, lodge);
        if (bay.passage) raisePorch(site, bay.passage);
        raiseDormer(site, middleOfSpan(bay.span));
        return front;
    },
    drawOver: (site) => raiseRoof(site, lodgeRoof),
};

const bathHouse: WindowedFront = {
    facing: 'cabinLog',
    trim: 'plankOld',
    ground: 8,
    storey: 8,
    groundWindows: true,
    window: { width: 0.2, sill: 1.15, height: 0.75, head: 'flat', panes: [2, 1], frame: 'plankOld', lit: 0.75 },
};

/** The bath house: one low floor of logs, small windows with the stoves' light in them, and a great deal of roof. */
export const cabinFacade: FacadeBuilder = {
    bayWidths: [3.6, 4.4],
    even: true,
    drawBay: (site, bay) => {
        if (bay.passage) raisePorch(site, bay.passage);
        return drawWindowedBay(site, bay, bathHouse);
    },
    drawOver: (site) => raiseRoof(site, { material: 'plankOld', overhang: 1, reach: 3.1, rise: 3.4 }),
};
