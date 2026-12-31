import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import { type Bay, drainpipe, type FacadeBuilder, type FacadePatch, type FacadeSite, glazingBars } from './facadeSite';

/**
 * The backs of the city's blocks, as an alley sees them: common brick and stained render, small irregular
 * windows barred, bricked up or frosted, concrete lintels, extract vents, cables slung across, rust
 * running down from every fixing, and a stepped parapet under the sky.
 */

const facings = {
    brickRed: 3,
    brickDark: 3,
    yellowBrick: 1.5,
    grimeConcrete: 1.5,
    concreteBlock: 1,
    streakedConcrete: 1,
} as const satisfies Partial<Record<MaterialKey, number>>;

const storey = { ground: 3.3, upper: 3 } as const;

/** Where the façade begins above the floor: the wall's own dado, and the doors and lamps the alley hung on it, stay below. */
const dado = 2.35;

const isBrick = (facing: MaterialKey) => facing === 'brickRed' || facing === 'brickDark' || facing === 'yellowBrick';

/** What a back is faced with, and how far it stands out of the wall. */
type Finish = { facing: MaterialKey; face: number };

/** A concrete lintel over `span`, resting on its head at `head`. */
const drawLintel = (site: FacadeSite, finish: Finish, [x0, x1]: Vec2, head: number): void => {
    site.mesh.box('concrete', [x0 - 0.12, head, 0], [x1 + 0.12, head + 0.16, finish.face + 0.05]);
};

/** A row of rust running down the wall from `y`, `length` long. */
const drawRustStreak = (site: FacadeSite, finish: Finish, x: number, y: number, length: number): void => {
    site.mesh.box('metalRust', [x - 0.04, y - length, finish.face], [x + 0.04, y, finish.face + 0.008]);
};

/** The bars over a window, upright rods through a rail or two. */
const drawBars = (site: FacadeSite, finish: Finish, [x0, x1]: Vec2, [sill, head]: Vec2): void => {
    const { mesh } = site;
    const bars = Math.max(3, Math.round((x1 - x0) / 0.14));
    for (let bar = 0; bar <= bars; bar++) {
        const x = x0 + 0.03 + ((x1 - x0 - 0.06) * bar) / bars;
        mesh.box('metalDark', [x - 0.012, sill, finish.face + 0.04], [x + 0.012, head, finish.face + 0.064]);
    }
    for (const y of [sill + 0.05, (sill + head) / 2, head - 0.05])
        mesh.box('metalDark', [x0, y - 0.015, finish.face + 0.04], [x1, y + 0.015, finish.face + 0.07]);
};

/** A window filled in with brick of the other colour, a pale scar down one side. */
const drawBrickedUpWindow = (site: FacadeSite, finish: Finish, span: Vec2, [sill, head]: Vec2): void => {
    const { mesh } = site;
    const { face } = finish;
    mesh.box(
        finish.facing === 'brickDark' ? 'brickRed' : 'brickDark',
        [span[0], sill, face],
        [span[1], head, face + 0.006],
    );
    mesh.box('concrete', [span[0] - 0.02, sill, face], [span[0] + 0.03, head, face + 0.012]);
};

/** Three planks nailed across a boarded window. */
const drawBoardsOverWindow = (site: FacadeSite, face: number, x: number, [sill, height]: Vec2, half: number): void => {
    const { mesh, random } = site;
    for (let board = 0; board < 3; board++)
        mesh.orientedBox(
            'plankOld',
            [x, sill + 0.2 + board * (height / 3), face + 0.06],
            [half * 2 + 0.2, 0.22, 0.03],
            [0, 0, random.range(-0.12, 0.12)],
        );
};

/**
 * One window: small, its place in the row a little off, as backs are. Dark, lit behind a blind, frosted
 * for a bathroom, barred, boarded or bricked up.
 */
