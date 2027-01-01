import { windowsThrough } from '../../design/homeWindows';
import type { MaterialKey } from '../../materials/materialCatalog';
import { subtractRects } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { alongToFaceX, type Bay, type FacadeBuilder, type FacadeSite } from './facadeSite';

/**
 * The player's own house from its street (`design/homeWindows.ts`): cream render over a plinth of stone, green shutters folded
 * back from every window of theirs, and a floor over it with its blinds down, under a roof of tiles.
 */

/** The top of the plinth, the band between the two floors, and the sill and the height of the windows over it. */
const [plinth, band, upperSill, upperHeight] = [0.42, 2.92, 3.62, 1.2];
/** How far the roof comes out over the wall, how far back it runs, and how far up. */
const roof = { over: 0.42, back: 2.6, rise: 1.25 } as const;

/** A piece of trim along the whole front, cut where the holes in the wall are. */
const runTrim = (
    site: FacadeSite,
    material: MaterialKey,
    { span, heights, out }: { span: Vec2; heights: Vec2; out: number },
    holes: readonly Rect[],
): void => {
    const whole: Rect = { x0: span[0], z0: heights[0], x1: span[1], z1: heights[1] };
    for (const { x0, z0, x1, z1 } of subtractRects(whole, [...holes]))
        if (x1 - x0 > 0.02) site.slab(material, { span: [x0, x1], heights: [z0, z1] }, [0, out]);
};

/** A shutter of green slats, folded back flat on the wall. */
const drawShutter = ({ mesh }: FacadeSite, [x0, x1]: Vec2, [low, high]: Vec2): void => {
    mesh.box('paintGreen', [x0, low, 0], [x1, high, 0.035], ['n']);
    for (let y = low + 0.09; y + 0.05 < high - 0.06; y += 0.085)
        mesh.box('paintGreen', [x0 + 0.05, y, 0.035], [x1 - 0.05, y + 0.045, 0.05], ['n']);
};

/** The frame round a hole in the wall, its sill of stone, and its shutters where there is room for them. */
const dressWindow = (site: FacadeSite, [x0, x1]: Vec2, [low, high]: Vec2, isShuttered: boolean): void => {
    const { mesh } = site;
    for (const [a, b] of [
        [x0 - 0.07, x0],
        [x1, x1 + 0.07],
    ])
        mesh.box('plasticWhite', [a, low, 0], [b, high + 0.07, 0.03], ['n']);
    mesh.box('plasticWhite', [x0, high, 0], [x1, high + 0.07, 0.03], ['n']);
    mesh.box('concrete', [x0 - 0.12, low - 0.07, 0], [x1 + 0.12, low, 0.12], ['n']);
    if (!isShuttered) return;

    const wide = Math.min(0.62, (x1 - x0) / 2);
    drawShutter(site, [x0 - 0.1 - wide, x0 - 0.1], [low, high]);
    drawShutter(site, [x1 + 0.1, x1 + 0.1 + wide], [low, high]);
};

/** A window of the floor above, its roller blind let down, as every blind on the street is. */
const drawBlindWindow = (site: FacadeSite, middle: number): void => {
    const { mesh } = site;
    const span: Vec2 = [middle - 0.55, middle + 0.55];
    const heights: Vec2 = [upperSill, upperSill + upperHeight];
    dressWindow(site, span, heights, false);
    mesh.box('plasticWhite', [span[0], heights[0], 0], [span[1], heights[1], 0.012], ['n']);
    for (let y = heights[0] + 0.07; y < heights[1]; y += 0.07)
        mesh.box('concrete', [span[0], y, 0.012], [span[1], y + 0.006, 0.0135], ['n']);
};

/** The slope of the roof towards the street, its eaves boarded under, and a gutter along them. */
const drawEaves = ({ mesh, top }: FacadeSite, [x0, x1]: Vec2): void => {
    const { over, back, rise } = roof;
    const steep = Math.hypot(over + back, rise);
    const corners: [Vec3, Vec3, Vec3, Vec3] = [
        [x0, top, over],
        [x1, top, over],
        [x1, top + rise, -back],
        [x0, top + rise, -back],
    ];
    mesh.quad('pantile', corners, [0, (over + back) / steep, rise / steep]);
    mesh.box('plasticWhite', [x0, top - 0.1, 0], [x1, top - 0.02, over], ['n']);
    mesh.tube('metalPaint', [x0, top - 0.03, over + 0.05], [x1, top - 0.03, over + 0.05], 0.05, 6);
};

/** A little roof of tiles over the front door, a lamp beside that, and the number of the house. */
const drawPorch = (site: FacadeSite, door: Vec2, head: number): void => {
    const { mesh } = site;
    const [x0, x1] = [door[0] - 0.45, door[1] + 0.45];
    const [low, high, out] = [head + 0.34, head + 0.62, 0.95];
    const steep = Math.hypot(out, high - low);
    mesh.quad(
        'pantile',
        [
            [x0, low, out],
            [x1, low, out],
            [x1, high, 0],
            [x0, high, 0],
        ],
        [0, out / steep, (high - low) / steep],
    );
    mesh.box('walnut', [x0, low - 0.05, 0], [x1, low - 0.005, out], ['n']);
    for (const x of [x0 + 0.06, x1 - 0.12])
        mesh.tube('walnut', [x + 0.03, low - 0.62, 0.02], [x + 0.03, low - 0.05, out - 0.18], 0.035, 4);
    const lamp = door[1] + 0.33;
    mesh.box('metalDark', [lamp - 0.04, 1.86, 0], [lamp + 0.04, 2, 0.06], ['n']);
    mesh.roundedBox('frostedGlass', [lamp - 0.055, 1.74, 0.05], [lamp + 0.055, 1.98, 0.16], 0.03, 2);
    mesh.box('porcelain', [door[1] + 0.26, 1.5, 0], [door[1] + 0.42, 1.62, 0.014], ['n']);
};

const drawHomeFront = (site: FacadeSite, bay: Bay): number => {
    const { context, side, opening } = site;
    const windows = windowsThrough(context.info, side).map(({ span, heights, frosted }) => {
        const [a, b] = [alongToFaceX(side, span[0]), alongToFaceX(side, span[1])];
        return { span: [Math.min(a, b), Math.max(a, b)] as Vec2, heights, frosted };
    });
    const holes = windows.map(
        ({ span, heights }): Rect => ({ x0: span[0], z0: heights[0], x1: span[1], z1: heights[1] }),
    );
    runTrim(site, 'greyRubble', { span: bay.span, heights: [bay.base - 0.3, plinth], out: 0.06 }, holes);
    runTrim(site, 'plasticWhite', { span: bay.span, heights: [band, band + 0.16], out: 0.05 }, holes);
    for (const { span, heights, frosted } of windows)
        dressWindow(site, span, heights, !frosted && span[1] - span[0] < 2.4);
    const count = Math.max(1, Math.round((bay.span[1] - bay.span[0]) / 4.6));
    for (let index = 0; index < count; index++)
        drawBlindWindow(site, bay.span[0] + ((bay.span[1] - bay.span[0]) * (index + 0.5)) / count);
    if (opening) drawPorch(site, opening.span, opening.heights[1]);
    drawEaves(site, bay.span);
    return 0.06;
};

/** The whole of one side of the house, its front door in it. */
export const homeFacade: FacadeBuilder = { bayWidths: [16, 16], gatewayReach: 16, drawBay: drawHomeFront };
