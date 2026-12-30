import { typedKeys } from '../shared/objects';
import type { Vec2 } from '../types/geometry';

/**
 * Where things lie on the sheets that wall works are cut from: many bands, posters or pictures share one
 * texture, so a room hung with a dozen of them pays for one draw. The painters in `textures/` lay each sheet
 * out by these tables, and `construction/elements/wallWorks.ts` cuts it by them.
 */

/** A piece of a sheet, in texture coordinates with v up. */
export type SheetCell = { u: Vec2; v: Vec2 };

/** The bands of each band sheet, from its foot up. Each runs on without a seam along the sheet's width. */
export const bandSheets = {
    mosaic: ['key', 'wave', 'guilloche', 'fish', 'diamonds', 'rosettes', 'ripples', 'checker'],
    carved: ['vine', 'quatrefoil', 'zigzag', 'laurel', 'stars', 'waves', 'arcade', 'palmette'],
    painted: ['hands', 'dolls', 'squiggles', 'triangles', 'hazard', 'measure', 'glyphs', 'bigTop'],
} as const;

export type BandSheet = keyof typeof bandSheets;
export type BandOf<S extends BandSheet> = (typeof bandSheets)[S][number];

/** How many bands every band sheet holds. */
export const bandCount = 8;

/** Where on its sheet the band at `row` lies, from its foot to its top, as fractions of the sheet's height. */
export const bandSpan = (row: number): Vec2 => [row / bandCount, (row + 1) / bandCount];

/** A grid of cells filling a sheet, left to right and top to bottom. */
const grid = (columns: number, rows: number, [top, bottom]: Vec2 = [1, 0]): SheetCell[] =>
    Array.from({ length: columns * rows }, (_, index) => {
        const [column, row] = [index % columns, Math.floor(index / columns)];
        const tall = (top - bottom) / rows;
        return {
            u: [column / columns, (column + 1) / columns],
            v: [top - (row + 1) * tall, top - row * tall],
        };
    });

/** Two rows of posters over two rows of small papers: memos, charts, photographs, drawings, flyers. */
export const posterCells = grid(4, 2, [1, 0.25]);
/** What is printed on the posters of each sheet of paper, in their cells' order. */
export const posters = {
    town: ['spiral', 'picture', 'cat', 'circus', 'drink', 'liner', 'face', 'butterfly'],
    house: ['mountains', 'shapes', 'safety', 'flower', 'planets', 'swimmer', 'works', 'eyes'],
} as const;
/** The posters of a sheet that show any of `prints`. */
export const postersOf = <S extends keyof typeof posters>(
    sheet: S,
    prints: readonly (typeof posters)[S][number][],
): SheetCell[] => posterCells.filter((_, index) => prints.some((print) => print === posters[sheet][index]));
export const paperCells = grid(8, 2, [0.25, 0]);

/** Four broad pieces over eight small tags and stencils. */
export const graffitiPieces = grid(2, 2, [1, 0.5]);
export const graffitiTags = grid(4, 1, [0.5, 0.25]);
export const graffitiStencils = grid(4, 1, [0.25, 0]);

/** The rooms seen through translucent glass, two to a row. */
export const glassRooms = [
    'office',
    'pool',
    'hotel',
    'classroom',
    'workshop',
    'club',
    'greenhouse',
    'corridor',
] as const;
export type GlassRoom = (typeof glassRooms)[number];
export const glassRoomCells = grid(2, 4);

/** Old paintings on plaster, each fading into the wall round it. */
export const frescoes = ['procession', 'garden', 'heavens', 'peacocks'] as const;
export type Fresco = (typeof frescoes)[number];
export const frescoCells = grid(2, 2);

/** What the painted vaults of a basilica show, in the order they lie on their sheet. */
export const ceilingPictures = ['ascent', 'gathering', 'descent', 'vacancy'] as const;
export type CeilingPicture = (typeof ceilingPictures)[number];
export const ceilingPictureCells = grid(2, 2);

/** The paintings of the palace's walls, each twice as wide as tall and whole to its gilt border. */
export const palaceFrescoes = ['lampsAtDusk', 'supper'] as const;
export const palaceFrescoCells = grid(1, 2);

/** Mould on a wall that has been wet too long, each growth fading into the wall round it. */
export const moulds = ['black', 'green', 'damp', 'rot'] as const;
export type Mould = (typeof moulds)[number];
export const mouldCells = grid(2, 2);

/** What gathers on water that has stood indoors. */
export const scums = ['duckweed', 'blanket', 'wrack', 'froth'] as const;
export type Scum = (typeof scums)[number];
export const scumCells = grid(2, 2);

/** The share of the algae's strip that stands over the water it grows along. */
export const algaeOverWater = 0.62;

/** What the first people painted on rock, and the last. */
export const rockPictures = ['hands', 'herd', 'hunt', 'signs'] as const;
export type RockPicture = (typeof rockPictures)[number];
export const rockPictureCells = grid(2, 2);

/** The flat colours of painted stripes, arrows and great shapes on a wall, a row to each on one small sheet. */
export const wallPaints = {
    white: '#e6e2d6',
    cream: '#d8c79c',
    ochre: '#c08a2c',
    orange: '#c05a22',
    rust: '#8e3a1e',
    red: '#a82a24',
    brown: '#4e3222',
    black: '#1b1b1d',
    grey: '#7c7f80',
    navy: '#1e3054',
    blue: '#2d6296',
    sky: '#7fb0c2',
    teal: '#1f6e6a',
    green: '#4c7a3a',
    pink: '#c9647e',
    violet: '#5b3f7a',
} as const;
export type WallPaint = keyof typeof wallPaints;

/**
 * How high up the paint sheet a flat colour lies, at the heart of its row, clear of its neighbours. Its rows
 * run the sheet's whole width, so a stripe of any length is drawn at one height of it.
 */
export const paintRow = (paint: WallPaint): number => {
    const paints = typedKeys(wallPaints);
    return (paints.indexOf(paint) + 0.5) / paints.length;
};
