import type { MaterialKey } from '../../materials/materialCatalog';
import { polarOffset } from '../../shared/geometry';
import { lerp3, onCircle } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { Canvas } from '../elements/fairStructures';
import { addGlow } from '../elements/lighting';
import type { SlotInput } from '../MeshBatcher';
import { parted } from '../sculpt/cuts';
import { inPlanes } from '../sculpt/planes';
import { meshSolid, type SculptedMesh } from '../sculpt/surfaceNets';
import { bulbFringe, type FairLights } from './fairProps';
import { planeSize, screamingFace } from './screamingHead';

/** Points round an ellipse of `radii` centred at `centre` in the plane of x and y, from `from` to `to` radians. */
const arcPoints = (centre: Vec3, [rx, ry]: Vec2, [from, to]: Vec2, count: number): Vec3[] =>
    Array.from({ length: count }, (_, index) => {
        const angle = from + ((to - from) * index) / Math.max(1, count - 1);
        return [centre[0] + Math.cos(angle) * rx, centre[1] + Math.sin(angle) * ry, centre[2]];
    });

/** Points evenly along the straight line from `a` to `b`, both ends included. */
const linePoints = (a: Vec3, b: Vec3, count: number): Vec3[] =>
    Array.from({ length: count }, (_, index) => {
        const t = index / Math.max(1, count - 1);
        return lerp3(a, b, t);
    });

/**
 * The outline of one marquee glyph, as bulbs on a plate `size` tall centred at `at`: a ring, three bars, a
 * triangle, a zigzag or a lozenge. Like every sign here, they spell nothing.
 */
const glyphBulbs = (kind: number, [x, y, z]: Vec3, size: number): Vec3[] => {
    const half = size / 2;
    const corner = (u: number, v: number): Vec3 => [x + u * half, y + v * half, z];
    switch (kind) {
        case 0:
            return arcPoints([x, y, z], [half * 0.8, half * 0.8], [0, Math.PI * 2 * (13 / 14)], 14);
        case 1:
            return [-0.6, 0, 0.6].flatMap((u) => linePoints(corner(u, -0.85), corner(u, 0.85), 5));
        case 2:
            return [
                ...linePoints(corner(-0.8, -0.8), corner(0.8, -0.8), 6),
                ...linePoints(corner(0.8, -0.8), corner(0, 0.85), 6).slice(1),
                ...linePoints(corner(0, 0.85), corner(-0.8, -0.8), 6).slice(1, -1),
            ];
        case 3:
            return [-0.8, -0.27, 0.27, 0.8].flatMap((u, index, all) =>
                index + 1 < all.length
                    ? linePoints(corner(u, index % 2 ? -0.8 : 0.8), corner(all[index + 1], index % 2 ? 0.8 : -0.8), 5)
                    : [],
            );
        default:
            return [
                ...linePoints(corner(0, 0.9), corner(0.7, 0), 4),
                ...linePoints(corner(0.7, 0), corner(0, -0.9), 4).slice(1),
                ...linePoints(corner(0, -0.9), corner(-0.7, 0), 4).slice(1),
                ...linePoints(corner(-0.7, 0), corner(0, 0.9), 4).slice(1, -1),
            ];
    }
};

/**
 * A carnival's gateway, `span` wide across local x, to be walked through along z: two square pillars with
 * dark balls on their caps and bulbs up their faces, a girder across, and on it a row of tall glyphs studded
 * with bulbs, leaning this way and that as the letters of an old marquee do. The bulbs burn as `lights` has
 * them.
 */