const drawWindow = (site: FacadeSite, finish: Finish, x: number, floor: number): void => {
    const { mesh, random } = site;
    const { face } = finish;
    const kind = random.weighted({ plain: 4, barred: 1.4, bricked: 1.2, frosted: 1.1, lit: 0.9, boarded: 0.4 });
    const half = kind === 'frosted' ? 0.28 : random.range(0.35, 0.55);
    const height = kind === 'frosted' ? 0.65 : random.range(1.1, 1.6);
    const sill = floor + (kind === 'frosted' ? 1.5 : random.range(0.9, 1.25));
    const span: Vec2 = [x - half, x + half];
    const head = sill + height;
    if (!site.isClearOfOpening({ span: [span[0] - 0.3, span[1] + 0.3], heights: [sill - 0.3, head + 0.3] })) return;

    mesh.box('concrete', [span[0] - 0.06, sill - 0.07, 0], [span[1] + 0.06, sill, face + 0.1]);
    drawLintel(site, finish, span, head);
    if (kind === 'bricked') {
        drawBrickedUpWindow(site, finish, span, [sill, head]);
        return;
    }
    mesh.box(
        kind === 'lit' ? 'litWindow' : kind === 'frosted' ? 'frostedGlass' : 'darkWindow',
        [span[0], sill, face],
        [span[1], head, face + 0.012],
    );
    const frame: MaterialKey = random.pick(['plasticWhite', 'darkPaint', 'metalPaint', 'paintGreen']);
    for (const [a, b] of [
        [span[0], span[0] + 0.06],
        [span[1] - 0.06, span[1]],
    ] as Vec2[])
        mesh.box(frame, [a, sill, face], [b, head, face + 0.04]);
    for (const y of [sill, head - 0.06]) mesh.box(frame, [span[0], y, face], [span[1], y + 0.06, face + 0.04]);
    if (height > 1.25)
        mesh.box(frame, [span[0], sill + height * 0.6, face], [span[1], sill + height * 0.6 + 0.05, face + 0.035]);
    if (kind !== 'boarded') drawWindowFittings(site, face, frame, span, [sill, height], kind === 'frosted');
    if (kind === 'lit')
        mesh.box(
            random.pick(['linen', 'fabric', 'paintCream'] as const),
            [span[0] + 0.06, head - height * random.range(0.3, 0.9), face + 0.014],
            [span[1] - 0.06, head - 0.06, face + 0.02],
        );
    if (kind === 'barred') drawBars(site, finish, span, [sill, head]);
    if (kind === 'boarded') drawBoardsOverWindow(site, face, x, [sill, height], half);
    if (random.chance(0.35))
        drawRustStreak(site, finish, x + random.range(-half, half), sill - 0.07, random.range(0.5, 1.6));
};

/** What a back window carries: a glazing bar down its middle, a latch, drip lip and sill-end brackets. */
const drawWindowFittings = (
    site: FacadeSite,
    face: number,
    frame: MaterialKey,
    span: Vec2,
    [sill, height]: Vec2,
    frosted: boolean,
): void => {
    const { mesh } = site;
    const x = middleOfSpan(span);
    glazingBars(site, frame, span, [sill, height], face, [
        frosted ? 1 : 2,
        frosted ? 1 : Math.max(1, Math.round(height / 0.5)),
    ]);
    mesh.box(
        'metalDark',
        [x - 0.03, sill + height * 0.6 - 0.02, face + 0.04],
        [x + 0.03, sill + height * 0.6 + 0.07, face + 0.06],
        ['n'],
    );
    for (const edge of [span[0] - 0.06, span[1] + 0.03])
        mesh.box('concrete', [edge, sill - 0.2, 0], [edge + 0.03, sill - 0.07, face + 0.08], ['n']);
    mesh.box(
        'concrete',
        [span[0] - 0.08, sill - 0.09, face + 0.1],
        [span[1] + 0.08, sill - 0.07, face + 0.13],
        ['n', 'top'],
    );
};

