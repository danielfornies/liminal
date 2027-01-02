import type { ChunkContext } from '../construction/ChunkContext';
import { wallFacesOf } from '../construction/elements/wallFace';
import {
    type ArrowLook,
    type BandLook,
    hangPicture,
    layMural,
    markWall,
    openWindow,
    type Papering,
    paintStripes,
    pointTheWay,
    putUpPapers,
    runBands,
    type WallSite,
} from '../construction/elements/wallWorks';
import type { MaterialKey } from '../materials/materialCatalog';
import type { PaintingSubject } from '../materials/textures/paintingTexture';
import {
    type BandOf,
    frescoCells,
    type GlassRoom,
    graffitiPieces,
    graffitiStencils,
    graffitiTags,
    paperCells,
    postersOf,
    type SheetCell,
    type WallPaint,
} from '../materials/wallSheets';
import { hash, SeededRandom } from '../shared/random';
import type { ChunkInfo } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { sides, type ZoneId } from '../types/world';
import { abstractSubjects, classicSubjects, paintingTones, surrealSubjects } from './artworks';
import { isDarkHall } from './darkHalls';
import { wearOf } from './wear';

/**
 * What the walls of each place are worked with, over what hangs on them (`hangings.ts`): mosaic borders in
 * the baths, stripes sweeping up the walls of offices and schools, sprayed names in the alleys, frescoes in
 * the catacombs, and glass onto the light of another room.
 */

/** Abstract paintings with something on them to see across a room. */
const boldSubjects = abstractSubjects.filter((subject) => subject !== 'monochrome');

/** One way a place may work its walls, and the odds that a room of it does. */
type WallWork = { chance: number } & (
    | {
          kind: 'bands';
          /** Bands laid one over another, of which a room takes one set. */
          looks: readonly (readonly BandLook[])[];
          bottom: readonly number[];
          gap?: number;
          /** The shortest stretch of wall it runs along: a frieze cut up by a room's panels would look like a mistake. */
          least?: number;
      }
    | { kind: 'stripes'; paints: readonly (readonly WallPaint[])[]; bottom: Vec2; width: Vec2 }
    | ({ kind: 'papers' } & Papering)
    | {
          kind: 'marks';
          material: MaterialKey;
          cells: readonly SheetCell[];
          /** Width over height, and the widths it comes in. */
          aspect: number;
          width: Vec2;
          bottom: Vec2;
          askew?: number;
          most: number;
      }
    | { kind: 'mural'; materials: readonly MaterialKey[]; border: MaterialKey }
    | {
          kind: 'window';
          rooms: readonly GlassRoom[];
          frame: MaterialKey;
          bottom: Vec2;
          /** The colour of the light that comes through. */
          glow: number;
      }
    | { kind: 'paintings'; subjects: readonly PaintingSubject[]; most: number; width: Vec2 }
);

export const wallWorkConfig = {
    /** The most kinds of work one room takes, so that its walls stay calm. */
    most: 3,
    /** Odds that a room points the way on with an arrow, where the way on is known, and where the room is a fork. */
    arrow: 0.07,
    arrowAtFork: 0.18,
} as const;

const mosaic = (band: BandOf<'mosaic'>): BandLook => ({ sheet: 'mosaic', band, material: 'mosaicBands' });
const painted = (band: BandOf<'painted'>): BandLook => ({ sheet: 'painted', band, material: 'paintedBands' });
const carved = (band: BandOf<'carved'>, material: MaterialKey): BandLook => ({ sheet: 'carved', band, material });
const line = (paint: WallPaint, width: number): BandLook => ({ sheet: 'paint', paint, width });

const mosaicBorders = (['key', 'wave', 'guilloche', 'fish', 'diamonds', 'rosettes', 'ripples', 'checker'] as const).map(
    (band) => [mosaic(band)],
);

const bathMurals = ['muralReef', 'muralHerons', 'muralDivers', 'muralMedallion'] as const;

