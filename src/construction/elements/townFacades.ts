import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import { fairStripes } from '../props/fairProps';
import {
    archOpening,
    type Bay,
    drainpipe,
    type FacadeBuilder,
    type FacadePatch,
    type FacadeSite,
    glazingBars,
    glyphs,
    quoins,
    shutters,
    sillCorbels,
} from './facadeSite';
import { addPaintedDoor, doorwayOnFace } from './paintedDoors';

/**
 * The little town the fair came to, its high street shut up: brick, rendered, weatherboarded and
 * timber-framed fronts, shops with blank fascias and torn awnings, sash windows boarded or curtained, a
 * light left on in one now and then, gables and slate roofs, chimneys, drainpipes and ivy.
 */

const facings = [
    'brickRed',
    'brickRed',
    'brickDark',
    'renderRose',
    'renderOchre',
    'renderSage',
    'fairCream',
    'weatherboard',
] as const satisfies readonly MaterialKey[];
const paints = [
    'fairRed',
    'fairBlue',
    'fairTeal',
    'darkPaint',
    'oakBeam',
    'fairYellow',
] as const satisfies readonly MaterialKey[];

const townStorey = { ground: 3.25, upper: 2.9 } as const;

/** One house front's finish: its facing, its paint, the stone or trim of its dressings, and how far it stands out. */
type Finish = { facing: MaterialKey; paint: MaterialKey; trim: MaterialKey; face: number };

const isBrick = (facing: MaterialKey) => facing === 'brickRed' || facing === 'brickDark';

/** A window's stone sill, and its head: a flat arch of brick with a keystone, or a moulded cornice. */
const drawSashDressings = (site: FacadeSite, finish: Finish, span: Vec2, [sill, height]: Vec2, face: number): void => {
    const { mesh, random } = site;
    const x = (span[0] + span[1]) / 2;
    mesh.box(
        isBrick(finish.facing) ? 'sandstone' : finish.trim,
        [span[0] - 0.08, sill - 0.08, 0],
        [span[1] + 0.08, sill, face + 0.09],
    );
    sillCorbels(site, isBrick(finish.facing) ? 'sandstone' : finish.trim, span, sill, face + 0.09);
    if (isBrick(finish.facing)) {
        for (let brick = 0; brick < 7; brick++) {
            const bx = span[0] - 0.08 + ((span[1] - span[0] + 0.16) * (brick + 0.5)) / 7;
            mesh.box('brickDark', [bx - 0.012, sill + height - 0.03, face], [bx + 0.012, sill + height, face + 0.04]);
        }
        mesh.box(
            random.pick(['brickDark', 'sandstone'] as const),
            [span[0] - 0.12, sill + height, 0],
            [span[1] + 0.12, sill + height + 0.22, face + 0.02],
        );
        mesh.box('sandstone', [x - 0.08, sill + height - 0.02, 0], [x + 0.08, sill + height + 0.26, face + 0.04]);
    } else {
        mesh.box(finish.trim, [span[0] - 0.1, sill + height, 0], [span[1] + 0.1, sill + height + 0.1, face + 0.06]);
        mesh.box(
            finish.trim,
            [span[0] - 0.14, sill + height + 0.1, 0],
            [span[1] + 0.14, sill + height + 0.16, face + 0.11],
        );
    }
};

/** A window box on the sill at `sill`, gone to dead stalks or to weeds. */
const drawWindowBox = (site: FacadeSite, span: Vec2, sill: number, face: number): void => {
    const { mesh, random } = site;
    const width = span[1] - span[0];
    mesh.box(
        random.pick(['plankOld', 'terracotta'] as const),
        [span[0], sill + 0.01, face + 0.09],
        [span[1], sill + 0.2, face + 0.3],
    );
    const growth: MaterialKey = random.pick(['deadwood', 'foliageDark', 'fern'] as const);
    for (let clump = 0; clump < 4; clump++) {
        const cx = span[0] + 0.12 + ((width - 0.24) * clump) / 3;
        mesh.ellipsoid(
            growth,
            [cx, sill + 0.28, face + 0.2],
            [0.12, random.range(0.08, 0.2), 0.09],
            [random.range(-0.3, 0.3), 1, 0],
            0,
            5,
        );
    }
};

/** The fine bars of a sash's panes, and the catch where its two halves meet. */
const drawSashFurniture = (
    site: FacadeSite,
    sash: MaterialKey,
    span: Vec2,
    [sill, height]: Vec2,
    face: number,
): void => {
    const x = (span[0] + span[1]) / 2;
    glazingBars(site, sash, span, [sill, height], face, [4, 4]);
    site.mesh.box(
        sash,
        [x - 0.04, sill + height / 2 - 0.04, face + 0.05],
        [x + 0.04, sill + height / 2 + 0.04, face + 0.07],
    );
};

/**
 * A sash window `width` across at `x`, its sill at `sill`: dark panes behind their glazing bars, a stone
 * sill and a head, perhaps shutters or a window box; boarded, curtained, broken, or lit by someone still
 * there.
 */
