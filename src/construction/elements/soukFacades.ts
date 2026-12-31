import type { MaterialKey } from '../../materials/materialCatalog';
import { polarOffset } from '../../shared/geometry';
import { lerp, middleOfSpan, sagAt } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import { slung } from './cables';
import {
    type ArchKind,
    archHead,
    archOpening,
    type Bay,
    type FacadeBuilder,
    type FacadeSite,
    shutters,
    voussoirs,
} from './facadeSite';
import { addPaintedDoor, doorwayOnFace } from './paintedDoors';

/**
 * The houses of an old desert quarter, long empty: whitewashed or mud-rendered fronts flaking off, arched
 * doors in their surrounds of alternating stone, shuttered and latticed windows, crenellated parapets or
 * rows of beam ends, a dome or a tower rising behind, and the sand banked up against them all.
 */

const renders = ['adobeWhite', 'adobeWhite', 'sandstone', 'adobe'] as const satisfies readonly MaterialKey[];
const paints = ['doorBlue', 'doorBlue', 'doorGreen', 'plankOld', 'teak'] as const satisfies readonly MaterialKey[];
/** What shows where a render has flaked away. */
const beneath: Record<(typeof renders)[number], MaterialKey> = {
    adobeWhite: 'adobe',
    sandstone: 'adobe',
    adobe: 'sandstone',
};

const soukStorey = { ground: 3, upper: 2.9 } as const;

/** One house front's finish: its render, the stone of its trims, its paint, and how far it stands out. */
type Finish = { render: (typeof renders)[number]; trim: MaterialKey; paint: MaterialKey; face: number };

/** A door under an arch at `x`, its sill at the ground there, its leaf painted, gone, or boarded over. */
const drawDoor = (site: FacadeSite, finish: Finish, x: number, kind: ArchKind): void => {
    const { mesh, random, context } = site;
    const width = random.range(1.05, 1.35);
    const span: Vec2 = [x - width / 2, x + width / 2];
    const [low, high] = site.groundRange(span);
    const springing = high + random.range(1.9, 2.2);
    const segments = mesh.segments(10, 5);
    const front = finish.face + 0.13;
    // The jambs and the ring of voussoirs, alternating light and dark stone.
    for (const [a, b] of [
        [span[0] - 0.22, span[0]],
        [span[1], span[1] + 0.22],
    ] as Vec2[])
        mesh.box(finish.trim, [a, low - 0.3, 0], [b, springing, front]);
    const stones: MaterialKey[] = random.chance(0.5) ? [finish.trim, 'adobe'] : [finish.trim];
    voussoirs(site, archHead(kind, span, springing, segments), 0.24, [0, front], stones);
    const leaf = random.weighted({ painted: 6, gone: 1.4, boarded: 1.2 });
    const opening = archOpening(kind, span, [low - 0.3, springing], segments);
    if (leaf !== 'painted') site.shape('darkWindow', opening, [0, finish.face + 0.04]);
    if (leaf === 'painted') {
        const ring: Vec3 = [x + width * 0.25, high + 1.15, finish.face + 0.06];
        const handle = {
            at: [ring[0], ring[1] + 0.07, ring[2]] as Vec3,
            turn: 0.5,
            draw: () => mesh.torus('brass', ring, 0.07, 0.012, { axis: 'z' }),
        };
        addPaintedDoor(context, doorwayOnFace(span, [high, springing], finish.face), { style: 'plank', handle }, () => {
            site.shape(finish.paint, opening, [0, finish.face + 0.04]);
            // Iron studs in rows, and a ring to knock with.
            for (let row = 0; row < 3; row++)
                for (const offset of [-0.3, 0, 0.3]) {
                    const y = high + 0.5 + row * 0.55;
                    mesh.box(
                        'metalDark',
                        [x + offset - 0.025, y, finish.face + 0.04],
                        [x + offset + 0.025, y + 0.05, finish.face + 0.065],
                    );
                }
            drawDoorIronwork(site, finish, span, high, springing);
        });
        mesh.box(finish.trim, [span[0] - 0.12, high - 0.08, 0], [span[1] + 0.12, high, finish.face + 0.3], ['n']);
    } else if (leaf === 'boarded') {
        for (let board = 0; board < 3; board++) {
            const y = high + 0.5 + board * 0.6 + random.range(-0.1, 0.1);
            mesh.orientedBox(
                'plankOld',
                [x, y, finish.face + 0.07],
                [width + 0.3, 0.18, 0.03],
                [0, 0, random.range(-0.25, 0.25)],
            );
        }
    }
};

/** The plank seams of a painted door and its strap hinges. */
const drawDoorIronwork = (site: FacadeSite, finish: Finish, span: Vec2, high: number, springing: number): void => {
    const { mesh } = site;
    const face = finish.face;
    const planks = Math.max(3, Math.round((span[1] - span[0]) / 0.2));
    for (let plank = 1; plank < planks; plank++) {
        const x = span[0] + ((span[1] - span[0]) * plank) / planks;
        mesh.box(
            'darkPaint',
            [x - 0.006, high, face + 0.04],
            [x + 0.006, Math.min(springing - 0.2, high + 1.9), face + 0.048],
            ['n'],
        );
    }
    for (const y of [high + 0.3, high + 1.45])
        for (const hinged of [span[0], span[1] - 0.6]) {
            mesh.box('metalDark', [hinged, y, face + 0.04], [hinged + 0.6, y + 0.07, face + 0.05], ['n']);
            mesh.box(
                'metalDark',
                [hinged + 0.52, y - 0.015, face + 0.05],
                [hinged + 0.6, y + 0.085, face + 0.056],
                ['n'],
            );
        }
};