/** A square extract grille on the wall at `x`, `y`, a duct running up from it. */
const drawVent = (site: FacadeSite, finish: Finish, x: number, y: number): void => {
    const { mesh, random } = site;
    const { face } = finish;
    const patch: FacadePatch = { span: [x - 0.3, x + 0.3], heights: [y - 0.3, y + 1.2] };
    if (!site.isClearOfOpening(patch) || !site.isFreeInFront(patch.span, 0.4) || !site.mount(patch)) return;

    mesh.box('metalPaint', [x - 0.25, y - 0.25, face], [x + 0.25, y + 0.25, face + 0.14]);
    for (let slat = 0; slat < 4; slat++)
        mesh.box(
            'metalDark',
            [x - 0.2, y - 0.18 + slat * 0.1, face + 0.14],
            [x + 0.2, y - 0.14 + slat * 0.1, face + 0.17],
        );
    if (random.chance(0.6)) {
        mesh.tube('metalPaint', [x, y + 0.25, face + 0.08], [x, y + random.range(0.8, 1.2), face + 0.08], 0.09, 8);
    }
    for (const [bx, by] of [
        [-0.22, -0.22],
        [0.22, -0.22],
        [-0.22, 0.22],
        [0.22, 0.22],
    ] as Vec2[])
        mesh.sphere('metalDark', [x + bx, y + by, face + 0.15], 0.013, 4);
    mesh.box('metalDark', [x - 0.27, y - 0.27, face + 0.12], [x + 0.27, y - 0.25, face + 0.16], ['n']);
    mesh.box('metalDark', [x - 0.27, y + 0.25, face + 0.12], [x + 0.27, y + 0.27, face + 0.16], ['n']);
    drawRustStreak(site, finish, x - 0.15, y - 0.25, random.range(0.4, 1.2));
};

/** A cable slung from one end of the house to the other, sagging between its clips. */
const drawCable = (site: FacadeSite, finish: Finish, bay: Bay, y: number): void => {
    const { mesh, random } = site;
    const [x0, x1] = bay.span;
    const depth = finish.face + 0.07;
    const sag = random.range(0.1, 0.35);
    const points: [number, number][] = [
        [x0 - 0.1, y],
        [(x0 * 2 + x1) / 3, y - sag * 0.8],
        [(x0 + x1 * 2) / 3, y - sag * 0.8],
        [x1 + 0.1, y + random.range(-0.15, 0.15)],
    ];
    for (let index = 0; index + 1 < points.length; index++)
        mesh.tube(
            'cable',
            [points[index][0], points[index][1], depth],
            [points[index + 1][0], points[index + 1][1], depth],
            0.014,
            4,
        );
    for (const [px, py] of points.slice(1, -1))
        mesh.box('metalDark', [px - 0.03, py - 0.03, finish.face], [px + 0.03, py + 0.03, depth]);
};

/** A stepped parapet over a concrete coping, or a flat one with a scupper draining it. */
const drawParapet = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { mesh, random } = site;
    const { top } = site;
    const [x0, x1] = bay.span;
    const middle = (x0 + x1) / 2;
    const { face } = finish;
    mesh.box('concrete', [x0, top - 0.3, 0], [x1, top - 0.18, face + 0.1]);
    mesh.box(finish.facing, [x0, top - 0.01, -0.12], [x1, top + 0.55, face], ['bottom']);
    mesh.box('concrete', [x0 - 0.04, top + 0.55, -0.12], [x1 + 0.04, top + 0.65, face + 0.08]);
    mesh.box('concrete', [x0 - 0.02, top + 0.5, face], [x1 + 0.02, top + 0.55, face + 0.06], ['n']);
    mesh.box('concrete', [x0, top - 0.18, 0], [x1, top - 0.14, face + 0.05], ['n']);
    for (let x = x0 + 0.6; x < x1 - 0.2; x += 1.2)
        mesh.box('concrete', [x, top + 0.2, face], [x + 0.9, top + 0.22, face + 0.012], ['n']);
    if (random.chance(0.6)) {
        for (let step = 1; step <= 2; step++) {
            const half = ((x1 - x0) / 2) * (1 - step * 0.28);
            const bottom = top + 0.65 + (step - 1) * 0.4;
            mesh.box(finish.facing, [middle - half, bottom, -0.12], [middle + half, bottom + 0.4, face], ['bottom']);
            mesh.box(
                'concrete',
                [middle - half - 0.04, bottom + 0.4, -0.12],
                [middle + half + 0.04, bottom + 0.48, face + 0.08],
            );
        }
        return;
    }
    const scupper = random.range(x0 + 0.5, x1 - 0.5);
    mesh.box('metalRust', [scupper - 0.12, top + 0.15, face], [scupper + 0.12, top + 0.4, face + 0.25]);
    drawRustStreak(site, finish, scupper, top + 0.15, random.range(1.5, 4));
};