const drawSash = (site: FacadeSite, finish: Finish, x: number, sill: number, width: number, face: number): void => {
    const { mesh, random } = site;
    const height = width * random.range(1.5, 1.7);
    const span: Vec2 = [x - width / 2, x + width / 2];
    if (!site.isClearOfOpening({ span: [span[0] - 0.4, span[1] + 0.4], heights: [sill - 0.2, sill + height + 0.3] }))
        return;

    const state = random.weighted({ dark: 6, lit: 0.35, curtained: 1.2, boarded: 1, broken: 0.8 });
    mesh.box(
        state === 'lit' ? 'litWindow' : 'darkWindow',
        [span[0], sill, face],
        [span[1], sill + height, face + 0.006],
    );
    const sash: MaterialKey = random.pick(['fairCream', 'fairCream', 'plasticWhite', 'darkPaint'] as const);
    if (state !== 'broken') {
        for (const [a, b] of [
            [span[0], span[0] + 0.06],
            [span[1] - 0.06, span[1]],
        ] as Vec2[])
            mesh.box(sash, [a, sill, face], [b, sill + height, face + 0.04]);
        mesh.box(sash, [span[0], sill + height - 0.06, face], [span[1], sill + height, face + 0.04]);
        mesh.box(sash, [span[0], sill + height / 2 - 0.03, face], [span[1], sill + height / 2 + 0.03, face + 0.05]);
        mesh.box(sash, [x - 0.015, sill, face], [x + 0.015, sill + height, face + 0.03]);
        drawSashFurniture(site, sash, span, [sill, height], face);
    } else {
        // One sash fallen askew in its frame.
        mesh.orientedBox(
            sash,
            [x, sill + height * 0.3, face + 0.03],
            [width - 0.1, 0.05, 0.04],
            [0, 0, random.range(-0.4, 0.4)],
        );
    }
    if (state === 'curtained')
        mesh.box(
            random.pick(['fabric', 'velvet', 'linen'] as const),
            [span[0] + 0.06, sill + height * random.range(0.3, 0.6), face + 0.008],
            [span[1] - 0.06, sill + height - 0.06, face + 0.012],
        );
    if (state === 'boarded')
        for (let board = 0; board < 4; board++) {
            if (random.chance(0.15)) continue;

            const y = sill + 0.2 + board * (height / 4);
            mesh.orientedBox(
                'plankOld',
                [x, y, face + 0.07],
                [width + 0.2, 0.16, 0.025],
                [0, 0, random.range(-0.12, 0.12)],
            );
        }
    drawSashDressings(site, finish, span, [sill, height], face);
    if (state !== 'boarded' && random.chance(0.3))
        shutters(site, finish.paint, [span[0] - 0.02, span[1] + 0.02], [sill, sill + height], face);
    else if (state !== 'boarded' && random.chance(0.18)) drawWindowBox(site, span, sill, face);
};

/** The moulded panels of a stallriser, one under each pane of the shop window. */
const drawStallPanels = (site: FacadeSite, finish: Finish, window: Vec2, [street, panes]: Vec2): void => {
    for (let pane = 0; pane < panes; pane++) {
        const [a, b] = [
            window[0] + ((window[1] - window[0]) * pane) / panes + 0.12,
            window[0] + ((window[1] - window[0]) * (pane + 1)) / panes - 0.12,
        ];
        for (const [x, y, w, h] of [
            [a, street + 0.1, b - a, 0.03],
            [a, street + 0.47, b - a, 0.03],
            [a, street + 0.1, 0.03, 0.4],
            [b - 0.03, street + 0.1, 0.03, 0.4],
        ] as const)
            site.mesh.box(finish.trim, [x, y, finish.face + 0.1], [x + w, y + h, finish.face + 0.116], ['n']);
    }
};

/** A shop window: its stallriser, the glass, its mullions and transom, and boards across it where it is shut. */
const drawShopWindow = (site: FacadeSite, finish: Finish, bay: Bay, window: Vec2, head: number): void => {
    const { mesh, random } = site;
    const { street, base } = bay;
    const { face, paint } = finish;
    mesh.box(paint, [window[0], base - 0.5, 0], [window[1], street + 0.6, face + 0.1]);
    mesh.box(finish.trim, [window[0] - 0.02, street + 0.6, 0], [window[1] + 0.02, street + 0.66, face + 0.13]);
    const glass = random.weighted({ dark: 4, whitewashed: 1.2, boarded: 1.6 });
    mesh.box(
        glass === 'whitewashed' ? 'plaster' : 'darkWindow',
        [window[0], street + 0.66, 0],
        [window[1], head, face + 0.02],
    );
    const panes = Math.max(1, Math.round((window[1] - window[0]) / 1.1));
    for (let pane = 0; pane <= panes; pane++) {
        const mx = window[0] + ((window[1] - window[0]) * pane) / panes;
        mesh.box(paint, [mx - 0.035, street + 0.66, face + 0.02], [mx + 0.035, head, face + 0.08]);
    }
    mesh.box(paint, [window[0], street + 2.05, face + 0.02], [window[1], street + 2.11, face + 0.08]);
    drawStallPanels(site, finish, window, [street, panes]);
    if (glass === 'boarded')
        for (let board = 0; board < 6; board++) {
            if (random.chance(0.18)) continue;

            const y = street + 0.85 + board * 0.3;
            mesh.orientedBox(
                'plankOld',
                [(window[0] + window[1]) / 2, y, face + 0.1],
                [window[1] - window[0] + 0.15, 0.2, 0.025],
                [0, 0, random.range(-0.05, 0.05)],
            );
        }
};

/**
 * A shopfront over the ground floor of `span`: pilasters and consoles, a fascia with its sign, a door at
 * one end with a fanlight, and the window, its glass dark, whitewashed over or boarded up.
 */