/** How a window is closed: shuttered, barred, a pair of arched lights round a little column, or not at all. */
type WindowKind = 'shutters' | 'grille' | 'twin' | 'hole';

/** Rusted iron bars across a window, their ends riveted into a frame. */
const drawGrille = (site: FacadeSite, span: Vec2, [sill, height]: Vec2, face: number): void => {
    const { mesh } = site;
    const width = span[1] - span[0];
    for (let bar = 1; bar < 4; bar++) {
        const bx = span[0] + (width * bar) / 4;
        mesh.tube('metalRust', [bx, sill, face + 0.05], [bx, sill + height + width / 2 - 0.05, face + 0.05], 0.012, 4);
    }
    for (const y of [sill + height * 0.35, sill + height * 0.75])
        mesh.tube('metalRust', [span[0], y, face + 0.05], [span[1], y, face + 0.05], 0.012, 4);
    for (const edge of [span[0], span[1]])
        mesh.box('metalRust', [edge - 0.015, sill, face + 0.03], [edge + 0.015, sill + height, face + 0.06], ['n']);
    for (let bar = 1; bar < 4; bar++)
        for (const y of [sill + height * 0.35, sill + height * 0.75])
            mesh.sphere('metalRust', [span[0] + (width * bar) / 4, y, face + 0.06], 0.018, 4);
};

/** A window `width` across at `x`, its sill at `sill`. */
const drawWindow = (
    site: FacadeSite,
    finish: Finish,
    x: number,
    sill: number,
    width: number,
    kind: WindowKind,
): void => {
    const { mesh, random } = site;
    const height = width * random.range(1.25, 1.5);
    const span: Vec2 = [x - width / 2, x + width / 2];
    const face = finish.face;
    if (!site.isClearOfOpening({ span: [span[0] - 0.35, span[1] + 0.35], heights: [sill - 0.1, sill + height + 0.4] }))
        return;

    if (kind === 'twin') {
        const segments = mesh.segments(8, 4);
        const half = width / 2;
        for (const left of [span[0], span[0] + half + 0.04]) {
            const light: Vec2 = [left, left + half - 0.04];
            site.shape('darkWindow', archOpening('horseshoe', light, [sill, sill + height - half / 2], segments), [
                0,
                face + 0.01,
            ]);
        }
        mesh.cylinder(finish.trim, [x, face + 0.05], 0.045, [sill, sill + height - half / 2], { segments: 6 });
        mesh.cylinder(finish.trim, [x, face + 0.05], 0.075, [sill, sill + 0.06], { segments: 6 });
        mesh.cylinder(
            finish.trim,
            [x, face + 0.05],
            0.09,
            [sill + height - half / 2 - 0.06, sill + height - half / 2],
            {
                segments: 6,
            },
        );
        mesh.box(finish.trim, [span[0] - 0.12, sill - 0.08, 0], [span[1] + 0.12, sill, face + 0.12]);
        voussoirs(
            site,
            archHead('round', [span[0] - 0.08, span[1] + 0.08], sill + height - half / 2 - 0.02, segments),
            0.14,
            [0, face + 0.05],
            [finish.trim],
        );
        return;
    }
    site.shape(
        'darkWindow',
        archOpening(kind === 'grille' ? 'round' : 'flat', span, [sill, sill + height], mesh.segments(8, 4)),
        [0, face + 0.01],
    );
    mesh.box(finish.trim, [span[0] - 0.1, sill - 0.08, 0], [span[1] + 0.1, sill, face + 0.1]);
    if (kind !== 'grille')
        mesh.box(finish.trim, [span[0] - 0.1, sill + height, 0], [span[1] + 0.1, sill + height + 0.14, face + 0.08]);
    if (kind === 'grille') {
        drawGrille(site, span, [sill, height], face);
    } else if (kind === 'shutters') {
        shutters(site, finish.paint, span, [sill, sill + height], finish.face);
    }
};

/**
 * A mashrabiya: a closed wooden balcony on corbels, latticed so whoever sat behind it saw out unseen. Some
 * of its bars have fallen out.
 */