export const addMarqueeGate = (
    context: ChunkContext,
    placement: PropPlacement,
    span: number,
    options: { stripe: Canvas; lights: FairLights },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [paint, trim] = options.stripe;
        const [half, top] = [span / 2, random.range(4.4, 5)];
        const pillarBulbs: Vec3[] = [];
        for (const side of [-1, 1]) {
            const x = side * (half + 0.45);
            mesh.box(trim, [x - 0.55, 0, -0.55], [x + 0.55, 0.5, 0.55]);
            mesh.box(paint, [x - 0.42, 0.5, -0.42], [x + 0.42, top, 0.42]);
            mesh.box(trim, [x - 0.52, top, -0.52], [x + 0.52, top + 0.25, 0.52]);
            mesh.sphere('fairSoot', [x, top + 0.6, 0], 0.38, 12);
            for (const face of [-1, 1])
                pillarBulbs.push(...linePoints([x, 0.9, face * 0.45], [x, top - 0.2, face * 0.45], 9));
            context.addBoxCollider({ x0: x - 0.55, z0: -0.55, x1: x + 0.55, z1: 0.55 });
        }
        bulbFringe(context, pillarBulbs, 0.04, options.lights, [0, top - 1, 1.2], 4);
        mesh.box('metalDark', [-half - 0.1, top - 0.45, -0.12], [half + 0.1, top - 0.1, 0.12]);
        const cells = Math.max(3, Math.round(span / 1.25));
        const size = Math.min(1.5, (span / cells) * 1.1);
        const letters: Vec3[] = [];
        for (let cell = 0; cell < cells; cell++) {
            const x = -half + ((cell + 0.5) * span) / cells;
            const y = top + size / 2 + random.range(-0.05, 0.25);
            const lean = random.range(-0.18, 0.18);
            const plate: MaterialKey = random.pick(['fairSoot', 'fairPlum', 'fairLacquer'] as const);
            mesh.orientedBox(plate, [x, y, 0], [size * 0.95, size, 0.08], [0, 0, lean]);
            mesh.tube('metalDark', [x, top - 0.1, -0.05], [x, y, -0.05], 0.03, 4);
            const kind = random.integer(0, 4);
            const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
            for (const [bx, by] of glyphBulbs(kind, [0, 0, 0], size * 0.8))
                letters.push([x + bx * cos - by * sin, y + bx * sin + by * cos, 0.07]);
        }
        bulbFringe(context, letters, 0.045, options.lights, [0, top + 0.6, 1.6], 6);
    });

/** The throat behind the clown's mouth: black walls and a roof, closed at the back. */
const drawThroat = (context: ChunkContext): void => {
    const { mesh } = context;
    mesh.box('fairSoot', [-1.25, 0, -3.3], [1.25, 2.9, -3.1]);
    for (const side of [-1, 1]) mesh.box('fairSoot', [side * 1.25 - 0.1, 0, -3.3], [side * 1.25 + 0.1, 2.9, 0.2]);
    mesh.box('fairSoot', [-1.35, 2.8, -3.3], [1.35, 3, 0.2]);
    context.addBoxCollider({ x0: -1.35, z0: -3.4, x1: 1.35, z1: -3.1 });
    for (const side of [-1, 1])
        context.addBoxCollider({ x0: side * 1.25 - 0.1, z0: -3.3, x1: side * 1.25 + 0.1, z1: 0.2 });
};

/** What the painted face, its teeth, eyes and boards count for in how crowded their room is. */
const faceWeight = 3525.68;

/** How many times life size the painted face is, how high its middle stands in its own metres, and how far back it sits. */
const painted = { giant: 34, up: 0.044, back: -0.1 };

/** The greasepaint a place on the face still wears: a smile drawn over the scream, black round the eyes and in its mouth, a red nose. */
const greasepaint = ([x, y, z]: Vec3): 'clownRed' | 'fairSoot' | 'clownWhite' => {
    const out = Math.abs(x);
    const round = ((x - 0.005) / 0.035) ** 2 + ((y + 0.006) / 0.062) ** 2;
    if (round < 1.06 && z > -0.075) return 'fairSoot';

    if (z < 0.004) return 'clownWhite';

    if (Math.abs(out - 0.034) / 0.017 + Math.abs(y - 0.122) / 0.05 < 1) return 'fairSoot';

    if (out < 0.019 && y > 0.072 && y < 0.101 && z > 0.034) return 'clownRed';

    // The corners of the smile run up over the cheekbones and thin out.
    const along = (y - 0.025) / 0.085;
    const smile = along > 0 && along < 1 && Math.abs(out - 0.041 - 0.03 * Math.sqrt(along)) < 0.013 * (1.15 - along);
    return round < 1.9 || smile ? 'clownRed' : 'clownWhite';
};

