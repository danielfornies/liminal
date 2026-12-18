import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';

/** The paint of a fairground, in the pairs it is striped in. */
export const fairStripes = [
    ['fairRed', 'fairCream'],
    ['fairBlue', 'fairCream'],
    ['fairTeal', 'fairYellow'],
    ['fairRed', 'fairYellow'],
] as const satisfies readonly (readonly [MaterialKey, MaterialKey])[];

export type FairStripe = (typeof fairStripes)[number];

/** A point on a circle of `radius` round the origin at `angle`, at `y`. */
const onCircle = (angle: number, radius: number, y: number): Vec3 => [
    Math.cos(angle) * radius,
    y,
    Math.sin(angle) * radius,
];

/** A closed loop of straight tubes through `points`. */
const tubeLoop = (mesh: MeshBatcher, material: MaterialKey, points: readonly Vec3[], radius: number): void => {
    for (let index = 0; index < points.length; index++)
        mesh.tube(material, points[index], points[(index + 1) % points.length], radius, 5);
};

/** Bunting along a string: little flags hanging from it, faded, a few torn away. */
const drawBunting = (context: ChunkContext, at: (t: number) => Vec3, length: number): void => {
    const { mesh, random } = context;
    const [a, b] = [at(0), at(1)];
    const yaw = -Math.atan2(b[2] - a[2], b[0] - a[0]);
    const flags = Math.max(3, Math.round(length / 0.35));
    const paints = random.pick([
        ['fairRed', 'fairCream', 'fairBlue'],
        ['fairYellow', 'fairTeal', 'fairRed'],
        ['fairCream', 'fairBlue'],
    ] as const);
    for (let flag = 1; flag < flags; flag++) {
        if (random.chance(0.12)) continue;

        const [x, y, z] = at(flag / flags);
        mesh.orientedBox(
            paints[flag % paints.length],
            [x, y - 0.1, z],
            [0.15, 0.15, 0.004],
            [0, yaw, Math.PI / 4 + random.range(-0.1, 0.1)],
        );
    }
};

/**
 * A string of festoon bulbs from `from` to `to`, sagging `sag` metres. Most have been dead for years;
 * with `lit`, they still glow, and one in the middle throws a little light. Some strings carry paper lanterns
 * or bunting instead, which cannot light.
 */
export const addFestoon = (context: ChunkContext, from: Vec3, to: Vec3, sag: number, lit: boolean): void => {
    const { mesh, random } = context;
    const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
    const at = (t: number): Vec3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
        from[2] + (to[2] - from[2]) * t,
    ];
    const pieces = mesh.segments(8, 4);
    for (let piece = 0; piece < pieces; piece++)
        mesh.tube('rubber', at(piece / pieces), at((piece + 1) / pieces), 0.006, 3);
    const kind = lit ? 'bulbs' : random.weighted({ bulbs: 4, lanterns: 1.5, bunting: 2 });
    if (kind === 'bunting') {
        drawBunting(context, at, length);
        return;
    }
    const bulbs = Math.max(2, Math.round(length / (kind === 'lanterns' ? 1.1 : 0.7)));
    const middle = at(0.5);
    const draw = (slot: SlotInput) => {
        for (let bulb = 1; bulb < bulbs; bulb++) {
            const [x, y, z] = at(bulb / bulbs);
            if (kind === 'lanterns') mesh.ellipsoid(slot, [x, y - 0.14, z], [0.1, 0.13, 0.1], [0, 1, 0], 0, 6);
            else mesh.sphere(slot, [x, y - 0.07, z], 0.035, 5);
        }
    };
    if (!lit) {
        draw(kind === 'lanterns' ? random.pick(['fairRed', 'fairYellow', 'fairCream'] as const) : 'deadBulb');
        return;
    }
    addGlow(
        context,
        'bulbWarm',
        { behavior: { kind: 'flicker' }, lightPosition: [middle[0], middle[1] - 0.3, middle[2]], candela: 2.5 },
        draw,
    );
};