const drawShopfront = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { mesh, random, context } = site;
    const [x0, x1] = bay.span;
    const { street, base } = bay;
    const face = finish.face;
    const paint = finish.paint;
    const head = street + 2.6;
    for (const x of [x0, x1 - 0.24]) {
        mesh.box(paint, [x, base - 0.5, 0], [x + 0.24, head + 0.45, face + 0.12]);
        mesh.box(paint, [x - 0.02, head - 0.05, 0], [x + 0.26, head + 0.45, face + 0.28]);
    }
    mesh.box(paint, [x0 + 0.24, head, 0], [x1 - 0.24, head + 0.45, face + 0.14]);
    mesh.box(finish.trim, [x0 - 0.06, head + 0.45, 0], [x1 + 0.06, head + 0.57, face + 0.32]);
    glyphs(
        site,
        random.pick(['fairCream', 'gold', 'plasticWhite'] as const),
        [x0 + 0.4, x1 - 0.4],
        head + 0.22,
        face + 0.14,
    );
    const doorLeft = random.chance(0.5);
    const door: Vec2 = doorLeft ? [x0 + 0.34, x0 + 1.29] : [x1 - 1.29, x1 - 0.34];
    const window: Vec2 = doorLeft ? [door[1] + 0.12, x1 - 0.3] : [x0 + 0.3, door[0] - 0.12];
    // The door: its leaf, glazed above a panel, and a fanlight over it.
    const knob = doorLeft ? door[1] - 0.12 : door[0] + 0.12;
    const doorway = doorwayOnFace(door, [street, street + 2.2], face, !doorLeft);
    addPaintedDoor(context, doorway, { style: 'panel' }, () => {
        mesh.box(paint, [door[0], base - 0.5, 0], [door[1], street + 2.2, face + 0.02]);
        mesh.box(
            'darkWindow',
            [door[0] + 0.12, street + 1.05, face + 0.02],
            [door[1] - 0.12, street + 2.05, face + 0.026],
        );
        mesh.sphere('brass', [knob, street + 1, face + 0.05], 0.03, 5);
        drawShopDoorFittings(site, finish, door, street, knob);
    });
    mesh.box('darkWindow', [door[0], street + 2.26, 0], [door[1], head - 0.06, face + 0.01]);
    mesh.box(finish.trim, [door[0], street + 2.2, 0], [door[1], street + 2.26, face + 0.05]);
    mesh.box(
        finish.trim,
        [door[0] + 0.45, street + 2.28, face + 0.01],
        [door[0] + 0.5, head - 0.08, face + 0.04],
        ['n'],
    );
    drawShopMouldings(site, finish, [x0, x1], head);
    if (window[1] - window[0] < 0.6) return;

    drawShopWindow(site, finish, bay, window, head);
};

/** The brass kick plate, letterbox and pull of a shop door, and the panel mouldings of its lower leaf. */
const drawShopDoorFittings = (site: FacadeSite, finish: Finish, door: Vec2, street: number, hand: number): void => {
    const { mesh } = site;
    const face = finish.face;
    mesh.box(
        'brass',
        [door[0] + 0.06, street + 0.02, face + 0.02],
        [door[1] - 0.06, street + 0.24, face + 0.03],
        ['n'],
    );
    mesh.box('brass', [hand - 0.03, street + 0.9, face + 0.02], [hand + 0.03, street + 1.12, face + 0.034], ['n']);
    mesh.box('brass', [door[0] + 0.2, street + 0.78, face + 0.02], [door[1] - 0.2, street + 0.82, face + 0.034], ['n']);
    for (const y of [street + 0.3, street + 0.95])
        mesh.box(finish.trim, [door[0] + 0.1, y, face + 0.02], [door[1] - 0.1, y + 0.025, face + 0.032], ['n']);
    for (const x of [door[0] + 0.1, door[1] - 0.125])
        mesh.box(finish.trim, [x, street + 0.3, face + 0.02], [x + 0.025, street + 0.95, face + 0.032], ['n']);
};

/** A shop's cornice over its fascia, and the bead round its sign board. */
const drawShopMouldings = (site: FacadeSite, finish: Finish, [x0, x1]: Vec2, head: number): void => {
    const { mesh } = site;
    const face = finish.face;
    mesh.box(finish.trim, [x0 - 0.04, head + 0.57, 0], [x1 + 0.04, head + 0.62, face + 0.36], ['n']);
    for (let x = x0 + 0.1; x < x1 - 0.1; x += 0.22)
        mesh.box(finish.trim, [x, head + 0.5, face + 0.28], [x + 0.08, head + 0.57, face + 0.33], ['n']);
    for (const y of [head + 0.04, head + 0.4])
        mesh.box(finish.paint, [x0 + 0.26, y, face + 0.14], [x1 - 0.26, y + 0.025, face + 0.155], ['n']);
};