/** Broad pieces, and the quick tags and stencils that come with them. */
const sprayed = (pieces: number, tags: number, bottom: Vec2 = [0.35, 1]): WallWork[] => [
    {
        kind: 'marks',
        chance: pieces,
        material: 'graffiti',
        cells: graffitiPieces,
        aspect: 2,
        width: [1.8, 3.2],
        bottom,
        askew: 0.05,
        most: 2,
    },
    {
        kind: 'marks',
        chance: tags,
        material: 'graffiti',
        cells: [...graffitiTags, ...graffitiStencils],
        aspect: 1,
        width: [0.5, 1],
        bottom: [Math.max(0.7, bottom[0]), Math.max(1.4, bottom[1])],
        askew: 0.12,
        most: 4,
    },
];

/** Loose papers taped or pinned up at eye height. */
const notices = (chance: number): WallWork => ({
    kind: 'papers',
    chance,
    material: 'housePapers',
    cells: paperCells,
    size: [0.21, 0.21],
    hung: 'row',
    count: [2, 6],
    bottom: [1.35, 1.65],
});

const posterSize: Vec2 = [0.56, 0.84];

const townPosters = (
    chance: number,
    prints: Parameters<typeof postersOf<'town'>>[1],
    more: Partial<Papering> = {},
): WallWork => ({
    kind: 'papers',
    chance,
    material: 'townPapers',
    cells: postersOf('town', prints),
    size: posterSize,
    hung: 'row',
    count: [1, 4],
    bottom: [1, 1.25],
    ...more,
});

const housePosters = (
    chance: number,
    prints: Parameters<typeof postersOf<'house'>>[1],
    more: Partial<Papering> = {},
): WallWork => ({
    kind: 'papers',
    chance,
    material: 'housePapers',
    cells: postersOf('house', prints),
    size: posterSize,
    hung: 'framed',
    count: [1, 3],
    bottom: [1, 1.2],
    ...more,
});

const fresco = (chance: number, most: number, width: Vec2, bottom: Vec2 = [0.7, 1.1]): WallWork => ({
    kind: 'marks',
    chance,
    material: 'fresco',
    cells: frescoCells,
    aspect: 1,
    width,
    bottom,
    most,
});

/** The pipe lines of a plant, each colour a thing that runs in it, as they are striped onto its walls. */
const pipeColors: readonly (readonly WallPaint[])[] = [
    ['green', 'blue', 'red'],
    ['orange', 'grey'],
    ['blue', 'sky'],
    ['ochre', 'black'],
];