/** A carousel horse on its pole, nose towards +x, its legs flung out mid-gallop, at saddle height `y`. */
const drawHorse = (
    mesh: MeshBatcher,
    y: number,
    body: MaterialKey,
    saddle: MaterialKey,
    bare = false,
    toss = 0,
): void => {
    mesh.ellipsoid(body, [0, y, 0], [0.42, 0.17, 0.15], [0, 1, 0], 0, 7);
    mesh.taperedTube(body, [0.28, y + 0.04, 0], [0.5, y + 0.36 + toss * 0.06, 0], [0.11, 0.07], 5);
    mesh.ellipsoid(
        body,
        [0.58 + toss * 0.04, y + 0.38 + toss * 0.06, 0],
        [0.16, 0.07, 0.07],
        [0.6, -0.8 + toss * 0.4, 0],
        0,
        6,
    );
    if (!bare) mesh.box(saddle, [-0.14, y + 0.12, -0.16], [0.12, y + 0.2, 0.16]);
    if (!bare && toss > 0) mesh.box('gold', [0.4, y + 0.3, -0.012], [0.52, y + 0.4 + toss * 0.06, 0.012]);
    for (const [x, reach] of [
        [0.26, 0.45],
        [-0.28, -0.45],
    ] as Vec2[])
        for (const z of [-0.08, 0.08])
            mesh.taperedTube(body, [x, y - 0.08, z], [x + reach, y - 0.38, z], [0.05, 0.03], 4);
    mesh.taperedTube(body, [-0.4, y + 0.05, 0], [-0.62, y - 0.25, 0], [0.04, 0.02], 4);
};

/**
 * A carousel chariot on the ring: a gilded bench with a scrolled back, riding a low board. Its cushion is a
 * seat to leave things on. Faces +x, along the ring.
 */
const drawChariot = (context: ChunkContext, deck: number, paint: MaterialKey, trim: MaterialKey): void => {
    const { mesh, random } = context;
    const rise = deck + random.range(0.2, 0.5);
    mesh.roundedBox(paint, [-0.5, rise, -0.34], [0.5, rise + 0.08, 0.34], 0.03, 1);
    mesh.roundedBox(trim, [-0.5, rise + 0.08, -0.34], [-0.38, rise + 0.7, 0.34], 0.04, 1);
    for (const z of [-0.34, 0.34])
        mesh.roundedBox(paint, [-0.5, rise + 0.08, z - 0.03], [0.4, rise + 0.34, z + 0.03], 0.02, 1);
    mesh.box('velvet', [-0.38, rise + 0.08, -0.31], [0.4, rise + 0.2, 0.31]);
    mesh.box('gold', [0.5, rise + 0.02, -0.12], [0.58, rise + 0.1, 0.12]);
    context.addSurface({ x0: -0.3, z0: -0.25, x1: 0.32, z1: 0.25 }, rise + 0.2, 'seat');
};

/** Bulbs at `points`: dead, or with `lit` glowing and flickering, one light thrown from `light`. */
const bulbFringe = (
    context: ChunkContext,
    points: readonly Vec3[],
    radius: number,
    lit: boolean,
    light: Vec3,
): void => {
    const draw = (slot: SlotInput) => {
        for (const point of points) context.mesh.sphere(slot, point, radius, 5);
    };
    if (lit) addGlow(context, 'bulbWarm', { behavior: { kind: 'flicker' }, lightPosition: light, candela: 4 }, draw);
    else draw('deadBulb');
};

/** A carousel's striped cone of a canopy, `radius` wide with its rim at `height`, and its scalloped valance. */
const drawCanopy = (mesh: MeshBatcher, radius: number, height: number, [paint, trim]: FairStripe): void => {
    const segments = 16;
    const apex: Vec3 = [0, height + radius * 0.35, 0];
    const [up, down]: Vec3[] = [
        [0, 1, 0],
        [0, -1, 0],
    ];
    for (let index = 0; index < segments; index++) {
        const [a, b] = [index, index + 1].map((step) => onCircle((step / segments) * Math.PI * 2, radius, height));
        const material = index % 2 ? trim : paint;
        mesh.smoothTriangle(material, [apex, b, a], [up, up, up]);
        mesh.smoothTriangle(material, [apex, a, b], [down, down, down]);
        const angle = ((index + 0.5) / segments) * Math.PI * 2;
        const middle = onCircle(angle, radius, height);
        mesh.orientedBox(
            index % 2 ? paint : trim,
            [middle[0], height - 0.18, middle[2]],
            [(radius * Math.PI * 2) / segments, 0.36, 0.02],
            [0, Math.PI / 2 - angle, 0],
        );
    }
};