/** A striped canvas awning wound out over a shop, faded, its canvas split and hanging in places. */
const drawAwning = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { mesh, random } = site;
    const span: Vec2 = [bay.span[0] + 0.3, bay.span[1] - 0.3];
    const reach = random.range(1.1, 1.5);
    const high = bay.street + 2.95;
    if (!site.isFreeInFront(span, reach + 0.3) || !site.mount({ span, heights: [high - 0.7, high + 0.1] })) return;

    const [paint, trim] = random.pick(fairStripes);
    const low = high - random.range(0.5, 0.7);
    const angle = Math.atan2(high - low, reach);
    const length = Math.hypot(reach, high - low);
    const stripes = Math.max(3, Math.round((span[1] - span[0]) / 0.38));
    const width = (span[1] - span[0]) / stripes;
    const face = finish.face;
    for (let stripe = 0; stripe < stripes; stripe++) {
        if (random.chance(0.06)) continue;

        const x = span[0] + (stripe + 0.5) * width;
        const torn = random.chance(0.14);
        const run = torn ? length * random.range(0.35, 0.7) : length;
        const material = stripe % 2 ? trim : paint;
        mesh.orientedBox(
            material,
            [x, high - Math.sin(angle) * (run / 2), face + Math.cos(angle) * (run / 2)],
            [width + 0.002, 0.012, run],
            [angle, 0, 0],
        );
        if (torn) {
            // The rest of the strip hangs from the tear.
            const tear: Vec3 = [x, high - Math.sin(angle) * run, face + Math.cos(angle) * run];
            const drop = random.range(0.4, 0.9);
            mesh.box(
                material,
                [x - width / 2, tear[1] - drop, tear[2] - 0.006],
                [x + width / 2, tear[1], tear[2] + 0.006],
            );
            continue;
        }
        mesh.box(
            material,
            [x - width / 2, low - 0.22, face + reach - 0.006],
            [x + width / 2, low, face + reach + 0.006],
        );
    }
    for (const x of [span[0], span[1]])
        mesh.tube('metalDark', [x, high - 0.75, face], [x, low, face + reach], 0.018, 4);
    mesh.tube('metalDark', [span[0], low, face + reach], [span[1], low, face + reach], 0.022, 5);
    mesh.tube('metalDark', [span[0], high, face + 0.02], [span[1], high, face + 0.02], 0.03, 6);
    for (const x of [(span[0] * 2 + span[1]) / 3, (span[0] + span[1] * 2) / 3])
        mesh.tube('metalDark', [x, high - 0.01, face + 0.03], [x, low, face + reach], 0.009, 4);
};

/**
 * A timber frame over the upper storeys: a jetty beam where they oversail the street, posts and rails at
 * every storey and braces at the ends, the panels between them rendered. Returns the face of the panels.
 */
const drawTimberFrame = (site: FacadeSite, finish: Finish, bay: Bay, from: number): number => {
    const { mesh, random } = site;
    const [x0, x1] = bay.span;
    const jetty = finish.face + 0.26;
    site.slab('oakBeam', { span: bay.span, heights: [from - 0.25, from] }, [0, jetty + 0.06]);
    site.slab(
        random.pick(['fairCream', 'renderOchre', 'plaster'] as const),
        { span: bay.span, heights: [from, site.top] },
        [0, jetty],
    );
    const beam = (corners: [Vec2, Vec2], width = 0.16) => {
        const [[ax, ay], [bx, by]] = corners;
        const length = Math.hypot(bx - ax, by - ay);
        mesh.orientedBox(
            'oakBeam',
            [(ax + bx) / 2, (ay + by) / 2, jetty + 0.025],
            [length, width, 0.05],
            [0, 0, Math.atan2(by - ay, bx - ax)],
        );
    };
    const posts = Math.max(2, Math.round((x1 - x0) / 0.9));
    for (let post = 0; post <= posts; post++) {
        const x = x0 + 0.08 + ((x1 - x0 - 0.16) * post) / posts;
        beam([
            [x, from],
            [x, site.top],
        ]);
    }
    for (let y = from; y < site.top - 0.3; y += townStorey.upper) {
        beam([
            [x0, y + 0.9],
            [x1, y + 0.9],
        ]);
        beam([
            [x0, y + 0.08],
            [x1, y + 0.08],
        ]);
        const height = Math.min(townStorey.upper, site.top - y);
        beam([
            [x0 + 0.08, y + 0.9],
            [x0 + 0.08 + Math.min(0.9, (x1 - x0) / 4), y + height - 0.1],
        ]);
        beam([
            [x1 - 0.08, y + 0.9],
            [x1 - 0.08 - Math.min(0.9, (x1 - x0) / 4), y + height - 0.1],
        ]);
    }
    return jetty + 0.05;
};

/** A gable to the street, its bargeboards and finial, and a round window in the attic when there is room. */
const drawGable = (site: FacadeSite, finish: Finish, bay: Bay, face: number): void => {
    const { mesh, random } = site;
    const { top } = site;
    const [x0, x1] = bay.span;
    const width = x1 - x0;
    const middle = (x0 + x1) / 2;
    const apex = top + (width / 2 + 0.1) * random.range(0.85, 1.15);
    site.shape(
        finish.facing,
        [
            [x0 - 0.05, top - 0.01],
            [x1 + 0.05, top - 0.01],
            [middle, apex],
        ],
        [-0.12, face],
    );
    const slope = Math.atan2(apex - top, width / 2 + 0.05);
    const length = Math.hypot(apex - top, width / 2 + 0.05) + 0.15;
    for (const direction of [-1, 1])
        mesh.orientedBox(
            finish.paint,
            [middle + (direction * (width / 2 + 0.05)) / 2, (top + apex) / 2 + 0.08, face + 0.06],
            [length, 0.22, 0.06],
            [0, 0, -direction * slope],
        );
    mesh.box(finish.trim, [x0 - 0.1, top - 0.14, 0], [x1 + 0.1, top, face + 0.16]);
    if (apex - top > 1.3)
        site.shape(
            'darkWindow',
            archOpening('round', [middle - 0.25, middle + 0.25], [top + 0.35, top + 0.75], mesh.segments(8, 4)),
            [0, face + 0.01],
        );
    mesh.sphere(finish.paint, [middle, apex + 0.18, face + 0.04], 0.07, 6);
    mesh.taperedTube(
        finish.paint,
        [middle, apex + 0.22, face + 0.04],
        [middle, apex + 0.5, face + 0.04],
        [0.025, 0.004],
        5,
    );
    mesh.box(finish.paint, [middle - 0.14, apex + 0.04, face + 0.02], [middle + 0.14, apex + 0.1, face + 0.1]);
    mesh.box(finish.paint, [x0 - 0.04, top - 0.34, face], [x1 + 0.04, top - 0.3, face + 0.12], ['n']);
    for (let x = x0 + 0.15; x < x1 - 0.1; x += 0.3)
        mesh.box(finish.trim, [x, top - 0.25, face], [x + 0.1, top - 0.14, face + 0.14], ['n', 'top']);
};