const drawMashrabiya = (site: FacadeSite, finish: Finish, x: number, sill: number, width: number): boolean => {
    const { mesh, random } = site;
    const depth = random.range(0.45, 0.65);
    const height = random.range(1.5, 1.9);
    const span: Vec2 = [x - width / 2, x + width / 2];
    const face = finish.face;
    const patch = { span: [span[0] - 0.1, span[1] + 0.1] as Vec2, heights: [sill - 0.6, sill + height + 0.4] as Vec2 };
    if (!site.isClearOfOpening(patch) || !site.isFreeInFront(span, depth + 0.4) || !site.mount(patch)) return false;

    const wood: MaterialKey = random.pick(['teak', 'plankOld', 'teak'] as const);
    const front = face + depth;
    // Corbels stepping out under it, the floor, the solid sides and the hood.
    for (const [index, reach] of [0.35, 0.65, 1].entries())
        mesh.box(
            wood,
            [span[0] + 0.05 * index, sill - 0.45 + index * 0.13, face],
            [span[1] - 0.05 * index, sill - 0.32 + index * 0.13, face + depth * reach],
        );
    mesh.box(wood, [span[0], sill, face], [span[1], sill + 0.08, front]);
    for (const side of [span[0], span[1] - 0.05])
        mesh.box(wood, [side, sill, face], [side + 0.05, sill + height, front]);
    mesh.orientedBox(
        wood,
        [x, sill + height + 0.08, face + depth / 2 + 0.05],
        [width + 0.16, 0.06, depth + 0.2],
        [-0.25, 0, 0],
    );
    mesh.box('darkWindow', [span[0] + 0.05, sill + 0.08, front - 0.12], [span[1] - 0.05, sill + height, front - 0.11]);
    // The lattice across its front, a solid panel below it.
    mesh.box(wood, [span[0], sill + 0.08, front - 0.06], [span[1], sill + 0.5, front]);
    const bars = Math.max(3, Math.round(width / 0.13));
    for (let bar = 1; bar < bars; bar++) {
        if (random.chance(0.07)) continue;

        const bx = span[0] + (width * bar) / bars;
        mesh.box(wood, [bx - 0.012, sill + 0.5, front - 0.05], [bx + 0.012, sill + height, front - 0.02]);
    }
    for (let y = sill + 0.62; y < sill + height - 0.05; y += 0.13) {
        if (random.chance(0.07)) continue;

        mesh.box(wood, [span[0], y - 0.012, front - 0.06], [span[1], y + 0.012, front - 0.03]);
    }
    drawMashrabiyaFrame(site, wood, span, [sill, height], [face, front]);
    return true;
};

/** The mouldings round a mashrabiya's lattice, the panel inset in its apron and the finials of its hood. */
const drawMashrabiyaFrame = (
    site: FacadeSite,
    wood: MaterialKey,
    span: Vec2,
    [sill, height]: Vec2,
    [face, front]: Vec2,
): void => {
    const { mesh } = site;
    mesh.box(wood, [span[0] - 0.02, sill + 0.5, front - 0.07], [span[1] + 0.02, sill + 0.56, front + 0.01]);
    mesh.box(wood, [span[0] - 0.02, sill + height - 0.06, front - 0.07], [span[1] + 0.02, sill + height, front + 0.01]);
    for (const x of [span[0], span[1] - 0.06])
        mesh.box(wood, [x - 0.01, sill + 0.5, front - 0.07], [x + 0.07, sill + height, front + 0.01]);
    mesh.box('darkPaint', [span[0] + 0.1, sill + 0.14, front], [span[1] - 0.1, sill + 0.16, front + 0.012], ['n']);
    mesh.box('darkPaint', [span[0] + 0.1, sill + 0.42, front], [span[1] - 0.1, sill + 0.44, front + 0.012], ['n']);
    for (const x of [span[0] + 0.02, span[1] - 0.02]) {
        mesh.sphere(wood, [x, sill + height + 0.2, front - 0.1], 0.035, 5);
        mesh.tube(wood, [x, sill + height, front - 0.1], [x, sill + height + 0.18, front - 0.1], 0.015, 4);
    }
    for (let x = span[0] + 0.15; x < span[1] - 0.1; x += 0.2)
        mesh.box(wood, [x, sill - 0.12, face + 0.05], [x + 0.07, sill, front - 0.05], ['n', 'top']);
};

/** The joints between a shop's folding boards, and the iron bars across them. */
const drawFoldingBoards = ({ mesh }: FacadeSite, face: number, span: Vec2, [low, head]: Vec2): void => {
    const leaves = Math.max(2, Math.round((span[1] - span[0]) / 0.55));
    for (let leaf = 1; leaf < leaves; leaf++) {
        const x = span[0] + ((span[1] - span[0]) * leaf) / leaves;
        mesh.box('darkPaint', [x - 0.015, low, face + 0.015], [x + 0.015, head - 0.05, face + 0.03]);
    }
    for (const y of [low + 0.35, head - 0.35])
        mesh.box('metalDark', [span[0] + 0.02, y, face + 0.03], [span[1] - 0.02, y + 0.05, face + 0.04], ['n']);
};

/** Ribs across a rolled-down steel shutter, its pull and its padlock's ring, and rust where the paint went. */
const drawShutterRibs = (site: FacadeSite, face: number, span: Vec2, [low, head]: Vec2): void => {
    const { mesh, random } = site;
    const middle = middleOfSpan(span);
    for (let y = low + 0.2; y < head - 0.1; y += 0.16)
        mesh.box('metalDark', [span[0] + 0.02, y, face + 0.015], [span[1] - 0.02, y + 0.02, face + 0.03]);
    mesh.box('metalDark', [middle - 0.15, low + 0.1, face + 0.03], [middle + 0.15, low + 0.14, face + 0.06], ['n']);
    mesh.torus('metalDark', [middle, low + 0.3, face + 0.04], 0.04, 0.008, { axis: 'z' });
    if (!random.chance(0.6)) return;

    const rust = random.range(span[0], span[1] - 0.6);
    mesh.box(
        'metalRust',
        [rust, low, face + 0.016],
        [rust + random.range(0.3, 0.6), low + random.range(0.4, 1.3), face + 0.02],
    );
};