/** Horses on poles round a ring of `ring` metres, between a deck at `deck` and a canopy at `canopy`, with a chariot or two. */
const drawHorses = (
    context: ChunkContext,
    ring: number,
    [deck, canopy]: Vec2,
    saddles: readonly MaterialKey[],
): void => {
    const { mesh, random } = context;
    const horses = Math.max(6, Math.round((ring + 0.55) * random.range(2.1, 2.7)));
    const pole: MaterialKey = random.pick(['brass', 'brass', 'gold', 'chrome'] as const);
    const coats = random.pick([
        ['fairCream', 'plasticWhite', 'fairYellow'],
        ['fairCream', 'darkPaint', 'plasticWhite'],
        ['fairRed', 'fairCream', 'fairBlue'],
        ['plasticWhite', 'metalPaint'],
    ] as const);
    const chariots = new Set<number>();
    for (let each = random.integer(0, 2); each > 0; each--) chariots.add(random.integer(0, horses - 1));
    for (let index = 0; index < horses; index++) {
        const angle = (index / horses) * Math.PI * 2;
        const [x, , z] = onCircle(angle, ring, 0);
        mesh.tube(pole, [x, deck, z], [x, canopy, z], 0.025, 6);
        const chariot = chariots.has(index);
        const missing = !chariot && random.chance(0.12);
        context.addCircleCollider([x, z], missing ? 0.04 : chariot ? 0.5 : 0.32, { bottom: deck - 0.5 });
        if (missing) continue;

        const body = random.pick(coats);
        const saddle = random.pick(saddles);
        // The horses ride high or low where the machine stopped them, some thrown back, some stooping.
        const saddleHeight = deck + random.range(0.7, 1.2);
        mesh.withFrame(
            {
                position: [x, z],
                turns: 0,
                pose: { yaw: -angle - Math.PI / 2 + random.range(-0.08, 0.08), pitch: random.range(-0.09, 0.09) },
            },
            () =>
                chariot
                    ? drawChariot(context, deck, random.pick(saddles), pole === 'chrome' ? 'chrome' : 'gold')
                    : drawHorse(mesh, saddleHeight, body, saddle, random.chance(0.15), random.range(-1, 1)),
            0,
        );
    }
};

/**
 * A carousel of `radius` metres: a round deck one step up, its horses frozen on their brass poles, a
 * mirrored drum in the middle and a striped canopy over it all, its fringe of bulbs gone dark.
 */
export const addCarousel = (
    context: ChunkContext,
    center: Vec2,
    radius: number,
    options: { stripe: FairStripe; lit: boolean },
): void =>
    context.withFrame({ position: center, turns: 0 }, () => {
        const { mesh, random } = context;
        const [deck, canopy] = [random.pick([0.3, 0.34]), 3.6];
        const [paint, trim] = options.stripe;
        mesh.cylinder(
            random.pick(['woodPanel', 'woodPanel', 'fairGround', 'darkPaint'] as const),
            [0, 0],
            radius,
            [-0.2, deck],
            {
                segments: 24,
            },
        );
        mesh.ring(paint, [0, 0], radius + 0.01, [0.05, deck - 0.04], 'outward');
        const outline = Array.from({ length: 24 }, (_, index) => onCircle((index / 24) * Math.PI * 2, radius, deck));
        context.addFloorPolygon(outline);
        const drum = radius * 0.28;
        mesh.cylinder(
            random.pick(['chrome', 'chrome', 'brass', 'metalPaint'] as const),
            [0, 0],
            drum,
            [deck, canopy - 0.01],
            { segments: 12 },
        );
        mesh.cylinder(paint, [0, 0], drum + 0.05, [canopy - 0.5, canopy], { segments: 12 });
        context.addCircleCollider([0, 0], drum + 0.05, { bottom: deck - 0.5 });
        drawCanopy(mesh, radius + 0.15, canopy, options.stripe);
        const rim = Array.from({ length: 16 }, (_, index) =>
            onCircle((index / 16) * Math.PI * 2, radius + 0.15, canopy - 0.38),
        );
        bulbFringe(context, rim, 0.04, options.lit, [0, canopy - 0.8, radius * 0.6]);
        drawHorses(context, radius - 0.55, [deck, canopy], [paint, trim, 'gold', 'velvet']);
    });

