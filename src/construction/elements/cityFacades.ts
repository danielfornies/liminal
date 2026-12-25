import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';
import {
    airConditioner,
    type Bay,
    drainpipe,
    type FacadeBuilder,
    type FacadePatch,
    type FacadeSite,
    glazingBars,
    glyphs,
    quoins,
    satelliteDish,
    shutters,
    sillCorbels,
} from './facadeSite';
import { addGlow } from './lighting';
import { addPaintedDoor, doorwayOnFace } from './paintedDoors';

/**
 * The night streets' blocks of flats over shops: brick tenements dressed in stone with iron fire escapes,
 * rendered fronts with balconies on brackets, and post-war blocks of concrete with ribbon windows. Their
 * shops are lit, dark or shuttered, and here and there a light is on in a flat above, behind a curtain or
 * a blind.
 */

type Kind = 'tenement' | 'stucco' | 'postwar';

const kinds = {
    tenement: {
        facings: ['brickDark', 'brickRed', 'yellowBrick', 'brickDark'],
        trims: ['sandstone', 'limestone'],
        frames: ['paintCream', 'plasticWhite', 'darkPaint'],
    },
    stucco: {
        facings: ['renderOchre', 'renderRose', 'renderSage', 'plaster', 'fieldRender'],
        trims: ['limestone', 'paintCream', 'plaster'],
        frames: ['paintCream', 'darkPaint', 'teak'],
    },
    postwar: {
        facings: ['streakedConcrete', 'panelConcrete', 'paintedBlockBlue', 'streakedDark'],
        trims: ['concrete', 'grimeConcrete'],
        frames: ['metalDark', 'plasticWhite', 'metalPaint'],
    },
} as const satisfies Record<Kind, Record<'facings' | 'trims' | 'frames', readonly MaterialKey[]>>;

/** Every facing a block of the city is built in. */
export const cityFacings: readonly MaterialKey[] = Object.values(kinds).flatMap((kind) => kind.facings);

const shopPaints = [
    'darkPaint',
    'paintBlue',
    'paintRed',
    'paintTeal',
    'metalDark',
    'teak',
] as const satisfies readonly MaterialKey[];
const neons = [
    'neonPink',
    'neonCyan',
    'neonAmber',
    'neonRed',
    'neonGreen',
    'neonViolet',
] as const satisfies readonly MaterialKey[];
const awnings = ['awningRed', 'awningGreen', 'awningCream'] as const satisfies readonly MaterialKey[];

/** Floor to floor: a shop's tall ground floor, and the flats over it. */
const cityStorey = { ground: 4.2, upper: 3.1 } as const;

/** One block's finish: its kind, facing, the stone or trim of its dressings, its window frames, and how far it stands out. */
type Finish = { kind: Kind; facing: MaterialKey; trim: MaterialKey; frame: MaterialKey; face: number };

/** A box flat against the wall, its back face, which nothing sees, left out. */
const flush = (mesh: MeshBatcher, material: SlotInput, from: Vec3, to: Vec3): void =>
    mesh.box(material, from, to, ['n']);

/** How a window's glass is left: dark, lit, curtained, a blind half down, or boarded. */
const drawGlass = (site: FacadeSite, span: Vec2, [sill, height]: Vec2, face: number): void => {
    const { mesh, random } = site;
    const state = random.weighted({ dark: 5, lit: 1.1, curtained: 1.3, blind: 0.9, boarded: 0.12 });
    const lit = state === 'lit' || ((state === 'curtained' || state === 'blind') && random.chance(0.45));
    flush(mesh, lit ? 'litWindow' : 'darkWindow', [span[0], sill, face], [span[1], sill + height, face + 0.006]);
    if (state === 'curtained') {
        // Drawn from either side, a gap left between them.
        const gap = random.range(0, 0.25) * (span[1] - span[0]);
        const middle = (span[0] + span[1]) / 2 + random.range(-0.1, 0.1);
        const curtain = random.pick(['fabric', 'linen', 'velvet', 'fabricDark'] as const);
        flush(
            mesh,
            curtain,
            [span[0] + 0.04, sill + 0.05, face + 0.008],
            [middle - gap / 2, sill + height - 0.04, face + 0.012],
        );
        flush(
            mesh,
            curtain,
            [middle + gap / 2, sill + 0.05, face + 0.008],
            [span[1] - 0.04, sill + height - 0.04, face + 0.012],
        );
    } else if (state === 'blind') {
        const down = random.range(0.25, 0.8);
        flush(
            mesh,
            random.pick(['plasticWhite', 'plasticBeige', 'linen'] as const),
            [span[0] + 0.04, sill + height * (1 - down), face + 0.008],
            [span[1] - 0.04, sill + height - 0.04, face + 0.012],
        );
    } else if (state === 'boarded')
        flush(
            mesh,
            'plankOld',
            [span[0] - 0.04, sill - 0.04, face + 0.01],
            [span[1] + 0.04, sill + height + 0.04, face + 0.04],
        );
};

/**
 * A window over `span` from `sill` up `height`: its glass, its frame and the bars dividing it, `panes`
 * across, and the dressings its kind of block gives it. False where the opening leaves no room for it.
 */