/** A shop's front: its opening under a flat or round head, closed with a rolled-down shutter, folding boards, or nothing. */
const drawShopfront = (site: FacadeSite, finish: Finish, span: Vec2, street: number): void => {
    const { mesh, random, context } = site;
    const [low] = site.groundRange(span);
    const head = street + random.range(2.4, 2.8);
    const kind: ArchKind = random.chance(0.4) ? 'round' : 'flat';
    const springing = kind === 'round' ? head - (span[1] - span[0]) / 2 : head;
    const outline = archOpening(kind, span, [low - 0.3, springing], mesh.segments(10, 5));
    const closing = random.weighted({ shutter: 3, boards: 2, gaping: 1.5 });
    const face = finish.face;
    const front = closing === 'gaping' ? 'darkWindow' : closing === 'shutter' ? 'metalPaint' : 'plankOld';
    const drawFront = () => site.shape(front, outline, [0, face + 0.015]);
    const shutter = closing === 'shutter';
    const doorway = doorwayOnFace(span, [low, springing], face);
    if (closing === 'gaping') drawFront();
    else
        addPaintedDoor(
            context,
            doorway,
            shutter ? { style: 'metal', manner: 'shutter', motion: 'sink' } : { style: 'plank', motion: 'slide' },
            () => {
                drawFront();
                if (shutter && kind === 'flat') drawShutterRibs(site, face, span, [low, head]);
                else if (!shutter) drawFoldingBoards(site, face, span, [low, head]);
            },
        );
    if (shutter && kind === 'flat') {
        // The box the shutter rolls into, and the tracks it runs in.
        mesh.box('metalPaint', [span[0] - 0.05, head, face], [span[1] + 0.05, head + 0.32, face + 0.28]);
        for (const x of [span[0] - 0.06, span[1] + 0.02])
            mesh.box('metalDark', [x, low - 0.3, face], [x + 0.04, head, face + 0.05], ['n']);
    }
    voussoirs(
        site,
        archHead(kind, [span[0] - 0.06, span[1] + 0.06], springing, mesh.segments(10, 5)),
        0.2,
        [0, face + 0.08],
        [finish.trim],
    );
    for (const [a, b] of [
        [span[0] - 0.2, span[0]],
        [span[1], span[1] + 0.2],
    ] as Vec2[])
        mesh.box(finish.trim, [a, low - 0.3, 0], [b, springing, face + 0.08]);
};

/**
 * A cloth awning over a shop, stretched on poles from the wall: faded, and torn into strips that hang
 * down and stir in the wind.
 */
const drawAwning = (site: FacadeSite, finish: Finish, span: Vec2, street: number): void => {
    const { mesh, random } = site;
    const reach = random.range(1, 1.4);
    if (!site.isFreeInFront(span, reach + 0.3) || !site.mount({ span, heights: [street + 2.6, street + 3.2] })) return;

    const cloth: MaterialKey = random.pick(['linen', 'fabric', 'velvet', 'fabricDark', 'linen'] as const);
    const [high, low] = [street + 3.15, street + random.range(2.55, 2.75)];
    const angle = Math.atan2(high - low, reach);
    const strips = Math.max(3, Math.round((span[1] - span[0]) / 0.5));
    const stripWidth = (span[1] - span[0]) / strips;
    for (let strip = 0; strip < strips; strip++) {
        const x = span[0] + (strip + 0.5) * stripWidth;
        if (random.chance(0.12)) continue;

        const torn = random.chance(0.18);
        const length = Math.hypot(reach, high - low) * (torn ? random.range(0.4, 0.7) : 1);
        mesh.orientedBox(
            cloth,
            [
                x,
                high - Math.sin(angle) * (length / 2) - (torn ? 0.15 : 0),
                finish.face + Math.cos(angle) * (length / 2),
            ],
            [stripWidth + 0.003, 0.015, length],
            [angle + (torn ? random.range(0.4, 0.9) : 0), 0, 0],
        );
    }
    mesh.tube('plankOld', [span[0], high, finish.face + 0.03], [span[1], high, finish.face + 0.03], 0.03, 5);
    mesh.tube('plankOld', [span[0], low, finish.face + reach], [span[1], low, finish.face + reach], 0.022, 5);
    for (const x of [span[0] + 0.05, span[1] - 0.05]) {
        mesh.tube('plankOld', [x, high, finish.face], [x, low, finish.face + reach], 0.025, 4);
        mesh.tube('plankOld', [x, high - 0.7, finish.face], [x, low, finish.face + reach], 0.02, 4);
    }
};