/** The ridged courses of slates down a roof that rises `rise` over the wall's top, to its eave at `eave`. */
const drawSlateCourses = (site: FacadeSite, [x0, x1]: Vec2, [top, rise]: Vec2, eave: number): void => {
    for (let course = 1; course < 6; course++) {
        const along = course / 6;
        site.mesh.box(
            'slate',
            [x0 - 0.03, top - 0.1 + (rise + 0.1) * along, eave - (eave + 0.12) * along - 0.01],
            [x1 + 0.03, top - 0.08 + (rise + 0.1) * along, eave - (eave + 0.12) * along + 0.03],
            ['n'],
        );
    }
};

/** Slates sweeping down to the eaves, a gutter sagging off its brackets, and now and then a dormer. */
const drawEaves = (site: FacadeSite, finish: Finish, bay: Bay, face: number): void => {
    const { mesh, random } = site;
    const { top } = site;
    const [x0, x1] = bay.span;
    const width = x1 - x0;
    const middle = (x0 + x1) / 2;
    const rise = random.range(1.2, 2);
    const eave = face + random.range(0.45, 0.65);
    mesh.extrudeSide(
        'slate',
        [
            [-0.12, top - 0.22],
            [eave, top - 0.22],
            [eave, top - 0.1],
            [-0.12, top + rise],
        ],
        [x0 - 0.03, x1 + 0.03],
    );
    mesh.box(finish.paint, [x0 - 0.03, top - 0.42, eave - 0.04], [x1 + 0.03, top - 0.22, eave]);
    drawSlateCourses(site, bay.span, [top, rise], eave);
    for (let x = x0 + 0.3; x < x1 - 0.2; x += 0.9)
        mesh.box('metalDark', [x - 0.015, top - 0.34, eave + 0.01], [x + 0.015, top - 0.22, eave + 0.1], ['n']);
    // The gutter, sagging off its brackets at one end.
    const sag = random.chance(0.3) ? random.range(0.2, 0.6) : 0;
    const fall: Vec3 = [x1 + 0.03, top - 0.28 - sag, eave + 0.08 + sag * 0.3];
    mesh.tube('metalDark', [x0 - 0.03, top - 0.28, eave + 0.08], [middle, top - 0.28, eave + 0.08], 0.06, 6);
    mesh.tube('metalDark', [middle, top - 0.28, eave + 0.08], fall, 0.06, 6);
    if (random.chance(0.3) && width > 2.4) {
        // A dormer, its window looking out over the street.
        const slopeAt = (depth: number) => top + rise - ((rise + 0.12) * (depth + 0.12)) / (eave + 0.12);
        const front = face * 0.5;
        const sill = slopeAt(front) - 0.05;
        const half = 0.5;
        mesh.box(finish.facing, [middle - half, sill, -0.12], [middle + half, sill + 1.05, front], ['bottom']);
        mesh.box('darkWindow', [middle - 0.3, sill + 0.15, front], [middle + 0.3, sill + 0.9, front + 0.01]);
        mesh.box(finish.trim, [middle - 0.34, sill + 0.1, front], [middle + 0.34, sill + 0.15, front + 0.06]);
        site.shape(
            'slate',
            [
                [middle - half - 0.1, sill + 1.05],
                [middle + half + 0.1, sill + 1.05],
                [middle, sill + 1.6],
            ],
            [-0.12, front + 0.1],
        );
    }
};