/**
 * A gondola hanging from the rim at `[x, y]` (in the wheel's plane), the wheel's axle running along z.
 * The low ones stop whoever walks into them, and offer their floor or bench to leave things on.
 */
const drawGondola = (context: ChunkContext, [x, y]: Vec2, material: MaterialKey): void => {
    const { mesh, random } = context;
    const top = y - 0.15;
    const bottom = top - 1.5;
    const floor = bottom + 0.55;
    mesh.tube('metalDark', [x, y, -0.7], [x, y, 0.7], 0.03, 4);
    for (const z of [-0.55, 0.55]) mesh.tube('metalDark', [x, y, z], [x, top - 0.35, z], 0.015, 3);
    mesh.roundedBox(material, [x - 0.5, bottom, -0.6], [x + 0.5, floor, 0.6], 0.04, 1);
    const roof = random.weighted({ flat: 3, dome: 1.5, none: 0.6 });
    if (roof === 'dome') mesh.ellipsoid(material, [x, top - 0.34, 0], [0.62, 0.14, 0.72], [0, 1, 0], 0, 8);
    else if (roof === 'flat')
        mesh.roundedBox(material, [x - 0.55, top - 0.4, -0.65], [x + 0.55, top - 0.32, 0.65], 0.03, 1);
    for (const cx of [-0.46, 0.46])
        for (const cz of [-0.56, 0.56]) {
            if (random.chance(0.08)) continue;

            mesh.tube('metalDark', [x + cx, floor, cz], [x + cx, top - 0.4, cz], 0.012, 3);
        }
    // A bench across the back, or the bare floor, a gate bar across the front now and then.
    const bench = random.chance(0.55);
    if (bench) {
        mesh.box('fabricDark', [x - 0.42, floor, -0.5], [x - 0.12, floor + 0.34, 0.5]);
        mesh.box('fabricDark', [x - 0.46, floor + 0.34, -0.5], [x - 0.4, floor + 0.8, 0.5]);
    }
    if (random.chance(0.5))
        mesh.tube('chrome', [x + 0.46, floor + 0.55, -0.5], [x + 0.46, floor + 0.55, 0.5], 0.014, 4);
    if (floor < 1.6)
        context.addSurface(
            bench
                ? { x0: x - 0.38, z0: -0.42, x1: x - 0.16, z1: 0.42 }
                : { x0: x - 0.38, z0: -0.45, x1: x + 0.38, z1: 0.45 },
            bench ? floor + 0.34 : floor,
            bench ? 'seat' : 'table',
        );
    if (bottom < 1.9)
        context.addBoxCollider({ x0: x - 0.5, z0: -0.6, x1: x + 0.5, z1: 0.6 }, { bottom: bottom - 0.5, top });
};

/** The wheel's splayed legs either side of its axle at `hub`, braced across, for a wheel of `radius`. */
const drawWheelLegs = (context: ChunkContext, radius: number, hub: number): void => {
    const { mesh } = context;
    for (const z of [-1, 1]) {
        for (const x of [-1, 1]) {
            mesh.taperedTube('metalPaint', [x * radius * 0.55, 0, z * 1.7], [0, hub, z * 1.05], [0.16, 0.1], 6);
            context.addCircleCollider([x * radius * 0.55, z * 1.7], 0.2);
        }
        const brace = hub * 0.32;
        mesh.tube('metalPaint', [-radius * 0.38, brace, z * 1.48], [radius * 0.38, brace, z * 1.48], 0.06, 5);
    }
};

/**
 * A big wheel `radius` metres across standing in the plane of local x, on splayed legs either side, its
 * gondolas hanging still from the rim, the lowest at its boarding step.
 */