const works: Partial<Record<ZoneId, readonly WallWork[]>> = {
    spa: [
        { kind: 'mural', chance: 0.16, materials: bathMurals, border: 'coping' },
        { kind: 'bands', chance: 0.6, looks: mosaicBorders, bottom: [2.2, 1.15, 0.95] },
        {
            kind: 'window',
            chance: 0.12,
            rooms: ['pool', 'greenhouse'],
            frame: 'chrome',
            bottom: [1, 1.3],
            glow: 0x9fd8dc,
        },
    ],
    nightPools: [
        { kind: 'mural', chance: 0.14, materials: bathMurals, border: 'nightTile' },
        {
            kind: 'bands',
            chance: 0.5,
            looks: [[mosaic('wave')], [mosaic('fish')], [mosaic('rosettes')], [mosaic('ripples')]],
            bottom: [1.8, 1.15],
        },
        { kind: 'window', chance: 0.14, rooms: ['pool', 'club'], frame: 'chrome', bottom: [1, 1.3], glow: 0x6fb8d0 },
    ],
    poolrooms: [
        { kind: 'mural', chance: 0.1, materials: bathMurals, border: 'coping' },
        {
            kind: 'bands',
            chance: 0.35,
            looks: [[mosaic('checker')], [mosaic('ripples')], [mosaic('wave')], [mosaic('key')]],
            bottom: [1.15, 1.7, 2.3],
        },
        {
            kind: 'window',
            chance: 0.1,
            rooms: ['pool', 'corridor'],
            frame: 'plasticWhite',
            bottom: [1, 1.3],
            glow: 0xbfe0e0,
        },
    ],
    sauna: [
        {
            kind: 'bands',
            chance: 0.5,
            looks: (['vine', 'zigzag', 'laurel', 'stars', 'waves'] as const).map((band) => [
                carved(band, 'friezePine'),
            ]),
            bottom: [2.15, 1.75],
        },
        {
            kind: 'window',
            chance: 0.14,
            rooms: ['greenhouse', 'hotel'],
            frame: 'pineWood',
            bottom: [1.1, 1.35],
            glow: 0xffc98a,
        },
        housePosters(0.12, ['mountains', 'flower'], { frame: 'pineWood', count: [1, 2] }),
    ],
    service: [
        { kind: 'stripes', chance: 0.35, paints: pipeColors, bottom: [1.5, 1.9], width: [0.07, 0.12] },
        { kind: 'bands', chance: 0.16, looks: [[painted('hazard')], [painted('measure')]], bottom: [1.2, 0.3] },
        {
            kind: 'window',
            chance: 0.16,
            rooms: ['workshop', 'corridor'],
            frame: 'metalDark',
            bottom: [1.1, 1.4],
            glow: 0xe0c090,
        },
        housePosters(0.18, ['safety'], { hung: 'row', count: [1, 2] }),
        notices(0.3),
    ],
    office: [
        {
            kind: 'stripes',
            chance: 0.28,
            paints: [
                ['brown', 'orange', 'ochre', 'cream'],
                ['navy', 'blue', 'sky'],
                ['teal', 'cream', 'ochre'],
                ['rust', 'orange', 'cream'],
            ],
            bottom: [0.95, 1.5],
            width: [0.1, 0.16],
        },
        {
            kind: 'window',
            chance: 0.24,
            rooms: ['office', 'corridor'],
            frame: 'metalPaint',
            bottom: [1, 1.25],
            glow: 0xe8ecd8,
        },
        housePosters(0.22, ['mountains', 'shapes', 'planets', 'works']),
        { kind: 'paintings', chance: 0.18, subjects: boldSubjects, most: 2, width: [0.8, 1.6] },
        notices(0.22),
    ],
    hotel: [
        {
            kind: 'bands',
            chance: 0.4,
            looks: [
                [carved('laurel', 'friezePlaster')],
                [carved('palmette', 'friezePlaster')],
                [carved('vine', 'friezeGilt')],
                [carved('quatrefoil', 'friezeGilt')],
            ],
            bottom: [2.3],
            least: 3,
        },
        { kind: 'paintings', chance: 0.4, subjects: classicSubjects, most: 3, width: [0.6, 1.3] },
        { kind: 'window', chance: 0.12, rooms: ['hotel'], frame: 'mahogany', bottom: [1.1, 1.3], glow: 0xffc890 },
        housePosters(0.12, ['mountains', 'swimmer'], { frame: 'brass' }),
    ],
    palace: [
        fresco(0.18, 2, [1.1, 1.8], [1.32, 1.5]),
        {
            kind: 'bands',
            chance: 0.4,
            looks: (['palmette', 'laurel', 'quatrefoil', 'vine'] as const).map((band) => [carved(band, 'friezeGilt')]),
            bottom: [2.75, 3.2],
            least: 3,
        },
        { kind: 'paintings', chance: 0.5, subjects: classicSubjects, most: 4, width: [0.9, 2] },
    ],
    brutalist: [
        {
            kind: 'stripes',
            chance: 0.3,
            paints: [
                ['orange', 'red', 'brown'],
                ['ochre', 'orange'],
                ['teal', 'sky'],
                ['black', 'white', 'red'],
            ],
            bottom: [1, 1.7],
            width: [0.16, 0.3],
        },
        {
            kind: 'window',
            chance: 0.12,
            rooms: ['corridor', 'office'],
            frame: 'boardConcrete',
            bottom: [1.1, 1.4],
            glow: 0xd8dcc8,
        },
        housePosters(0.18, ['shapes', 'works', 'planets'], { hung: 'row', count: [2, 5] }),
        ...sprayed(0.06, 0.1),
    ],
    parking: [
        {
            kind: 'stripes',
            chance: 0.4,
            paints: [['orange'], ['teal'], ['ochre', 'black'], ['blue', 'white'], ['red', 'white']],
            bottom: [1, 1.5],
            width: [0.18, 0.32],
        },
        { kind: 'bands', chance: 0.14, looks: [[painted('hazard')]], bottom: [0.9] },
        ...sprayed(0.25, 0.35),
        housePosters(0.08, ['safety'], { hung: 'row', count: [1, 2] }),
    ],
    arcade: [
        {
            kind: 'bands',
            chance: 0.4,
            looks: [
                [painted('squiggles')],
                [painted('triangles')],
                [line('pink', 0.08), line('teal', 0.08), line('ochre', 0.08)],
            ],
            bottom: [2.15, 1.2],
        },
        {
            kind: 'stripes',
            chance: 0.25,
            paints: [
                ['pink', 'violet', 'teal'],
                ['orange', 'ochre', 'cream'],
            ],
            bottom: [1.1, 1.5],
            width: [0.12, 0.2],
        },
        townPosters(0.4, ['spiral', 'picture', 'drink', 'butterfly']),
        { kind: 'window', chance: 0.1, rooms: ['club'], frame: 'metalDark', bottom: [1.1, 1.3], glow: 0xc060c8 },
    ],
    street: [
        ...sprayed(0.25, 0.35),
        townPosters(0.35, ['spiral', 'picture', 'cat', 'liner', 'face'], {
            hung: 'pasted',
            count: [2, 5],
            bottom: [0.7, 1],
        }),
    ],
    alley: [
        ...sprayed(0.6, 0.65, [1.25, 1.35]),
        townPosters(0.4, ['spiral', 'picture', 'cat', 'face', 'butterfly'], {
            hung: 'pasted',
            count: [2, 5],
            bottom: [1.25, 1.35],
        }),
    ],
    megablock: [
        ...sprayed(0.3, 0.45),
        { kind: 'bands', chance: 0.12, looks: [[painted('glyphs')]], bottom: [2.3] },
        townPosters(0.35, ['drink', 'face', 'butterfly', 'spiral'], {
            hung: 'pasted',
            count: [2, 6],
            bottom: [0.8, 1.1],
        }),
    ],
    sewer: [...sprayed(0.18, 0.35, [0.8, 1.2])],
    metro: [housePosters(0.3, ['safety', 'works'], { hung: 'row', count: [2, 4] }), ...sprayed(0.1, 0.2, [0.5, 1.1])],
    amberHalls: [
        {
            kind: 'bands',
            chance: 0.3,
            looks: (['zigzag', 'waves', 'arcade', 'stars'] as const).map((band) => [carved(band, 'friezeStone')]),
            bottom: [2.5, 1.4],
            least: 3,
        },
        { kind: 'bands', chance: 0.15, looks: [[line('rust', 0.025), line('rust', 0.06)]], bottom: [1.2], gap: 0.06 },
    ],
    airport: sprayed(0.06, 0.12, [0.4, 1]),
    mall: sprayed(0.06, 0.12, [0.4, 1]),
    field: sprayed(0.12, 0.18, [0.3, 0.7]),
    downs: sprayed(0, 0, [0.3, 0.7]),
    cornfield: sprayed(0, 0, [0.3, 0.7]),
    backyards: sprayed(0.1, 0.2, [0.3, 0.7]),
    works: [
        {
            kind: 'bands',
            chance: 0.4,
            looks: [[painted('hazard')], [painted('hazard')], [painted('measure')]],
            bottom: [1.3, 0.3],
        },
        { kind: 'stripes', chance: 0.3, paints: pipeColors, bottom: [1.5, 1.9], width: [0.1, 0.2] },
        housePosters(0.2, ['safety', 'works'], { hung: 'row', count: [1, 3] }),
        notices(0.25),
        ...sprayed(0, 0.1),
    ],
    gasworks: sprayed(0.1, 0.25, [0.3, 0.7]),
    mainframe: [
        { kind: 'bands', chance: 0.3, looks: [[painted('measure')], [painted('glyphs')]], bottom: [1.4, 2.2] },
        {
            kind: 'stripes',
            chance: 0.25,
            paints: [['sky'], ['white', 'orange'], ['green']],
            bottom: [1.2, 1.8],
            width: [0.06, 0.14],
        },
        notices(0.2),
    ],
    megastructure: [
        {
            kind: 'bands',
            chance: 0.3,
            looks: [[painted('hazard')], [painted('measure')], [painted('glyphs')]],
            bottom: [1.3, 2.6],
        },
        {
            kind: 'stripes',
            chance: 0.25,
            paints: [['orange'], ['white', 'red'], ['ochre', 'black', 'ochre']],
            bottom: [1.4, 2.2],
            width: [0.25, 0.5],
        },
        ...sprayed(0, 0.12),
        {
            kind: 'window',
            chance: 0.1,
            rooms: ['workshop', 'corridor'],
            frame: 'megaPlate',
            bottom: [1.2, 1.5],
            glow: 0xc8d8e0,
        },
    ],
    furnitureStore: [
        housePosters(0.45, ['mountains', 'shapes', 'flower', 'planets', 'swimmer'], { frame: 'birch', count: [2, 4] }),
        { kind: 'paintings', chance: 0.25, subjects: boldSubjects, most: 3, width: [0.7, 1.4] },
        {
            kind: 'stripes',
            chance: 0.22,
            paints: [
                ['blue', 'ochre'],
                ['green', 'cream', 'orange'],
                ['pink', 'cream'],
            ],
            bottom: [1.8, 2.4],
            width: [0.14, 0.24],
        },
        {
            kind: 'window',
            chance: 0.12,
            rooms: ['hotel', 'greenhouse'],
            frame: 'birch',
            bottom: [1, 1.25],
            glow: 0xffd8a0,
        },
    ],
    ghostPark: sprayed(0.4, 0.5, [0.3, 0.7]),
    fairHall: [
        { kind: 'bands', chance: 0.6, looks: [[painted('bigTop')], [painted('triangles')]], bottom: [2.4, 3] },
        townPosters(0.55, ['circus', 'butterfly', 'spiral', 'drink'], { hung: 'pasted', count: [2, 5] }),
    ],
    cathedral: [
        fresco(0.3, 2, [1.8, 3]),
        {
            kind: 'bands',
            chance: 0.3,
            looks: (['arcade', 'quatrefoil', 'vine'] as const).map((band) => [carved(band, 'friezeStone')]),
            bottom: [2.6, 1.3],
            least: 3,
        },
    ],
    celestial: [
        {
            kind: 'bands',
            chance: 0.5,
            looks: [
                [carved('stars', 'friezeGilt')],
                [carved('laurel', 'friezeGilt')],
                [carved('palmette', 'friezeMarble')],
            ],
            bottom: [2.6, 1.3],
            least: 3,
        },
    ],
    catacombs: [
        fresco(0.4, 3, [0.9, 1.7]),
        {
            kind: 'bands',
            chance: 0.3,
            looks: [[line('rust', 0.03), line('green', 0.03)]],
            bottom: [1.75, 0.8],
            gap: 0.05,
        },
    ],
    club: [
        ...sprayed(0.3, 0.55),
        townPosters(0.45, ['spiral', 'face', 'butterfly', 'picture'], {
            hung: 'pasted',
            count: [2, 6],
            bottom: [0.8, 1.1],
        }),
        { kind: 'window', chance: 0.16, rooms: ['club'], frame: 'clubBlack', bottom: [1.1, 1.3], glow: 0xb040c0 },
    ],
    school: [
        {
            kind: 'bands',
            chance: 0.4,
            looks: [[painted('hands')], [painted('dolls')], [painted('triangles')]],
            bottom: [2.15, 1.35],
        },
        {
            kind: 'stripes',
            chance: 0.25,
            paints: [
                ['red', 'orange', 'ochre'],
                ['green', 'teal', 'sky'],
                ['navy', 'blue', 'cream'],
            ],
            bottom: [1.4, 1.7],
            width: [0.1, 0.16],
        },
        {
            kind: 'window',
            chance: 0.2,
            rooms: ['classroom', 'corridor'],
            frame: 'deskOak',
            bottom: [1.35, 1.5],
            glow: 0xf0e8c8,
        },
        housePosters(0.4, ['flower', 'planets', 'eyes', 'shapes'], { hung: 'row', count: [2, 4], bottom: [1.35, 1.5] }),
        notices(0.35),
    ],
    gallery: [
        {
            kind: 'stripes',
            chance: 0.14,
            paints: [
                ['red', 'black', 'cream', 'blue'],
                ['pink', 'orange', 'ochre', 'green', 'blue', 'violet'],
            ],
            bottom: [0.9, 1.5],
            width: [0.14, 0.3],
        },
        housePosters(0.2, ['shapes', 'planets', 'works'], { count: [1, 3], frame: 'clubBlack' }),
        { kind: 'paintings', chance: 0.25, subjects: surrealSubjects, most: 3, width: [0.8, 1.8] },
    ],
};