/** The painted face, its paint in patches with ragged edges, over the doorway of its mouth. */
const drawPaintedFace = ({ mesh }: ChunkContext): void => {
    const { giant, up, back } = painted;
    // Sculpted for the first of its paints, and parted again for each.
    let sculpted: SculptedMesh | undefined;
    const face = (): SculptedMesh => {
        sculpted ??= inPlanes(meshSolid(screamingFace(), 0.004), planeSize);
        return sculpted;
    };
    mesh.withFrame(
        { position: [0, back], turns: 0, pose: { scale: giant } },
        () => {
            for (const paint of ['clownWhite', 'clownRed', 'fairSoot'] as const)
                mesh.faceted(paint, `paintedFace:${paint}`, () => parted(face(), (at) => greasepaint(at) === paint)[0]);
        },
        up * giant,
    );
};

/** A few long teeth left in the top of its mouth, and its eyes at the back of their sockets; lit, they glow and pulse. */
const drawTeethAndEyes = (context: ChunkContext, lights: FairLights): void => {
    const { mesh, random } = context;
    const { giant, up, back } = painted;
    for (let tooth = -2; tooth <= 2; tooth++) {
        const long = random.range(0.35, 0.6);
        const top = 3.45 - tooth ** 2 * 0.13;
        mesh.orientedBox(
            'fairBone',
            [0.15 + tooth * 0.36, top - long / 2, 0.72],
            [0.31, long, 0.13],
            [0.12, 0, tooth * -0.05],
        );
    }
    const pupils = [-1, 1].map(
        (side): Vec3 => [side * 0.034 * giant + random.range(-0.1, 0.1), (0.122 + up) * giant, 0.016 * giant + back],
    );
    const draw = (slot: SlotInput) => {
        for (const pupil of pupils) mesh.ellipsoid(slot, pupil, [0.13, 0.13, 0.1], [0, 1, 0], 0, 8);
    };
    if (lights === 'dark') {
        draw('fairBone');
        return;
    }
    const behavior = { kind: 'pulse', periodSeconds: 3.4, minimum: 0.35 } as const;
    addGlow(context, 'signalRed', { behavior, lightPosition: [0, 6.2, 1.4], candela: 2 }, draw);
};

/** Striped boards standing out behind the face like the rays of a sun, long and short in turn, leaning by `lean`. */
const drawSunburst = ({ mesh }: ChunkContext, stripe: Canvas, lean: number): void => {
    const rays = 17;
    for (let ray = 0; ray < rays; ray++) {
        const angle = -0.32 + ((Math.PI + 0.64) * ray) / (rays - 1) + lean * 0.25;
        const reach = ray % 2 ? 4.9 : 4.1;
        const [x, y] = [Math.cos(angle) * reach * 0.8, 5.4 + Math.sin(angle) * reach * 1.12];
        mesh.orientedBox(
            stripe[ray % 2],
            [x, y, -1.3 - (ray % 2) * 0.06],
            [1.05, reach * 0.8, 0.05],
            [0, 0, angle - Math.PI / 2],
        );
    }
};

/**
 * A face as tall as a house, faced +z, its mouth the doorway into a short black throat. Whoever it was is screaming, and
 * somebody has painted a clown over them: white all over, a red smile dragged up across the cheeks, black round the eyes.
 * Striped boards stand out behind it like a sun's rays. Lit, a ring of bulbs frames it and something glows red far back in
 * its sockets.
 */
export const addPaintedFace = (
    context: ChunkContext,
    placement: PropPlacement,
    { stripe, lights }: { stripe: Canvas; lights: FairLights },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        mesh.weighing(faceWeight, () => {
            drawPaintedFace(context);
            drawTeethAndEyes(context, lights);
            drawSunburst(context, stripe, random.range(-0.25, 0.25));
        });
        drawThroat(context);
        for (const side of [-1, 1]) context.addCircleCollider([side * 2.25, -0.65], 1.15);
        const frame = arcPoints([0, 5.4, -1], [3.7, 5.3], [-0.2, Math.PI + 0.2], 22);
        bulbFringe(context, frame, 0.05, lights, [0, 3.6, 1.6], 5);
    });

