import { clamp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import { wallFacePoint } from '../edgeFrame';
import { alongToFaceX, type Bay, type FacadeBuilder, type FacadeSite } from './facadeSite';
import { addGlow } from './lighting';
import { drawWindowedBay, type WindowedFront } from './windowedFront';

/**
 * The buildings that stand in open farmland as if they had been delivered to the wrong address: a furniture store, one
 * great windowless box with a chair on its roof, and a block of offices all of glass.
 */

/** The chair on the roof of the store over a way in: its strokes, along the front and up from the roof. */
const chair: readonly [Vec2, Vec2][] = [
    [
        [-1.5, 0.2],
        [-1.5, 6.2],
    ],
    [
        [-1.5, 3.1],
        [1.7, 3.1],
    ],
    [
        [1.7, 3.1],
        [1.7, 0.2],
    ],
];

const raiseChair = (site: FacadeSite, middle: number): void => {
    const { mesh, top, side, context } = site;
    const at = clamp(middle, 2.4, 13.6);
    const lightPosition = wallFacePoint(side, alongToFaceX(side, at), top + 1.2, 1.8);
    addGlow(context, 'neonWhite', { lightPosition, candela: 46 }, (slot) => {
        for (const [[x0, y0], [x1, y1]] of chair)
            mesh.box(
                slot,
                [at + Math.min(x0, x1) - 0.11, top + Math.min(y0, y1) - 0.11, -0.72],
                [at + Math.max(x0, x1) + 0.11, top + Math.max(y0, y1) + 0.11, -0.5],
            );
    });
    // What holds it up, from behind.
    for (const x of [at - 1.5, at + 1.7]) mesh.tube('metalDark', [x, top + 2.6, -0.75], [x, top, -2.6], 0.05, 4);
};

const drawStoreBay = (site: FacadeSite, { span, base, street, passage }: Bay): number => {
    const { mesh, top } = site;
    site.slab('concrete', { span, heights: [base - 0.5, street + 0.9] }, [0, 0.12]);
    site.slab('corrugatedGrey', { span, heights: [street + 0.9, top - 1.5] }, [0, 0.07]);
    mesh.box('signOrange', [span[0], top - 1.5, 0], [span[1], top + 0.1, 0.2], ['n']);
    for (const y of [top - 1.56, top + 0.06]) mesh.box('metalDark', [span[0], y, 0], [span[1], y + 0.07, 0.24], ['n']);
    if (!passage) {
        site.slab('metalDark', { span: [span[0] - 0.04, span[0] + 0.04], heights: [street, top - 1.5] }, [0, 0.13]);
        return 0.13;
    }
    const { casing } = site;
    const [x0, x1, head] = [
        passage.span[0] - casing.reach - 0.5,
        passage.span[1] + casing.reach + 0.5,
        passage.heights[1] + casing.rise,
    ];
    const out = 0.42;
    for (const [a, b] of [
        [x0, passage.span[0] - casing.reach],
        [passage.span[1] + casing.reach, x1],
    ])
        mesh.box('signOrange', [a, passage.heights[0] - 0.4, 0], [b, head + 1.4, out], ['n']);
    mesh.box('signOrange', [x0, head, 0], [x1, head + 1.4, out], ['n']);
    // One chair to a side, however many rooms long the store is.
    if (site.endOf('start').kind === 'corner') raiseChair(site, (x0 + x1) / 2);
    return out;
};

export const storeFacade: FacadeBuilder = {
    bayWidths: [3.6, 4.4],
    even: true,
    gatewayReach: 1,
    drawBay: drawStoreBay,
};

const offices: WindowedFront = {
    facing: 'metalDark',
    trim: 'metalPaint',
    ground: 3.4,
    storey: 3,
    groundWindows: true,
    window: {
        width: 0.97,
        sill: 0.12,
        height: 2.62,
        head: 'flat',
        panes: [2, 1],
        frame: 'metalPaint',
        pane: 'skylineGlass',
        lit: 0.03,
    },
};

/** Floor over floor of glass with the sky in it, a light left on here and there. */
export const officeFacade: FacadeBuilder = {
    bayWidths: [2.4, 3],
    even: true,
    drawBay: (site, bay) => drawWindowedBay(site, bay, offices),
};