/** How each place points the way, on the rare wall that does. */
const arrows: Partial<Record<ZoneId, ArrowLook>> = {
    spa: { paint: 'navy', plate: 'coping', size: 0.45 },
    nightPools: { paint: 'sky', plate: 'nightTile', size: 0.45 },
    poolrooms: { paint: 'blue', plate: 'coping', size: 0.45 },
    sauna: { paint: 'brown', plate: 'pineWood', size: 0.35 },
    service: { paint: 'ochre', size: 0.8 },
    office: { paint: 'white', plate: 'metalPaint', size: 0.35 },
    hotel: { paint: 'black', plate: 'brass', size: 0.28 },
    palace: { paint: 'black', plate: 'brass', size: 0.3 },
    brutalist: { paint: 'orange', size: 1.1 },
    parking: { paint: 'white', size: 1.2 },
    arcade: { paint: 'pink', size: 0.8 },
    street: { paint: 'white', plate: 'paintBlue', size: 0.45 },
    alley: { paint: 'red', size: 0.6 },
    oldTown: { paint: 'white', plate: 'teak', size: 0.3 },
    megablock: { paint: 'red', size: 0.8 },
    sewer: { paint: 'ochre', size: 0.6 },
    metro: { paint: 'white', plate: 'paintBlue', size: 0.45 },
    amberHalls: { paint: 'rust', size: 0.3 },
    field: { paint: 'white', size: 0.5 },
    downs: { paint: 'white', size: 0.5 },
    cornfield: { paint: 'white', size: 0.5 },
    cliffTerraces: { paint: 'white', plate: 'teak', size: 0.34 },
    backyards: { paint: 'white', size: 0.5 },
    megastructure: { paint: 'orange', size: 1.6 },
    mainframe: { paint: 'white', plate: 'serverBlack', size: 0.5 },
    works: { paint: 'ochre', size: 1.3 },
    furnitureStore: { paint: 'white', plate: 'paintBlue', size: 0.6 },
    fairHall: { paint: 'red', plate: 'fairCream', size: 0.6 },
    cathedral: { paint: 'rust', size: 0.3 },
    catacombs: { paint: 'white', size: 0.3 },
    club: { paint: 'pink', size: 0.6 },
    school: { paint: 'blue', size: 0.6 },
    gallery: { paint: 'black', size: 0.35 },
};