const drawWindow = (site: FacadeSite, finish: Finish, span: Vec2, [sill, height]: Vec2, panes = 2): boolean => {
    const { mesh } = site;
    const face = finish.face;
    if (!site.isClearOfOpening({ span: [span[0] - 0.3, span[1] + 0.3], heights: [sill - 0.25, sill + height + 0.35] }))
        return false;

    drawGlass(site, span, [sill, height], face);
    const { frame } = finish;
    const front = face + 0.05;
    flush(mesh, frame, [span[0], sill, face], [span[0] + 0.06, sill + height, front]);
    flush(mesh, frame, [span[1] - 0.06, sill, face], [span[1], sill + height, front]);
    flush(mesh, frame, [span[0], sill + height - 0.06, face], [span[1], sill + height, front]);
    flush(mesh, frame, [span[0], sill, face], [span[1], sill + 0.06, front]);
    for (let pane = 1; pane < panes; pane++) {
        const x = span[0] + ((span[1] - span[0]) * pane) / panes;
        flush(mesh, frame, [x - 0.025, sill, face], [x + 0.025, sill + height, front - 0.01]);
    }
    if (finish.kind !== 'postwar')
        flush(
            mesh,
            frame,
            [span[0], sill + height * 0.68 - 0.025, face],
            [span[1], sill + height * 0.68 + 0.025, front - 0.01],
        );
    glazingBars(site, frame, span, [sill, height], face, [panes * 2, finish.kind === 'postwar' ? 1 : 3]);
    drawDressings(site, finish, span, [sill, height]);
    return true;
};

/** A window's sill, and its head: a stone lintel with a keystone, a moulded hood, or nothing but a ledge. */
const drawDressings = (site: FacadeSite, finish: Finish, span: Vec2, [sill, height]: Vec2): void => {
    const { mesh, random } = site;
    const { face, trim } = finish;
    const top = sill + height;
    flush(mesh, trim, [span[0] - 0.08, sill - 0.08, 0], [span[1] + 0.08, sill, face + 0.08]);
    if (finish.kind !== 'postwar') sillCorbels(site, trim, span, sill - 0.08, face + 0.08);
    if (finish.kind === 'tenement') {
        // Brick voussoirs stand out along the lintel, and its ends are cut with a returning shoulder.
        for (let stone = 0; stone < 5; stone++) {
            const x = span[0] - 0.08 + ((span[1] - span[0] + 0.16) * (stone + 0.5)) / 5;
            flush(mesh, trim, [x - 0.012, top - 0.04, face], [x + 0.012, top, face + 0.05]);
        }
        flush(mesh, trim, [span[0] - 0.16, top + 0.24, 0], [span[1] + 0.16, top + 0.29, face + 0.07]);
        flush(mesh, trim, [span[0] - 0.12, top, 0], [span[1] + 0.12, top + 0.24, face + 0.03]);
        const middle = (span[0] + span[1]) / 2;
        flush(mesh, trim, [middle - 0.09, top - 0.03, 0], [middle + 0.09, top + 0.28, face + 0.05]);
    } else if (finish.kind === 'stucco') {
        // An architrave round the opening, a hood on it now and then.
        flush(mesh, trim, [span[0] - 0.12, sill, 0], [span[0], top, face + 0.04]);
        flush(mesh, trim, [span[1], sill, 0], [span[1] + 0.12, top, face + 0.04]);
        flush(mesh, trim, [span[0] - 0.12, top, 0], [span[1] + 0.12, top + 0.12, face + 0.04]);
        if (random.chance(0.4))
            flush(mesh, trim, [span[0] - 0.2, top + 0.2, 0], [span[1] + 0.2, top + 0.28, face + 0.16]);
    }
};

/** A row of windows across `bay`, a little under two metres apart, perhaps each between its shutters. */
const drawWindowRow = (site: FacadeSite, finish: Finish, bay: Bay, [sill, height]: Vec2, shuttered: boolean): void => {
    const span = bay.span[1] - bay.span[0];
    const count = Math.max(1, Math.floor((span - 0.5) / 1.7));
    for (let index = 0; index < count; index++) {
        const x = bay.span[0] + ((index + 0.5) * span) / count;
        const window: Vec2 = [x - 0.475, x + 0.475];
        if (drawWindow(site, finish, window, [sill, height]) && shuttered)
            shutters(site, finish.frame, window, [sill, sill + height], finish.face);
    }
};

/**
 * A shop across `span` of the ground floor: pilasters, a fascia with its sign, a glazed door at one end and
 * the window, lit and lighting the pavement, dark, or shuttered with steel; now and then an awning.
 */