/** One sideshow banner centred at `[x, y]`: canvas painted with a figure, one head or two, eyes too many. */
const drawBanner = (context: ChunkContext, [x, y]: Vec2, [width, height]: Vec2): void => {
    const { mesh, random } = context;
    mesh.orientedBox(
        random.pick(['fairCanvas', 'fairCanvasRed', 'fairCanvasBlue', 'fairCanvas'] as const),
        [x, y, 0.02],
        [width, height, 0.02],
        [0, 0, random.range(-0.04, 0.04)],
    );
    const ink: MaterialKey = random.pick(['fairSoot', 'fairPlum', 'fairBone'] as const);
    const heads = random.chance(0.25) ? 2 : 1;
    mesh.ellipsoid(ink, [x, y - height * 0.12, 0.04], [0.22, height * 0.26, 0.01], [0, 1, 0], 0, 8);
    for (let head = 0; head < heads; head++) {
        const hx = x + (heads === 2 ? (head ? 0.17 : -0.17) : 0);
        const hy = y + height * 0.24;
        mesh.ellipsoid(ink, [hx, hy, 0.04], [0.13, 0.16, 0.01], [0, 1, 0], 0, 8);
        for (let eye = random.integer(2, 4) - 1; eye >= 0; eye--)
            mesh.sphere('fairCream', [hx + (eye - 1) * 0.05, hy + 0.03, 0.05], 0.022, 4);
    }
};

/**
 * A line of sideshow banners `length` long across local x, faced +z: canvas hung in two tiers between poles,
 * each panel painted with a crude figure (too tall, too many eyes, two heads), a rail of bulbs along the top.
 */
export const addBannerLine = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    lights: FairLights,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const bays = Math.max(1, Math.round(length / 2.1));
        const width = length / bays;
        const half = length / 2;
        const top = 4.1;
        for (let pole = 0; pole <= bays; pole++) {
            const x = -half + pole * width;
            mesh.tube('woodPanel', [x, 0, 0], [x, top + 0.3, 0], 0.06, 6);
        }
        mesh.tube('metalDark', [-half, top, 0.05], [half, top, 0.05], 0.03, 4);
        for (let bay = 0; bay < bays; bay++) {
            const x = -half + (bay + 0.5) * width;
            for (const [bottom, height] of [
                [0.95, 1.4],
                [2.5, 1.45],
            ]) {
                if (random.chance(0.08)) continue;

                drawBanner(context, [x, bottom + height / 2], [width - 0.2, height]);
            }
        }
        bulbFringe(
            context,
            linePoints([-half, top + 0.12, 0.08], [half, top + 0.12, 0.08], Math.round(length / 0.35)),
            0.04,
            lights,
            [0, top - 0.6, 1.4],
            4,
        );
        context.addBoxCollider({ x0: -half - 0.08, z0: -0.1, x1: half + 0.08, z1: 0.1 });
    });

/** A waltzer's tub, its back to the hub: a round car with a high curved back and a seat, a lap bar across. */
const drawTub = (
    context: ChunkContext,
    [x, z]: Vec2,
    deck: number,
    angle: number,
    paint: MaterialKey,
    trim: MaterialKey,
): void => {
    const { mesh, random } = context;
    mesh.withFrame(
        { position: [x, z], turns: 0, pose: { yaw: -angle + Math.PI / 2 + random.range(-0.6, 0.6) } },
        () => {
            mesh.cylinder('metalDark', [0, 0], 0.85, [deck, deck + 0.12], { segments: 14 });
            mesh.roundedBox(paint, [-0.75, deck + 0.12, -0.55], [0.75, deck + 0.6, 0.55], 0.2, 2);
            // The high back, curved round behind the seat in five panels.
            for (let panel = 0; panel < 5; panel++) {
                const turn = -Math.PI / 2 + ((panel - 2) * Math.PI) / 7;
                const [px, pz] = polarOffset(turn, 0.62);
                mesh.orientedBox(
                    panel % 2 ? trim : paint,
                    [px, deck + 0.95, pz],
                    [0.32, 1.1, 0.06],
                    [0, -turn - Math.PI / 2, 0],
                );
            }
            mesh.box('fabricDark', [-0.55, deck + 0.6, -0.5], [0.55, deck + 0.68, -0.05]);
            mesh.tube('chrome', [-0.55, deck + 0.95, 0.3], [0.55, deck + 0.95, 0.3], 0.025, 5);
        },
    );
    context.addCircleCollider([x, z], 0.85, { bottom: deck - 0.4 });
};

/**
 * A waltzer's arch: two chords of a truss from foot to foot `span` out either side of the hub, rising `rise`
 * over a deck at `deck`, braced between them, hung with spotlamps and lanterns and lined with bulbs.
 */