/** The dado: a course of concrete capping the wall's own foot, where the façade begins. */
const drawDado = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    site.slab('concrete', { span: bay.span, heights: [bay.street + dado - 0.14, bay.street + dado] }, [
        0,
        finish.face + 0.04,
    ]);
};

/** A way under the block: a concrete lintel on piers. Returns where the upper storeys start. */
const drawPassage = (site: FacadeSite, finish: Finish, bay: Bay, { span, heights }: FacadePatch): number => {
    const { mesh } = site;
    mesh.box('concrete', [span[0] - 0.4, heights[1] + 0.05, 0], [span[1] + 0.4, heights[1] + 0.5, finish.face + 0.1]);
    for (const [a, b] of [
        [span[0] - 0.36, span[0] - 0.02],
        [span[1] + 0.02, span[1] + 0.36],
    ] as Vec2[])
        mesh.box('concrete', [a, bay.base - 0.5, 0], [b, heights[1] + 0.05, finish.face + 0.06]);
    return Math.max(bay.street + storey.ground, heights[1] + 0.8);
};

const drawBacksBay = (site: FacadeSite, bay: Bay): number => {
    const { random } = site;
    const facing = random.weighted(facings);
    const finish: Finish = { facing, face: random.range(0.03, 0.09) };
    const [x0, x1] = bay.span;
    const width = x1 - x0;
    site.slab(facing, { span: bay.span, heights: [bay.street + dado, site.top] }, [0, finish.face]);
    drawDado(site, finish, bay);
    const firstUpper = bay.passage ? drawPassage(site, finish, bay, bay.passage) : bay.street + storey.ground;
    // A band of brick or a string of concrete at each floor, and the windows between.
    for (let floor = firstUpper; floor + 2.2 < site.top - 0.5; floor += storey.upper) {
        if (isBrick(facing) && random.chance(0.5))
            site.slab('concrete', { span: bay.span, heights: [floor - 0.1, floor + 0.02] }, [0, finish.face + 0.03]);
        const windows = Math.max(1, Math.round(width / 2.1));
        for (let index = 0; index < windows; index++) {
            if (random.chance(0.15)) continue;

            const x = x0 + ((index + 0.5) * width) / windows + random.range(-0.3, 0.3);
            if (x - 0.7 < x0 || x + 0.7 > x1) continue;

            drawWindow(site, finish, x, floor);
        }
        if (random.chance(0.35) && width > 3.5)
            drawVent(site, finish, random.range(x0 + 0.8, x1 - 0.8), floor + random.range(1.2, 2));
    }
    if (random.chance(0.5)) drawCable(site, finish, bay, firstUpper + random.range(0.4, storey.upper * 2.5));
    drawParapet(site, finish, bay);
    return finish.face + 0.1;
};

export const backsFacade: FacadeBuilder = {
    bayWidths: [4, 7],
    drawBay: drawBacksBay,
    drawJoint: (site, x, [left, right], face) => {
        if (site.random.chance(0.45)) drainpipe(site, x, Math.max(left.street, right.street), face);
    },
};