/** A cornice on its brackets and the parapet over it, perhaps stepped up in the middle. */
const drawTownParapet = (site: FacadeSite, finish: Finish, bay: Bay, face: number): void => {
    const { mesh, random } = site;
    const { top } = site;
    const [x0, x1] = bay.span;
    const width = x1 - x0;
    const middle = (x0 + x1) / 2;
    mesh.box(finish.trim, [x0, top - 0.45, 0], [x1, top - 0.33, face + 0.12]);
    for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.45)
        mesh.box(finish.trim, [x - 0.04, top - 0.33, 0], [x + 0.04, top - 0.2, face + 0.22]);
    mesh.box(finish.trim, [x0 - 0.04, top - 0.2, 0], [x1 + 0.04, top - 0.08, face + 0.3]);
    mesh.box(finish.facing, [x0, top - 0.01, -0.12], [x1, top + 0.6, face], ['bottom']);
    mesh.box(finish.trim, [x0 - 0.03, top + 0.6, -0.12], [x1 + 0.03, top + 0.68, face + 0.04]);
    mesh.box(finish.trim, [x0 - 0.01, top - 0.08, 0], [x1 + 0.01, top - 0.04, face + 0.28], ['n']);
    for (const y of [top + 0.1, top + 0.5])
        for (let x = x0 + 0.5; x < x1 - 0.4; x += 0.9)
            mesh.box(finish.trim, [x, y, face], [x + 0.55, y + 0.02, face + 0.012], ['n']);
    if (isBrick(finish.facing) && random.chance(0.5)) {
        for (let step = 1; step <= 3; step++) {
            const half = (width / 2) * (1 - step * 0.22);
            mesh.box(
                finish.facing,
                [middle - half, top + 0.6 + (step - 1) * 0.45, -0.12],
                [middle + half, top + 0.6 + step * 0.45, face],
                ['bottom'],
            );
            mesh.box(
                finish.trim,
                [middle - half - 0.03, top + 0.6 + step * 0.45, -0.12],
                [middle + half + 0.03, top + 0.68 + step * 0.45, face + 0.04],
            );
        }
    }
};

/** The roof: a gable to the street, slates sweeping down to the eaves, or a cornice and parapet. */
const drawRoofline = (site: FacadeSite, finish: Finish, bay: Bay, face: number): void => {
    const width = bay.span[1] - bay.span[0];
    const kind = site.random.weighted({ gable: width < 6 ? 3 : 0, eaves: 3, parapet: 2 });
    const draw = { gable: drawGable, eaves: drawEaves, parapet: drawTownParapet }[kind];
    draw(site, finish, bay, face);
};

/** Ivy climbing the front from the ground, thinning as it goes up. */
export const drawIvy = (site: FacadeSite, bay: Bay, face: number): void => {
    const { mesh, random } = site;
    let [x, y] = [random.range(bay.span[0] + 0.3, bay.span[1] - 0.3), bay.street];
    const height = random.range(2.5, Math.max(3, site.top - bay.street - 0.5));
    const material: MaterialKey = random.chance(0.7) ? 'foliageDark' : 'deadwood';
    while (y < bay.street + height) {
        const size = 0.42 * (1 - (y - bay.street) / height) + 0.15;
        if (site.isClearOfOpening({ span: [x - size, x + size], heights: [y - size, y + size] }))
            mesh.ellipsoid(
                material,
                [x, y, face + 0.05],
                [size * random.range(0.8, 1.4), size, 0.1],
                [0, 1, 0],
                random.range(0, 3),
                5,
            );
        x = Math.min(bay.span[1] - 0.2, Math.max(bay.span[0] + 0.2, x + random.range(-0.35, 0.35)));
        y += size * random.range(0.8, 1.2);
    }
};

/** A beam or a flat arch of brick carrying the house over the way through, on piers either side. Returns where the upper storeys start. */
const drawPassage = (site: FacadeSite, finish: Finish, bay: Bay, { span, heights }: FacadePatch): number => {
    const { mesh } = site;
    const brick = isBrick(finish.facing);
    mesh.box(
        brick ? 'sandstone' : 'oakBeam',
        [span[0] - 0.4, heights[1] + 0.05, 0],
        [span[1] + 0.4, heights[1] + 0.4, finish.face + 0.1],
    );
    for (const [a, b] of [
        [span[0] - 0.36, span[0] - 0.02],
        [span[1] + 0.02, span[1] + 0.36],
    ] as Vec2[])
        mesh.box(brick ? 'brickDark' : finish.trim, [a, bay.base - 0.5, 0], [b, heights[1] + 0.05, finish.face + 0.06]);
    return Math.max(bay.street + townStorey.ground, heights[1] + 0.7);
};

/** A front door's letterbox, knocker and lock plate. */
const drawDoorFittings = (site: FacadeSite, finish: Finish, door: number, high: number): void => {
    const { mesh } = site;
    mesh.box(
        'brass',
        [door + 0.29, high + 1.0, finish.face + 0.05],
        [door + 0.37, high + 1.2, finish.face + 0.056],
        ['n'],
    );
    mesh.box(
        'brass',
        [door - 0.14, high + 1.35, finish.face + 0.05],
        [door + 0.14, high + 1.39, finish.face + 0.06],
        ['n'],
    );
    mesh.sphere('brass', [door, high + 1.65, finish.face + 0.06], 0.035, 6);
};

/** The bars of a front door's fanlight and the iron stays of its hood. */
const drawHoodFittings = (site: FacadeSite, finish: Finish, door: number, high: number): void => {
    const { mesh } = site;
    for (const x of [-0.3, -0.15, 0, 0.15, 0.3])
        mesh.box(
            finish.trim,
            [door + x - 0.008, high + 2.2, finish.face],
            [door + x + 0.008, high + 2.55, finish.face + 0.03],
            ['n'],
        );
    for (const side of [-1, 1])
        mesh.box(
            'metalDark',
            [door + side * 0.55 - 0.02, high + 0.12, finish.face + 0.3],
            [door + side * 0.55 + 0.02, high + 0.5, finish.face + 0.34],
            ['n'],
        );
};