/** Patches where the render has fallen off, showing what it was laid over. */
const flaking = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { random } = site;
    const height = site.top - bay.street;
    for (let patch = random.integer(0, 3); patch > 0; patch--) {
        const [w, h] = [random.range(0.25, 0.9), random.range(0.15, 0.6)];
        const x = random.range(bay.span[0] + 0.1, bay.span[1] - 0.1 - w);
        const y = bay.street + random.range(0.2, height - 0.5);
        site.slab(beneath[finish.render], { span: [x, x + w], heights: [y, y + h] }, [
            finish.face,
            finish.face + 0.004,
        ]);
    }
};

/** Sand blown up against the foot of the house, where nothing stands in front of it. */
const sandDrift = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { random } = site;
    const reach = random.range(0.3, 0.45);
    const length = (bay.span[1] - bay.span[0]) * random.range(0.4, 1);
    const start = random.range(bay.span[0], bay.span[1] - length);
    const span: Vec2 = [start, start + length];
    if (
        !site.isClearOfOpening({ span, heights: [bay.base - 1, bay.street + 1] }) ||
        !site.isFreeInFront(span, reach + 0.1)
    )
        return;

    const [low, high] = site.groundRange(span);
    const top = high + random.range(0.15, 0.4);
    site.mesh.extrudeSide(
        'sand',
        [
            [finish.face, low - 0.1],
            [finish.face + reach, low - 0.1],
            [finish.face + reach * 0.55, (low + top) / 2],
            [finish.face + 0.02, top],
        ],
        span,
    );
};

/** A row of dentils under a cornice, and the coping that caps the parapet over it. */
const drawCorniceDentils = (site: FacadeSite, finish: Finish, span: Vec2, top: number): void => {
    const { mesh } = site;
    for (let x = span[0] + 0.1; x < span[1] - 0.1; x += 0.16)
        mesh.box(
            finish.trim,
            [x, top - 0.5, finish.face + 0.1],
            [x + 0.08, top - 0.42, finish.face + 0.14],
            ['n', 'top'],
        );
    mesh.box(finish.trim, [span[0] - 0.02, top + 0.45, -0.12], [span[1] + 0.02, top + 0.5, finish.face + 0.04]);
};

/** Stepped merlons along a roof, some knocked out, over a trimmed course. */
const drawCrenelledParapet = (site: FacadeSite, finish: Finish, span: Vec2, top: number): void => {
    const { mesh, random } = site;
    const back = -site.backRoom;
    mesh.box(
        finish.render,
        [span[0], top - 0.01, Math.max(back, -0.12)],
        [span[1], top + 0.3, finish.face],
        ['bottom'],
    );
    const count = Math.max(2, Math.round((span[1] - span[0]) / 0.62));
    const step = (span[1] - span[0]) / count;
    for (let merlon = 0; merlon < count; merlon++) {
        if (random.chance(0.1)) continue;

        const x = span[0] + (merlon + 0.5) * step;
        mesh.box(
            finish.render,
            [x - step * 0.3, top + 0.3, -0.12],
            [x + step * 0.3, top + 0.62, finish.face],
            ['bottom'],
        );
        mesh.box(
            finish.render,
            [x - step * 0.16, top + 0.62, -0.12],
            [x + step * 0.16, top + 0.85, finish.face],
            ['bottom'],
        );
    }
    mesh.box(
        finish.trim,
        [span[0], top + 0.3, Math.max(back, -0.12)],
        [span[1], top + 0.33, finish.face + 0.03],
        ['bottom'],
    );
};

/** The parapet along the roof: stepped merlons, a row of beam ends under a rounded coping, or a plain cornice. */
const drawParapet = (site: FacadeSite, finish: Finish, bay: Bay): number => {
    const { mesh, random } = site;
    const { top } = site;
    const span = bay.span;
    const kind = random.weighted({ crenels: 3, beams: 2.5, cornice: 2.5 });
    if (kind === 'crenels') {
        drawCrenelledParapet(site, finish, span, top);
        return top + 0.3;
    }
    if (kind === 'beams') {
        const parapet = random.range(0.35, 0.6);
        mesh.roundedBox(finish.render, [span[0], top - 0.05, -0.12], [span[1], top + parapet, finish.face], 0.08, 2);
        const wood: MaterialKey = random.pick(['bleachedWood', 'plankOld'] as const);
        for (let x = span[0] + 0.3; x < span[1] - 0.2; x += random.range(0.45, 0.65)) {
            if (random.chance(0.12)) continue;

            const y = top - 0.55 + random.range(-0.03, 0.03);
            mesh.tube(
                wood,
                [x, y, 0],
                [x + random.range(-0.03, 0.03), y, finish.face + random.range(0.25, 0.45)],
                0.055,
                5,
                true,
            );
        }
        return top + parapet;
    }
    mesh.box(finish.trim, [span[0], top - 0.42, 0], [span[1], top - 0.3, finish.face + 0.12]);
    mesh.box(finish.trim, [span[0], top - 0.3, 0], [span[1], top - 0.18, finish.face + 0.2]);
    mesh.box(finish.render, [span[0], top - 0.01, -0.12], [span[1], top + 0.45, finish.face], ['bottom']);
    drawCorniceDentils(site, finish, span, top);
    return top + 0.45;
};