const drawShop = (site: FacadeSite, finish: Finish, bay: Bay, span: Vec2): void => {
    const { mesh, random, context } = site;
    const { street, base } = bay;
    const face = finish.face;
    const paint = random.pick(shopPaints);
    const head = street + 3;
    const state = random.weighted({ lit: 2.2, dark: 2, shuttered: 2.2, boarded: 0.3 });
    for (const x of [span[0], span[1] - 0.22])
        flush(mesh, paint, [x, base - 0.5, 0], [x + 0.22, head + 0.7, face + 0.12]);
    flush(mesh, paint, [span[0] + 0.22, head, 0], [span[1] - 0.22, head + 0.7, face + 0.1]);
    drawShopMouldings(site, finish, span, [base, head], paint);
    const sign = state === 'lit' ? random.pick(neons) : random.pick(['paintCream', 'plasticWhite', 'gold'] as const);
    glyphs(site, sign, [span[0] + 0.45, span[1] - 0.45], head + 0.35, face + 0.1);
    const opening: Vec2 = [span[0] + 0.22, span[1] - 0.22];
    if (state === 'shuttered') {
        const shutter = doorwayOnFace(opening, [street, head - 0.3], face);
        addPaintedDoor(context, shutter, { style: 'metal', manner: 'shutter', motion: 'sink' }, () =>
            flush(mesh, 'shutterSteel', [opening[0], street, face], [opening[1], head, face + 0.04]),
        );
        flush(mesh, 'metalDark', [opening[0], head - 0.3, face], [opening[1], head, face + 0.14]);
        return;
    }
    const doorLeft = random.chance(0.5);
    const door: Vec2 = doorLeft ? [opening[0], opening[0] + 1] : [opening[1] - 1, opening[1]];
    const window: Vec2 = doorLeft ? [door[1] + 0.1, opening[1]] : [opening[0], door[0] - 0.1];
    const glass: MaterialKey = state === 'lit' ? 'litWindow' : 'darkWindow';
    const leaf: Vec2 = [door[0] + 0.08, door[1] - 0.08];
    addPaintedDoor(context, doorwayOnFace(leaf, [street, street + 2.3], face, !doorLeft), { style: 'glass' }, () => {
        flush(mesh, glass, [leaf[0], street, face], [leaf[1], street + 2.3, face + 0.006]);
        drawShopLeaf(site, { face, paint }, leaf, street, doorLeft);
    });
    flush(mesh, paint, [door[0], street + 2.3, 0], [door[1], street + 2.4, face + 0.06]);
    if (window[1] - window[0] < 0.6) return;

    flush(mesh, paint, [window[0], base - 0.5, 0], [window[1], street + 0.5, face + 0.08]);
    const shopWindow = (slot: SlotInput) =>
        flush(mesh, slot, [window[0], street + 0.5, 0], [window[1], head, face + 0.01]);
    // A lit window lights the pavement in front of it, now and then.
    if (state === 'lit' && random.chance(0.6))
        addGlow(
            context,
            'litWindow',
            { lightPosition: [(window[0] + window[1]) / 2, street + 2.2, face + 1.2], candela: 5 },
            shopWindow,
        );
    else shopWindow(state === 'boarded' ? 'plankOld' : glass);
    const panes = Math.max(1, Math.round((window[1] - window[0]) / 1.6));
    for (let pane = 1; pane < panes; pane++) {
        const x = window[0] + ((window[1] - window[0]) * pane) / panes;
        flush(mesh, paint, [x - 0.04, street + 0.5, face], [x + 0.04, head, face + 0.06]);
    }
    if (random.chance(0.35)) drawAwning(site, [span[0] + 0.2, span[1] - 0.2], head + 0.05, face);
};

/** The rails and stiles round a shop door's glass, and the bar it is pulled by at its free edge. */
const drawShopLeaf = (
    { mesh }: FacadeSite,
    { face, paint }: { face: number; paint: MaterialKey },
    [x0, x1]: Vec2,
    street: number,
    hingeAtStart: boolean,
): void =>
    mesh.withoutHolding(() => {
        const [bottom, top] = [street + 0.01, street + 2.3];
        for (const [a, b, low, high] of [
            [x0, x0 + 0.07, bottom, top],
            [x1 - 0.07, x1, bottom, top],
            [x0 + 0.07, x1 - 0.07, bottom, street + 0.22],
            [x0 + 0.07, x1 - 0.07, top - 0.08, top],
        ])
            flush(mesh, paint, [a, low, face], [b, high, face + 0.03]);
        const pull = hingeAtStart ? x1 - 0.12 : x0 + 0.12;
        mesh.tube('chrome', [pull, street + 0.85, face + 0.06], [pull, street + 1.3, face + 0.06], 0.012, 6, true);
        for (const y of [street + 0.9, street + 1.25])
            mesh.tube('chrome', [pull, y, face], [pull, y, face + 0.06], 0.008, 5);
    });

