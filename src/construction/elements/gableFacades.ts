import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import type { Bay, FacadeBuilder, FacadeSite } from './facadeSite';

/**
 * The side of the next house, where the one that leaned on it has been pulled down: its rooms still show on the bricks,
 * floor over floor, each with its own wallpaper, the sooty line of its flue and the slant of its stairs.
 */

const storey = 3.1;

const papers = [
    'wallpaper',
    'bedroomWallpaper',
    'bedroomWallpaperWorn',
    'paintCream',
    'paintGreen',
] as const satisfies readonly MaterialKey[];

/** What a room left of itself on the wall: its paper, the line of its floor, and a ragged edge where the plaster came away. */
const printRoom = (site: FacadeSite, [x0, x1]: Vec2, floor: number): void => {
    const { random, mesh } = site;
    const paper = random.pick(papers);
    const top = floor + storey - 0.32;
    const pieces = 5;
    const step = (x1 - x0) / pieces;
    for (let piece = 0; piece < pieces; piece++) {
        const from = x0 + piece * step;
        site.slab(
            paper,
            {
                span: [from, from + step],
                heights: [floor + 0.18 + random.range(0, 0.16), top - random.range(0, 0.7) ** 2],
            },
            [0.04, 0.06],
        );
    }
    // The stubs of the joists, sawn off along the wall.
    for (let x = x0 + 0.2; x < x1; x += 0.42)
        if (site.isClearOfOpening({ span: [x, x + 0.1], heights: [floor - 0.1, floor + 0.1] }))
            mesh.box('charredWood', [x, floor - 0.1, 0.04], [x + 0.08, floor + 0.1, random.range(0.08, 0.2)]);
};

/** The slant the stairs left, tread by tread, from one floor to the next. */
const printStair = (site: FacadeSite, [x0, x1]: Vec2, floor: number): void => {
    const treads = 14;
    const step = (x1 - x0) / treads;
    for (let tread = 0; tread < treads; tread++) {
        const y = floor + ((tread + 0.5) / treads) * storey;
        site.slab(
            'paintCream',
            {
                span: [x0 + tread * step, x0 + (tread + 1) * step],
                heights: [y, Math.min(y + 1.1, floor + storey + 0.6)],
            },
            [0.04, 0.062],
        );
        site.slab(
            'charredWood',
            { span: [x0 + tread * step, x0 + (tread + 1) * step], heights: [y - 0.12, y] },
            [0.04, 0.066],
        );
    }
};

const drawGableBay = (site: FacadeSite, { span, street, base }: Bay): number => {
    const { top } = site;
    site.slab('brickDark', { span, heights: [base - 0.4, top] }, [0, 0.04]);
    const [x0, x1] = [span[0] + 0.09, span[1] - 0.09];
    // The stairs ran up the one bay by the street, in every house.
    const isStair = span[0] < 0.6;
    const floors = Math.floor((top - street - 1.4) / storey);
    for (let floor = 0; floor < floors; floor++) {
        const foot = street + 0.15 + floor * storey;
        if (isStair) printStair(site, [x0, x1], foot);
        else printRoom(site, [x0, x1], foot);
    }
    return 0.06;
};

export const gableFacade: FacadeBuilder = { bayWidths: [3.6, 4.2], even: true, drawBay: drawGableBay };
