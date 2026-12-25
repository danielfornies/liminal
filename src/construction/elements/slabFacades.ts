import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { type Bay, drainpipe, type FacadeBuilder, type FacadePatch, type FacadeSite } from './facadeSite';
import { addPaintedDoor, doorwayOnFace } from './paintedDoors';

/**
 * The megacity's slab blocks, after the tong lau and the walled blocks of Hong Kong: an arcade of pilotis
 * and roller shutters at the foot, then storeys 3.1 m apart, each marked by a slab edge. Every storey
 * has its grilled windows, caged balconies and grids of air-conditioning units, with laundry poles out of
 * the windows, a drainpipe down the joints and fronts that stand a little proud of their neighbours.
 */

/** Floor to floor of a slab's upper storeys, and the width of one window bay along it. */
const storey = 3.1;
const columnPitch = 2.1;

const facings = [
    'blockConcrete',
    'blockStreaked',
    'streakedConcrete',
    'panelConcrete',
] as const satisfies readonly MaterialKey[];
const laundry = ['fabric', 'linen', 'fabricDark', 'plasticWhite'] as const satisfies readonly MaterialKey[];

/** What a slab front is drawn on: the mesh and stream it draws with, and where its wall is clear of an opening. */
export type SlabSurface = {
    context: ChunkContext;
    mesh: MeshBatcher;
    random: SeededRandom;
    isClear: (patch: FacadePatch) => boolean;
};

/** Which sort of cell a storey leans to along one stretch of the front. */
type Character = 'plain' | 'caged' | 'cooled';

const characters = {
    plain: { window: 6, cage: 1, units: 1.5, shuttered: 1.2 },
    caged: { window: 2, cage: 6, units: 1, shuttered: 0.6 },
    cooled: { window: 3, cage: 1, units: 5, shuttered: 0.8 },
} as const satisfies Record<Character, Record<'window' | 'cage' | 'units' | 'shuttered', number>>;

/** A window `width` wide on the floor at `floor`, dark or lit, under a lintel and over a sill, behind iron bars. */
const drawWindow = (surface: SlabSurface, x: number, floor: number, front: number, lit: number): void => {
    const { mesh, random, context } = surface;
    const [sill, height, half] = [floor + 0.85, 1.3, 0.52];
    mesh.box(
        random.chance(lit) ? 'litWindow' : 'darkWindow',
        [x - half, sill, front],
        [x + half, sill + height, front + 0.006],
        ['n'],
    );
    mesh.box(
        'concrete',
        [x - half - 0.1, sill + height, front],
        [x + half + 0.1, sill + height + 0.1, front + 0.1],
        ['n'],
    );
    mesh.box('concrete', [x - half - 0.1, sill - 0.1, front], [x + half + 0.1, sill, front + 0.16], ['n']);
    context.withDetail(
        'slabGrille',
        () => {
            for (let bar = 0; bar <= 4; bar++) {
                const at = x - half + 0.04 + (bar * (2 * half - 0.08)) / 4;
                mesh.box(
                    'metalDark',
                    [at - 0.012, sill, front + 0.05],
                    [at + 0.012, sill + height, front + 0.074],
                    ['n'],
                );
            }
            mesh.box(
                'metalDark',
                [x - half, sill + height / 2 - 0.012, front + 0.05],
                [x + half, sill + height / 2 + 0.012, front + 0.074],
                ['n'],
            );
        },
        true,
    );
};

/** The finer bars of a cage: a bar every quarter metre across its front, and its sides' rails and posts. */
const drawCageBars = ({ mesh, context }: SlabSurface, x: number, floor: number, front: number): void => {
    const [half, reach, high] = [0.95, 0.95, 2.2];
    context.withDetail(
        'slabCage',
        () => {
            for (let bar = 1; bar < 8; bar++) {
                const at = x - half + (bar * 2 * half) / 8;
                mesh.box(
                    'metalDark',
                    [at - 0.012, floor + 0.1, front + reach - 0.02],
                    [at + 0.012, floor + high, front + reach],
                    ['n'],
                );
            }
            for (const side of [-half, half - 0.03]) {
                mesh.box(
                    'metalDark',
                    [x + side, floor + 1.05, front],
                    [x + side + 0.03, floor + 1.09, front + reach],
                    ['n'],
                );
                mesh.box(
                    'metalDark',
                    [x + side, floor + 0.1, front],
                    [x + side + 0.03, floor + high, front + 0.03],
                    ['n'],
                );
            }
        },
        true,
    );
};

