import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import type { ZoneId } from '../../types/world';
import type { Bay, FacadeBuilder, FacadeSite } from './facadeSite';

/**
 * The buildings among the villas (`design/villaBuildings.ts`) from their streets: rendered, under a flat roof, as low as the
 * houses either side, some with a floor over them whose blinds are down. A garage has a row of shutters, a bar its awning, a
 * shop its windows, and whatever lies down a stair only a strip of glass bricks to let some light fall on it.
 */

/** What is let into a stretch of wall either side of the door: how wide each is, how far apart, and how one is drawn. */
type Bays = { wide: number; every: number; draw: (site: FacadeSite, span: Vec2, street: number) => void };

type Premises = {
    plinth: MaterialKey;
    coping: MaterialKey;
    bays: Bays;
    over?: (site: FacadeSite, span: Vec2, street: number) => void;
};

/** A frame standing out round a hole `span` wide and `heights` high. */
const frameRound = (
    { mesh }: FacadeSite,
    material: MaterialKey,
    [x0, x1]: Vec2,
    [low, high]: Vec2,
    wide = 0.08,
): void => {
    for (const [a, b] of [
        [x0 - wide, x0],
        [x1, x1 + wide],
    ])
        mesh.box(material, [a, low, 0], [b, high + wide, 0.07], ['n']);
    mesh.box(material, [x0, high, 0], [x1, high + wide, 0.07], ['n']);
};

/** A shutter let down to the ground, wide enough for a car, and the two studs on it that it is pulled up by. */
const drawShutter = (site: FacadeSite, span: Vec2, street: number): void => {
    const { mesh } = site;
    const [x0, x1] = span;
    const head = street + 2.65;
    frameRound(site, 'concrete', span, [street - 0.3, head], 0.14);
    mesh.box('shutterSteel', [x0, street + 0.05, 0], [x1, head, 0.035], ['n']);
    mesh.box('metalDark', [x0, street - 0.3, 0], [x1, street + 0.05, 0.05], ['n']);
    for (const x of [x0 + 0.6, x1 - 0.72])
        mesh.box('metalDark', [x, street + 0.34, 0.035], [x + 0.12, street + 0.4, 0.075], ['n']);
};

/** A window of `panes` beside each other, its sill `sill` over the street. */
const drawGlazing = (
    site: FacadeSite,
    [x0, x1]: Vec2,
    [low, high]: Vec2,
    { frame, glass, panes }: { frame: MaterialKey; glass: MaterialKey; panes: number },
): void => {
    const { mesh } = site;
    frameRound(site, frame, [x0, x1], [low, high]);
    mesh.box(glass, [x0, low, 0], [x1, high, 0.012], ['n']);
    for (let bar = 1; bar < panes; bar++) {
        const x = x0 + ((x1 - x0) * bar) / panes;
        mesh.box(frame, [x - 0.03, low, 0], [x + 0.03, high, 0.06], ['n']);
    }
    mesh.box('concrete', [x0 - 0.12, low - 0.08, 0], [x1 + 0.12, low, 0.16], ['n']);
};

/** The awning of a bar, in broad stripes, wound out over the tables all along its front. */
const windOutAwning = ({ mesh }: FacadeSite, [x0, x1]: Vec2, street: number): void => {
    const [high, low, out] = [street + 4.2, street + 3.72, 1.5];
    const count = Math.max(2, Math.round((x1 - x0) / 0.45));
    const steep = Math.hypot(out, high - low);
    for (let stripe = 0; stripe < count; stripe++) {
        const [a, b] = [stripe, stripe + 1].map((edge) => x0 + ((x1 - x0) * edge) / count);
        const cloth: MaterialKey = stripe % 2 ? 'awningCream' : 'awningGreen';
        for (const [lift, facing] of [
            [0.006, 1],
            [-0.006, -1],
        ])
            mesh.quad(
                cloth,
                [
                    [a, low + lift, out],
                    [b, low + lift, out],
                    [b, high + lift, 0.03],
                    [a, high + lift, 0.03],
                ],
                [0, (facing * out) / steep, (facing * (high - low)) / steep],
            );
        mesh.box(cloth, [a, low - 0.22, out - 0.006], [b, low, out + 0.006]);
    }
    mesh.tube('metalPaint', [x0, high, 0.06], [x1, high, 0.06], 0.045, 6);
    for (const x of [x0 + 0.1, x1 - 0.1])
        mesh.tube('metalPaint', [x, high - 0.5, 0.02], [x, low, out - 0.03], 0.018, 4);
};