export const addFerrisWheel = (
    context: ChunkContext,
    placement: PropPlacement,
    radius: number,
    options: { stripe: FairStripe; lit: boolean },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [paint, trim] = options.stripe;
        const hub = radius + 2.1;
        const spokes = random.pick([8, 10, 12, 12, 16]);
        const turn = random.range(0, Math.PI * 2);
        const rimPoint = (index: number, z: number): Vec3 => {
            const angle = turn + (index / spokes) * Math.PI * 2;
            return [Math.cos(angle) * radius, hub + Math.sin(angle) * radius, z];
        };
        for (const z of [-0.7, 0.7]) {
            tubeLoop(
                mesh,
                'metalPaint',
                Array.from({ length: spokes * 2 }, (_, index) => rimPoint(index / 2, z)),
                0.07,
            );
            for (let spoke = 0; spoke < spokes; spoke++)
                mesh.tube('metalPaint', [0, hub, z * 0.5], rimPoint(spoke, z), 0.035, 4);
        }
        mesh.tube(trim, [0, hub, -1.1], [0, hub, 1.1], 0.18, 10, true);
        drawWheelLegs(context, radius, hub);
        for (let index = 0; index < spokes; index++) {
            const [x, y] = rimPoint(index, 0);
            if (!random.chance(0.08))
                drawGondola(context, [x, y], random.chance(0.15) ? 'metalPaint' : index % 2 ? paint : trim);
        }
        const bulbs = Array.from({ length: spokes * 2 }, (_, index) => rimPoint(index / 2, 0.82));
        bulbFringe(context, bulbs, 0.05, options.lit, [0, hub, 1.6]);
        mesh.box('woodPanel', [-1.4, 0, 1.1], [1.4, 0.18, 1.5], ['bottom']);
        context.addFloorRegion({ x0: -1.4, z0: 1.1, x1: 1.4, z1: 1.5 }, 0.18);
    });

/** What a stall still holds: soft toys for prizes, balloons for darts, a food counter, a pyramid of cans, or a fortune-teller's curtain. */
export type StallKind = 'prizes' | 'darts' | 'food' | 'cans' | 'fortune';

/** A stall's awning, striped, sloping from `back` at 2.6 m out past `front`, with pennants along its edge. */
const drawAwning = (
    mesh: MeshBatcher,
    random: SeededRandom,
    half: number,
    [back, front]: Vec2,
    [paint, trim]: FairStripe,
): void => {
    const width = half * 2;
    const reach = random.pick([0.4, 0.7, 0.7, 1]);
    const droop = random.chance(0.25) ? random.range(0.03, 0.09) : 0;
    const stripes = Math.max(3, Math.round(width / 0.42));
    const tip = front + reach;
    const angle = Math.atan2(0.45, tip - back);
    const length = Math.hypot(tip - back, 0.45);
    const stripeWidth = width / stripes;
    for (let stripe = 0; stripe < stripes; stripe++) {
        const x = -half + (stripe + 0.5) * stripeWidth;
        const [face, pennant] = stripe % 2 ? [trim, paint] : [paint, trim];
        const sag = droop * Math.sin(((stripe + 0.5) / stripes) * Math.PI * 3);
        mesh.orientedBox(face, [x, 2.375 - sag, (back + tip) / 2], [stripeWidth + 0.002, 0.03, length], [angle, 0, 0]);
        if (random.chance(0.1)) continue;

        mesh.quad(
            pennant,
            [
                [x - stripeWidth / 2, 2.15 - sag, tip],
                [x + stripeWidth / 2, 2.15 - sag, tip],
                [x, 1.95 - sag, tip],
                [x, 1.95 - sag, tip],
            ],
            [0, 0, 1],
        );
    }
};