/** A caged balcony: a slab out of the front, an iron cage round it to the ceiling, and washing hung inside. */
const drawCage = (surface: SlabSurface, x: number, floor: number, front: number, lit: number): void => {
    const { mesh, random } = surface;
    const [half, reach, high] = [0.95, 0.95, 2.2];
    mesh.box(
        random.chance(lit) ? 'litWindow' : 'darkWindow',
        [x - 0.55, floor + 0.2, front],
        [x + 0.55, floor + 2.2, front + 0.006],
        ['n'],
    );
    mesh.box('concrete', [x - half, floor, front], [x + half, floor + 0.1, front + reach]);
    mesh.box('metalDark', [x - half, floor + high, front], [x + half, floor + high + 0.03, front + reach], ['bottom']);
    for (const side of [-half, half - 0.04])
        mesh.box(
            'metalDark',
            [x + side, floor + 0.1, front + reach - 0.04],
            [x + side + 0.04, floor + high, front + reach],
        );
    mesh.box(
        'metalDark',
        [x - half, floor + 1.05, front + reach - 0.03],
        [x + half, floor + 1.09, front + reach],
        ['n'],
    );
    mesh.box(
        'metalDark',
        [x - half, floor + high - 0.04, front + reach - 0.03],
        [x + half, floor + high, front + reach],
        ['n'],
    );
    drawCageBars(surface, x, floor, front);
    if (random.chance(0.35)) {
        const cloth = random.pick(laundry);
        for (const at of [-0.5, 0.1])
            mesh.box(
                cloth,
                [x + at, floor + 0.55, front + reach * 0.5],
                [x + at + 0.4, floor + 1.7, front + reach * 0.5 + 0.015],
            );
    }
};

/** A window left behind a grid of air-conditioning units, two rows of them on an iron rack. */
const drawUnits = (surface: SlabSurface, x: number, floor: number, front: number, lit: number): void => {
    const { mesh, random } = surface;
    mesh.box(
        random.chance(lit) ? 'litWindow' : 'darkWindow',
        [x - 0.52, floor + 0.85, front],
        [x + 0.52, floor + 2.15, front + 0.006],
        ['n'],
    );
    mesh.box('metalDark', [x - 0.85, floor + 0.6, front], [x + 0.85, floor + 0.65, front + 0.5], ['n']);
    mesh.box('metalDark', [x - 0.85, floor + 1.65, front], [x + 0.85, floor + 1.7, front + 0.5], ['n']);
    for (const row of [0, 1])
        for (const column of [-0.42, 0.42]) {
            if (random.chance(0.15)) continue;

            const y = floor + 0.65 + row * 1.05;
            const unit = random.pick(['plasticBeige', 'metalPaint', 'plasticWhite'] as const);
            mesh.box(
                unit,
                [x + column - 0.38, y, front + 0.05],
                [x + column + 0.38, y + 0.55, front + 0.42],
                ['n', 'bottom'],
            );
            mesh.box(
                'metalDark',
                [x + column - 0.28, y + 0.08, front + 0.42],
                [x + column + 0.28, y + 0.47, front + 0.425],
                ['n'],
            );
        }
};

/** A window with its steel shutter pulled down over the glass. */
const drawShuttered = (surface: SlabSurface, x: number, floor: number, front: number): void => {
    const { mesh, random } = surface;
    mesh.box('darkWindow', [x - 0.52, floor + 0.85, front], [x + 0.52, floor + 2.15, front + 0.006], ['n']);
    mesh.box(
        random.pick(['shutterSteel', 'metalPaint'] as const),
        [x - 0.6, floor + 0.8, front + 0.02],
        [x + 0.6, floor + 2.1, front + 0.07],
        ['n'],
    );
    mesh.box('concrete', [x - 0.7, floor + 2.15, front], [x + 0.7, floor + 2.25, front + 0.1], ['n']);
};

/** A bamboo pole out of a window, slanting up, hung with washing. */
const drawLaundryPole = (surface: SlabSurface, x: number, floor: number, front: number): void => {
    const { mesh, random } = surface;
    const [from, to]: [number, number] = [floor + 1.4, floor + 2.1];
    mesh.tube('plankOld', [x, from, front + 0.1], [x + random.range(-0.2, 0.2), to, front + 1.9], 0.025, 5);
    for (let item = 0; item < 3; item++) {
        const along = 0.35 + item * 0.28;
        const y = from + (to - from) * along;
        const cloth = random.pick(laundry);
        const hang = random.range(0.5, 0.9);
        mesh.box(
            cloth,
            [x - 0.2, y - hang, front + 0.1 + along * 1.8],
            [x + 0.2, y - 0.04, front + 0.115 + along * 1.8],
        );
    }
};

/** One upper storey's floor edge and cells along `span`, its floor at `floor`. */
const drawStorey = (
    surface: SlabSurface,
    [x0, x1]: Vec2,
    floor: number,
    front: number,
    character: Character,
    lit: number,
): void => {
    const { mesh, random } = surface;
    mesh.box('concrete', [x0, floor - 0.14, 0], [x1, floor + 0.1, front + 0.14], ['n']);
    const columns = Math.max(1, Math.floor((x1 - x0) / columnPitch));
    const margin = (x1 - x0 - (columns - 1) * columnPitch) / 2;
    for (let column = 0; column < columns; column++) {
        const x = x0 + margin + column * columnPitch;
        if (!surface.isClear({ span: [x - 1, x + 1], heights: [floor, floor + storey] })) continue;

        const cell = random.weighted(characters[character]);
        if (cell === 'window') drawWindow(surface, x, floor, front, lit);
        else if (cell === 'cage') drawCage(surface, x, floor, front, lit);
        else if (cell === 'units') drawUnits(surface, x, floor, front, lit);
        else drawShuttered(surface, x, floor, front);
        if (cell !== 'cage' && random.chance(0.05)) drawLaundryPole(surface, x, floor, front);
    }
};