/** A shop front's cornice over its fascia, the capitals and bases of its pilasters and the border of its sign board. */
const drawShopMouldings = (
    site: FacadeSite,
    finish: Finish,
    span: Vec2,
    [base, head]: Vec2,
    paint: MaterialKey,
): void => {
    const { mesh } = site;
    const face = finish.face;
    const { trim } = finish;
    flush(mesh, trim, [span[0] - 0.03, head + 0.7, 0], [span[1] + 0.03, head + 0.76, face + 0.2]);
    flush(mesh, paint, [span[0] - 0.01, head + 0.76, 0], [span[1] + 0.01, head + 0.82, face + 0.15]);
    for (const x of [span[0], span[1] - 0.22]) {
        flush(mesh, trim, [x - 0.03, head - 0.08, 0], [x + 0.25, head, face + 0.18]);
        flush(mesh, trim, [x - 0.03, base - 0.5, 0], [x + 0.25, base - 0.3, face + 0.18]);
        flush(mesh, trim, [x + 0.04, base, face + 0.12], [x + 0.06, head - 0.08, face + 0.125]);
        flush(mesh, trim, [x + 0.16, base, face + 0.12], [x + 0.18, head - 0.08, face + 0.125]);
    }
    for (const y of [head + 0.04, head + 0.66])
        flush(mesh, 'gold', [span[0] + 0.28, y - 0.012, face + 0.1], [span[1] - 0.28, y + 0.012, face + 0.108]);
    flush(mesh, 'metalDark', [span[0] + 0.3, head - 0.25, face + 0.1], [span[1] - 0.3, head - 0.22, face + 0.13]);
};

/** A canvas awning wound out over a shop on its arms, a valance along its edge. */
const drawAwning = (site: FacadeSite, span: Vec2, high: number, face: number): void => {
    const { mesh, random } = site;
    const reach = random.range(1, 1.5);
    if (!site.isFreeInFront(span, reach + 0.3) || !site.mount({ span, heights: [high - 0.7, high + 0.1] })) return;

    const canvas = random.pick(awnings);
    const low = high - random.range(0.45, 0.65);
    const angle = Math.atan2(high - low, reach);
    const length = Math.hypot(reach, high - low);
    const middle = (span[0] + span[1]) / 2;
    mesh.orientedBox(
        canvas,
        [middle, (high + low) / 2, face + reach / 2],
        [span[1] - span[0], 0.015, length],
        [angle, 0, 0],
    );
    mesh.box(canvas, [span[0], low - 0.25, face + reach - 0.006], [span[1], low, face + reach + 0.006]);
    for (const x of [span[0] + 0.05, span[1] - 0.05])
        mesh.tube('metalDark', [x, high - 0.7, face], [x, low, face + reach], 0.016, 4);
    mesh.tube('metalDark', [span[0], high, face + 0.02], [span[1], high, face + 0.02], 0.03, 6);
    mesh.tube('metalDark', [span[0], low, face + reach], [span[1], low, face + reach], 0.012, 5);
    const ribs = Math.max(2, Math.round((span[1] - span[0]) / 0.7));
    for (let rib = 1; rib < ribs; rib++) {
        const x = span[0] + ((span[1] - span[0]) * rib) / ribs;
        mesh.tube('metalDark', [x, high - 0.01, face + 0.03], [x, low, face + reach - 0.01], 0.008, 4);
    }
    for (let tooth = 0; tooth * 0.16 < span[1] - span[0] - 0.16; tooth++) {
        const x = span[0] + 0.08 + tooth * 0.16;
        mesh.box(canvas, [x, low - 0.31, face + reach - 0.006], [x + 0.15, low - 0.25, face + reach + 0.006]);
    }
};

/** The leaf of a stair door: glazed above, moulded below, a letter slot, a number over the glass and a kick plate. */
const drawStairLeaf = (site: FacadeSite, paint: MaterialKey, x: number, [street, face]: Vec2): void => {
    const { mesh } = site;
    flush(mesh, paint, [x - 0.55, street, face + 0.06], [x + 0.55, street + 2.4, face + 0.08]);
    flush(mesh, 'darkWindow', [x - 0.38, street + 1.1, face + 0.08], [x + 0.38, street + 2.1, face + 0.086]);
    for (const [x0, x1, y0, y1] of [
        [x - 0.45, x + 0.45, street + 0.12, street + 0.9],
        [x - 0.3, x + 0.3, street + 2.15, street + 2.3],
    ] as const) {
        for (const [a, b, c, d] of [
            [x0, x1, y0, y0 + 0.03],
            [x0, x1, y1 - 0.03, y1],
            [x0, x0 + 0.03, y0, y1],
            [x1 - 0.03, x1, y0, y1],
        ])
            flush(mesh, 'darkPaint', [a, c, face + 0.08], [b, d, face + 0.092]);
    }
    for (const y of [street + 0.96, street + 0.99])
        mesh.box('brass', [x - 0.3, y, face + 0.082], [x - 0.05, y + 0.02, face + 0.092], ['n']);
    flush(mesh, 'brass', [x - 0.06, street + 2.19, face + 0.092], [x + 0.06, street + 2.27, face + 0.105]);
    flush(mesh, 'metalDark', [x - 0.45, street + 0.02, face + 0.08], [x + 0.45, street + 0.08, face + 0.092]);
};