/** What each kind of stall has left at its back wall, at `back`, between `-half` and `half`. */
const stallStock: Record<StallKind, (context: ChunkContext, half: number, back: number) => void> = {
    prizes: (context, half, back) => {
        const { mesh, random } = context;
        for (const y of [1.3, 1.75]) {
            mesh.box('woodPanel', [-half + 0.1, y - 0.03, back + 0.02], [half - 0.1, y, back + 0.3]);
            for (let x = -half + 0.3; x < half - 0.2; x += random.range(0.28, 0.4)) {
                if (random.chance(0.15)) continue;

                const toy = random.pick(['fairRed', 'fairBlue', 'fairYellow', 'fairTeal', 'plasticWhite'] as const);
                const big = random.chance(0.2) ? 1.25 : 1;
                const lean = random.chance(0.25) ? random.range(-0.05, 0.05) : 0;
                mesh.ellipsoid(
                    toy,
                    [x, y + 0.13 * big, back + 0.16],
                    [0.11 * big, 0.13 * big, 0.09 * big],
                    [lean * 4, 1, 0],
                    0,
                    6,
                );
                mesh.sphere(toy, [x + lean, y + 0.31 * big, back + 0.16], 0.075 * big, 6);
            }
        }
    },
    darts: (context, half, back) => {
        const { mesh, random } = context;
        mesh.box('fairCream', [-half + 0.15, 1.15, back + 0.01], [half - 0.15, 2.2, back + 0.03]);
        for (let x = -half + 0.32; x < half - 0.2; x += 0.24) {
            for (let y = 1.3; y < 2.1; y += 0.24) {
                if (!random.chance(0.45)) continue;
                const balloon = random.pick(['fairRed', 'fairBlue', 'fairYellow'] as const);
                mesh.ellipsoid(balloon, [x, y, back + 0.1], [0.07, 0.09, 0.07], [0, 1, 0], 0, 6);
                if (random.chance(0.08))
                    mesh.tube('darkPaint', [x + 0.1, y + 0.02, back + 0.4], [x, y, back + 0.1], 0.006, 3);
            }
        }
    },
    food: (context, half, back) => {
        const { mesh, random } = context;
        const [a, b] = random.chance(0.5) ? [half - 1, half - 0.2] : [-half + 0.2, -half + 1];
        mesh.box('chrome', [a, 0, back + 0.05], [b, 0.95, back + 0.65]);
        if (random.chance(0.5))
            mesh.cylinder('metalDark', [(a + b) / 2, back + 0.35], 0.18, [0.95, 1.1], { segments: 8 });
        mesh.box('darkPaint', [-half + 0.25, 1.3, back + 0.01], [half - 0.25, 2.05, back + 0.03]);
        const banner = random.pick(['fairYellow', 'fairRed', 'fairCream'] as const);
        mesh.box(banner, [-half + 0.24, 1.95, back + 0.02], [half - 0.24, 2.06, back + 0.04]);
        for (let line = random.integer(0, 4); line > 0; line--) {
            const y = 1.35 + line * 0.1;
            const end = -half + 0.4 + random.range(0.3, 0.9);
            mesh.box('fairCream', [-half + 0.4, y, back + 0.035], [end, y + 0.02, back + 0.045]);
        }
        // A hot plate and a stack of paper trays at the other end.
        if (random.chance(0.4))
            for (let tray = 0; tray < random.integer(2, 5); tray++)
                mesh.box(
                    'plasticWhite',
                    [-half + 0.3, 0.95 + tray * 0.02, back + 0.2],
                    [-half + 0.6, 0.97 + tray * 0.02, back + 0.5],
                );
    },
    cans: (context, half, back) => {
        // Tin cans stacked in a pyramid on a shelf at the back, and a few already knocked down.
        const { mesh, random } = context;
        mesh.box('woodPanel', [-half + 0.3, 1.1, back + 0.02], [half - 0.3, 1.14, back + 0.5]);
        const base = random.integer(3, 5);
        const paint = random.pick(['fairRed', 'fairBlue', 'metalPaint', 'plasticYellow'] as const);
        for (let row = 0; row < base; row++)
            for (let can = 0; can < base - row; can++) {
                if (random.chance(0.07)) continue;

                const x = (can - (base - row - 1) / 2) * 0.13;
                mesh.cylinder(paint, [x, back + 0.28], 0.05, [1.14 + row * 0.13, 1.14 + row * 0.13 + 0.12], {
                    segments: 6,
                });
            }
        mesh.box('darkPaint', [-half + 0.25, 1.6, back + 0.01], [half - 0.25, 2.1, back + 0.03]);
        mesh.box(
            random.pick(['fairYellow', 'fairRed'] as const),
            [-half + 0.3, 1.85, back + 0.03],
            [half - 0.3, 2.0, back + 0.05],
        );
    },
    fortune: (context, half, back) => {
        // Curtains drawn across the back, a little round table and a ball under a cloth.
        const { mesh, random } = context;
        const curtain = random.pick(['velvet', 'fairBlue', 'fairTeal'] as const);
        mesh.box(curtain, [-half + 0.1, 0, back + 0.02], [-0.12, 2.3, back + 0.1]);
        mesh.box(curtain, [0.12, 0, back + 0.02], [half - 0.1, 2.3, back + 0.1]);
        mesh.box('gold', [-half + 0.1, 2.3, back + 0.02], [half - 0.1, 2.34, back + 0.12]);
        mesh.cylinder('fabricDark', [0, back + 0.55], 0.3, [0, 0.7], { segments: 8, topRadius: 0.3 });
        mesh.sphere('glass', [random.range(-0.1, 0.1), 0.86, back + 0.55], 0.14, 8);
    },
};