/** The arcade at a slab's foot: pilotis, and between them shops behind roller shutters, under a canopy. */
const drawArcade = (surface: SlabSurface, [x0, x1]: Vec2, [bottom, head]: Vec2, front: number, lit: number): void => {
    const { mesh, random, context } = surface;
    const columns = Math.max(1, Math.floor((x1 - x0) / (columnPitch * 1.25)));
    const pitch = (x1 - x0) / columns;
    for (let column = 0; column < columns; column++) {
        const [a, b] = [x0 + column * pitch, x0 + (column + 1) * pitch];
        if (!surface.isClear({ span: [a, b], heights: [bottom, head] })) continue;

        const shopHeight = head - bottom - 0.9;
        const state = random.weighted({ shut: 3, half: 3, open: 2 });
        const down = state === 'shut' ? 1 : state === 'half' ? random.range(0.35, 0.75) : 0;
        mesh.box(
            random.chance(lit * 2) ? 'litWindow' : 'darkWindow',
            [a + 0.25, bottom, front],
            [b - 0.25, bottom + shopHeight, front + 0.006],
            ['n'],
        );
        if (down > 0) {
            const shutter: Vec2 = [bottom + shopHeight * (1 - down), bottom + shopHeight];
            const doorway = doorwayOnFace([a + 0.25, b - 0.25], shutter, front + 0.04);
            addPaintedDoor(context, doorway, { style: 'metal', manner: 'shutter', motion: 'sink' }, () =>
                mesh.box(
                    'shutterSteel',
                    [a + 0.25, shutter[0], front + 0.04],
                    [b - 0.25, shutter[1], front + 0.1],
                    ['n', 'bottom'],
                ),
            );
        }
        mesh.box(
            'darkPaint',
            [a + 0.2, bottom + shopHeight, front + 0.02],
            [b - 0.2, head - 0.45, front + 0.12],
            ['n'],
        );
    }
    for (let column = 0; column <= columns; column++) {
        const x = x0 + column * pitch;
        if (!surface.isClear({ span: [x - 0.3, x + 0.3], heights: [bottom, head] })) continue;

        mesh.box('concrete', [x - 0.24, bottom, front], [x + 0.24, head - 0.35, front + 0.45], ['bottom']);
    }
    mesh.box('concrete', [x0, head - 0.4, 0], [x1, head - 0.25, front + 0.95], ['n']);
};

/**
 * A slab front over `span`, its arcade from `heights[0]` to `ground` where there is one, its storeys from
 * `firstFloor` up to `heights[1]`, standing `front` out of the surface. `lit` is the share of its windows
 * with someone awake behind.
 */
export const drawSlabFront = (
    surface: SlabSurface,
    span: Vec2,
    options: { base: number; ground: number | null; firstFloor: number; top: number; front: number; lit: number },
): void => {
    const { mesh, random } = surface;
    const { base, ground, firstFloor, top, front, lit } = options;
    if (ground !== null) drawArcade(surface, span, [base, ground], front, lit);
    const character = random.pick(['plain', 'caged', 'cooled'] as const);
    for (let floor = firstFloor; floor + 2.4 < top; floor += storey)
        drawStorey(surface, span, floor, front, random.chance(0.7) ? character : 'plain', lit);
    mesh.box('concrete', [span[0], top - 0.5, 0], [span[1], top - 0.1, front + 0.25], ['n']);
};

const drawSlabBay = (site: FacadeSite, bay: Bay): number => {
    const { mesh: batcher, random, context } = site;
    const front = random.range(0.05, 0.45);
    const base = bay.base - 0.5;
    const ground = bay.street + 4.6;
    const surface: SlabSurface = { context, mesh: batcher, random, isClear: (patch) => site.isClearOfOpening(patch) };
    site.slab(random.pick(facings), { span: bay.span, heights: [base, site.top] }, [0, front]);
    let firstFloor = ground;
    if (bay.passage) firstFloor = Math.max(ground, bay.passage.heights[1] + 0.4);
    const lit = random.range(0.04, 0.16);
    drawSlabFront(surface, bay.span, {
        base: bay.street,
        ground: bay.passage ? null : ground,
        firstFloor,
        top: site.top,
        front,
        lit,
    });
    return front;
};

/** The megacity's slab blocks, bays four to eight metres wide. */
export const slabFacade: FacadeBuilder = {
    bayWidths: [4.2, 8.4],
    drawBay: drawSlabBay,
    drawJoint: (site, x, [left, right], face) => {
        if (site.random.chance(0.45)) drainpipe(site, x, Math.max(left.street, right.street), face);
    },
};