/** A panelled front door under a hood on brackets, a fanlight over it and a step before it, and a window or two beside it. */
const drawFrontDoor = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { mesh, random, context } = site;
    const door = random.range(bay.span[0] + 0.9, bay.span[1] - 0.9);
    const [low, high] = site.groundRange([door - 0.5, door + 0.5]);
    const doorway = doorwayOnFace([door - 0.48, door + 0.48], [high, high + 2.15], finish.face);
    addPaintedDoor(context, doorway, { style: 'panel' }, () => {
        mesh.box(finish.paint, [door - 0.48, low - 0.3, 0], [door + 0.48, high + 2.15, finish.face + 0.03]);
        for (let panel = 0; panel < 2; panel++)
            for (const side of [-1, 1])
                mesh.box(
                    finish.paint,
                    [door + side * 0.22 - 0.15, high + 0.3 + panel * 0.95, finish.face + 0.03],
                    [door + side * 0.22 + 0.15, high + 1.05 + panel * 0.95, finish.face + 0.05],
                );
        mesh.sphere('brass', [door + 0.33, high + 1.05, finish.face + 0.06], 0.03, 5);
        drawDoorFittings(site, finish, door, high);
    });
    mesh.box('darkWindow', [door - 0.48, high + 2.2, 0], [door + 0.48, high + 2.55, finish.face + 0.01]);
    mesh.box(finish.trim, [door - 0.62, high + 2.55, 0], [door + 0.62, high + 2.7, finish.face + 0.35]);
    for (const side of [-1, 1])
        mesh.box(
            finish.trim,
            [door + side * 0.55 - 0.06, high + 2.2, 0],
            [door + side * 0.55 + 0.06, high + 2.55, finish.face + 0.3],
        );
    drawHoodFittings(site, finish, door, high);
    if (site.isFreeInFront([door - 0.65, door + 0.65], 0.45))
        mesh.box('sandstone', [door - 0.62, low - 0.3, 0], [door + 0.62, high + 0.12, finish.face + 0.32]);
    for (const x of [door - 1.5, door + 1.5])
        if (x > bay.span[0] + 0.6 && x < bay.span[1] - 0.6)
            drawSash(site, finish, x, bay.street + 0.95, 0.9, finish.face);
};

/**
 * The upper storeys from `firstUpper`: timber-framed now and then, a string course at each floor otherwise, a row
 * of sash windows on each, perhaps a bay window on the first. Returns how far the front stands out.
 */
const drawTownUpper = (site: FacadeSite, finish: Finish, bay: Bay, firstUpper: number): number => {
    const { random } = site;
    const { facing } = finish;
    const width = bay.span[1] - bay.span[0];
    const timbered = !isBrick(facing) && facing !== 'weatherboard' && random.chance(0.35) && firstUpper < site.top - 2;
    const face = timbered ? drawTimberFrame(site, finish, bay, firstUpper) : finish.face;
    if (isBrick(facing) && firstUpper < site.top - 1.5)
        quoins(site, 'sandstone', bay.span, [firstUpper, site.top - 0.5], finish.face + 0.03);
    // A string course at each floor, and the upper storeys' windows, perhaps a bay window on the first.
    const windows = Math.max(1, Math.floor((width - 0.4) / 1.45));
    let oriel = width > 3.2 && !timbered && random.chance(0.3);
    for (let floor = firstUpper; floor + 2.2 < site.top; floor += townStorey.upper) {
        if (!timbered && facing !== 'weatherboard')
            site.slab(finish.trim, { span: bay.span, heights: [floor - 0.08, floor + 0.06] }, [0, finish.face + 0.05]);
        if (oriel && drawOriel(site, finish, bay, floor + 0.5)) {
            oriel = false;
            continue;
        }
        oriel = false;
        for (let index = 0; index < windows; index++) {
            const x = bay.span[0] + ((index + 0.5) * width) / windows;
            if (random.chance(0.08)) continue;

            drawSash(site, finish, x, floor + 0.75, random.range(0.8, 0.95), face);
        }
    }
    return face;
};

const drawTownBay = (site: FacadeSite, bay: Bay): number => {
    const { random } = site;
    const facing = random.pick(facings);
    const finish: Finish = {
        facing,
        paint: random.pick(paints),
        trim: isBrick(facing)
            ? random.pick(['sandstone', 'fairCream'] as const)
            : random.pick(['fairCream', 'plasticWhite', 'sandstone'] as const),
        face: random.range(0.03, 0.1),
    };
    site.slab(facing, { span: bay.span, heights: [bay.base - 0.5, site.top] }, [0, finish.face]);
    site.slab(
        isBrick(facing) ? 'brickDark' : 'sandstone',
        { span: bay.span, heights: [bay.base - 0.5, bay.street + 0.25] },
        [0, finish.face + 0.03],
    );
    let firstUpper = bay.street + townStorey.ground;
    if (bay.passage) firstUpper = drawPassage(site, finish, bay, bay.passage);
    else if (bay.span[1] - bay.span[0] > 2.6 && random.chance(0.6)) {
        drawShopfront(site, finish, bay);
        if (random.chance(0.45)) drawAwning(site, finish, bay);
    } else drawFrontDoor(site, finish, bay);
    const face = drawTownUpper(site, finish, bay, firstUpper);
    if (random.chance(0.22)) drawIvy(site, bay, finish.face);
    drawRoofline(site, finish, bay, face);
    return face;
};

