import { wingRandom } from '../../design/moods';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import { type Bay, drainpipe, type FacadeBuilder, type FacadeSite } from './facadeSite';
import { addPaintedDoor, doorwayOnFace } from './paintedDoors';

/**
 * The backs of the houses the gardens belong to: terraces in brick or render, each house under a pitched roof of its own,
 * with a back door and its step, a kitchen window, bedroom windows over them and a chimney. Here and there
 * somebody has left a lamp on upstairs.
 */

const walls = ['fieldBrick', 'fieldRender', 'renderOchre', 'renderSage'] as const satisfies readonly MaterialKey[];

/** Floor to floor of a house. */
const storey = 2.75;

const roofs = ['slate', 'corrugatedRust', 'corrugatedGrey'] as const satisfies readonly MaterialKey[];

const doorPaints = ['paintGreen', 'metalRust', 'darkPaint'] as const satisfies readonly MaterialKey[];

/** A sash window over `span` from `sill`, `height` high, with its sill and lintel. */
export const drawWindow = (site: FacadeSite, [x0, x1]: Vec2, [sill, height]: Vec2): void => {
    const { mesh, random } = site;
    const head = sill + height;
    if (!site.isClearOfOpening({ span: [x0 - 0.1, x1 + 0.1], heights: [sill - 0.1, head + 0.15] })) return;

    const lit = random.chance(0.12);
    mesh.box(lit ? 'litWindow' : 'darkWindow', [x0, sill, 0.05], [x1, head, 0.062], ['n']);
    for (const x of [x0, (x0 + x1) / 2 - 0.03, x1 - 0.06])
        mesh.box('plasticWhite', [x, sill, 0.05], [x + 0.06, head, 0.09], ['n']);
    for (const y of [sill, sill + height / 2, head - 0.06])
        mesh.box('plasticWhite', [x0, y, 0.05], [x1, y + 0.06, 0.09], ['n']);
    mesh.box('concrete', [x0 - 0.08, sill - 0.08, 0.05], [x1 + 0.08, sill, 0.16], ['n']);
    mesh.box('concrete', [x0 - 0.08, head, 0.05], [x1 + 0.08, head + 0.14, 0.09], ['n']);
    if (!lit && random.chance(0.25))
        mesh.box(
            random.pick(['linen', 'fabric', 'chintzBlue'] as const),
            [x0 + 0.06, sill + 0.06, 0.062],
            [x0 + 0.06 + (x1 - x0) * 0.28, head - 0.06, 0.068],
            ['n'],
        );
};

/** The back door with its step, a lamp by it that now and then still burns. */
const drawBackDoor = (site: FacadeSite, middle: number, street: number, paint: MaterialKey): void => {
    const { mesh, random, context } = site;
    const head = street + 2.1;
    if (!site.isClearOfOpening({ span: [middle - 0.75, middle + 0.75], heights: [street, head + 0.3] })) return;

    const doorway = doorwayOnFace([middle - 0.46, middle + 0.46], [street, head], 0.05);
    addPaintedDoor(context, doorway, { style: 'panel' }, () => {
        mesh.box(paint, [middle - 0.46, street, 0.05], [middle + 0.46, head, 0.09], ['n', 'bottom']);
        mesh.box('darkWindow', [middle - 0.3, street + 1.25, 0.09], [middle + 0.3, head - 0.2, 0.095], ['n']);
        mesh.box('metalPaint', [middle + 0.3, street + 0.98, 0.09], [middle + 0.36, street + 1.06, 0.14], ['n']);
    });
    mesh.box('concrete', [middle - 0.58, head, 0.05], [middle + 0.58, head + 0.12, 0.14], ['n']);
    mesh.box(
        random.chance(0.3) ? 'litWindow' : 'darkWindow',
        [middle + 0.62, head - 0.45, 0.05],
        [middle + 0.78, head - 0.22, 0.17],
        ['n'],
    );
    if (site.isFreeInFront([middle - 0.6, middle + 0.6], 0.45))
        mesh.box('concrete', [middle - 0.6, street - 0.2, 0], [middle + 0.6, street + 0.08, 0.45], ['n', 'bottom']);
};

/** How a roof is built over a house: its materials, how often it shows a gable, and how far back it runs. */
export type RoofPlan = {
    wall: MaterialKey;
    roof: MaterialKey;
    chimney: MaterialKey;
    gables: number;
    /** How far the roof reaches behind the wall's face. */
    back: number;
};

/** How often a house has a chimney. */
export const chimneyOdds = 0.6;