const drawArch = (context: ChunkContext, [span, rise]: Vec2, deck: number, lights: FairLights): void => {
    const { mesh, random } = context;
    const along = (t: number, z: number): Vec3 => [
        Math.cos(Math.PI * t) * span,
        deck + Math.sin(Math.PI * t) * rise,
        z,
    ];
    const steps = 14;
    for (let step = 0; step < steps; step++) {
        const [a, b] = [step / steps, (step + 1) / steps];
        for (const z of [-0.3, 0.3]) mesh.tube('chrome', along(a, z), along(b, z), 0.07, 6);
        mesh.tube('metalPaint', along(a, -0.3), along(b, 0.3), 0.03, 4);
        mesh.tube('metalPaint', along(b, -0.3), along(b, 0.3), 0.03, 4);
    }
    for (const side of [-1, 1]) {
        mesh.box('metalDark', [side * span - 0.35, 0, -0.55], [side * span + 0.35, 0.3, 0.55]);
        context.addBoxCollider({ x0: side * span - 0.35, z0: -0.55, x1: side * span + 0.35, z1: 0.55 });
    }
    // Spotlamps and lanterns hung on drops along the arch.
    for (let drop = 1; drop < 6; drop++) {
        const [x, y] = along(drop / 6, 0);
        const hang = y - random.range(0.6, 1.4);
        mesh.tube('metalDark', [x, y, 0], [x, hang, 0], 0.012, 3);
        if (drop % 2) mesh.box('metalDark', [x - 0.15, hang - 0.3, -0.15], [x + 0.15, hang, 0.15]);
        else mesh.cylinder('fairCream', [x, 0], 0.22, [hang - 0.45, hang], { segments: 8 });
    }
    bulbFringe(
        context,
        Array.from({ length: 30 }, (_, index) => along((index + 0.5) / 30, 0.38)),
        0.05,
        lights,
        [0, deck + rise * 0.55, 0],
        8,
    );
};

/**
 * A waltzer `radius` metres across: a round deck of tread plate one step up, tubs spun every way on it round a
 * striped drum, and a great arch of trussed steel over it all, hung with spotlamps and lanterns and lined with
 * bulbs, which burn as `lights` has them.
 */
export const addWaltzer = (
    context: ChunkContext,
    center: Vec2,
    radius: number,
    options: { stripe: Canvas; lights: FairLights },
): void =>
    context.withFrame({ position: center, turns: 0, pose: { yaw: context.random.range(0, Math.PI) } }, () => {
        const { mesh, random } = context;
        const [paint, trim] = options.stripe;
        const deck = 0.4;
        mesh.cylinder('fairDeck', [0, 0], radius, [-0.2, deck], { segments: 28 });
        mesh.ring(paint, [0, 0], radius + 0.01, [0.02, deck - 0.02], 'outward');
        context.addFloorPolygon(
            Array.from({ length: 28 }, (_, index): Vec3 => {
                const angle = (index / 28) * Math.PI * 2;
                return onCircle(angle, radius, deck);
            }),
        );
        mesh.cylinder(trim, [0, 0], 0.9, [deck, 2.4], { segments: 14 });
        mesh.cylinder(paint, [0, 0], 1.15, [2.4, 2.8], { topRadius: 0.5, segments: 14 });
        context.addCircleCollider([0, 0], 0.95, { bottom: deck - 0.4 });
        const tubs = random.integer(5, 7);
        const first = random.range(0, Math.PI * 2);
        const colours = random.pick([
            [paint, trim],
            ['fairRed', 'fairBlue'],
            ['fairTeal', 'fairYellow'],
        ] as const);
        for (let tub = 0; tub < tubs; tub++) {
            const angle = first + (tub / tubs) * Math.PI * 2;
            const reach = radius * 0.64;
            drawTub(context, polarOffset(angle, reach), deck, angle, colours[tub % 2], colours[(tub + 1) % 2]);
        }
        drawArch(context, [radius + 0.3, radius + 2.6], deck, options.lights);
        bulbFringe(
            context,
            Array.from({ length: 16 }, (_, index): Vec3 => {
                const angle = (index / 16) * Math.PI * 2;
                return onCircle(angle, 1.16, 2.45);
            }),
            0.04,
            options.lights,
            [0, 3.2, 0],
            3,
        );
    });