/** A bay window on brackets over the street, glazed on three sides, its roof leaded. */
const drawOriel = (site: FacadeSite, finish: Finish, bay: Bay, sill: number): boolean => {
    const { mesh, random } = site;
    const middle = (bay.span[0] + bay.span[1]) / 2;
    const half = Math.min(1, (bay.span[1] - bay.span[0]) / 2 - 0.5);
    const span: Vec2 = [middle - half, middle + half];
    const depth = random.range(0.5, 0.7);
    const height = 1.7;
    const patch = { span: [span[0] - 0.1, span[1] + 0.1] as Vec2, heights: [sill - 0.6, sill + height + 0.5] as Vec2 };
    if (!site.isClearOfOpening(patch) || !site.isFreeInFront(span, depth + 0.4) || !site.mount(patch)) return false;

    const frame = finish.paint === 'oakBeam' ? 'oakBeam' : 'fairCream';
    const front = finish.face + depth;
    mesh.box(finish.facing, [span[0], sill - 0.45, finish.face], [span[1], sill, front], ['top']);
    for (const x of [span[0] + 0.1, span[1] - 0.2])
        mesh.box(finish.trim, [x, sill - 0.75, finish.face], [x + 0.1, sill - 0.45, finish.face + depth * 0.7]);
    mesh.box('darkWindow', [span[0] + 0.02, sill, finish.face], [span[1] - 0.02, sill + height, front - 0.02]);
    for (const x of [span[0], span[1] - 0.06, middle - 0.03])
        mesh.box(frame, [x, sill, front - 0.06], [x + 0.06, sill + height, front]);
    for (const x of [span[0], span[1] - 0.06])
        mesh.box(frame, [x, sill, finish.face], [x + 0.06, sill + height, front]);
    mesh.box(frame, [span[0], sill + height * 0.62, front - 0.05], [span[1], sill + height * 0.62 + 0.05, front]);
    mesh.extrudeSide(
        'slate',
        [
            [finish.face, sill + height + 0.45],
            [finish.face, sill + height],
            [front + 0.12, sill + height],
            [front + 0.12, sill + height + 0.06],
        ],
        [span[0] - 0.1, span[1] + 0.1],
    );
    return true;
};

/** A chimney stack between two roofs, its pots on top, one of them gone. */
const drawChimney = (site: FacadeSite, x: number, face: number): void => {
    const { mesh, random } = site;
    const back = Math.max(-site.backRoom, -0.7);
    const top = site.top + random.range(0.9, 1.8);
    mesh.box(
        random.pick(['brickRed', 'brickDark'] as const),
        [x - 0.38, site.top - 0.6, back],
        [x + 0.38, top, face + 0.12],
        ['bottom'],
    );
    mesh.box('sandstone', [x - 0.44, top, back - 0.04], [x + 0.44, top + 0.1, face + 0.16]);
    mesh.box('sandstone', [x - 0.42, top - 0.1, back - 0.02], [x + 0.42, top, face + 0.14]);
    mesh.box('metalDark', [x - 0.4, site.top - 0.2, face + 0.12], [x + 0.4, site.top + 0.02, face + 0.135], ['n']);
    for (const side of [-1, 1])
        mesh.box(
            'metalDark',
            [x + side * 0.39 - 0.01, site.top, face + 0.12],
            [x + side * 0.39 + 0.01, site.top + 0.6, face + 0.135],
            ['n'],
        );
    const pots = random.integer(1, 3);
    for (let pot = 0; pot < pots; pot++) {
        const px = x + (pot - (pots - 1) / 2) * 0.24;
        if (random.chance(0.15)) continue;

        mesh.cylinder('terracotta', [px, (back + face + 0.12) / 2], 0.08, [top + 0.1, top + random.range(0.35, 0.55)], {
            segments: 6,
            topRadius: 0.07,
        });
    }
};

/** An iron bracket holding out a lantern, long dark. */
const drawWallLamp = (site: FacadeSite, x: number, y: number, face: number): void => {
    const { mesh, random } = site;
    if (!site.isClearOfOpening({ span: [x - 0.3, x + 0.3], heights: [y - 0.8, y + 0.3] })) return;
    if (!site.mount({ span: [x - 0.15, x + 0.15], heights: [y - 0.6, y + 0.2] })) return;

    mesh.tube('metalDark', [x, y, face], [x, y, face + 0.55], 0.02, 4);
    mesh.tube('metalDark', [x, y - 0.35, face], [x, y, face + 0.35], 0.015, 4);
    mesh.cylinder('metalDark', [x, face + 0.55], 0.14, [y - 0.08, y], { segments: 6, topRadius: 0.03 });
    mesh.box('metalDark', [x - 0.04, y - 0.4, face - 0.01], [x + 0.04, y + 0.06, face + 0.02], ['n']);
    mesh.cylinder('metalDark', [x, face + 0.55], 0.06, [y - 0.44, y - 0.38], { segments: 6, topRadius: 0.1 });
    mesh.cylinder(random.chance(0.1) ? 'bulbWarm' : 'deadBulb', [x, face + 0.55], 0.1, [y - 0.38, y - 0.08], {
        segments: 6,
        topRadius: 0.13,
    });
};

export const townFacade: FacadeBuilder = {
    bayWidths: [2.8, 5],
    drawBay: drawTownBay,
    drawJoint: (site, x, [left, right], face) => {
        const { random } = site;
        const street = Math.max(left.street, right.street);
        if (random.chance(0.55)) drainpipe(site, x, street, face);
        if (random.chance(0.4)) drawChimney(site, x, face);
        if (random.chance(0.25)) drawWallLamp(site, x + random.pick([-0.5, 0.5]), street + 3.5, face);
    },
};