/** The door to the stair up to the flats: steps, a glazed leaf under a lit fanlight, and the bell plate beside it. */
const drawStairDoor = (site: FacadeSite, finish: Finish, bay: Bay, x: number): void => {
    const { mesh, random, context } = site;
    const { street, base } = bay;
    const face = finish.face;
    const paint = random.pick(shopPaints);
    flush(mesh, finish.trim, [x - 0.75, base - 0.5, 0], [x + 0.75, street + 3, face + 0.06]);
    const handle = {
        at: [x + 0.46, street + 1.05, face + 0.08] as Vec3,
        turn: 0.6,
        draw: () =>
            mesh.tube(
                'brass',
                [x + 0.46, street + 1.0, face + 0.09],
                [x + 0.46, street + 1.1, face + 0.12],
                0.016,
                6,
                true,
            ),
    };
    const doorway = doorwayOnFace([x - 0.55, x + 0.55], [street, street + 2.4], face + 0.06);
    addPaintedDoor(context, doorway, { style: 'panel', handle }, () => drawStairLeaf(site, paint, x, [street, face]));
    flush(
        mesh,
        random.chance(0.6) ? 'litWindow' : 'darkWindow',
        [x - 0.55, street + 2.48, face + 0.06],
        [x + 0.55, street + 2.92, face + 0.066],
    );
    flush(mesh, 'chrome', [x + 0.82, street + 1.2, face], [x + 0.98, street + 1.6, face + 0.03]);
    for (const y of [street + 1.3, street + 1.4, street + 1.5])
        mesh.tube('brass', [x + 0.9, y, face + 0.03], [x + 0.9, y, face + 0.045], 0.011, 6, true);
    for (const y of [street + 2.48, street + 2.7])
        flush(mesh, finish.trim, [x - 0.55, y, face + 0.066], [x + 0.55, y + 0.025, face + 0.08]);
    for (const bar of [-0.27, 0, 0.27])
        flush(
            mesh,
            finish.trim,
            [x + bar - 0.012, street + 2.48, face + 0.066],
            [x + bar + 0.012, street + 2.92, face + 0.08],
        );
    if (site.isFreeInFront([x - 0.8, x + 0.8], 0.5))
        flush(mesh, 'concrete', [x - 0.8, base - 0.3, 0], [x + 0.8, street + 0.14, face + 0.4]);
};

/** The ground floor: shops, the stair door to the flats, or a door between a shop and its neighbour. */
const drawGroundFloor = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { random } = site;
    const [x0, x1] = bay.span;
    const width = x1 - x0;
    if (width >= 4.6) {
        // The stair door at one end, a shop across the rest.
        const doorLeft = random.chance(0.5);
        drawStairDoor(site, finish, bay, doorLeft ? x0 + 0.95 : x1 - 0.95);
        drawShop(site, finish, bay, doorLeft ? [x0 + 1.9, x1] : [x0, x1 - 1.9]);
    } else if (random.chance(0.6)) drawShop(site, finish, bay, bay.span);
    else drawStairDoor(site, finish, bay, (x0 + x1) / 2);
};

/** A beam carrying the block over the way through, on piers either side. Returns where the flats begin. */
const drawPassage = (site: FacadeSite, finish: Finish, bay: Bay, { span, heights }: FacadePatch): number => {
    const { mesh } = site;
    flush(
        mesh,
        finish.trim,
        [span[0] - 0.4, heights[1] + 0.05, 0],
        [span[1] + 0.4, heights[1] + 0.45, finish.face + 0.1],
    );
    for (const [a, b] of [
        [span[0] - 0.36, span[0] - 0.02],
        [span[1] + 0.02, span[1] + 0.36],
    ] as Vec2[])
        flush(mesh, finish.trim, [a, bay.base - 0.5, 0], [b, heights[1] + 0.05, finish.face + 0.06]);
    return Math.max(bay.street + cityStorey.ground, heights[1] + 0.9);
};

/** The level of each floor of flats, from `firstUpper` up to under the roof. */
const upperFloors = (site: FacadeSite, firstUpper: number): number[] => {
    const floors: number[] = [];
    for (let floor = firstUpper; floor + 2.4 < site.top; floor += cityStorey.upper) floors.push(floor);
    return floors;
};

/** The finials, ball feet, mid rails and nosing an iron balcony's front carries over its slab. */
const drawIronRailing = (site: FacadeSite, finish: Finish, span: Vec2, floor: number, front: number): void => {
    const { mesh } = site;
    mesh.box(finish.trim, [span[0] - 0.03, floor - 0.22, front], [span[1] + 0.03, floor - 0.18, front + 0.03]);
    for (const x of [span[0] + 0.02, span[1] - 0.02]) {
        mesh.box('metalDark', [x - 0.025, floor, front - 0.065], [x + 0.025, floor + 1.04, front - 0.015]);
        mesh.sphere('metalDark', [x, floor + 1.08, front - 0.04], 0.035, 6);
        mesh.sphere('metalDark', [x, floor + 1, finish.face], 0.025, 5);
    }
    mesh.tube('metalDark', [span[0], floor + 0.08, front - 0.04], [span[1], floor + 0.08, front - 0.04], 0.015, 4);
    mesh.tube('metalDark', [span[0], floor + 0.55, front - 0.04], [span[1], floor + 0.55, front - 0.04], 0.012, 4);
};