/** What was left on the left of a stall's counter: a cup, a dropped toy, a scrap of paper, or nothing. */
const counterLitter = (context: ChunkContext, half: number, front: number): void => {
    const { mesh, random } = context;
    const x = random.range(-half + 0.3, -0.25);
    const z = front - 0.12;
    switch (random.integer(0, 4)) {
        case 0:
            mesh.cylinder('plasticWhite', [x, z], 0.04, [1.05, 1.17], { topRadius: 0.05, segments: 6 });
            break;
        case 1:
            mesh.ellipsoid(
                random.pick(['fairRed', 'fairBlue', 'fairTeal'] as const),
                [x, 1.11, z],
                [0.12, 0.06, 0.09],
                [0, 1, 0],
                random.range(0, 3),
                6,
            );
            break;
        case 2:
            mesh.orientedBox('fairCream', [x, 1.056, z], [0.12, 0.012, 0.08], [0, random.range(-1, 1), 0]);
            break;
        case 3:
            mesh.box('metalDark', [x - 0.1, 1.05, z - 0.07], [x + 0.1, 1.09, z + 0.07]);
            mesh.cylinder('brass', [x, z], 0.03, [1.09, 1.15], { segments: 6 });
            break;
    }
};

/**
 * A booth `width` metres wide with its counter at +z, a striped awning sloping out over it and a fringe
 * of pennants along the awning's edge. Its shutter is up; there is no one behind the counter.
 */
export const addStall = (
    context: ChunkContext,
    placement: PropPlacement,
    width: number,
    options: { stripe: FairStripe; kind: StallKind },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const [back, front] = [-1, 0.7];
        mesh.box('fairFence', [-half, 0, back - 0.06], [half, 2.6, back]);
        for (const x of [-half, half - 0.06]) mesh.box('fairFence', [x, 0, back], [x + 0.06, 2.3, front]);
        mesh.box(options.stripe[0], [-half + 0.06, 0, front - 0.06], [half - 0.06, 1, front], ['bottom', 'e', 'w']);
        mesh.box('woodPanel', [-half - 0.02, 1, front - 0.3], [half + 0.02, 1.05, front + 0.05]);
        drawAwning(mesh, random, half, [back, front], options.stripe);
        // A shutter pulled partway down, or the awning poles' guy ropes left slack.
        if (random.chance(0.2)) {
            const drop = random.range(0.3, 0.8);
            mesh.box('metalPaint', [-half + 0.06, 2.3 - drop, front - 0.04], [half - 0.06, 2.3, front - 0.02]);
        }
        counterLitter(context, half, front);
        // The right of the counter is left clear.
        context.addSurface({ x0: -0.1, z0: front - 0.27, x1: half - 0.25, z1: front - 0.02 }, 1.05, 'counter');
        stallStock[options.kind](context, half, back);
        context.addBoxCollider({ x0: -half, z0: back - 0.06, x1: half, z1: front });
    });