/** Clay spouts carrying rain off the flat roof, each with a stain run down the wall beneath. */
const spouts = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { mesh, random } = site;
    for (let spout = random.integer(0, 2); spout > 0; spout--) {
        const x = random.range(bay.span[0] + 0.4, bay.span[1] - 0.4);
        const y = site.top - 0.25;
        if (!site.isClearOfOpening({ span: [x - 0.2, x + 0.2], heights: [y - 2.4, y] })) continue;

        mesh.tube('terracotta', [x, y, 0], [x, y - 0.08, finish.face + random.range(0.45, 0.7)], 0.065, 6, true);
        mesh.box(
            'adobe',
            [x - random.range(0.04, 0.1), y - random.range(1.2, 2.6), finish.face],
            [x + random.range(0.04, 0.1), y - 0.1, finish.face + 0.004],
        );
    }
};

/** A dome on a low drum behind the parapet, whitewashed or tiled, with a finial at its crown. */
const drawDome = (site: FacadeSite, bay: Bay, from: number): void => {
    const { mesh, random } = site;
    const radius = Math.min((site.backRoom - 0.1) / 2, (bay.span[1] - bay.span[0]) * 0.4, random.range(1.1, 1.6));
    const [x, z] = [middleOfSpan(bay.span), -radius - 0.05];
    const material: MaterialKey = random.pick(['adobeWhite', 'adobeWhite', 'zellige', 'adobe'] as const);
    const drum = random.range(0.4, 0.8);
    mesh.cylinder(random.pick(renders), [x, z], radius, [from - 0.3, from + drum], { segments: 16 });
    const onion = random.chance(0.35);
    const steps = 8;
    const profile = Array.from({ length: steps + 1 }, (_, index): Vec2 => {
        const t = index / steps;
        if (!onion) return polarOffset((t * Math.PI) / 2, radius);
        const swell = Math.sin(Math.PI * Math.min(1, t * 1.25)) * 0.12;
        return [radius * ((1 - t) ** 0.8 + swell), radius * 1.45 * t];
    });
    mesh.lathe(material, [x, from + drum, z], profile, 16);
    const crown = from + drum + (onion ? radius * 1.45 : radius);
    mesh.tube('brass', [x, crown - 0.05, z], [x, crown + 0.55, z], 0.02, 5);
    for (const [y, r] of [
        [crown + 0.15, 0.07],
        [crown + 0.32, 0.055],
    ] as Vec2[])
        mesh.sphere('brass', [x, y, z], r, 6);
};

/** Where a tower's shaft stands: `span` along the façade, `depth` from its back to its front, and its `top`. */
type Shaft = { span: Vec2; depth: Vec2; top: number };

/** A tower's crown: a balcony on corbels with its low wall, and an arcaded lantern under a little dome. */
const drawTowerCrown = (site: FacadeSite, finish: Finish, { span, depth, top: shaftTop }: Shaft): void => {
    const { mesh, random } = site;
    const [x0, x1] = span;
    const [back, front] = depth;
    const middle = (x0 + x1) / 2;
    const half = (x1 - x0) / 2;
    mesh.box(finish.trim, [x0 - 0.12, shaftTop - 0.2, back - 0.12], [x1 + 0.12, shaftTop, front + 0.12]);
    mesh.box(finish.trim, [x0 - 0.22, shaftTop, back - 0.22], [x1 + 0.22, shaftTop + 0.12, front + 0.22]);
    for (const [a, b] of [
        [x0 - 0.22, x0 - 0.12],
        [x1 + 0.12, x1 + 0.22],
    ] as Vec2[])
        mesh.box(finish.render, [a, shaftTop + 0.12, back - 0.22], [b, shaftTop + 0.6, front + 0.22]);
    mesh.box(finish.render, [x0 - 0.12, shaftTop + 0.12, front + 0.12], [x1 + 0.12, shaftTop + 0.6, front + 0.22]);
    const inset = half * 0.3;
    const lantern = shaftTop + 0.12 + random.range(1.4, 1.9);
    mesh.box(
        finish.render,
        [x0 + inset, shaftTop + 0.12, back + inset],
        [x1 - inset, lantern, front - inset],
        ['bottom'],
    );
    site.shape(
        'darkWindow',
        archOpening('pointed', [middle - half * 0.35, middle + half * 0.35], [shaftTop + 0.3, lantern - 0.5], 6),
        [front - inset - 0.02, front - inset + 0.005],
    );
    mesh.box(
        finish.trim,
        [x0 + inset - 0.08, lantern, back + inset - 0.08],
        [x1 - inset + 0.08, lantern + 0.12, front - inset + 0.08],
    );
    const radius = half - inset;
    const steps = 6;
    mesh.lathe(
        random.pick(['zellige', 'adobeWhite'] as const),
        [middle, lantern + 0.12, (front + back) / 2],
        Array.from({ length: steps + 1 }, (_, index): Vec2 => {
            const angle = (index / steps) * (Math.PI / 2);
            return [radius * Math.cos(angle), radius * 1.2 * Math.sin(angle)];
        }),
        12,
    );
    mesh.tube(
        'brass',
        [middle, lantern + 0.1 + radius * 1.2, (front + back) / 2],
        [middle, lantern + 0.6 + radius * 1.2, (front + back) / 2],
        0.02,
        5,
    );
};