/** A balcony on brackets at `floor`, a slab and an iron or concrete front, across `span`. */
const drawBalcony = (site: FacadeSite, finish: Finish, span: Vec2, floor: number, depth: number): boolean => {
    const { mesh } = site;
    const face = finish.face;
    const patch = { span, heights: [floor - 0.4, floor + 1.2] as Vec2 };
    if (!site.isClearOfOpening(patch) || !site.isFreeInFront(span, depth + 0.3) || !site.mount(patch)) return false;

    mesh.box(
        finish.kind === 'postwar' ? 'concrete' : finish.trim,
        [span[0], floor - 0.18, face],
        [span[1], floor, face + depth],
    );
    if (finish.kind === 'postwar') {
        mesh.box('panelConcrete', [span[0], floor, face + depth - 0.08], [span[1], floor + 1, face + depth]);
        mesh.box(
            'concrete',
            [span[0] - 0.02, floor + 1, face + depth - 0.1],
            [span[1] + 0.02, floor + 1.05, face + depth + 0.02],
        );
        drawBalconyFittings(site, span, floor, face + depth);
        return true;
    }
    drawIronRailing(site, finish, span, floor, face + depth);
    for (const x of [span[0] + 0.1, span[1] - 0.2])
        mesh.box(finish.trim, [x, floor - 0.5, face], [x + 0.1, floor - 0.18, face + depth * 0.6]);
    mesh.tube(
        'metalDark',
        [span[0], floor + 1, face + depth - 0.04],
        [span[1], floor + 1, face + depth - 0.04],
        0.025,
        4,
    );
    for (const x of [span[0] + 0.02, span[1] - 0.02])
        mesh.tube('metalDark', [x, floor + 1, face], [x, floor + 1, face + depth - 0.04], 0.025, 4);
    for (let x = span[0] + 0.12; x < span[1] - 0.06; x += 0.14)
        mesh.box('metalDark', [x - 0.012, floor, face + depth - 0.055], [x + 0.012, floor + 1, face + depth - 0.03]);
    return true;
};

/** What a balcony's tenants keep on it: a satellite dish on the rail now and then, an air-conditioner on the slab. */
const drawBalconyFittings = (site: FacadeSite, span: Vec2, floor: number, front: number): void => {
    site.context.withDetail('balconyFittings', () => {
        const { random } = site.context;
        const middle = (span[0] + span[1]) / 2;
        if (random.chance(0.5)) airConditioner(site, [middle + random.range(-0.8, 0.8), floor, front - 0.5], 0.55);
        if (random.chance(0.4)) satelliteDish(site, [span[0] + 0.35, floor + 1.05, front - 0.12]);
    });
};

/** The grated treads of a fire escape's flight from `foot`, and the handrail either side of it. */
const drawFlightTreads = (site: FacadeSite, [x, floor, front]: Vec3, [run, rise]: Vec2): void => {
    const { mesh } = site;
    const treads = Math.round(rise / 0.2);
    for (let tread = 0; tread < treads; tread++) {
        const top = floor + (rise * (tread + 1)) / treads;
        mesh.box(
            'grating',
            [x + (run * tread) / treads, top - 0.02, front - 0.7],
            [x + (run * (tread + 1)) / treads, top + 0.01, front - 0.1],
        );
    }
    for (const z of [front - 0.7, front - 0.1])
        mesh.tube('metalDark', [x, floor + 0.9, z], [x + run, floor + rise + 0.9, z], 0.016, 4);
};

/**
 * An iron fire escape down the front: a landing of grating at every floor, a stair between them, and a ladder
 * hanging short of the street from the lowest.
 */
const drawFireEscape = (site: FacadeSite, finish: Finish, bay: Bay, floors: readonly number[]): void => {
    const { mesh } = site;
    const middle = (bay.span[0] + bay.span[1]) / 2;
    const span: Vec2 = [middle - 1.5, middle + 1.5];
    const depth = 1.1;
    const face = finish.face;
    const patch = { span, heights: [floors[0] - 0.4, floors[floors.length - 1] + 1.2] as Vec2 };
    if (!site.isClearOfOpening(patch) || !site.isFreeInFront(span, depth + 0.3) || !site.mount(patch)) return;

    for (const [index, floor] of floors.entries()) {
        mesh.box('grating', [span[0], floor - 0.05, face], [span[1], floor, face + depth]);
        mesh.tube('metalDark', [span[0], floor + 1, face + depth], [span[1], floor + 1, face + depth], 0.02, 4);
        for (const x of [span[0], span[1]]) {
            mesh.tube('metalDark', [x, floor + 1, face], [x, floor + 1, face + depth], 0.02, 4);
            mesh.tube('metalDark', [x, floor, face + depth], [x, floor + 1, face + depth], 0.02, 4);
            mesh.tube('metalDark', [x, floor + 0.5, face + depth], [x, floor + 0.5, face], 0.012, 4);
        }
        mesh.tube('metalDark', [span[0], floor + 0.5, face + depth], [span[1], floor + 0.5, face + depth], 0.012, 4);
        mesh.tube(
            'metalDark',
            [span[0] + 0.1, floor - 0.05, face + 0.02],
            [span[0] + 0.5, floor - 0.6, face + depth - 0.1],
            0.015,
            4,
        );
        mesh.tube(
            'metalDark',
            [span[1] - 0.1, floor - 0.05, face + 0.02],
            [span[1] - 0.5, floor - 0.6, face + depth - 0.1],
            0.015,
            4,
        );
        const next = floors[index + 1];
        if (next === undefined) continue;

        // A flight up to the next landing, along the front.
        const run = 2.2;
        const rise = next - floor;
        mesh.orientedBox(
            'metalDark',
            [span[0] + 0.3 + run / 2, floor + rise / 2, face + depth - 0.4],
            [Math.hypot(run, rise), 0.05, 0.6],
            [0, 0, Math.atan2(rise, run)],
        );
        drawFlightTreads(site, [span[0] + 0.3, floor, face + depth], [run, rise]);
        mesh.box('metalDark', [span[0], floor - 0.14, face], [span[1], floor - 0.05, face + 0.03], ['n']);
        mesh.box('metalDark', [span[0], floor - 0.1, face + depth - 0.03], [span[1], floor, face + depth], ['n']);
    }
    for (const x of [span[1] - 0.6, span[1] - 0.2])
        mesh.box(
            'metalDark',
            [x - 0.015, bay.street + 2.6, face + depth - 0.1],
            [x + 0.015, floors[0], face + depth - 0.07],
        );
    for (let y = bay.street + 2.8; y < floors[0]; y += 0.3)
        mesh.box('metalDark', [span[1] - 0.6, y, face + depth - 0.1], [span[1] - 0.2, y + 0.025, face + depth - 0.07]);
};