/** A ticket booth: a little striped kiosk with a window at +z, a pointed, flat or domed roof, and a ledge at the window. */
export const addTicketBooth = (context: ChunkContext, placement: PropPlacement, stripe: FairStripe): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [paint, trim] = stripe;
        mesh.box(paint, [-0.7, 0, -0.7], [0.7, 1.05, 0.7], ['bottom']);
        mesh.box(trim, [-0.7, 1.05, -0.7], [0.7, 2.2, -0.62]);
        for (const x of [-0.7, 0.62]) mesh.box(trim, [x, 1.05, -0.62], [x + 0.08, 2.2, 0.7]);
        mesh.box('glass', [-0.62, 1.05, 0.66], [0.62, 2.1, 0.68]);
        const blind = random.pick([0, 0.3, 0.7]);
        if (blind > 0) mesh.box(trim, [-0.6, 2.1 - blind, 0.69], [0.6, 2.1, 0.7]);
        if (random.chance(0.3))
            mesh.orientedBox('plasticWhite', [0.3, 1.5, 0.705], [0.2, 0.26, 0.004], [0, 0, random.range(-0.3, 0.3)]);
        if (random.chance(0.3)) mesh.box('darkPaint', [-0.5, 1.25, 0.69], [-0.1, 1.9, 0.71]);
        mesh.box('darkPaint', [-0.2, 1.05, 0.69], [0.2, 1.15, 0.71]);
        const roof = random.weighted({ spire: 3, flat: 1.5, dome: 1.2 });
        if (roof === 'spire') {
            mesh.cylinder(paint, [0, 0], 1.08, [2.2, 3], { topRadius: 0.02, segments: 4 });
            mesh.sphere('gold', [0, 3.05, 0], 0.07, 8);
        } else if (roof === 'flat') {
            mesh.roundedBox(paint, [-0.85, 2.2, -0.85], [0.85, 2.32, 0.9], 0.02, 1);
            mesh.box(trim, [-0.85, 2.32, 0.86], [0.85, 2.4, 0.9]);
        } else mesh.ellipsoid(paint, [0, 2.2, 0], [0.85, 0.5, 0.85], [0, 1, 0], 0, 10);
        // A ledge at the window to pass tickets across, with a tray of change on it.
        const ledge = random.chance(0.6);
        if (ledge) {
            mesh.box('woodPanel', [-0.55, 1.0, 0.7], [0.55, 1.05, 0.95]);
            context.addSurface({ x0: -0.4, z0: 0.72, x1: 0.4, z1: 0.92 }, 1.05, 'counter');
        }
        context.addBoxCollider({ x0: -0.7, z0: -0.7, x1: 0.7, z1: ledge ? 0.95 : 0.7 });
    });

/** A dodgem car, nose at +z, its pole up to the ceiling grid at `pole` above the floor, its seat a place to leave things. */
export const addDodgem = (context: ChunkContext, placement: PropPlacement, paint: MaterialKey, pole: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const bumper: MaterialKey = random.pick(['rubber', 'rubber', 'metalDark', 'chrome'] as const);
        const seat: MaterialKey = random.pick([
            'fabricDark',
            'fabricDark',
            'velvet',
            'plasticRed',
            'fairBlue',
        ] as const);
        mesh.roundedBox(bumper, [-0.62, 0.02, -0.9], [0.62, 0.3, 0.9], 0.12, 2);
        mesh.roundedBox(paint, [-0.55, 0.3, -0.8], [0.55, 0.62, 0.75], 0.08, 1);
        // The racing stripe, a number, or a dent the paint has gone from.
        const mark = random.weighted({ stripe: 2, number: 1.5, plain: 2 });
        if (mark === 'stripe') mesh.box('plasticWhite', [-0.08, 0.618, -0.78], [0.08, 0.624, 0.7]);
        else if (mark === 'number') mesh.box('plasticWhite', [-0.12, 0.62, 0.5], [0.12, 0.625, 0.68]);
        mesh.box(seat, [-0.4, 0.62, -0.7], [0.4, 0.95, -0.55]);
        mesh.tube('metalDark', [0, 0.6, 0.3], [0, 0.85, 0.15], 0.015, 4);
        mesh.torus('rubber', [0, 0.87, 0.12], 0.14, 0.015, { axis: 'z', turn: 0 });
        const lean = random.range(-0.05, 0.05);
        if (random.chance(0.88)) mesh.tube('chrome', [0, 0.62, -0.75], [lean, pole, -0.75 + lean * 0.5], 0.018, 4);
        else mesh.tube('chrome', [0, 0.62, -0.75], [lean * 3, 0.62 + random.range(0.4, 1.2), -0.75], 0.018, 4);
        // A cushion on the seat, or the seat bare; either way the rest is clear.
        const cushion = random.chance(0.2);
        if (cushion) mesh.box(seat, [-0.4, 0.62, -0.55], [0.4, 0.66, 0.2]);
        else mesh.box('chrome', [-0.3, 0.32, 0.8], [0.3, 0.38, 0.9]);
        context.addSurface({ x0: -0.38, z0: -0.5, x1: 0.38, z1: -0.06 }, cushion ? 0.66 : 0.62, 'seat');
        context.addBoxCollider({ x0: -0.62, z0: -0.9, x1: 0.62, z1: 0.9 });
    });