/** The roof over a house `span` wide: a gable end or a slope of tiles, and often a chimney with its pots. */
export const drawRoof = (site: FacadeSite, [x0, x1]: Vec2, eaves: number, plan: RoofPlan): void => {
    const { mesh, random } = site;
    const { wall, roof, chimney, gables, back } = plan;
    const middle = (x0 + x1) / 2;
    const width = x1 - x0;
    const pitch = Math.min(2.2, width * 0.3);
    // A gable end, or a slope of tiles running along the house.
    if (random.chance(gables)) {
        site.shape(
            wall,
            [
                [x0 + 0.1, eaves],
                [x1 - 0.1, eaves],
                [middle, eaves + pitch],
            ],
            [-0.12, 0.05],
        );
        for (const [a, b] of [
            [x0, middle],
            [middle, x1],
        ]) {
            const rising = a === x0;
            site.shape(
                roof,
                [
                    [a, rising ? eaves : eaves + pitch],
                    [b, rising ? eaves + pitch : eaves],
                    [b, (rising ? eaves + pitch : eaves) + 0.14],
                    [a, (rising ? eaves : eaves + pitch) + 0.14],
                ],
                [-back, 0.24],
            );
        }
    } else
        site.shape(
            roof,
            [
                [x0, eaves],
                [x1, eaves],
                [x1 - 0.5, eaves + pitch * 0.8],
                [x0 + 0.5, eaves + pitch * 0.8],
            ],
            [-back, 0.14],
        );
    if (random.chance(chimneyOdds)) {
        const x = random.pick([x0 + 0.5, x1 - 1]);
        mesh.box(chimney, [x, eaves, -0.14], [x + 0.5, eaves + pitch + 0.55, 0.1]);
        for (const pot of [0.08, 0.28])
            mesh.box('metalRust', [x + pot, eaves + pitch + 0.55, -0.08], [x + pot + 0.14, eaves + pitch + 0.8, 0.06]);
    }
};

/** What the terrace in `info` was built of, all in one go: two walls between its houses, one roof over them all and one paint on their doors. */
export const terraceOf = (info: ChunkInfo): { walls: MaterialKey[]; roof: MaterialKey; paint: MaterialKey } => {
    const terrace = wingRandom(info, 'terrace');
    const first = terrace.integer(0, walls.length - 1);
    const second = (first + terrace.integer(1, walls.length - 1)) % walls.length;
    return { walls: [walls[first], walls[second]], roof: terrace.pick(roofs), paint: terrace.pick(doorPaints) };
};

/** How often a house of a terrace shows a gable end to the gardens, and what its chimney is built of. */
export const terraceRoofs = { gables: 0.45, chimney: 'fieldBrick' } as const;

const drawSuburbBay = (site: FacadeSite, bay: Bay): number => {
    const { mesh, random } = site;
    const [x0, x1] = bay.span;
    const width = x1 - x0;
    const terrace = terraceOf(site.context.info);
    const wall = random.pick(terrace.walls);
    const { roof, paint } = terrace;
    const eaves = Math.max(3.4, site.top - random.range(0, 1.1));
    site.slab(wall, { span: bay.span, heights: [bay.base - 0.5, eaves] }, [0, 0.05]);
    mesh.box('plasticWhite', [x0, eaves - 0.12, 0], [x1, eaves, 0.2], ['n']);
    drawRoof(site, bay.span, eaves, { wall, roof, ...terraceRoofs, back: 0.14 });
    const doorLeft = random.chance(0.5);
    const doorAt = doorLeft ? x0 + width * 0.27 : x1 - width * 0.27;
    const windowAt = doorLeft ? x1 - width * 0.3 : x0 + width * 0.3;
    drawBackDoor(site, doorAt, bay.street, paint);
    drawWindow(site, [windowAt - 0.8, windowAt + 0.8], [bay.street + 0.95, 1.15]);
    for (let sill = bay.street + storey; sill + 1.35 < eaves; sill += storey)
        for (const at of [doorAt, windowAt]) drawWindow(site, [at - 0.5, at + 0.5], [sill, 1.05]);
    return 0.05;
};

/** The backs of a terrace of houses. */
export const suburbFacade: FacadeBuilder = {
    bayWidths: [4.4, 6.8],
    drawBay: drawSuburbBay,
    drawJoint: (site, x, [left, right], face) => {
        if (site.random.chance(0.6)) drainpipe(site, x, Math.max(left.street, right.street), face);
    },
};