/**
 * A minaret-like tower rising over the roofs from the front of the house: a square shaft with slit windows,
 * a corbelled balcony, an arcaded lantern and a little dome.
 */
const drawTower = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { mesh, random } = site;
    const middle = middleOfSpan(bay.span);
    const half = Math.min((bay.span[1] - bay.span[0]) / 2 - 0.2, 1.1, (site.backRoom - 0.2) / 2);
    const [x0, x1] = [middle - half, middle + half];
    const front = finish.face + 0.18;
    const back = front - half * 2;
    const rise = random.range(3, 6);
    const shaftTop = site.top + rise;
    site.slab(finish.render, { span: [x0, x1], heights: [bay.base - 0.5, site.top] }, [0, front]);
    mesh.box(finish.render, [x0, site.top - 0.01, back], [x1, shaftTop, front], ['bottom']);
    for (let slit = site.top + 0.8; slit < shaftTop - 1.2; slit += 1.6)
        site.shape('darkWindow', archOpening('round', [middle - 0.1, middle + 0.1], [slit, slit + 0.6], 4), [
            front - 0.02,
            front + 0.005,
        ]);
    site.shape('zellige', archOpening('pointed', [x0 + 0.25, x1 - 0.25], [shaftTop - 1.1, shaftTop - 0.55], 6), [
        front,
        front + 0.01,
    ]);
    drawTowerCrown(site, finish, { span: [x0, x1], depth: [back, front], top: shaftTop });
};

/** A great pointed arch set into the front, lined with tiles, a door and a window in its depth. */
const drawIwan = (site: FacadeSite, finish: Finish, bay: Bay): void => {
    const { mesh, random } = site;
    const middle = middleOfSpan(bay.span);
    const half = Math.min((bay.span[1] - bay.span[0]) / 2 - 0.35, 1.5);
    const span: Vec2 = [middle - half, middle + half];
    const springing = Math.min(bay.street + random.range(3.2, 4), site.top - half * 1.4 - 0.6);
    const segments = mesh.segments(12, 6);
    const head = archHead('pointed', span, springing, segments);
    const front = finish.face + 0.2;
    site.shape('zellige', archOpening('pointed', span, [bay.base - 0.3, springing], segments), [0, finish.face + 0.01]);
    voussoirs(site, head, 0.3, [0, front], random.chance(0.5) ? [finish.trim, finish.render] : [finish.trim]);
    for (const [a, b] of [
        [span[0] - 0.3, span[0]],
        [span[1], span[1] + 0.3],
    ] as Vec2[])
        mesh.box(finish.trim, [a, bay.base - 0.3, 0], [b, springing, front]);
    // A frame of stone round the arch, as tall as the arch's crown.
    const crown = Math.max(...head.map(([, y]) => y)) + 0.3;
    mesh.box(finish.trim, [span[0] - 0.55, crown, 0], [span[1] + 0.55, crown + 0.18, front]);
    for (const x of [span[0] - 0.55, span[1] + 0.4]) mesh.box(finish.trim, [x, springing, 0], [x + 0.15, crown, front]);
    drawDoor(site, { ...finish, face: finish.face + 0.01 }, middle, 'round');
    if (springing - bay.street > 3.4)
        drawWindow(site, { ...finish, face: finish.face + 0.01 }, middle, bay.street + 2.9, 0.6, 'grille');
};

/** A sagging cable from one house to the next, strung long after they were built. */
const drawCable = (site: FacadeSite, span: Vec2, y: number): void => {
    const { mesh, random } = site;
    const [from, to] = [Math.max(span[0], site.span[0]), Math.min(span[1], site.span[1])];
    if (to - from < 1 || !site.isClearOfOpening({ span: [from, to], heights: [y - 1, y] })) return;

    const sag = random.range(0.3, 0.9);
    const pieces = mesh.segments(6, 3);
    // Clear of the wall by as much as the wind swings it back.
    const depth = random.range(0.15, 0.3) + sag * 0.4;
    const at = (t: number): Vec3 => [lerp(from, to, t), y - sagAt(sag, t), depth];
    slung(mesh, at(0), at(1), sag, () => {
        for (let piece = 0; piece < pieces; piece++)
            mesh.tube('rubber', at(piece / pieces), at((piece + 1) / pieces), 0.008, 3);
    });
};

type SoukBayKind = 'passage' | 'house' | 'shop' | 'iwan' | 'tower';