/** Hangs paintings one by one, each a thing worth a look (see `returning.ts`). */
const hangPictures = (site: WallSite, subjects: readonly PaintingSubject[], count: number, width: Vec2): boolean => {
    let hung = 0;
    for (; hung < count; hung++) {
        const subject = site.random.pick(subjects);
        const wide = site.random.range(...width);
        const position = hangPicture(site, subject, wide);
        if (!position) break;

        site.context.addLesserSight(position, wide / 2, paintingTones[subject], { kind: 'painting', subject });
    }
    return hung > 0;
};

const putUp = (site: WallSite, work: WallWork): boolean => {
    const { random } = site;
    switch (work.kind) {
        case 'bands':
            return runBands(site, random.pick(work.looks), random.pick(work.bottom), work);
        case 'stripes':
            return paintStripes(site, random.pick(work.paints), {
                bottom: random.range(...work.bottom),
                width: random.range(...work.width),
            });
        case 'papers':
            return putUpPapers(site, work);
        case 'marks': {
            let marks = 0;
            for (let left = random.integer(1, work.most); left > 0; left--) {
                const width = random.range(...work.width);
                const size: Vec2 = [width, width / work.aspect];
                if (markWall(site, work.material, random.pick(work.cells), { ...work, size })) marks++;
            }
            return marks > 0;
        }
        case 'mural':
            return layMural(site, random.pick(work.materials), work.border);
        case 'window':
            return openWindow(site, random.pick(work.rooms), work);
        case 'paintings':
            return hangPictures(site, work.subjects, random.integer(1, work.most), work.width);
    }
};