/** The floor over the tall ones, which nobody has been seen at either: its windows over the street, in metres. */
const upstairs = { band: 4.15, sill: 4.62, high: 1, wide: 1.1, every: 3.9 } as const;

/** The windows of the floor above, every blind let down, over a band along the whole front. */
const drawUpstairs = (site: FacadeSite, [x0, x1]: Vec2, street: number): void => {
    const { mesh } = site;
    const { band, sill, high, wide, every } = upstairs;
    mesh.box('concrete', [x0, street + band, 0], [x1, street + band + 0.14, 0.06], ['n']);
    const count = Math.round((x1 - x0) / every);
    const heights: Vec2 = [street + sill, street + sill + high];
    for (let index = 0; index < count; index++) {
        const middle = x0 + ((x1 - x0) * (index + 0.5)) / count;
        const span: Vec2 = [middle - wide / 2, middle + wide / 2];
        frameRound(site, 'plasticWhite', span, heights, 0.06);
        mesh.box('estateBlind', [span[0], heights[0], 0], [span[1], heights[1], 0.03], ['n']);
        mesh.box('concrete', [span[0] - 0.1, heights[0] - 0.07, 0], [span[1] + 0.1, heights[0], 0.12], ['n']);
    }
};

const cellar: Premises = {
    plinth: 'estateBrick',
    coping: 'concrete',
    bays: {
        wide: 1.5,
        every: 3.1,
        draw: (site, span, street) => {
            const heights: Vec2 = [street + 1.7, street + 2.3];
            frameRound(site, 'concrete', span, heights);
            site.mesh.box('backlitGlassBlock', [span[0], heights[0], 0], [span[1], heights[1], 0.03], ['n']);
            site.mesh.box('grating', [span[0] + 0.3, street + 0.5, 0], [span[1] - 0.3, street + 0.86, 0.02], ['n']);
        },
    },
};

const premises: Partial<Record<ZoneId, Premises>> = {
    parking: {
        plinth: 'concrete',
        coping: 'pantile',
        bays: { wide: 2.9, every: 3.5, draw: drawShutter },
    },
    arcade: {
        plinth: 'estateBrick',
        coping: 'concrete',
        bays: {
            wide: 2.1,
            every: 2.7,
            draw: (site, span, street) =>
                drawGlazing(site, span, [street + 0.95, street + 2.5], {
                    frame: 'walnut',
                    glass: 'litWindow',
                    panes: 3,
                }),
        },
        over: windOutAwning,
    },
    furnitureStore: {
        plinth: 'estateGranite',
        coping: 'concrete',
        bays: {
            wide: 3,
            every: 3.5,
            draw: (site, span, street) =>
                drawGlazing(site, span, [street + 0.45, street + 2.75], {
                    frame: 'metalPaint',
                    glass: 'litWindow',
                    panes: 2,
                }),
        },
    },
    club: cellar,
    service: cellar,
    poolrooms: cellar,
};

const drawPremises = (site: FacadeSite, { span, base, street, passage }: Bay): number => {
    const { mesh, top, context, side, opening } = site;
    const { neighbor } = context.info.edges[side];
    const { plinth, coping, bays, over } = premises[neighbor.zone] ?? cellar;
    site.slab(plinth, { span, heights: [base - 0.3, street + 0.4] }, [0, 0.04]);
    mesh.box(coping, [span[0], top - 0.16, 0], [span[1], top + 0.05, 0.1], ['n']);
    if (top > street + upstairs.sill + upstairs.high) drawUpstairs(site, span, street);
    // It keeps its back and its sides to the gardens of its neighbours.
    if (!context.info.streetAxis) return 0.1;

    const clear = passage && opening ? [passage.span[0] - 0.75, passage.span[1] + 0.75] : undefined;
    const runs: Vec2[] = clear
        ? [
              [span[0] + 0.5, clear[0]],
              [clear[1], span[1] - 0.5],
          ]
        : [[span[0] + 0.5, span[1] - 0.5]];
    for (const run of runs) {
        const count = Math.floor((run[1] - run[0] + bays.every - bays.wide) / bays.every);
        const first = middleOfSpan(run) - ((count - 1) * bays.every) / 2;
        for (let index = 0; index < count; index++) {
            const middle = first + index * bays.every;
            bays.draw(site, [middle - bays.wide / 2, middle + bays.wide / 2], street);
        }
    }
    over?.(site, [span[0] + 0.4, span[1] - 0.4], street);
    return 0.1;
};

/** The whole of one side of a building among the villas, the door in it. */
export const premisesFacade: FacadeBuilder = { bayWidths: [16, 16], gatewayReach: 16, drawBay: drawPremises };