/** Post-war flats: a ribbon of glass across each floor over a spandrel of panel, perhaps a stack of balconies. */
const drawPostwarFlats = (site: FacadeSite, finish: Finish, bay: Bay, floors: readonly number[]): void => {
    const width = bay.span[1] - bay.span[0];
    const middle = (bay.span[0] + bay.span[1]) / 2;
    const panes = Math.max(2, Math.round(width / 1.3));
    for (const floor of floors) {
        site.slab('panelConcrete', { span: bay.span, heights: [floor - 0.1, floor + 0.9] }, [0, finish.face + 0.05]);
        for (let pane = 0; pane < panes; pane++) {
            const x0 = bay.span[0] + 0.15 + ((width - 0.3) * pane) / panes;
            const x1 = bay.span[0] + 0.15 + ((width - 0.3) * (pane + 1)) / panes;
            drawWindow(site, finish, [x0 + 0.03, x1 - 0.03], [floor + 0.9, 1.45], 1);
        }
    }
    if (width > 4 && site.random.chance(0.45))
        for (const floor of floors) drawBalcony(site, finish, [middle - 1.6, middle + 1.6], floor, 1.1);
};

/**
 * Older flats: a string course at each floor (rendered fronts, only the first), a row of tall windows on
 * each, shutters and balconies on rendered fronts, now and then a fire escape on brick ones.
 */
const drawOlderFlats = (site: FacadeSite, finish: Finish, bay: Bay, floors: readonly number[]): void => {
    const { random } = site;
    const stucco = finish.kind === 'stucco';
    const width = bay.span[1] - bay.span[0];
    const middle = (bay.span[0] + bay.span[1]) / 2;
    const balcony: Vec2 = [middle - Math.min(1.6, width / 2 - 0.4), middle + Math.min(1.6, width / 2 - 0.4)];
    const shuttered = stucco && random.chance(0.3);
    if (stucco && floors.length > 0)
        quoins(site, finish.trim, bay.span, [floors[0] - 0.1, site.top - 0.55], finish.face + 0.03);
    for (const [index, floor] of floors.entries()) {
        if (!stucco || index === 0)
            site.slab(finish.trim, { span: bay.span, heights: [floor - 0.12, floor + 0.04] }, [0, finish.face + 0.05]);
        drawWindowRow(site, finish, bay, [floor + (stucco ? 0.35 : 0.8), stucco ? 2 : 1.7], shuttered);
        if (stucco && random.chance(index === 0 ? 0.6 : 0.25)) drawBalcony(site, finish, balcony, floor, 0.7);
    }
    if (!stucco && width > 4.2 && floors.length > 1 && random.chance(0.3)) drawFireEscape(site, finish, bay, floors);
};