/** The places people kept clean until they stopped coming, where what is sprayed goes by how far gone the room is (`wear.ts`). */
const neglected: ReadonlySet<ZoneId> = new Set(['metro', 'airport', 'mall']);

/** How much likelier than usual it is that a room's walls have been worked so, for how long it has been left. */
const neglectOf = (work: WallWork, info: ChunkInfo): number =>
    work.kind === 'marks' && neglected.has(info.record.zone) ? 5 * wearOf(info) ** 1.4 : 1;

/**
 * Works the walls of a finished room as its place does, before its shell goes up. It draws from streams of
 * its own, so nothing else in the room moves for it, and never at home, nor in a hall kept dark, where none would be seen.
 */
export const workWalls = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    if (context.isHome || (coordinates.x === 0 && coordinates.z === 0) || isDarkHall(record.archetype)) return;

    const stream = (name: string) =>
        new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, name));
    const random = stream('wallWorks');
    const chosen = random
        .shuffle(
            (works[record.zone] ?? []).filter((work) => random.chance(work.chance * neglectOf(work, context.info))),
        )
        // The line the sea has left is the one thing that runs round a room it has been in.
        .filter(({ kind }) => !(record.highWater || record.drowned) || (kind !== 'bands' && kind !== 'stripes'))
        .slice(0, wallWorkConfig.most);
    const isFork = sides.filter((side) => context.edgeKind(side) !== 'wall').length > 2;
    const odds = isFork ? wallWorkConfig.arrowAtFork : wallWorkConfig.arrow;
    const arrow = context.info.onward && stream('wallArrow').chance(odds) && arrows[record.zone];
    if (!chosen.length && !arrow) return;

    const walls = wallFacesOf(context, stream('wallFaces'));
    // Each has a stream of its own, so that one that finds no room moves none of the others.
    const site = (name: string): WallSite => ({ context, walls, random: stream(`wallWork+${name}`) });
    context.mesh.withoutHolding(() => {
        if (arrow) pointTheWay(site('arrow'), arrow);
        chosen.forEach((work, index) => {
            putUp(site(`${index}+${work.kind}`), work);
        });
    });
};