/** The ground floor of a house: a way through, shops, a great arch, or a door and a window. Returns where the upper storeys start. */
const drawSoukGround = (site: FacadeSite, finish: Finish, bay: Bay, kind: SoukBayKind): number => {
    const { mesh, random } = site;
    const width = bay.span[1] - bay.span[0];
    if (bay.passage) {
        const { span, heights } = bay.passage;
        // Piers either side of the way through, a lintel over it and a band of tiles above.
        for (const [a, b] of [
            [span[0] - 0.35, span[0] - 0.02],
            [span[1] + 0.02, span[1] + 0.35],
        ] as Vec2[])
            mesh.box(finish.trim, [a, bay.base - 0.5, 0], [b, heights[1] + 0.05, finish.face + 0.12]);
        mesh.box(
            finish.trim,
            [span[0] - 0.45, heights[1] + 0.05, 0],
            [span[1] + 0.45, heights[1] + 0.35, finish.face + 0.14],
        );
        mesh.box(
            'zellige',
            [span[0] - 0.3, heights[1] + 0.35, 0],
            [span[1] + 0.3, heights[1] + 0.6, finish.face + 0.02],
        );
        return Math.max(bay.street + soukStorey.ground, heights[1] + 0.9);
    }
    if (kind === 'iwan') {
        drawIwan(site, finish, bay);
        return Number.POSITIVE_INFINITY;
    }
    if (kind === 'shop') {
        const count = width > 4.4 ? 2 : 1;
        const gap = 0.5;
        const each = (width - 0.8 - gap * (count - 1)) / count;
        for (let shop = 0; shop < count; shop++) {
            const start = bay.span[0] + 0.4 + shop * (each + gap);
            drawShopfront(site, finish, [start, start + each], bay.street);
            if (random.chance(0.5)) drawAwning(site, finish, [start - 0.1, start + each + 0.1], bay.street);
        }
        return bay.street + soukStorey.ground;
    }
    const door = random.range(bay.span[0] + 1, bay.span[1] - 1);
    drawDoor(site, finish, door, random.pick(['pointed', 'round', 'horseshoe', 'pointed'] as const));
    const window = door < middleOfSpan(bay.span) ? door + 1.4 : door - 1.4;
    if (window > bay.span[0] + 0.6 && window < bay.span[1] - 0.6 && random.chance(0.7))
        drawWindow(site, finish, window, bay.street + 1.5, 0.55, 'grille');
    return bay.street + soukStorey.ground;
};

/** The upper storeys from `from`, a row of windows on each, perhaps a mashrabiya on the first. */
const drawSoukUpper = (site: FacadeSite, finish: Finish, bay: Bay, from: number, kind: SoukBayKind): void => {
    const { random } = site;
    const width = bay.span[1] - bay.span[0];
    const middle = middleOfSpan(bay.span);
    const windows = Math.max(1, Math.floor((width - 0.6) / 1.6));
    const windowKind = random.weighted<WindowKind>({ shutters: 4, grille: 2.5, twin: 1.5, hole: 1 });
    let mashrabiya = random.chance(0.45);
    for (let sill = from + 0.8; sill + 1.15 < site.top - 0.3; sill += soukStorey.upper) {
        for (let index = 0; index < windows; index++) {
            const x = bay.span[0] + ((index + 0.5) * width) / windows;
            if (kind === 'tower' && Math.abs(x - middle) < 1.2) continue;

            if (mashrabiya && drawMashrabiya(site, finish, x, sill, Math.min(1.6, width / windows - 0.5))) {
                mashrabiya = false;
                continue;
            }
            if (random.chance(0.15)) continue;

            drawWindow(site, finish, x, sill, random.range(0.6, 0.8), random.chance(0.15) ? 'hole' : windowKind);
        }
        mashrabiya = false;
    }
};

const drawSoukBay = (site: FacadeSite, bay: Bay): number => {
    const { random } = site;
    const render = random.pick(renders);
    const finish: Finish = {
        render,
        trim: render === 'adobeWhite' ? random.pick(['sandstone', 'adobe'] as const) : 'adobeWhite',
        paint: random.pick(paints),
        face: random.range(0.03, 0.12),
    };
    const width = bay.span[1] - bay.span[0];
    site.slab(render, { span: bay.span, heights: [bay.base - 0.5, site.top] }, [0, finish.face]);
    site.slab(finish.trim, { span: bay.span, heights: [bay.base - 0.5, bay.street + 0.3] }, [0, finish.face + 0.04]);
    const kind: SoukBayKind = bay.passage
        ? 'passage'
        : random.weighted({
              house: 4,
              shop: 3,
              iwan: width > 3.6 && site.top - bay.street > 5.8 ? 1.2 : 0,
              tower: width > 2.6 && site.backRoom > 2 ? 0.9 : 0,
          });
    drawSoukUpper(site, finish, bay, drawSoukGround(site, finish, bay, kind), kind);
    flaking(site, finish, bay);
    if (random.chance(0.6)) sandDrift(site, finish, bay);
    const roofline = drawParapet(site, finish, bay);
    spouts(site, finish, bay);
    if (kind === 'tower') drawTower(site, finish, bay);
    else if (site.backRoom > 2 && width > 3.2 && random.chance(0.3)) drawDome(site, bay, roofline);
    return finish.face;
};

export const soukFacade: FacadeBuilder = {
    bayWidths: [3, 5.5],
    drawBay: drawSoukBay,
    drawJoint: (site, x, [left, right]) => {
        if (!site.random.chance(0.3)) return;

        const y = Math.min(site.top - 0.6, Math.max(left.street, right.street) + soukStorey.ground + 0.6);
        drawCable(site, [x - site.random.range(1.5, 3), x + site.random.range(1.5, 3)], y);
    },
};