/** The top of the block: a cornice on brackets and a parapet, or a plain coping, at a height of its own. */
const drawRoofline = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { mesh, random } = site;
    const { top } = site;
    const [x0, x1] = bay.span;
    const face = finish.face;
    const parapet = top + random.range(0.1, 1.6);
    mesh.box(finish.facing, [x0, top - 0.01, -0.12], [x1, parapet, face], ['bottom']);
    if (finish.kind === 'postwar') {
        mesh.box('concrete', [x0 - 0.02, parapet, -0.12], [x1 + 0.02, parapet + 0.12, face + 0.06]);
        flush(mesh, 'grimeConcrete', [x0, top - 0.3, face], [x1, top - 0.26, face + 0.04]);
        for (let x = x0 + 1.2; x < x1 - 0.2; x += 1.2)
            flush(mesh, 'grimeConcrete', [x - 0.01, top - 1.2, face], [x + 0.01, top - 0.3, face + 0.015]);
        return;
    }
    const cornice = top - 0.5;
    flush(mesh, finish.trim, [x0, cornice, 0], [x1, cornice + 0.14, face + 0.14]);
    for (let x = x0 + 0.25; x < x1 - 0.1; x += 0.6)
        flush(mesh, finish.trim, [x - 0.06, cornice + 0.14, 0], [x + 0.06, cornice + 0.34, face + 0.3]);
    flush(mesh, finish.trim, [x0 - 0.04, cornice + 0.34, 0], [x1 + 0.04, cornice + 0.48, face + 0.4]);
    mesh.box(finish.trim, [x0 - 0.03, parapet, -0.12], [x1 + 0.03, parapet + 0.1, face + 0.05]);
    for (let x = x0 + 0.25; x < x1 - 0.1; x += 0.6)
        mesh.box(
            finish.trim,
            [x - 0.14, top - 0.01, face - 0.01],
            [x + 0.14, parapet - 0.02, face + 0.025],
            ['n', 'bottom'],
        );
    flush(mesh, finish.trim, [x0, cornice - 0.07, 0], [x1, cornice, face + 0.07]);
    for (let x = x0 + 0.12; x < x1 - 0.08; x += 0.1)
        flush(mesh, finish.trim, [x, cornice - 0.12, face + 0.02], [x + 0.05, cornice - 0.07, face + 0.07]);
};

/** A blade sign hung out from the wall over a shop, its glyphs in neon on both faces. */
const drawBladeSign = (site: FacadeSite, x: number, street: number, face: number): void => {
    const { mesh, random } = site;
    const [bottom, top] = [street + 3.6, street + 3.6 + random.range(1.6, 3.2)];
    const reach = 0.9;
    if (!site.isClearOfOpening({ span: [x - 0.2, x + 0.2], heights: [bottom, top] })) return;
    if (
        !site.isFreeInFront([x - 0.3, x + 0.3], reach + 0.3) ||
        !site.mount({ span: [x - 0.1, x + 0.1], heights: [bottom, top] })
    )
        return;

    mesh.box('darkPaint', [x - 0.06, bottom, face + 0.15], [x + 0.06, top, face + reach]);
    const neon = random.pick(neons);
    for (let y = bottom + 0.2; y < top - 0.3; y += random.range(0.3, 0.45)) {
        const height = random.range(0.16, 0.26);
        if (random.chance(0.15)) continue;

        mesh.box(neon, [x - 0.075, y, face + 0.3], [x + 0.075, y + height, face + reach - 0.15]);
    }
    for (const y of [bottom + 0.3, top - 0.3]) mesh.tube('metalDark', [x, y, face], [x, y, face + 0.2], 0.02, 4);
    for (const side of [-0.075, 0.075])
        mesh.box(
            'metalDark',
            [x + side - 0.008, bottom + 0.1, face + 0.28],
            [x + side + 0.008, top - 0.1, face + reach - 0.12],
        );
    mesh.box('metalDark', [x - 0.075, bottom + 0.1, face + 0.28], [x + 0.075, bottom + 0.12, face + reach - 0.12]);
    mesh.box('metalDark', [x - 0.075, top - 0.12, face + 0.28], [x + 0.075, top - 0.1, face + reach - 0.12]);
    mesh.tube('metalDark', [x, top - 0.3, face], [x, top, face + 0.2], 0.012, 4);
};

const drawCityBay = (site: FacadeSite, bay: Bay): number => {
    const { random } = site;
    const kind = random.weighted<Kind>({ tenement: 3, stucco: 2.4, postwar: 2 });
    const { facings, trims, frames } = kinds[kind];
    const finish: Finish = {
        kind,
        facing: random.pick(facings),
        trim: random.pick(trims),
        frame: random.pick(frames),
        face: random.range(0.03, 0.12),
    };
    site.slab(finish.facing, { span: bay.span, heights: [bay.base - 0.5, site.top] }, [0, finish.face]);
    site.slab(
        kind === 'postwar' ? 'grimeConcrete' : finish.trim,
        { span: bay.span, heights: [bay.base - 0.5, bay.street + 0.3] },
        [0, finish.face + 0.03],
    );
    let firstUpper = bay.street + cityStorey.ground;
    if (bay.passage) firstUpper = drawPassage(site, finish, bay, bay.passage);
    else drawGroundFloor(site, finish, bay);
    const floors = upperFloors(site, firstUpper);
    if (kind === 'postwar') drawPostwarFlats(site, finish, bay, floors);
    else drawOlderFlats(site, finish, bay, floors);
    drawRoofline(site, finish, bay);
    return finish.face;
};

export const cityFacade: FacadeBuilder = {
    bayWidths: [3.6, 7.5],
    drawBay: drawCityBay,
    drawJoint: (site, x, [left, right], face) => {
        const { random } = site;
        const street = Math.max(left.street, right.street);
        if (random.chance(0.5)) drainpipe(site, x, street, face);
        else if (random.chance(0.3)) drawBladeSign(site, x + random.pick([-0.6, 0.6]), street, face);
    },
};
