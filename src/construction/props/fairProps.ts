import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addBacklitPanel, type BacklitGlass } from '../elements/backlit';
import { stud, thinRing } from '../elements/fixings';
import { addGlow, glowColorOf } from '../elements/lighting';
import { addPropDoor, doorwayOnFace, type PaintedDoorway } from '../elements/paintedDoors';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';

/** The paint of a fairground, in a pair it is striped in. */
export type FairStripe = readonly [MaterialKey, MaterialKey];

export const fairStripes = [
    ['fairRed', 'fairCream'],
    ['fairBlue', 'fairCream'],
    ['fairTeal', 'fairYellow'],
    ['fairRed', 'fairYellow'],
] as const satisfies readonly FairStripe[];

/** The same paint where the rust has had it for decades: steel gone brown, a bright colour left in patches. */
export const rustStripes = [
    ['metalRust', 'fairYellow'],
    ['fairYellow', 'metalRust'],
    ['metalRust', 'fairBlue'],
    ['fairRed', 'metalRust'],
] as const satisfies readonly FairStripe[];

/** How a fair's lights burn: gone dark, warm bulbs that flicker, or coloured lamps chasing one another round. */
export type FairLights = 'dark' | 'bulbs' | 'neon';

/** The colours a fair at night runs its lamps in, three to a ride, each run lit in its turn. */
const neonRuns = [
    ['neonPink', 'neonCyan', 'neonAmber'],
    ['neonAmber', 'neonRed', 'neonWhite'],
    ['neonViolet', 'neonGreen', 'neonPink'],
    ['neonCyan', 'neonWhite', 'neonViolet'],
] as const satisfies readonly (readonly MaterialKey[])[];

/** One round of the chase, in seconds. Every lamp of the fair keeps the same time. */
const chaseSeconds = 1.2;

/**
 * Coloured lamps chasing one another round: `draw(slot, run, runs)` draws every `runs`th lamp from the
 * `run`th, in its colour and lit in its turn. The light thrown from `light` stays on, in the middle colour.
 */
const chase = (
    context: ChunkContext,
    light: Vec3,
    candela: number,
    draw: (slot: SlotInput, run: number, runs: number) => void,
): void => {
    const colours = context.random.pick(neonRuns);
    colours.forEach((material, run) => {
        const animation = {
            kind: 'blink',
            periodSeconds: chaseSeconds,
            duty: 0.7,
            phase: run / colours.length,
        } as const;
        draw({ material, animation }, run, colours.length);
    });
    context.addLight(light, { color: glowColorOf(colours[1]), candela, behavior: { kind: 'steady' } });
};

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
 * A string of festoon bulbs from `from` to `to`, sagging `sag` metres, lit as `lights` has them, a light
 * thrown from the middle. A dark string may carry paper lanterns or bunting instead.
 */
export const addFestoon = (context: ChunkContext, from: Vec3, to: Vec3, sag: number, lights: FairLights): void => {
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
    const kind = lights === 'dark' ? random.weighted({ bulbs: 4, lanterns: 1.5, bunting: 2 }) : 'bulbs';
    if (kind === 'bunting') {
        drawBunting(context, at, length);
        return;
    }
    const bulbs = Math.max(2, Math.round(length / (kind === 'lanterns' ? 1.1 : 0.7)));
    const middle = at(0.5);
    for (let bulb = 1; bulb < bulbs; bulb++) {
        const [x, y, z] = at(bulb / bulbs);
        if (kind === 'lanterns') {
            mesh.cylinder('metalDark', [x, z], 0.03, [y - 0.03, y - 0.005], { segments: 6 });
            mesh.tube('metalDark', [x, y - 0.01, z], [x, y - 0.04, z], 0.004, 3);
            thinRing(mesh, 'metalDark', [x, y - 0.27, z], 0.05, 'y');
        } else stud(mesh, 'brass', [x, y - 0.02, z], 0.03);
    }
    const points = Array.from({ length: bulbs - 1 }, (_, index): Vec3 => {
        const [x, y, z] = at((index + 1) / bulbs);
        return [x, y - (kind === 'lanterns' ? 0.14 : 0.07), z];
    });
    if (kind === 'lanterns') {
        const paper = random.pick(['fairRed', 'fairYellow', 'fairCream'] as const);
        for (const point of points) mesh.ellipsoid(paper, point, [0.1, 0.13, 0.1], [0, 1, 0], 0, 6);
        return;
    }
    bulbFringe(context, points, 0.035, lights, [middle[0], middle[1] - 0.3, middle[2]], 2.5);
};

/** A carousel horse on its pole, nose towards +x, its legs flung out mid-gallop, at saddle height `y`. */
const drawHorse = (
    context: ChunkContext,
    y: number,
    body: MaterialKey,
    saddle: MaterialKey,
    bare = false,
    toss = 0,
): void => {
    const { mesh } = context;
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
    detailHorse(context, y, body, bare, toss);
};

/** A carousel horse's gilt hooves, tail, mane, ears, eyes, bridle, reins, saddle horn and stirrups. */
const detailHorse = (context: ChunkContext, y: number, body: MaterialKey, bare: boolean, toss: number): void => {
    const { mesh } = context;
    const head: Vec3 = [0.58 + toss * 0.04, y + 0.38 + toss * 0.06, 0];
    mesh.taperedTube('darkPaint', [0.27, y + 0.1, 0], [0.5, y + 0.43 + toss * 0.06, 0], [0.035, 0.02], 4);
    for (const [x, reach] of [
        [0.26, 0.45],
        [-0.28, -0.45],
    ] as Vec2[])
        for (const z of [-0.08, 0.08]) stud(mesh, 'gold', [x + reach, y - 0.39, z], 0.06);
    for (const strand of [-0.02, 0.02])
        mesh.taperedTube('darkPaint', [-0.4, y + 0.06, strand], [-0.66, y - 0.32, strand * 2], [0.02, 0.008], 4);
    for (const z of [-0.035, 0.035])
        mesh.taperedTube(
            body,
            [head[0] - 0.06, head[1] + 0.05, z],
            [head[0] - 0.08, head[1] + 0.13, z],
            [0.02, 0.004],
            4,
        );
    stud(mesh, bare ? 'metalDark' : 'gold', [head[0] + 0.1, head[1] - 0.02, 0], 0.07);
    context.withDetail(
        'horse',
        () => {
            for (const z of [-0.068, 0.068]) stud(mesh, 'darkPaint', [head[0] + 0.03, head[1] + 0.03, z], 0.024);
            if (bare) return;

            mesh.tube('gold', [head[0] + 0.1, head[1] - 0.04, 0.05], [0.12, y + 0.17, 0.12], 0.004, 3);
            mesh.tube('gold', [head[0] + 0.1, head[1] - 0.04, -0.05], [0.12, y + 0.17, -0.12], 0.004, 3);
            mesh.box('gold', [0.1, y + 0.2, -0.04], [0.14, y + 0.27, 0.04]);
            for (const z of [-0.17, 0.17]) {
                mesh.tube('gold', [0, y + 0.14, z], [0.02, y - 0.12, z * 1.1], 0.004, 3);
                thinRing(mesh, 'gold', [0.02, y - 0.13, z * 1.1], 0.03, 'z');
            }
        },
        true,
    );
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
    detailChariot(context, rise, paint, trim);
};

/** A chariot's scrolled arm ends, gilt crest, rim moulding, buttoned back and the wheels it rides on. */
const detailChariot = (context: ChunkContext, rise: number, paint: MaterialKey, trim: MaterialKey): void => {
    const { mesh } = context;
    for (const z of [-0.34, 0.34]) {
        thinRing(mesh, 'gold', [0.42, rise + 0.34, z], 0.05, 'z');
        thinRing(mesh, 'gold', [-0.38, rise + 0.72, z * 0.5], 0.06, 'z');
        mesh.box('gold', [-0.5, rise + 0.08, z - 0.035], [0.4, rise + 0.1, z + 0.035]);
        thinRing(mesh, 'metalDark', [-0.3, rise - 0.05, z], 0.11, 'z');
        thinRing(mesh, 'metalDark', [0.3, rise - 0.05, z], 0.11, 'z');
    }
    mesh.ellipsoid('gold', [-0.44, rise + 0.7, 0], [0.06, 0.1, 0.2], [0, 1, 0], 0, 6);
    mesh.box(trim, [-0.52, rise - 0.02, -0.36], [0.52, rise + 0.01, 0.36]);
    mesh.box(paint, [-0.5, rise - 0.1, -0.3], [0.5, rise - 0.02, 0.3]);
    context.withDetail(
        'chariot',
        () => {
            for (const z of [-0.2, 0, 0.2]) stud(mesh, 'gold', [-0.375, rise + 0.28, z], 0.0256);
            for (const z of [-0.2, 0, 0.2]) stud(mesh, 'gold', [-0.375, rise + 0.42, z], 0.0256);
        },
        true,
    );
};

/** Bulbs at `points`, `radius` across, lit as `lights` has them, one light of `candela` thrown from `light`. */
export const bulbFringe = (
    context: ChunkContext,
    points: readonly Vec3[],
    radius: number,
    lights: FairLights,
    light: Vec3,
    candela = 4,
): void => {
    const draw = (slot: SlotInput, run = 0, runs = 1) => {
        for (let index = run; index < points.length; index += runs) context.mesh.sphere(slot, points[index], radius, 5);
    };
    if (lights === 'neon') chase(context, light, candela, draw);
    else if (lights === 'bulbs')
        addGlow(context, 'bulbWarm', { behavior: { kind: 'flicker' }, lightPosition: light, candela }, (slot) =>
            draw(slot),
        );
    else draw('deadBulb');
};

/** The cupola on top of a carousel's canopy, its crown at `peak`, and the gilt finial over it. */
const drawCupola = (
    mesh: MeshBatcher,
    radius: number,
    peak: number,
    [paint, trim]: readonly [MaterialKey, MaterialKey],
): void => {
    mesh.cylinder(trim, [0, 0], radius * 0.14, [peak - 0.1, peak + 0.35], { segments: 12 });
    mesh.lathe(
        paint,
        [0, peak + 0.35, 0],
        [
            [radius * 0.17, 0],
            [radius * 0.15, 0.12],
            [radius * 0.07, 0.3],
            [0.03, 0.45],
            [0, 0.5],
        ],
        12,
    );
    mesh.tube('gold', [0, peak + 0.8, 0], [0, peak + 1.25, 0], 0.02, 5);
    mesh.sphere('gold', [0, peak + 1.05, 0], 0.07, 8);
    thinRing(mesh, 'gold', [0, peak + 0.35, 0], radius * 0.15, 'y');
    thinRing(mesh, 'gold', [0, peak - 0.1, 0], radius * 0.14, 'y');
    thinRing(mesh, 'gold', [0, peak + 0.6, 0], 0.045, 'y');
    stud(mesh, 'gold', [0, peak + 1.3, 0], 0.048);
};

/** A cone's normal at `angle`, for a surface falling `slope` metres outwards for every metre up; `sign` -1 for its underside. */
const coneNormal = (angle: number, slope: number, sign: 1 | -1): Vec3 => {
    const length = Math.hypot(slope, 1) * sign;
    return [(Math.cos(angle) * slope) / length, 1 / length, (Math.sin(angle) * slope) / length];
};

/**
 * The canopy's cloth between `rings` (`[radius, height]`, from the rim inwards), in `stripes` alternating
 * panels, both faces drawn, leaving out the panel `torn`.
 */
const canopyCloth = (
    mesh: MeshBatcher,
    rings: readonly Vec2[],
    [paint, trim]: readonly [MaterialKey, MaterialKey],
    stripes: number,
    torn: number,
): void => {
    const slices = Math.max(1, Math.round(mesh.segments(48, 16) / stripes));
    const segments = stripes * slices;
    for (let index = 0; index < segments; index++) {
        const stripe = Math.floor(index / slices);
        if (stripe === torn) continue;

        const material = stripe % 2 ? trim : paint;
        const [a, b] = [index, index + 1].map((step) => (step / segments) * Math.PI * 2);
        for (let ring = 0; ring + 1 < rings.length; ring++) {
            const [[r0, y0], [r1, y1]] = [rings[ring], rings[ring + 1]];
            const slope = (y1 - y0) / (r0 - r1);
            const [outerA, outerB, innerB, innerA] = [
                onCircle(a, r0, y0),
                onCircle(b, r0, y0),
                onCircle(b, r1, y1),
                onCircle(a, r1, y1),
            ];
            const [upA, upB] = [coneNormal(a, slope, 1), coneNormal(b, slope, 1)];
            const [downA, downB] = [coneNormal(a, slope, -1), coneNormal(b, slope, -1)];
            mesh.smoothQuad(material, [outerA, innerA, innerB, outerB], [upA, upA, upB, upB]);
            mesh.smoothQuad(material, [outerA, outerB, innerB, innerA], [downA, downB, downB, downA]);
        }
    }
};

/**
 * A carousel's striped canopy, `radius` wide with its rim at `height`: a tent sagging a little between its
 * ribs up to a cupola and finial, its scalloped valance, and one panel torn loose and hanging when `torn`.
 */
const drawCanopy = (
    context: ChunkContext,
    radius: number,
    height: number,
    stripe: readonly [MaterialKey, MaterialKey],
    torn = false,
): void => {
    const { mesh, random } = context;
    const [paint, trim] = stripe;
    const stripes = 16;
    const peak = height + radius * 0.38;
    const tornStripe = torn ? random.integer(0, stripes - 1) : -1;
    // Three rings from the rim in to the cupola, the middle one sagging below the straight line.
    canopyCloth(
        mesh,
        [
            [radius, height],
            [radius * 0.55, height + radius * 0.38 * 0.38],
            [radius * 0.12, peak],
        ],
        stripe,
        stripes,
        tornStripe,
    );
    for (let index = 0; index < stripes; index++) {
        const angle = ((index + 0.5) / stripes) * Math.PI * 2;
        const middle = onCircle(angle, radius, height);
        const width = (radius * Math.PI * 2) / stripes;
        if (index === tornStripe)
            // The torn panel hangs from the rim by a corner.
            mesh.orientedBox(
                index % 2 ? trim : paint,
                [middle[0], height - 0.9, middle[2]],
                [width, 1.6, 0.012],
                [0.15, Math.PI / 2 - angle, 0.35],
            );
        else
            mesh.orientedBox(
                index % 2 ? paint : trim,
                [middle[0], height - 0.18, middle[2]],
                [width, 0.36, 0.02],
                [0, Math.PI / 2 - angle, 0],
            );
    }
    drawCupola(mesh, radius, peak, stripe);
    detailCanopy(context, radius, height, peak, tornStripe);
};

/** A canopy's gilt ribs along every seam, a cord round its rim, tassels at the valance points and a ring where it meets the cupola. */
const detailCanopy = (context: ChunkContext, radius: number, height: number, peak: number, torn: number): void => {
    const { mesh } = context;
    const ribs = 16;
    for (let index = 0; index < ribs; index++) {
        const angle = (index / ribs) * Math.PI * 2;
        const middle = height + (peak - height) * 0.38;
        mesh.tube(
            'gold',
            onCircle(angle, radius, height + 0.02),
            onCircle(angle, radius * 0.55, middle + 0.02),
            0.012,
            3,
        );
        mesh.tube(
            'gold',
            onCircle(angle, radius * 0.55, middle + 0.02),
            onCircle(angle, radius * 0.12, peak + 0.02),
            0.012,
            3,
        );
        if (index === torn) continue;

        const [x, , z] = onCircle(angle, radius, 0);
        mesh.tube('gold', [x, height - 0.36, z], [x, height - 0.46, z], 0.005, 3);
        stud(mesh, 'gold', [x, height - 0.49, z], 0.04);
    }
    thinRing(mesh, 'gold', [0, height - 0.02, 0], radius, 'y');
    thinRing(mesh, 'gold', [0, peak, 0], radius * 0.13, 'y');
};

/**
 * The rounding boards: a band of carved panels round the canopy's rim, a mirror in each, the gilding gone
 * dull and a board or two fallen out.
 */
const drawRoundingBoards = (context: ChunkContext, radius: number, height: number, [paint, trim]: FairStripe): void => {
    const { mesh, random } = context;
    const boards = 16;
    for (let board = 0; board < boards; board++) {
        if (random.chance(0.08)) continue;

        const angle = ((board + 0.5) / boards) * Math.PI * 2;
        const [x, , z] = onCircle(angle, radius, 0);
        const width = (radius * Math.PI * 2) / boards;
        const yaw = Math.PI / 2 - angle;
        mesh.orientedBox(board % 2 ? paint : trim, [x, height - 0.65, z], [width + 0.01, 0.55, 0.04], [0, yaw, 0]);
        mesh.orientedBox('gold', [x, height - 0.36, z], [width + 0.02, 0.05, 0.06], [0, yaw, 0]);
        const [mx, , mz] = onCircle(angle, radius + 0.025, 0);
        mesh.ellipsoid(
            random.chance(0.15) ? 'darkWindow' : 'chrome',
            [mx, height - 0.65, mz],
            [0.16, 0.19, 0.012],
            [0, 1, 0],
            -yaw,
            8,
        );
        const [fx, , fz] = onCircle(angle, radius + 0.05, 0);
        mesh.orientedBox('gold', [fx, height - 0.65, fz], [0.34, 0.4, 0.008], [0, yaw, 0]);
        mesh.orientedBox('gold', [x, height - 0.93, z], [width + 0.02, 0.04, 0.055], [0, yaw, 0]);
        mesh.orientedBox('gold', [fx, height - 0.52, fz], [0.05, 0.05, 0.02], [0, yaw, Math.PI / 4]);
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
        mesh.cylinder('metalDark', [x, z], 0.06, [deck, deck + 0.03], { segments: 8 });
        mesh.cylinder('metalDark', [x, z], 0.05, [canopy - 0.04, canopy], { segments: 8 });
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
                    : drawHorse(context, saddleHeight, body, saddle, random.chance(0.15), random.range(-1, 1)),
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
    options: { stripe: FairStripe; lights: FairLights },
): void =>
    context.withFrame({ position: center, turns: 0 }, () => {
        const { mesh, random } = context;
        context.addEmitter('carousel', [0, 2, 0]);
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
            { segments: 24 },
        );
        mesh.cylinder(paint, [0, 0], drum + 0.05, [canopy - 0.5, canopy], { segments: 12 });
        context.addCircleCollider([0, 0], drum + 0.05, { bottom: deck - 0.5 });
        drawCanopy(context, radius + 0.15, canopy, options.stripe, random.chance(0.4));
        drawRoundingBoards(context, radius + 0.05, canopy, options.stripe);
        const rim = Array.from({ length: 16 }, (_, index) =>
            onCircle((index / 16) * Math.PI * 2, radius + 0.15, canopy - 0.38),
        );
        bulbFringe(context, rim, 0.04, options.lights, [0, canopy - 0.8, radius * 0.6]);
        drawHorses(context, radius - 0.55, [deck, canopy], [paint, trim, 'gold', 'velvet']);
        detailCarousel(context, radius, deck, canopy, options.stripe);
    });

/** A carousel's gilt deck edge, inlaid floor rings, the drum's mirror panels and crown, its step and its operator's panel. */
const detailCarousel = (
    context: ChunkContext,
    radius: number,
    deck: number,
    canopy: number,
    [, trim]: FairStripe,
): void => {
    const { mesh } = context;
    const drum = radius * 0.28;
    thinRing(mesh, 'gold', [0, deck + 0.005, 0], radius - 0.02, 'y');
    thinRing(mesh, trim, [0, deck + 0.004, 0], radius * 0.62, 'y');
    thinRing(mesh, 'gold', [0, deck + 0.004, 0], drum + 0.1, 'y');
    thinRing(mesh, 'gold', [0, deck + 0.02, 0], drum + 0.01, 'y');
    thinRing(mesh, 'gold', [0, canopy - 0.5, 0], drum + 0.05, 'y');
    thinRing(mesh, 'gold', [0, canopy - 0.02, 0], drum + 0.05, 'y');
    const panels = 10;
    for (let panel = 0; panel < panels; panel++) {
        const angle = ((panel + 0.5) / panels) * Math.PI * 2;
        const [x, , z] = onCircle(angle, drum + 0.01, 0);
        const yaw = Math.PI / 2 - angle;
        const width = ((drum * Math.PI * 2) / panels) * 0.7;
        mesh.orientedBox(
            panel % 2 ? 'chrome' : 'darkWindow',
            [x, (deck + canopy - 0.5) / 2 + 0.1, z],
            [width, canopy - 0.5 - deck - 0.4, 0.012],
            [0, yaw, 0],
        );
        mesh.orientedBox('gold', [x, deck + 0.35, z], [width + 0.05, 0.04, 0.02], [0, yaw, 0]);
        mesh.orientedBox('gold', [x, canopy - 0.62, z], [width + 0.05, 0.04, 0.02], [0, yaw, 0]);
    }
};

/** How a gondola hangs: still, stuck askew on a seized pivot, or gone, with only its yoke and a broken chain left. */
type GondolaState = 'hanging' | 'askew' | 'gone';

/**
 * A gondola hanging from its pivot at the origin, the wheel's axle along z: a rounded tub with benches
 * facing each other under a scalloped canopy, slung from a yoke.
 */
const drawGondola = (
    context: ChunkContext,
    [paint, trim]: readonly [MaterialKey, MaterialKey],
    state: GondolaState,
): void => {
    const { mesh, random } = context;
    const roof = -0.45;
    const rim = -1.25;
    const floor = -1.75;
    const steel: MaterialKey = random.chance(0.3) ? 'metalRust' : 'metalDark';
    // The yoke: two arms down from the pivot to the canopy's crown, braced across.
    for (const z of [-0.42, 0.42]) mesh.tube(steel, [0, 0, z * 0.6], [0, roof + 0.05, z], 0.022, 5);
    mesh.tube(steel, [0, roof + 0.2, -0.42], [0, roof + 0.2, 0.42], 0.018, 4);
    if (state === 'gone') {
        // A length of chain hanging from where the car was.
        mesh.tube(steel, [0, roof + 0.05, 0.4], [0.05, roof - random.range(0.4, 0.9), 0.38], 0.012, 3);
        return;
    }
    mesh.lathe(
        paint,
        [0, roof - 0.12, 0],
        [
            [0.72, 0],
            [0.66, 0.08],
            [0.42, 0.2],
            [0.08, 0.27],
            [0, 0.28],
        ],
        mesh.segments(14, 6),
    );
    const scallops = mesh.segments(12, 6);
    for (let index = 0; index < scallops; index++) {
        if (random.chance(0.1)) continue;

        const angle = (index / scallops) * Math.PI * 2;
        mesh.orientedBox(
            index % 2 ? trim : paint,
            [Math.cos(angle) * 0.7, roof - 0.2, Math.sin(angle) * 0.7],
            [0.36, 0.16, 0.015],
            [0, Math.PI / 2 - angle, 0],
        );
    }
    mesh.sphere('gold', [0, roof + 0.2, 0], 0.05, 6);
    // Four posts from the tub's rim up to the canopy.
    for (const x of [-0.5, 0.5])
        for (const z of [-0.42, 0.42]) {
            if (random.chance(0.06)) continue;

            mesh.tube(trim, [x, rim, z], [x * 0.9, roof - 0.18, z * 0.9], 0.018, 4);
        }
    mesh.roundedBox(paint, [-0.6, floor, -0.5], [0.6, rim, 0.5], 0.14, 2);
    mesh.roundedBox(trim, [-0.63, rim - 0.06, -0.53], [0.63, rim + 0.02, 0.53], 0.04, 1);
    for (const x of [-0.42, 0.42]) {
        mesh.box('fabricDark', [x - 0.12, floor + 0.08, -0.42], [x + 0.12, rim - 0.12, 0.42]);
        mesh.box(trim, [x * 1.25 - 0.03, rim - 0.12, -0.42], [x * 1.25 + 0.03, rim + 0.3, 0.42]);
    }
    // The gate across the open side, swung loose on some.
    mesh.tube('chrome', [0.58, rim + 0.25, -0.42], [0.58, rim + 0.25, random.chance(0.25) ? 0.1 : 0.42], 0.015, 4);
    detailGondola(context, paint, trim, steel, roof, rim, floor);
};

/** A gondola's pivot bearing, hanger plates, rivet band, window bead, footplate, lap bar and the bell on its canopy. */
const detailGondola = (
    context: ChunkContext,
    paint: MaterialKey,
    trim: MaterialKey,
    steel: MaterialKey,
    roof: number,
    rim: number,
    floor: number,
): void => {
    const { mesh } = context;
    mesh.cylinder(steel, [0, 0], 0.06, [-0.04, 0.04], { segments: 8 });
};

/**
 * One A-frame of the wheel at `z`: two legs splayed from concrete footings to the bearing at `hub`, ties
 * and crossed braces between them, a ladder up one, the paint gone to rust in places and creepers up the
 * feet.
 */
const drawWheelFrame = (context: ChunkContext, radius: number, hub: number, z: number, steel: MaterialKey): void => {
    const { mesh, random } = context;
    const spread = radius * 0.55;
    const sign = Math.sign(z);
    const leg = (side: number, height: number): Vec3 => {
        const t = height / hub;
        return [side * spread * (1 - t), height, z * (1 - t) + sign * 1.05 * t];
    };
    for (const side of [-1, 1]) {
        mesh.taperedTube(
            random.chance(0.25) ? 'metalRust' : steel,
            leg(side, -0.1),
            leg(side, hub - 0.15),
            [0.17, 0.11],
            8,
        );
        mesh.box('concrete', [side * spread - 0.35, -0.3, z - 0.35], [side * spread + 0.35, 0.15, z + 0.35]);
        context.addCircleCollider([side * spread, z], 0.38);
    }
    const ties = [0.32, 0.5, 0.68].map((fraction) => fraction * hub);
    for (const [index, height] of ties.entries()) {
        mesh.tube(steel, leg(-1, height), leg(1, height), 0.05, 6);
        const next = ties[index + 1] ?? hub * 0.84;
        mesh.tube(random.chance(0.3) ? 'metalRust' : steel, leg(-1, height), leg(1, next), 0.03, 4);
        mesh.tube(steel, leg(1, height), leg(-1, next), 0.03, 4);
    }
    mesh.box('metalDark', [-0.3, hub - 0.35, sign * 1.05 - 0.25], [0.3, hub + 0.25, sign * 1.05 + 0.25]);
    detailWheelFrame(context, spread, hub, z, leg);
    // A ladder up the near leg, its rungs a hand's breadth off it.
    const ladder = (height: number, offset: number): Vec3 => {
        const [x, y, depth] = leg(-1, height);
        return [x + 0.25, y, depth + offset];
    };
    for (const offset of [-0.18, 0.18])
        mesh.tube('metalDark', ladder(0.2, offset), ladder(hub * 0.8, offset), 0.015, 4);
    for (let height = 0.45; height < hub * 0.8; height += 0.32) {
        if (random.chance(0.06)) continue;

        mesh.tube('metalDark', ladder(height, -0.18), ladder(height, 0.18), 0.012, 3);
    }
    // Creepers up a foot or two of the legs.
    for (const side of [-1, 1]) {
        if (!random.chance(0.6)) continue;

        const reach = random.range(0.8, 2.6);
        for (let height = 0.1; height < reach; height += random.range(0.18, 0.3)) {
            const [x, y, depth] = leg(side, height);
            const size = 0.24 * (1 - height / reach) + 0.08;
            mesh.ellipsoid(
                'foliageDark',
                [x + random.range(-0.1, 0.1), y, depth + random.range(-0.1, 0.1)],
                [size, size * 0.8, size],
                [0, 1, 0],
                random.range(0, 3),
                5,
            );
        }
    }
};

/** The anchor plates, bolts and gusset plates of a wheel's A-frame, and the bearing housing at its top. */
const detailWheelFrame = (
    context: ChunkContext,
    spread: number,
    hub: number,
    z: number,
    leg: (side: number, height: number) => Vec3,
): void => {
    const { mesh } = context;
    const sign = Math.sign(z);
    for (const side of [-1, 1]) {
        for (const height of [hub * 0.32, hub * 0.5, hub * 0.68]) {
            const [x, y, depth] = leg(side, height);
            mesh.box('metalDark', [x - 0.12, y - 0.03, depth - 0.1], [x + 0.12, y + 0.03, depth + 0.1]);
        }
    }
    mesh.box('metalPaint', [-0.4, hub + 0.25, sign * 1.05 - 0.3], [0.4, hub + 0.3, sign * 1.05 + 0.3]);
    mesh.cylinder('chrome', [0, sign * 1.05], 0.14, [hub - 0.5, hub - 0.35], { segments: 8 });
    context.withDetail(
        'wheelframe',
        () => {
            for (const side of [-1, 1])
                for (const dx of [-0.15, 0, 0.15])
                    stud(mesh, 'chrome', [dx, hub + 0.34, sign * 1.05 + side * 0.22], 0.0256);
        },
        true,
    );
};

/**
 * A gondola that came down and lies where it fell behind the wheel, tipped on its side, the canopy
 * crumpled under it. It stops whoever walks into it.
 */
const fallenGondola = (context: ChunkContext, colours: readonly [MaterialKey, MaterialKey], at: Vec2): void => {
    const chunkRect = context.mesh.toChunkRect(rectAround(at, 1.4, 1.1));
    if (!context.isClear(chunkRect) || !context.placement.claim(chunkRect)) return;

    const { mesh, random } = context;
    const tilt = random.range(1.1, 1.5);
    mesh.withFrame(
        { position: at, turns: 0, pose: { yaw: random.range(-0.6, 0.6), roll: tilt } },
        () => mesh.withFrame({ position: [0, 0], turns: 0 }, () => drawGondola(context, colours, 'hanging'), 1.2),
        0.55,
    );
    context.addBoxCollider(rectAround(at, 1, 0.7), { top: 1.4 });
};

/** A big wheel's layout: its rim's radius, its axle's height, its spokes and how far round it stopped. */
type WheelShape = { radius: number; hub: number; spokes: number; turn: number };

/** A point `distance` from the axle at `angle`, `z` along it. */
const wheelPoint = ({ hub }: WheelShape, angle: number, distance: number, z: number): Vec3 => [
    Math.cos(angle) * distance,
    hub + Math.sin(angle) * distance,
    z,
];

const spokeAngle = ({ spokes, turn }: WheelShape, index: number): number => turn + (index / spokes) * Math.PI * 2;

/**
 * The wheel itself in `frame` paint: twin rims either side, each an outer and an inner ring trussed
 * together, spokes from flanged hubs with tension rods crossing them, and ties between the rims.
 */
const drawWheel = (context: ChunkContext, wheel: WheelShape, frame: MaterialKey, trim: MaterialKey): void => {
    const { mesh } = context;
    const { radius, hub, spokes, turn } = wheel;
    const around = Math.max(spokes * 2, mesh.segments(48, 24));
    const inner = radius * 0.86;
    const point = (angle: number, distance: number, z: number) => wheelPoint(wheel, angle, distance, z);
    for (const z of [-0.7, 0.7]) {
        for (const distance of [radius, inner])
            tubeLoop(
                mesh,
                frame,
                Array.from({ length: around }, (_, index) => point(turn + (index / around) * Math.PI * 2, distance, z)),
                distance === radius ? 0.07 : 0.05,
            );
        const panels = spokes * 3;
        for (let panel = 0; panel < panels; panel++) {
            const [a, b] = [panel, panel + 1].map((step) => turn + (step / panels) * Math.PI * 2);
            mesh.tube(
                frame,
                point(a, panel % 2 ? inner : radius, z),
                point(b, panel % 2 ? radius : inner, z),
                0.025,
                4,
            );
        }
        for (let spoke = 0; spoke < spokes; spoke++) {
            const angle = spokeAngle(wheel, spoke);
            mesh.tube(frame, point(angle, 0.4, z * 0.65), point(angle, inner, z), 0.04, 5);
            mesh.tube(
                'metalDark',
                point(angle + Math.PI / spokes, 0.4, z * 0.65),
                point(angle - Math.PI / spokes, inner, z),
                0.012,
                3,
            );
        }
        mesh.torus(trim, [0, hub, z * 0.65], 0.42, 0.06, { axis: 'z' });
    }
    // Ties between the rims at every spoke, which the gondolas' pivots run through.
    for (let spoke = 0; spoke < spokes; spoke++)
        for (const distance of [radius, inner])
            mesh.tube(
                frame,
                point(spokeAngle(wheel, spoke), distance, -0.7),
                point(spokeAngle(wheel, spoke), distance, 0.7),
                0.03,
                4,
            );
    mesh.tube(trim, [0, hub, -1.15], [0, hub, 1.15], 0.2, 12, true);
    mesh.tube('metalDark', [0, hub, -1.35], [0, hub, 1.35], 0.08, 8, true);
    for (const z of [-1.2, 1.2]) thinRing(mesh, 'metalDark', [0, hub, z], 0.22, 'z');
};

/**
 * A gondola at every spoke, hanging still, stuck askew or gone, in the colours `colours` gives. The low
 * ones stop whoever walks into them, and the still ones offer their floor to leave things on.
 */
const hangGondolas = (
    context: ChunkContext,
    wheel: WheelShape,
    gone: number,
    colours: (index: number) => readonly [MaterialKey, MaterialKey],
): void => {
    const { mesh, random } = context;
    for (let index = 0; index < wheel.spokes; index++) {
        const [x, y] = wheelPoint(wheel, spokeAngle(wheel, index), wheel.radius, 0);
        const state: GondolaState =
            index === gone && random.chance(0.6) ? 'gone' : random.chance(0.18) ? 'askew' : 'hanging';
        const swing = state === 'askew' ? random.range(0.25, 0.6) * random.pick([-1, 1]) : random.range(-0.03, 0.03);
        mesh.withFrame(
            { position: [x, 0], turns: 0, pose: { roll: swing } },
            () => drawGondola(context, colours(index), state),
            y,
        );
        if (state === 'gone' || y - 1.75 > 1.6) continue;

        if (state === 'hanging')
            context.addSurface({ x0: x - 0.3, z0: -0.38, x1: x + 0.3, z1: 0.38 }, y - 1.67, 'table');
        context.addBoxCollider({ x0: x - 0.62, z0: -0.52, x1: x + 0.62, z1: 0.52 }, { bottom: y - 2.3, top: y - 0.4 });
    }
};

/**
 * A big wheel `radius` metres across standing in the plane of local x, on braced A-frames either side: its
 * twin rims trussed together and hung with bulbs, crossed spokes on a flanged hub, and gondolas hanging
 * still, a few stuck askew, one gone and one lying fallen behind it. The lowest is at its boarding deck.
 */
export const addFerrisWheel = (
    context: ChunkContext,
    placement: PropPlacement,
    radius: number,
    options: {
        stripe: FairStripe;
        lights: FairLights;
        rusted: boolean;
        /** How far a great wheel is raised over the ground, to be walked under: none boards at its foot. */
        lift?: number;
    },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [paint, trim] = options.stripe;
        const lift = options.lift ?? 0;
        const wheel: WheelShape = {
            radius,
            hub: radius + 2.1 + lift,
            spokes: lift ? 16 : random.pick([8, 10, 12, 12, 14]),
            turn: random.range(0, Math.PI * 2),
        };
        const frame = random.pick(['metalPaint', 'metalPaint', 'plasticWhite', 'fairCream'] as const);
        drawWheel(context, wheel, options.rusted ? 'metalRust' : frame, trim);
        for (const z of [-1.7, 1.7])
            drawWheelFrame(context, radius, wheel.hub, z, options.rusted ? 'metalRust' : 'metalPaint');
        const gone = random.integer(0, wheel.spokes - 1);
        const colours = (index: number): readonly [MaterialKey, MaterialKey] =>
            random.chance(0.15) ? ['metalPaint', trim] : index % 2 ? [paint, trim] : [trim, paint];
        hangGondolas(context, wheel, gone, colours);
        // The bulbs round the rim, the ones knocked out of their sockets missing.
        const bulbs = Array.from({ length: wheel.spokes * 4 }, (_, index) =>
            wheelPoint(wheel, wheel.turn + (index / (wheel.spokes * 4)) * Math.PI * 2, radius + 0.1, 0.82),
        ).filter(() => !random.chance(0.12));
        bulbFringe(context, bulbs, 0.05, options.lights, [0, wheel.hub, 1.6], 6);
        if (lift) return;

        // The boarding deck, one step up, with a rail at either end.
        mesh.box('woodPanel', [-1.5, 0, 1.05], [1.5, 0.18, 2], ['bottom']);
        mesh.box('metalDark', [-1.55, -0.1, 1.02], [1.55, 0.16, 1.07]);
        for (const x of [-1.5, 1.5]) {
            mesh.tube('metalPaint', [x, 0.18, 1.1], [x, 1.1, 1.1], 0.025, 5);
            mesh.tube('metalPaint', [x, 0.18, 1.95], [x, 1.1, 1.95], 0.025, 5);
            mesh.tube('metalPaint', [x, 1.1, 1.1], [x, 1.1, 1.95], 0.025, 5);
        }
        context.addFloorRegion({ x0: -1.5, z0: 1.05, x1: 1.5, z1: 2 }, 0.18);
        if (random.chance(0.6))
            fallenGondola(context, colours(gone), [random.range(-radius * 0.5, radius * 0.5), -random.range(2.9, 3.6)]);
    });

/** What a stall still holds: soft toys for prizes, balloons for darts, a food counter, a pyramid of cans, or a fortune-teller's curtain. */
export type StallKind = 'prizes' | 'darts' | 'food' | 'cans' | 'fortune' | 'coconuts' | 'hoopla' | 'shooting';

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

/** Coconuts on cups along a rail, a sheet of canvas behind to catch the misses. */
const stockCoconuts = (context: ChunkContext, half: number, back: number): void => {
    const { mesh, random } = context;
    mesh.box('fairCanvasBlue', [-half + 0.1, 0.5, back + 0.02], [half - 0.1, 2.2, back + 0.05]);
    for (const [y, inset] of [
        [1.1, 0.3],
        [1.45, 0.5],
    ] as Vec2[]) {
        mesh.box('woodPanel', [-half + inset, y, back + 0.1], [half - inset, y + 0.04, back + 0.5]);
        for (let x = -half + inset + 0.15; x < half - inset - 0.1; x += 0.3) {
            mesh.cylinder('metalDark', [x, back + 0.3], 0.045, [y + 0.04, y + 0.12], { topRadius: 0.06, segments: 6 });
            if (random.chance(0.25)) continue;

            mesh.sphere('bark', [x, y + 0.2, back + 0.3], 0.09, 6);
        }
    }
};

/** Pegs on a board with a few wooden rings left hanging on them, and a basket of the rest. */
const stockHoopla = (context: ChunkContext, half: number, back: number): void => {
    const { mesh, random } = context;
    mesh.box('woodPanel', [-half + 0.2, 0.9, back + 0.1], [half - 0.2, 1, back + 0.9]);
    for (let x = -half + 0.4; x < half - 0.3; x += 0.34)
        for (let z = back + 0.25; z < back + 0.8; z += 0.28) {
            const prize = random.pick(['fairRed', 'fairBlue', 'fairYellow', 'fairCream', 'fairTeal'] as const);
            mesh.box(prize, [x - 0.07, 1, z - 0.07], [x + 0.07, 1.14, z + 0.07]);
            mesh.tube('metalDark', [x, 1.14, z], [x, 1.3, z], 0.006, 3);
            if (random.chance(0.12)) mesh.torus('woodPanel', [x, 1.16, z], 0.07, 0.012, { axis: 'y' });
        }
    mesh.box('fairCream', [-half + 0.2, 1.7, back + 0.01], [half - 0.2, 2.2, back + 0.03]);
};

/** A row of tin ducks sliding along a rail, painted in turn, a few knocked flat. */
const stockShooting = (context: ChunkContext, half: number, back: number): void => {
    const { mesh, random } = context;
    mesh.box('fairSoot', [-half + 0.1, 0.8, back + 0.02], [half - 0.1, 2.15, back + 0.06]);
    for (const y of [1.15, 1.55, 1.9]) {
        mesh.box('metalDark', [-half + 0.2, y - 0.02, back + 0.12], [half - 0.2, y, back + 0.2]);
        for (let x = -half + 0.35; x < half - 0.3; x += random.range(0.3, 0.4)) {
            if (random.chance(0.15)) continue;

            const paint = random.pick(['fairYellow', 'fairRed', 'fairCream', 'fairTeal'] as const);
            mesh.ellipsoid(paint, [x, y + 0.08, back + 0.16], [0.08, 0.07, 0.025], [0, 1, 0], 0, 6);
            mesh.sphere(paint, [x + 0.07, y + 0.17, back + 0.16], 0.04, 5);
        }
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
    coconuts: stockCoconuts,
    hoopla: stockHoopla,
    shooting: stockShooting,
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
 * of pennants along the awning's edge, a row of bulbs under it lit as `lights` has them. Its shutter is up;
 * there is no one behind the counter.
 */
export const addStall = (
    context: ChunkContext,
    placement: PropPlacement,
    width: number,
    options: { stripe: FairStripe; kind: StallKind; lights: FairLights },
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
        detailStall(context, half, back, front, options.stripe);
        if (options.lights !== 'dark') {
            const bulbs = Math.max(3, Math.round(width / 0.32));
            const row = Array.from(
                { length: bulbs },
                (_, index): Vec3 => [-half + 0.15 + (index * (width - 0.3)) / (bulbs - 1), 2.22, front - 0.05],
            );
            bulbFringe(context, row, 0.035, options.lights, [0, 1.9, front + 0.5], 3);
        }
        context.addBoxCollider({ x0: -half, z0: back - 0.06, x1: half, z1: front });
    });

/** A stall's plank joints, counter edge band and brackets, awning poles and ropes, hinged shutter box, till and lamp bracket. */
const detailStall = (
    context: ChunkContext,
    half: number,
    back: number,
    front: number,
    [paint, trim]: FairStripe,
): void => {
    const { mesh } = context;
    for (const x of [-half - 0.01, half - 0.05]) {
        mesh.box('fairFence', [x - 0.02, 2.3, back - 0.08], [x + 0.08, 2.4, front + 0.02]);
        mesh.tube(
            'metalDark',
            [x + 0.03, 2.3, front + 0.02],
            [x + 0.03 + (x < 0 ? -0.1 : 0.1), 2.4, front + 0.9],
            0.008,
            3,
        );
    }
    for (const x of [-half + 0.06, half - 0.06]) mesh.cylinder(trim, [x, front - 0.03], 0.03, [0, 1], { segments: 6 });
    mesh.box(trim, [-half - 0.02, 0.97, front - 0.3], [half + 0.02, 1.0, front + 0.06]);
    for (let bracket = 0; bracket < Math.max(2, Math.round(half * 2)); bracket++) {
        const x = -half + 0.2 + bracket * ((half * 2 - 0.4) / Math.max(1, Math.round(half * 2) - 1));
        mesh.box('metalDark', [x - 0.015, 0.85, front - 0.28], [x + 0.015, 1, front - 0.2]);
    }
    for (const y of [0.3, 0.6])
        mesh.box(paint, [-half + 0.06, y, front - 0.065], [half - 0.06, y + 0.04, front - 0.05]);
    mesh.box(trim, [-half + 0.06, 1.4, back + 0.0], [-half + 0.1, 2.3, back + 0.05]);
    mesh.box(trim, [half - 0.1, 1.4, back + 0.0], [half - 0.06, 2.3, back + 0.05]);
    mesh.box('fairFence', [-half, 1.55, back], [half, 1.57, back + 0.05]);
    mesh.box('metalDark', [-half + 0.3, 2.3, front - 0.1], [-half + 0.34, 2.36, front + 0.02]);
    mesh.box('metalDark', [half - 0.34, 2.3, front - 0.1], [half - 0.3, 2.36, front + 0.02]);
    mesh.box('metalDark', [half - 0.3, 1.05, front - 0.2], [half - 0.1, 1.2, front - 0.08]);
    mesh.box('brass', [half - 0.27, 1.12, front - 0.08], [half - 0.13, 1.14, front - 0.075]);
    mesh.tube('metalDark', [0, 2.3, front - 0.06], [0, 2.45, front + 0.25], 0.012, 4);
    mesh.cylinder('metalDark', [0, front + 0.25], 0.06, [2.38, 2.45], { topRadius: 0.1, segments: 8 });
    context.withDetail(
        'stall',
        () => {
            for (const x of [-half + 0.1, half - 0.1])
                for (const y of [0.2, 0.9, 1.6]) stud(mesh, 'metalDark', [x, y, front + 0.001], 0.0192);
            for (let board = 1; board < Math.round(half * 4); board++)
                mesh.box(
                    'darkPaint',
                    [-half + board * 0.25 - 0.004, 0.02, back - 0.063],
                    [-half + board * 0.25 + 0.004, 2.55, back - 0.06],
                );
        },
        true,
    );
};

/**
 * A ticket booth: a little striped kiosk with a window at +z, a pointed, flat or domed roof, a ledge at the
 * window, and bulbs round the eaves lit as `lights` has them.
 */
export const addTicketBooth = (
    context: ChunkContext,
    placement: PropPlacement,
    stripe: FairStripe,
    lights: FairLights,
): void =>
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
        const roof = random.weighted({ spire: 3, flat: 1.5, dome: 1.2, pagoda: 1.2, clock: 0.8 });
        if (roof === 'spire') {
            mesh.cylinder(paint, [0, 0], 1.08, [2.2, 3], { topRadius: 0.02, segments: 4 });
            mesh.sphere('gold', [0, 3.05, 0], 0.07, 8);
        } else if (roof === 'flat') {
            mesh.roundedBox(paint, [-0.85, 2.2, -0.85], [0.85, 2.32, 0.9], 0.02, 1);
            mesh.box(trim, [-0.85, 2.32, 0.86], [0.85, 2.4, 0.9]);
        } else if (roof === 'pagoda') {
            // Two tiers of upturned eaves, the way a booth is dressed to look far from here.
            mesh.cylinder(paint, [0, 0], 1.1, [2.2, 2.5], { topRadius: 0.6, segments: 4 });
            mesh.cylinder(trim, [0, 0], 0.7, [2.5, 3.1], { topRadius: 0.02, segments: 4 });
            mesh.sphere('gold', [0, 3.14, 0], 0.06, 8);
        } else if (roof === 'clock') {
            // A face with no hands, over a flat roof.
            mesh.roundedBox(paint, [-0.85, 2.2, -0.85], [0.85, 2.32, 0.9], 0.02, 1);
            mesh.ellipsoid('fairBone', [0, 2.7, 0.88], [0.32, 0.32, 0.03], [0, 1, 0], 0, 10);
            mesh.torus('gold', [0, 2.7, 0.88], 0.32, 0.025, { axis: 'z' });
        } else mesh.ellipsoid(paint, [0, 2.2, 0], [0.85, 0.5, 0.85], [0, 1, 0], 0, 10);
        // A ledge at the window to pass tickets across, with a tray of change on it.
        const ledge = random.chance(0.6);
        if (ledge) {
            mesh.box('woodPanel', [-0.55, 1.0, 0.7], [0.55, 1.05, 0.95]);
            context.addSurface({ x0: -0.4, z0: 0.72, x1: 0.4, z1: 0.92 }, 1.05, 'counter');
        }
        detailTicketBooth(context, stripe);
        if (lights !== 'dark') {
            const eaves = Array.from({ length: 16 }, (_, index): Vec3 => {
                const [side, along] = [Math.floor(index / 4), ((index % 4) + 0.5) / 4];
                const run = -0.74 + along * 1.48;
                const corners: Vec3[] = [
                    [run, 2.16, 0.74],
                    [0.74, 2.16, -run],
                    [-run, 2.16, -0.74],
                    [-0.74, 2.16, run],
                ];
                return corners[side];
            });
            bulbFringe(context, eaves, 0.035, lights, [0, 2.4, 1.1], 2.5);
        }
        context.addBoxCollider({ x0: -0.7, z0: -0.7, x1: 0.7, z1: ledge ? 0.95 : 0.7 });
    });

/** A ticket booth's window frame and mullion, coin slot, speaking grille, price board, plinth moulding and eave trim. */
const detailTicketBooth = (context: ChunkContext, [paint, trim]: FairStripe): void => {
    const { mesh } = context;
    mesh.box('gold', [-0.64, 1.03, 0.66], [0.64, 1.07, 0.7]);
    mesh.box('gold', [-0.64, 2.08, 0.66], [0.64, 2.12, 0.7]);
    for (const x of [-0.64, 0.6]) mesh.box('gold', [x, 1.05, 0.66], [x + 0.04, 2.1, 0.7]);
    mesh.box('gold', [-0.02, 1.07, 0.665], [0.02, 2.08, 0.695]);
    mesh.box('chrome', [-0.2, 1.16, 0.69], [0.2, 1.2, 0.72]);
    mesh.box('darkPaint', [-0.12, 1.17, 0.72], [0.12, 1.19, 0.725]);
    mesh.box('darkPaint', [-0.6, 0.35, 0.7], [-0.15, 0.85, 0.71]);
    mesh.box('fairCream', [-0.57, 0.38, 0.71], [-0.18, 0.82, 0.712]);
    for (let line = 0; line < 4; line++)
        mesh.box('darkPaint', [-0.52, 0.45 + line * 0.1, 0.712], [-0.25 - (line % 2) * 0.08, 0.47 + line * 0.1, 0.714]);
    mesh.box(trim, [-0.71, 0, -0.71], [0.71, 0.12, 0.71], ['bottom']);
    mesh.box(paint, [-0.71, 1.0, -0.71], [0.71, 1.05, 0.71]);
    mesh.box(trim, [-0.71, 2.16, -0.71], [0.71, 2.2, 0.71]);
};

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
        detailDodgem(context, paint, bumper);
        context.addBoxCollider({ x0: -0.62, z0: -0.9, x1: 0.62, z1: 0.9 });
    });

/** A dodgem car's headlamps, grille, dashboard and wheel, pedals, mudguard trim, bumper bolts and tail lamps. */
const detailDodgem = (context: ChunkContext, paint: MaterialKey, bumper: MaterialKey): void => {
    const { mesh } = context;
    for (const x of [-0.35, 0.35]) {
        mesh.cylinder('chrome', [x, 0.76], 0.07, [0.4, 0.46], { segments: 8, topRadius: 0.06 });
        mesh.sphere('plasticWhite', [x, 0.43, 0.8], 0.05, 6);
        stud(mesh, 'signalRed', [x, 0.45, -0.81], 0.06);
    }
    mesh.box('chrome', [-0.2, 0.34, 0.76], [0.2, 0.52, 0.78]);
    for (let slat = 0; slat < 4; slat++)
        mesh.box('metalDark', [-0.18, 0.36 + slat * 0.04, 0.78], [0.18, 0.375 + slat * 0.04, 0.785]);
    mesh.roundedBox(paint, [-0.5, 0.62, 0.12], [0.5, 0.78, 0.4], 0.03, 1);
    mesh.box('darkPaint', [-0.2, 0.78, 0.2], [0.2, 0.8, 0.34]);
    thinRing(mesh, 'rubber', [0, 0.87, 0.12], 0.14, 'z');
    mesh.cylinder('chrome', [0, 0.12], 0.025, [0.82, 0.88], { segments: 6 });
    for (const x of [-0.08, 0.08]) mesh.box('rubber', [x - 0.035, 0.31, 0.2], [x + 0.035, 0.34, 0.28]);
    for (const x of [-0.62, 0.62]) mesh.box(bumper, [x - 0.02, 0.1, -0.5], [x + 0.02, 0.25, 0.5]);
    mesh.cylinder('chrome', [0, -0.75], 0.04, [0.62, 0.7], { segments: 8 });
    mesh.box('rubber', [-0.4, 0.33, -0.905], [0.4, 0.35, -0.9]);
    context.withDetail(
        'dodgem',
        () => {
            for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) stud(mesh, 'chrome', [x, 0.16, 0.905], 0.0224);
            for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) stud(mesh, 'chrome', [x, 0.16, -0.905], 0.0224);
        },
        true,
    );
};

/**
 * A row of abstract glyphs on a board front, `width` wide, centred at `at`: rings, bars, a triangle, a
 * zigzag, an eye. They spell nothing. Dark ones are painted bone; lit, they flicker, or buzz in neon.
 */
export const addGlyphRow = (context: ChunkContext, at: Vec3, [width, height]: Vec2, lights: FairLights): void => {
    const { mesh, random } = context;
    const [x, y, z] = at;
    const cells = Math.max(2, Math.round(width / (height * 1.1)));
    const kinds = Array.from({ length: cells }, () => random.integer(0, 4));
    const paint = random.pick(['fairSignAmber', 'fairSignRed', 'fairSignCold'] as const);
    const radius = height * 0.4;
    const draw = (slot: SlotInput) => {
        kinds.forEach((kind, index) => {
            const cx = x - width / 2 + ((index + 0.5) * width) / cells;
            if (kind === 0) mesh.torus(slot, [cx, y, z], radius, 0.03, { axis: 'z' });
            else if (kind === 1)
                for (const bar of [-1, 0, 1])
                    mesh.box(
                        slot,
                        [cx + bar * radius * 0.5 - 0.025, y - radius, z - 0.02],
                        [cx + bar * radius * 0.5 + 0.025, y + radius, z + 0.02],
                    );
            else if (kind === 2) {
                const corners: Vec3[] = [
                    [cx - radius, y - radius, z],
                    [cx + radius, y - radius, z],
                    [cx, y + radius, z],
                ];
                tubeLoop(mesh, slot as MaterialKey, corners, 0.025);
            } else if (kind === 3) {
                for (let step = 0; step < 4; step++) {
                    const [a, b] = [-radius + (step * radius) / 2, -radius + ((step + 1) * radius) / 2];
                    mesh.tube(
                        slot,
                        [cx + a, y + (step % 2 ? radius : -radius) * 0.8, z],
                        [cx + b, y + (step % 2 ? -radius : radius) * 0.8, z],
                        0.025,
                        4,
                    );
                }
            } else mesh.ellipsoid(slot, [cx, y, z], [radius, radius * 0.55, 0.03], [0, 1, 0], 0, 8);
        });
    };
    if (lights === 'dark') draw('fairBone');
    else {
        const neon = lights === 'neon';
        const sign = neon ? random.pick(['neonPink', 'neonCyan', 'neonViolet', 'neonGreen'] as const) : paint;
        const behavior = { kind: neon ? 'buzz' : 'flicker' } as const;
        addGlow(context, sign, { behavior, lightPosition: [x, y, z + 0.9], candela: 3 }, draw);
    }
};

/** A glyph sign's frame, post caps and base plates, brackets, bolts, a conduit and a junction box. */
const detailGlyphSign = (context: ChunkContext, width: number, top: number): void => {
    const { mesh } = context;
    mesh.box('metalDark', [-width / 2 - 0.02, top - 1.03, 0.05], [width / 2 + 0.02, top - 1, 0.13]);
    mesh.box('metalDark', [-width / 2 - 0.02, top, 0.05], [width / 2 + 0.02, top + 0.03, 0.13]);
    for (const side of [-1, 1]) {
        const x = side * (width / 2 - 0.1);
        mesh.box('metalDark', [side * (width / 2) - 0.02, top - 1, 0.05], [side * (width / 2) + 0.02, top, 0.13]);
        mesh.box('metalDark', [x - 0.09, 0, -0.09], [x + 0.09, 0.03, 0.09]);
        mesh.box('metalDark', [x - 0.06, top, -0.06], [x + 0.06, top + 0.04, 0.06]);
        for (const y of [top - 0.8, top - 0.2]) mesh.box('metalDark', [x - 0.07, y, 0.05], [x + 0.07, y + 0.06, 0.06]);
    }
    mesh.tube('rubber', [width / 2 - 0.1, 0.5, 0.07], [width / 2 - 0.1, top - 0.9, 0.07], 0.012, 4);
    mesh.box('metalPaint', [width / 2 - 0.2, 0.5, 0.05], [width / 2 - 0.02, 0.7, 0.12]);
    context.withDetail(
        'glyphsign',
        () => {
            for (const x of [-width / 2 + 0.05, width / 2 - 0.05])
                for (const y of [top - 0.95, top - 0.05]) stud(mesh, 'chrome', [x, y, 0.125], 0.0192);
            for (const x of [-width / 2 + 0.1, width / 2 - 0.1])
                for (const [dx, dz] of [
                    [-0.07, -0.07],
                    [0.07, -0.07],
                    [-0.07, 0.07],
                    [0.07, 0.07],
                ] as Vec2[])
                    mesh.cylinder('chrome', [x + dx, dz], 0.012, [0.03, 0.045], { segments: 5 });
        },
        true,
    );
};

/** A sign on two posts, its face of glyphs towards +z, a board painted dark behind them. */
export const addGlyphSign = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { width: number; lights: FairLights },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [width, top] = [options.width, random.range(2.4, 3.4)];
        for (const x of [-width / 2 + 0.1, width / 2 - 0.1])
            mesh.box('metalRust', [x - 0.05, 0, -0.05], [x + 0.05, top, 0.05]);
        mesh.box(
            random.pick(['fairSoot', 'fairPlum', 'fairBlue'] as const),
            [-width / 2, top - 1, 0.05],
            [width / 2, top, 0.12],
        );
        addGlyphRow(context, [0, top - 0.5, 0.14], [width - 0.3, 0.7], options.lights);
        detailGlyphSign(context, width, top);
        context.addBoxCollider({ x0: -width / 2, z0: -0.1, x1: width / 2, z1: 0.14 });
    });

/** A carousel horse alone on its brass pole and plinth, where a ride once turned. */
export const addPoleHorse = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { coat: MaterialKey; saddle: MaterialKey },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const top = random.range(2.8, 3.4);
        const seat = random.range(0.9, 1.5);
        mesh.cylinder('woodPanel', [0, 0], 0.5, [0, 0.22], { segments: 12 });
        mesh.tube('brass', [0, 0.2, 0], [0, top, 0], 0.03, 6);
        mesh.sphere('gold', [0, top + 0.03, 0], 0.07, 8);
        drawHorse(context, seat, options.coat, options.saddle, random.chance(0.15), random.range(-1, 1));
        mesh.cylinder('gold', [0, 0], 0.5, [0.22, 0.25], { segments: 12 });
        thinRing(mesh, 'gold', [0, 0.25, 0], 0.5, 'y');
        mesh.cylinder('brass', [0, 0], 0.06, [0.22, 0.3], { topRadius: 0.035, segments: 8 });
        mesh.cylinder('brass', [0, 0], 0.05, [top - 0.06, top], { topRadius: 0.035, segments: 8 });
        mesh.box('metalDark', [-0.5, -0.02, -0.5], [0.5, 0.02, 0.5]);
        thinRing(mesh, 'gold', [0, 0.01, 0], 0.5, 'y');
        context.addCircleCollider([0, 0], 0.42);
    });

/** A chair of a swing ride, hung by two chains from a point `reach` out on the crown at height `top`, swung out `swing`. */
const drawSwingChair = (
    context: ChunkContext,
    angle: number,
    reach: number,
    top: number,
    swing: number,
    paint: MaterialKey,
): void => {
    const { mesh, random } = context;
    const seat = random.range(0.6, 1.1);
    const out = reach + Math.sin(swing) * (top - seat);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const tie = (side: number): Vec3 => [cos * reach - sin * side, top, sin * reach + cos * side];
    const foot = (side: number): Vec3 => [cos * out - sin * side, seat + 0.1, sin * out + cos * side];
    for (const side of [-0.22, 0.22]) mesh.tube('metalDark', tie(side), foot(side), 0.008, 3);
    mesh.withFrame({ position: [cos * out, sin * out], turns: 0, pose: { yaw: -angle - Math.PI / 2 } }, () => {
        mesh.roundedBox(paint, [-0.25, seat - 0.03, -0.22], [0.25, seat + 0.03, 0.22], 0.015, 1);
        mesh.roundedBox(paint, [-0.25, seat + 0.03, -0.24], [0.25, seat + 0.5, -0.19], 0.015, 1);
        mesh.tube('chrome', [-0.28, seat + 0.2, 0.2], [0.28, seat + 0.2, 0.2], 0.01, 4);
        for (const x of [-0.28, 0.28]) mesh.tube('chrome', [x, seat + 0.2, 0.2], [x, seat + 0.02, 0.1], 0.008, 4);
        for (const x of [-0.25, 0.25])
            mesh.box('metalDark', [x - 0.015, seat - 0.05, -0.2], [x + 0.015, seat + 0.5, -0.16]);
        mesh.box('metalDark', [-0.2, seat - 0.05, -0.22], [0.2, seat - 0.03, 0.2]);
        mesh.box('rubber', [-0.2, seat + 0.03, -0.2], [0.2, seat + 0.036, 0.18]);
        mesh.box('rubber', [-0.2, seat + 0.2, -0.19], [0.2, seat + 0.4, -0.185]);
        mesh.tube('metalDark', [-0.15, seat - 0.05, 0.1], [-0.15, seat - 0.2, 0.18], 0.006, 3);
        mesh.tube('metalDark', [0.15, seat - 0.05, 0.1], [0.15, seat - 0.2, 0.18], 0.006, 3);
        mesh.cylinder('metalDark', [0, 0.2], 0.1, [seat - 0.25, seat - 0.23], { segments: 6 });
    });
    for (const side of [-0.22, 0.22]) {
        mesh.box(
            'metalDark',
            [tie(side)[0] - 0.02, top, tie(side)[2] - 0.02],
            [tie(side)[0] + 0.02, top + 0.025, tie(side)[2] + 0.02],
        );
        stud(mesh, 'chrome', [foot(side)[0], foot(side)[1] - 0.04, foot(side)[2]], 0.03);
    }
    context.addCircleCollider([cos * out, sin * out], 0.3, { bottom: seat - 0.5, top: seat + 0.9 });
};

/**
 * A chair-o-plane of `radius` metres: a mast and a wide striped crown, its chairs on chains hanging from the
 * rim, swung out by a spin that stopped. The way between the chairs and the mast is clear.
 */
export const addChairSwing = (
    context: ChunkContext,
    placement: PropPlacement,
    radius: number,
    options: { stripe: FairStripe; lights: FairLights },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [paint, trim] = options.stripe;
        const top = random.range(4.2, 5);
        mesh.cylinder('concrete', [0, 0], 0.9, [0, 0.12], { segments: 14 });
        mesh.cylinder(paint, [0, 0], 0.16, [0.12, top], { topRadius: 0.1, segments: 10 });
        mesh.cylinder(trim, [0, 0], radius + 0.1, [top - 0.2, top], { segments: 20 });
        drawCanopy(context, radius + 0.1, top, options.stripe);
        context.addCircleCollider([0, 0], 0.5);
        const chairs = Math.max(6, Math.round(radius * random.range(2.4, 3.2)));
        const swing = random.range(0, 0.45);
        const colours: readonly MaterialKey[] = random.pick([
            [paint, trim],
            ['fairRed', 'fairBlue', 'fairYellow'],
            ['fairTeal', 'fairCream'],
        ] as const);
        for (let chair = 0; chair < chairs; chair++) {
            if (random.chance(0.08)) continue;

            const angle = (chair / chairs) * Math.PI * 2;
            drawSwingChair(
                context,
                angle,
                radius * 0.88,
                top - 0.2,
                swing + random.range(-0.08, 0.08),
                colours[chair % colours.length],
            );
        }
        const rim = Array.from({ length: 14 }, (_, index) =>
            onCircle((index / 14) * Math.PI * 2, radius + 0.1, top - 0.3),
        );
        bulbFringe(context, rim, 0.04, options.lights, [0, top - 0.8, radius * 0.6]);
        detailChairSwing(context, radius, top, options.stripe);
    });

/** A chair-o-plane's mast flanges, base plate, and the ring and spokes the chairs hang from under its crown. */
const detailChairSwing = (context: ChunkContext, radius: number, top: number, [, trim]: FairStripe): void => {
    const { mesh } = context;
    for (const y of [0.3, top * 0.5, top - 0.35])
        mesh.cylinder('metalDark', [0, 0], 0.2, [y, y + 0.04], { segments: 10 });
    mesh.cylinder('metalDark', [0, 0], 0.8, [0.12, 0.15], { segments: 14 });
    thinRing(mesh, 'chrome', [0, top - 0.1, 0], radius * 0.88, 'y');
    for (let spoke = 0; spoke < 8; spoke++) {
        const angle = (spoke / 8) * Math.PI * 2;
        mesh.tube('metalDark', [0, top - 0.1, 0], onCircle(angle, radius * 0.88, top - 0.1), 0.014, 4);
    }
    mesh.torus(trim, [0, top - 0.1, 0], 0.2, 0.04, { axis: 'y' });
};

/** A round, gently tilted tea cup on its own turntable, handle out, `turn` spun about the vertical. */
const drawTeaCup = (context: ChunkContext, [x, z]: Vec2, deck: number, paint: MaterialKey, turn: number): void => {
    const { mesh, random } = context;
    mesh.cylinder('metalDark', [x, z], 0.8, [deck, deck + 0.05], { segments: 14 });
    mesh.withFrame({ position: [x, z], turns: 0, pose: { yaw: turn, pitch: random.range(-0.04, 0.04) } }, () => {
        mesh.lathe(
            paint,
            [0, deck + 0.05, 0],
            [
                [0, 0],
                [0.4, 0],
                [0.6, 0.16],
                [0.66, 0.5],
                [0.62, 0.53],
                [0.58, 0.5],
                [0.54, 0.2],
                [0.36, 0.1],
                [0, 0.1],
            ],
            14,
        );
        mesh.torus('metalPaint', [0.66, deck + 0.35, 0], 0.13, 0.025, { axis: 'z' });
        mesh.cylinder('chrome', [0, 0], 0.05, [deck + 0.1, deck + 0.4], { segments: 6 });
        thinRing(mesh, 'gold', [0, deck + 0.55, 0], 0.62, 'y');
        mesh.cylinder('metalDark', [0, 0], 0.09, [deck + 0.4, deck + 0.43], { segments: 8 });
        for (const spoke of [0, 1, 2]) {
            const angle = (spoke / 3) * Math.PI * 2;
            mesh.tube(
                'chrome',
                [0, deck + 0.42, 0],
                [Math.cos(angle) * 0.17, deck + 0.42, Math.sin(angle) * 0.17],
                0.007,
                4,
            );
        }
        thinRing(mesh, 'chrome', [0, deck + 0.42, 0], 0.17, 'y');
        thinRing(mesh, 'metalPaint', [0.68, deck + 0.35, 0], 0.07, 'z');
        stud(mesh, 'gold', [0.4, deck + 0.52, 0.3], 0.04);
        stud(mesh, 'gold', [0.4, deck + 0.52, -0.3], 0.04);
    });
    thinRing(mesh, 'chrome', [x, deck + 0.05, z], 0.8, 'y');
    mesh.cylinder('metalDark', [x, z], 0.1, [deck - 0.1, deck], { segments: 8 });
    context.addCircleCollider([x, z], 0.68, { bottom: deck - 0.4 });
};

/**
 * Tea cups of `radius` metres: a round deck one step up, a striped pagoda in the middle and cups on
 * turntables round it, each left spun to a different way.
 */
export const addTeaCups = (
    context: ChunkContext,
    placement: PropPlacement,
    radius: number,
    options: { stripe: FairStripe },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [paint, trim] = options.stripe;
        const deck = 0.25;
        mesh.cylinder('woodPanel', [0, 0], radius, [-0.2, deck], { segments: 24 });
        mesh.ring(paint, [0, 0], radius + 0.01, [0.05, deck - 0.04], 'outward');
        context.addFloorPolygon(
            Array.from({ length: 24 }, (_, index) => onCircle((index / 24) * Math.PI * 2, radius, deck)),
        );
        mesh.cylinder(trim, [0, 0], 0.9, [deck, 1.4], { segments: 10 });
        mesh.cylinder(paint, [0, 0], 1.2, [1.4, 1.8], { topRadius: 0.5, segments: 10 });
        mesh.cylinder(trim, [0, 0], 0.5, [1.8, 2.8], { topRadius: 0.02, segments: 10 });
        mesh.sphere('gold', [0, 2.85, 0], 0.07, 8);
        thinRing(mesh, 'gold', [0, 1.4, 0], 0.9, 'y');
        thinRing(mesh, 'gold', [0, 1.8, 0], 1.18, 'y');
        thinRing(mesh, 'gold', [0, 1.8, 0], 0.5, 'y');
        for (let rib = 0; rib < 10; rib++) {
            const angle = (rib / 10) * Math.PI * 2;
            mesh.tube('gold', onCircle(angle, 1.19, 1.42), onCircle(angle, 0.5, 1.8), 0.012, 3);
            mesh.tube('gold', onCircle(angle, 0.49, 1.82), onCircle(angle, 0.02, 2.8), 0.01, 3);
        }
        thinRing(mesh, 'gold', [0, 2.5, 0], 0.17, 'y');
        context.addCircleCollider([0, 0], 1.25, { bottom: deck - 0.4 });
        const cups = random.integer(3, 6);
        const first = random.range(0, Math.PI * 2);
        const colours: readonly MaterialKey[] = random.pick([
            ['fairRed', 'fairCream', 'fairTeal'],
            ['fairBlue', 'fairYellow'],
            ['fairPlum', 'fairBone', 'fairGreen'],
        ] as const);
        for (let cup = 0; cup < cups; cup++) {
            const angle = first + (cup / cups) * Math.PI * 2;
            const reach = radius - 1.05;
            drawTeaCup(
                context,
                [Math.cos(angle) * reach, Math.sin(angle) * reach],
                deck,
                colours[cup % colours.length],
                random.range(0, Math.PI * 2),
            );
        }
    });

/**
 * The face of a ghost train: a black front `width` wide with a doorway at its middle, a skull of two
 * rings above it, fangs under the lintel and a glyph board along the top, two white ghosts on plinths either
 * side. Rails run out of the doors to a car left on them. Faces +z.
 */
export const addGhostTrain = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { width: number; reach: number; lights: FairLights; stripe: FairStripe; panes?: BacklitGlass },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { width } = options;
        const [half, height] = [width / 2, random.range(4.2, 5)];
        const door = 1.15;
        mesh.box('fairSoot', [-half, 0, -1.4], [half, height, -1.2]);
        for (const [a, b] of [
            [-half, -door],
            [door, half],
        ])
            mesh.box('fairLacquer', [a, 0, -1.4], [b, height, 0.08], ['bottom']);
        mesh.box('fairLacquer', [-door, 2.5, -1.4], [door, height, 0.08], ['bottom']);
        // The doors, two black leaves left open into the dark at the wrong angles.
        for (const side of [-1, 1]) {
            const doorway: PaintedDoorway = {
                from: [side * (door - 0.03), 0.05, 0],
                to: [side * 0.02, 0.05, 0],
                height: 2.3,
                out: [0, 0, -1],
            };
            addPropDoor(context, doorway, { style: 'plank', stands: random.range(0.6, 1.1), widest: 1.3 }, () =>
                mesh.box('fairPlum', [side * 0.02, 0.05, -0.04], [side * (door - 0.03), 2.35, 0.04]),
            );
        }
        mesh.box(options.stripe[1], [-half - 0.1, height, -1.5], [half + 0.1, height + 0.2, 0.2]);
        for (let fang = -2; fang <= 2; fang++)
            mesh.quad(
                'fairBone',
                [
                    [fang * 0.45 - 0.18, 2.5, 0.09],
                    [fang * 0.45 + 0.18, 2.5, 0.09],
                    [fang * 0.45, 2.1 - random.range(0, 0.25), 0.09],
                    [fang * 0.45, 2.1, 0.09],
                ],
                [0, 0, 1],
            );
        for (const side of [-1, 1]) {
            mesh.torus('fairBone', [side * 0.8, 3.4, 0.1], 0.4, 0.07, { axis: 'z' });
            mesh.ellipsoid('fairSoot', [side * 0.8, 3.4, 0.09], [0.34, 0.34, 0.03], [0, 1, 0], 0, 8);
        }
        addGlyphRow(context, [0, height - 0.45, 0.1], [width - 0.8, 0.5], options.lights);
        if (options.panes)
            for (const side of [-1, 1])
                addBacklitPanel(context, [side * (half - 0.5), 0.085], [side * (door + 0.5), 0.085], [0.9, 2.2], {
                    glass: options.panes,
                    frame: 'metalDark',
                });
        for (const side of [-1, 1] as const) {
            const x = side * (half - 0.9);
            mesh.cylinder('woodPanel', [x, 0.9], 0.38, [0, 0.35], { segments: 8 });
            mesh.lathe(
                'fairBone',
                [x, 0.35, 0.9],
                [
                    [0, 0],
                    [0.34, 0],
                    [0.3, 0.7],
                    [0.2, 1.2],
                    [0.24, 1.5],
                    [0.12, 1.7],
                    [0, 1.72],
                ],
                10,
            );
            mesh.sphere('fairSoot', [x - 0.07, 1.8, 1.22], 0.04, 4);
            mesh.sphere('fairSoot', [x + 0.07, 1.8, 1.22], 0.04, 4);
            context.addCircleCollider([x, 0.9], 0.38);
        }
        const { reach } = options;
        for (const x of [-0.42, 0.42]) mesh.box('metalRust', [x - 0.025, 0.04, -1.1], [x + 0.025, 0.1, reach]);
        for (let z = -1; z < reach; z += 0.5) mesh.box('woodPanel', [-0.62, 0, z], [0.62, 0.05, z + 0.12]);
        const car = random.range(1.4, reach - 0.9);
        mesh.roundedBox(options.stripe[0], [-0.5, 0.15, car - 0.9], [0.5, 0.55, car + 0.9], 0.08, 1);
        mesh.roundedBox('fairSoot', [-0.44, 0.55, car - 0.8], [0.44, 0.9, car + 0.1], 0.05, 1);
        mesh.box('fairPlum', [-0.4, 0.55, car + 0.1], [0.4, 0.6, car + 0.8]);
        mesh.box('fairBone', [-0.12, 0.55, car + 0.88], [0.12, 0.7, car + 0.92]);
        context.addSurface({ x0: -0.38, z0: car + 0.12, x1: 0.38, z1: car + 0.78 }, 0.6, 'seat');
        detailGhostTrain(context, half, height, door, car, options.stripe);
        context.addBoxCollider({ x0: -0.5, z0: car - 0.9, x1: 0.5, z1: car + 0.9 });
        context.addBoxCollider({ x0: -half, z0: -1.4, x1: half, z1: 0.1 });
    });

/** A ghost train's door hinges and kick plates, lintel moulding, skull sockets and teeth, car bumper, lamps and rail sleepers' fishplates. */
const detailGhostTrain = (
    context: ChunkContext,
    half: number,
    height: number,
    door: number,
    car: number,
    [paint, trim]: FairStripe,
): void => {
    const { mesh } = context;
    mesh.box('fairPlum', [-door - 0.1, 2.5, 0.08], [door + 0.1, 2.58, 0.12]);
    for (const side of [-1, 1]) {
        mesh.box('fairPlum', [side * door - 0.04, 0, 0.08], [side * door + 0.04, 2.5, 0.11]);
        for (const y of [0.4, 1.2, 2.0])
            mesh.box('brass', [side * (door - 0.02) - 0.03, y, 0.08], [side * (door - 0.02) + 0.03, y + 0.1, 0.13]);
        mesh.ellipsoid('fairSoot', [side * 0.8, 3.4, 0.095], [0.09, 0.12, 0.02], [0, 1, 0], 0, 6);
        thinRing(mesh, trim, [side * 0.8, 3.4, 0.1], 0.32, 'z');
    }
    mesh.box('fairBone', [-0.04, 3.1, 0.09], [0.04, 3.28, 0.11]);
    mesh.box('fairBone', [-0.3, 2.82, 0.09], [0.3, 2.88, 0.11]);
    for (let tooth = -3; tooth <= 3; tooth++)
        mesh.box('fairBone', [tooth * 0.08 - 0.028, 2.62, 0.09], [tooth * 0.08 + 0.028, 2.82, 0.105]);
    mesh.box('metalDark', [-half, height - 0.04, -1.4], [half, height, 0.08]);
    for (let panel = 1; panel < 6; panel++)
        mesh.box(
            'fairLacquer',
            [-half + (panel * half * 2) / 6 - 0.01, 0.1, 0.08],
            [-half + (panel * half * 2) / 6 + 0.01, height - 0.1, 0.1],
        );
    mesh.box('chrome', [-0.36, 0.2, car - 0.93], [0.36, 0.32, car - 0.9]);
    mesh.box('chrome', [-0.36, 0.2, car + 0.9], [0.36, 0.32, car + 0.93]);
    for (const x of [-0.3, 0.3]) mesh.cylinder('metalDark', [x, car + 0.91], 0.06, [0.38, 0.42], { segments: 8 });
    for (const z of [car - 0.5, car + 0.5])
        for (const x of [-0.5, 0.5]) {
            mesh.cylinder('metalDark', [x, z], 0.08, [0.1, 0.16], { segments: 8 });
        }
    mesh.tube('chrome', [-0.4, 0.9, car + 0.1], [-0.4, 0.62, car + 0.7], 0.012, 4);
    mesh.tube('chrome', [0.4, 0.9, car + 0.1], [0.4, 0.62, car + 0.7], 0.012, 4);
    mesh.box(paint, [-0.5, 0.15, car - 0.9], [0.5, 0.2, car + 0.9]);
    context.withDetail(
        'ghosttrain',
        () => {
            for (const x of [-0.42, 0.42])
                for (let z = -0.8; z < 2; z += 1) mesh.box('metalDark', [x - 0.04, 0.1, z], [x + 0.04, 0.115, z + 0.1]);
        },
        true,
    );
};

/** A mirror in a frame, `width` by `height`, bent as it was cut: flat, bulging, or in vertical waves. */
export const addMirrorScreen = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { width: number; height: number; kind: 'flat' | 'bulge' | 'waves' | 'pinch' },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { width, height, kind } = options;
        const frame: MaterialKey = random.pick(['gold', 'fairBone', 'metalDark', 'fairRed'] as const);
        mesh.box('woodPanel', [-width / 2 - 0.1, 0, -0.18], [width / 2 + 0.1, 0.2, 0.18]);
        mesh.box(frame, [-width / 2 - 0.1, height + 0.2, -0.12], [width / 2 + 0.1, height + 0.34, 0.12]);
        for (const x of [-width / 2 - 0.1, width / 2]) mesh.box(frame, [x, 0.2, -0.1], [x + 0.1, height + 0.2, 0.1]);
        const [cy, half] = [0.2 + height / 2, height / 2];
        if (kind === 'flat') mesh.box('fairMirror', [-width / 2, 0.2, -0.03], [width / 2, height + 0.2, 0.03]);
        else if (kind === 'bulge') mesh.ellipsoid('fairMirror', [0, cy, 0], [width / 2, half, 0.11], [0, 1, 0], 0, 10);
        else if (kind === 'pinch') {
            mesh.ellipsoid('fairMirror', [0, cy + half * 0.5, 0], [width / 2, half * 0.5, 0.06], [0, 1, 0], 0, 8);
            mesh.ellipsoid('fairMirror', [0, cy - half * 0.5, 0], [width / 2, half * 0.5, 0.09], [0, 1, 0], 0, 8);
        } else {
            const strips = Math.max(3, Math.round(width / 0.28));
            for (let strip = 0; strip < strips; strip++)
                mesh.ellipsoid(
                    'fairMirror',
                    [-width / 2 + ((strip + 0.5) * width) / strips, cy, 0],
                    [width / strips / 2, half, 0.05 + (strip % 2) * 0.04],
                    [0, 1, 0],
                    0,
                    6,
                );
        }
        detailMirrorScreen(context, width, height, frame);
        context.addBoxCollider({ x0: -width / 2 - 0.1, z0: -0.18, x1: width / 2 + 0.1, z1: 0.18 });
    });

/** A mirror screen's inner bead, a crest above its frame, feet, a back stay and the nameplate on its plinth. */
const detailMirrorScreen = (context: ChunkContext, width: number, height: number, frame: MaterialKey): void => {
    const { mesh } = context;
    for (const side of [-1, 1])
        mesh.box(
            frame,
            [side * (width / 2 + 0.02) - 0.02, 0.2, 0.05],
            [side * (width / 2 + 0.02) + 0.02, height + 0.2, 0.12],
        );
    mesh.box(frame, [-width / 2, height + 0.16, 0.05], [width / 2, height + 0.2, 0.12]);
    mesh.box(frame, [-width / 2, 0.2, 0.05], [width / 2, 0.24, 0.12]);
    mesh.ellipsoid(frame, [0, height + 0.4, 0], [0.22, 0.08, 0.06], [0, 1, 0], 0, 8);
    mesh.sphere(frame, [0, height + 0.5, 0], 0.045, 6);
    for (const x of [-width / 2 - 0.1, width / 2 + 0.1]) {
        mesh.sphere(frame, [x, height + 0.34, 0], 0.04, 6);
        mesh.box('metalDark', [x - 0.04, 0, -0.18], [x + 0.04, 0.05, 0.18]);
    }
    mesh.box('brass', [-0.2, 0.05, 0.18], [0.2, 0.15, 0.185]);
    mesh.tube('metalDark', [0, 0.25, -0.1], [0, height + 0.1, -0.1], 0.015, 4);
    mesh.box('metalDark', [-width / 2, 0.2, -0.12], [width / 2, 0.24, -0.08]);
};

/** A haunted house's door frame, gutter, chimney, eave brackets, window sills, gable finial and weathervane. */
const detailHauntedHouse = (context: ChunkContext, half: number, depth: number, wall: number, ridge: number): void => {
    const { mesh } = context;
    mesh.box('fairSoot', [-0.65, 0, 0.0], [-0.55, 2.4, 0.12]);
    mesh.box('fairSoot', [0.55, 0, 0.0], [0.65, 2.4, 0.12]);
    mesh.box('fairSoot', [-0.65, 2.3, 0.0], [0.65, 2.42, 0.14]);
    mesh.box('fairSoot', [-half - 0.2, wall - 0.02, 0.0], [half + 0.2, wall + 0.08, 0.2]);
    mesh.tube('metalRust', [-half + 0.05, wall, 0.15], [-half + 0.05, 0.1, 0.15], 0.03, 5);
    mesh.box('fairSoot', [half - 1.4, ridge - 0.5, -depth / 2 - 0.3], [half - 0.9, ridge + 0.7, -depth / 2 + 0.2]);
    mesh.box('metalDark', [half - 1.5, ridge + 0.7, -depth / 2 - 0.4], [half - 0.8, ridge + 0.78, -depth / 2 + 0.3]);
    for (let bracket = 0; bracket < 5; bracket++) {
        const x = -half + 0.3 + bracket * ((half * 2 - 0.6) / 4);
        mesh.box('fairSoot', [x - 0.03, wall - 0.4, 0], [x + 0.03, wall, 0.2]);
    }
    mesh.tube('metalRust', [0, ridge, -depth / 2], [0, ridge + 0.8, -depth / 2], 0.015, 4);
    mesh.box('metalRust', [-0.25, ridge + 0.55, -depth / 2 - 0.01], [0.25, ridge + 0.58, -depth / 2 + 0.01]);
    mesh.ellipsoid('metalRust', [0.3, ridge + 0.56, -depth / 2], [0.1, 0.04, 0.012], [0, 1, 0], 0, 5);
    stud(mesh, 'metalRust', [0, ridge + 0.82, -depth / 2], 0.048);
    mesh.box('fairSoot', [-half, 0.0, 0.0], [half, 0.25, 0.04]);
};

/**
 * A haunted house's front, `width` wide with a gabled roof and a turret at one corner: crooked windows
 * dark but for the odd one lit, a door ajar in black, boards nailed across a window. Faces +z.
 */
export const addHauntedHouse = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { width: number; lights: FairLights; panes?: BacklitGlass },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { width } = options;
        const [half, depth, wall] = [width / 2, 2.6, random.range(3.4, 4.2)];
        const body: MaterialKey = random.pick(['fairBoards', 'fairBoardsTeal', 'fairTin'] as const);
        mesh.box(body, [-half, 0, -depth], [half, wall, 0], ['bottom']);
        const ridge = wall + random.range(1.4, 2.2);
        mesh.extrudeSide(
            'fairSoot',
            [
                [-depth - 0.2, wall],
                [0.2, wall],
                [-depth / 2, ridge],
            ],
            [-half - 0.2, half + 0.2],
        );
        mesh.cylinder(body, [-half + 0.3, -0.4], 1, [0, wall + 1.4], { segments: 10 });
        mesh.cylinder('fairSoot', [-half + 0.3, -0.4], 1.25, [wall + 1.4, wall + 1.7], { segments: 10 });
        mesh.cylinder('fairSoot', [-half + 0.3, -0.4], 1.1, [wall + 1.7, wall + 3.5], {
            topRadius: 0.02,
            segments: 10,
        });
        mesh.box('fairLacquer', [-0.55, 0, 0.01], [0.55, 2.3, 0.1]);
        // It hangs over the steps, on the right, and shuts on nothing but black.
        addPropDoor(
            context,
            doorwayOnFace([-0.52, 0.52], [0.33, 2.27], 0.15, true),
            { style: 'plank', stands: 1.1, widest: 1.9 },
            () => mesh.box('fairPlum', [-0.52, 0.33, 0.125], [0.52, 2.27, 0.175]),
        );
        for (let step = 0; step < 2; step++)
            mesh.box('concrete', [-0.9, 0, 0.05 + step * 0.35], [0.9, 0.16 + (1 - step) * 0.15, 0.4 + step * 0.35]);
        const windows = [random.range(-half + 2.2, -1.3), random.range(1.3, half - 0.8)];
        windows.forEach((x, index) => {
            for (const y of [1.6, wall - 1.1]) {
                if (y < 1.5 && index) continue;

                const slant = random.range(-0.08, 0.08);
                mesh.orientedBox('fairBone', [x, y, 0.03], [0.9, 1.1, 0.06], [0, 0, slant]);
                const lit = options.lights !== 'dark' && random.chance(0.35);
                if (lit)
                    addGlow(
                        context,
                        'bulbWarm',
                        { behavior: { kind: 'flicker' }, lightPosition: [x, y, 1.1], candela: 2.2 },
                        (slot) => mesh.orientedBox(slot, [x, y, 0.07], [0.7, 0.9, 0.02], [0, 0, slant]),
                    );
                else if (options.panes && random.chance(0.6))
                    addBacklitPanel(context, [x + 0.35, 0.09], [x - 0.35, 0.09], [y - 0.45, y + 0.45], {
                        glass: options.panes,
                        frame: 'metalDark',
                    });
                else mesh.orientedBox('fairSoot', [x, y, 0.07], [0.7, 0.9, 0.02], [0, 0, slant]);
                if (random.chance(0.3))
                    for (const tilt of [-0.4, 0.5])
                        mesh.orientedBox('woodPanel', [x, y, 0.1], [1, 0.12, 0.03], [0, 0, tilt]);
            }
        });
        for (let post = 0; post < 5; post++)
            mesh.tube(
                'metalRust',
                [-half + post * (width / 4), wall + 0.2, 0],
                [-half + post * (width / 4), wall + 0.9, 0],
                0.012,
                3,
            );
        detailHauntedHouse(context, half, depth, wall, ridge);
        context.addBoxCollider({ x0: -half - 0.1, z0: -depth, x1: half + 0.1, z1: 0.1 });
        context.addCircleCollider([-half + 0.3, -0.4], 1.1);
    });

/** A round tent of canvas `radius` metres across, its door a dark mouth with two flaps, a pennant on the pole. */
export const addCircusTent = (
    context: ChunkContext,
    placement: PropPlacement,
    radius: number,
    options: { canvas: readonly [MaterialKey, MaterialKey] },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [paint, trim] = options.canvas;
        const wall = random.range(1.9, 2.4);
        mesh.cylinder(paint, [0, 0], radius, [0, wall], { segments: 14 });
        for (let band = 0; band < 14; band += 2)
            mesh.orientedBox(
                trim,
                [
                    Math.cos((band / 14) * Math.PI * 2) * radius,
                    wall * 0.5,
                    Math.sin((band / 14) * Math.PI * 2) * radius,
                ],
                [0.02, wall, ((radius * Math.PI * 2) / 14) * 0.98],
                [0, -(band / 14) * Math.PI * 2, 0],
            );
        drawCanopy(context, radius + 0.2, wall, [paint, trim]);
        mesh.tube('woodPanel', [0, wall + radius * 0.35, 0], [0, wall + radius * 0.35 + 0.9, 0], 0.025, 4);
        mesh.quad(
            random.pick(['fairRed', 'fairYellow', 'fairTeal'] as const),
            [
                [0, wall + radius * 0.35 + 0.9, 0],
                [0.5, wall + radius * 0.35 + 0.78, 0],
                [0, wall + radius * 0.35 + 0.66, 0],
                [0, wall + radius * 0.35 + 0.66, 0],
            ],
            [0, 0, 1],
        );
        mesh.box('fairSoot', [-0.5, 0, radius - 0.06], [0.5, 1.9, radius + 0.02]);
        for (const side of [-1, 1])
            mesh.orientedBox(
                trim,
                [side * 0.62, 1, radius + 0.1],
                [0.04, 2, 0.5],
                [0, side * random.range(0.5, 0.9), 0],
            );
        detailCircusTent(context, radius, wall, trim);
        context.addCircleCollider([0, 0], radius);
    });

/** A tent's guy ropes and pegs, a groundrope and eave cord, the door's lintel and ties, and a gilt knob on the pole. */
const detailCircusTent = (context: ChunkContext, radius: number, wall: number, trim: MaterialKey): void => {
    const { mesh } = context;
    const ropes = 14;
    for (let index = 0; index < ropes; index++) {
        const angle = ((index + 0.5) / ropes) * Math.PI * 2;
        if (Math.abs(angle - Math.PI / 2) < 0.35) continue;

        mesh.tube('rubber', onCircle(angle, radius + 0.2, wall + 0.1), onCircle(angle, radius + 1.0, 0.1), 0.01, 3);
        mesh.tube('deadwood', onCircle(angle, radius + 1.0, 0.0), onCircle(angle, radius + 1.0, 0.3), 0.025, 4);
        stud(mesh, 'metalDark', onCircle(angle, radius + 0.2, wall + 0.1), 0.035);
    }
    thinRing(mesh, 'rubber', [0, 0.06, 0], radius + 0.02, 'y');
    thinRing(mesh, trim, [0, wall - 0.04, 0], radius + 0.01, 'y');
    mesh.box('fairSoot', [-0.55, 1.88, radius - 0.06], [0.55, 1.98, radius + 0.04]);
    for (const side of [-1, 1])
        mesh.tube('rubber', [side * 0.5, 1.9, radius + 0.03], [side * 0.5, 0.2, radius + 0.03], 0.01, 3);
    mesh.cylinder('gold', [0, 0], 0.04, [wall + radius * 0.35 + 0.88, wall + radius * 0.35 + 0.93], { segments: 6 });
};

/** A helter-skelter: a striped lighthouse tower of `height` with a mat spiral winding down its outside to a mat at the foot. */
export const addHelterSkelter = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { height: number; stripe: FairStripe },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { height } = options;
        const [paint, trim] = options.stripe;
        const bands = 5;
        for (let band = 0; band < bands; band++) {
            const [y0, y1] = [(band / bands) * height, ((band + 1) / bands) * height];
            const radius = (y: number) => 1.1 - 0.5 * (y / height);
            mesh.cylinder(band % 2 ? trim : paint, [0, 0], radius(y0), [y0, y1], {
                topRadius: radius(y1),
                segments: 14,
            });
        }
        mesh.cylinder('fairSoot', [0, 0], 0.8, [height, height + 0.5], { topRadius: 0.85, segments: 14 });
        mesh.cylinder(paint, [0, 0], 0.95, [height + 0.5, height + 0.8], { topRadius: 0.1, segments: 14 });
        const turns = 2.4;
        const steps = Math.round(turns * 16);
        for (let step = 0; step < steps; step++) {
            const [a, b] = [step / steps, (step + 1) / steps];
            const point = (t: number): Vec3 => {
                const y = height - t * (height - 0.3);
                const reach = 1.22 - 0.5 * (y / height);
                return [Math.cos(t * turns * Math.PI * 2) * reach, y, Math.sin(t * turns * Math.PI * 2) * reach];
            };
            mesh.tube('fairBone', point(a), point(b), 0.16, 4);
        }
        mesh.orientedBox(
            random.pick(['fairRed', 'fairTeal', 'fairBlue'] as const),
            [1.5, 0.05, 0],
            [1.2, 0.05, 0.9],
            [0, 0, 0],
        );
        detailHelterSkelter(context, height, options.stripe);
        context.addCircleCollider([0, 0], 1.05);
    });

/** A helter-skelter's rail along its slide, door and windows up the tower, a cornice, a lantern room and a finial. */
const detailHelterSkelter = (context: ChunkContext, height: number, [, trim]: FairStripe): void => {
    const { mesh } = context;
    const radius = (y: number) => 1.1 - 0.5 * (y / height);
    const turns = 2.4;
    const steps = Math.round(turns * 16);
    const point = (t: number, lift: number, extra: number): Vec3 => {
        const y = height - t * (height - 0.3) + lift;
        const reach = 1.22 - 0.5 * ((y - lift) / height) + extra;
        return [Math.cos(t * turns * Math.PI * 2) * reach, y, Math.sin(t * turns * Math.PI * 2) * reach];
    };
    for (let step = 0; step < steps; step++) {
        const [a, b] = [step / steps, (step + 1) / steps];
        mesh.tube('chrome', point(a, 0.2, 0.15), point(b, 0.2, 0.15), 0.012, 4);
        mesh.tube('chrome', point(a, 0.2, -0.15), point(b, 0.2, -0.15), 0.012, 4);
        if (step % 2 === 0) mesh.tube('chrome', point(a, 0, 0.15), point(a, 0.2, 0.15), 0.008, 3);
    }
    mesh.box('fairSoot', [-0.2, 0, -1.1], [0.2, 1.2, -1.04]);
    for (let band = 1; band < 5; band++) {
        const y = (band / 5) * height;
        thinRing(mesh, band % 2 ? 'gold' : trim, [0, y, 0], radius(y) + 0.01, 'y');
    }
    mesh.cylinder('gold', [0, 0], 0.88, [height + 0.47, height + 0.53], { segments: 14, capped: false });
    for (let window = 0; window < 8; window++) {
        const angle = (window / 8) * Math.PI * 2 + 0.2;
        mesh.orientedBox(
            'darkWindow',
            [Math.cos(angle) * 0.83, height + 0.25, Math.sin(angle) * 0.83],
            [0.18, 0.3, 0.02],
            [0, Math.PI / 2 - angle, 0],
        );
    }
    mesh.tube('gold', [0, height + 0.8, 0], [0, height + 1.2, 0], 0.02, 5);
    mesh.sphere('gold', [0, height + 0.85, 0], 0.06, 8);
};

/** A popcorn cart on two spoked wheels: a glass case under a little striped roof, a handle to push it by. */
export const addPopcornCart = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { stripe: FairStripe; lights: FairLights },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [paint, trim] = options.stripe;
        mesh.roundedBox(paint, [-0.6, 0.45, -0.35], [0.6, 1.0, 0.35], 0.03, 1);
        mesh.box('glass', [-0.55, 1.0, -0.3], [0.55, 1.6, 0.3]);
        for (const x of [-0.55, 0.55])
            for (const z of [-0.3, 0.3]) mesh.tube('metalDark', [x, 1, z], [x, 1.6, z], 0.012, 3);
        if (random.chance(0.6)) mesh.box('fairCream', [-0.5, 1, -0.25], [0.5, 1.15 + random.range(0, 0.2), 0.25]);
        for (let tile = 0; tile < 6; tile++) {
            const x = -0.5 + tile * 0.2;
            mesh.box(tile % 2 ? trim : paint, [x, 1.6, -0.4], [x + 0.2, 1.65, 0.4]);
        }
        mesh.cylinder(trim, [0, 0], 0.75, [1.65, 1.95], { topRadius: 0.05, segments: 4 });
        for (const x of [-0.62, 0.62]) {
            mesh.torus('metalDark', [x, 0.28, 0.0], 0.28, 0.025, { axis: 'x' });
            mesh.tube('metalDark', [x, 0.28, -0.28], [x, 0.28, 0.28], 0.01, 3);
            mesh.tube('metalDark', [x, 0, -0.01], [x, 0.56, 0.01], 0.01, 3);
        }
        mesh.tube('metalDark', [0, 0.5, 0.35], [0, 0.95, 0.9], 0.02, 4);
        mesh.tube('metalDark', [-0.3, 0.95, 0.9], [0.3, 0.95, 0.9], 0.02, 4);
        if (options.lights !== 'dark')
            context.addLight([0, 1.4, 0.2], {
                color: 0xffd59a,
                candela: 3,
                behavior: { kind: 'flicker' },
                fill: false,
            });
        detailPopcornCart(context, trim);
        context.addBoxCollider({ x0: -0.7, z0: -0.4, x1: 0.7, z1: 0.9 });
    });

/** A popcorn cart's kettle, scoop, gas bottle, hub caps, spokes, corner studs and handle grips. */
const detailPopcornCart = (context: ChunkContext, trim: MaterialKey): void => {
    const { mesh } = context;
    mesh.box('chrome', [-0.58, 0.97, -0.33], [0.58, 1.0, 0.33]);
    for (const x of [-0.6, 0.6]) mesh.box(trim, [x - 0.02, 0.45, -0.37], [x + 0.02, 1.0, 0.37]);
    mesh.cylinder('chrome', [0.35, 0.0], 0.12, [1.0, 1.05], { segments: 10, topRadius: 0.1 });
    thinRing(mesh, 'chrome', [0.35, 1.05, 0.0], 0.1, 'y');
    mesh.box('chrome', [-0.2, 1.0, 0.0], [0.2, 1.04, 0.3]);
    mesh.box('chrome', [-0.2, 1.04, 0.3], [0.2, 1.1, 0.32]);
    mesh.cylinder('metalPaint', [-0.35, -0.1], 0.1, [0.15, 0.45], { segments: 10 });
    mesh.sphere('metalPaint', [-0.35, 0.45, -0.1], 0.1, 8);
    mesh.cylinder('metalDark', [-0.35, -0.1], 0.03, [0.45, 0.52], { segments: 6 });
    mesh.tube('rubber', [-0.35, 0.52, -0.1], [-0.2, 0.8, -0.2], 0.008, 4);
    for (const x of [-0.62, 0.62]) {
        mesh.cylinder('chrome', [x, 0], 0.06, [0.25, 0.31], { segments: 8 });
        for (let spoke = 0; spoke < 6; spoke++) {
            const angle = (spoke / 6) * Math.PI;
            mesh.tube(
                'metalDark',
                [x, 0.28 + Math.cos(angle) * 0.27, Math.sin(angle) * 0.27],
                [x, 0.28 - Math.cos(angle) * 0.27, -Math.sin(angle) * 0.27],
                0.006,
                3,
            );
        }
    }
    mesh.tube('rubber', [-0.3, 0.95, 0.9], [-0.12, 0.95, 0.9], 0.026, 6);
    mesh.tube('rubber', [0.12, 0.95, 0.9], [0.3, 0.95, 0.9], 0.026, 6);
    for (const [x, z] of [
        [-0.5, -0.3],
        [0.5, -0.3],
        [-0.5, 0.3],
        [0.5, 0.3],
    ] as Vec2[])
        stud(mesh, 'gold', [x, 1.665, z], 0.04);
};

/** A high striker's rail and puck, base plate, lever, hammer head and grip, bell bracket and numbered marks. */
const detailStrongman = (context: ChunkContext, top: number, [paint, trim]: FairStripe): void => {
    const { mesh } = context;
    mesh.tube('chrome', [-0.03, 0.95, -0.04], [-0.03, top - 0.4, -0.04], 0.012, 4);
    mesh.tube('chrome', [0.03, 0.95, -0.04], [0.03, top - 0.4, -0.04], 0.012, 4);
    mesh.cylinder('signalRed', [0, -0.04], 0.07, [0.95 + (top - 1.3) * 0.5, 0.95 + (top - 1.3) * 0.5 + 0.06], {
        segments: 8,
    });
    mesh.box('metalDark', [-0.45, top - 0.2, -0.22], [0.45, top - 0.1, -0.08]);
    mesh.box(trim, [-0.38, top - 0.1, -0.2], [0.38, top, -0.1]);
    mesh.tube('brass', [0, top - 0.1, -0.16], [0, top + 0.2, -0.16], 0.01, 4);
    mesh.roundedBox('darkPaint', [-0.25, 0.4, 0.1], [0.25, 0.43, 0.6], 0.01, 1);
    mesh.box('rubber', [-0.2, 0.43, 0.2], [0.2, 0.44, 0.5]);
    for (const x of [0.34, 0.72]) mesh.box('metalDark', [x, 0.83, 0.18], [x + 0.04, 1.07, 0.42]);
    mesh.tube('rubber', [0.9, 0.05, 0.5], [0.86, 0.3, 0.47], 0.032, 5);
    for (const y of [0.36, 1.0, 2.0, 3.0, 4.0]) mesh.box(paint, [-0.4, y, -0.1], [-0.2, y + 0.03, -0.095]);
};

/** A high striker: a tall tower of scale marks with a bell at the top and a mallet leant against the pad. */
export const addStrongman = (context: ChunkContext, placement: PropPlacement, options: { stripe: FairStripe }): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [paint, trim] = options.stripe;
        const top = random.range(4.2, 5.2);
        mesh.box(paint, [-0.4, 0, -0.2], [0.4, top, -0.1]);
        mesh.box('fairCream', [-0.1, 0.9, -0.1], [0.1, top - 0.4, -0.06]);
        for (let tick = 0; tick < 18; tick++) {
            const y = 0.9 + (tick / 17) * (top - 1.3);
            mesh.box(trim, [-0.18, y, -0.06], [tick % 3 ? -0.1 : 0.18, y + 0.03, -0.04]);
        }
        mesh.sphere('brass', [0, top + 0.15, -0.16], 0.22, 10);
        mesh.cylinder('brass', [0, -0.16], 0.12, [top - 0.1, top + 0.05], { segments: 8 });
        mesh.box('metalDark', [-0.6, 0, -0.1], [0.6, 0.35, 0.8]);
        mesh.box('woodPanel', [-0.3, 0.35, 0.1], [0.3, 0.4, 0.6]);
        mesh.tube('woodPanel', [0.9, 0.05, 0.5], [0.55, 0.9, 0.3], 0.03, 5);
        mesh.box('woodPanel', [0.34, 0.85, 0.2], [0.76, 1.05, 0.4]);
        detailStrongman(context, top, options.stripe);
        context.addBoxCollider({ x0: -0.6, z0: -0.2, x1: 0.6, z1: 0.8 });
    });

/**
 * A clock tower for the middle of a plaza: a stepped plinth, a slim shaft and a square head with a face on each
 * side, the hands stopped at four different times.
 */
export const addClockTower = (context: ChunkContext, placement: PropPlacement, [paint, trim]: FairStripe): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('concrete', [-0.9, 0, -0.9], [0.9, 0.2, 0.9]);
        mesh.box(paint, [-0.55, 0.2, -0.55], [0.55, 0.9, 0.55]);
        mesh.box(trim, [-0.3, 0.9, -0.3], [0.3, 4, 0.3], ['bottom']);
        mesh.box(paint, [-0.7, 4, -0.7], [0.7, 5.1, 0.7]);
        mesh.lathe(
            trim,
            [0, 5.1, 0],
            [
                [0.85, 0],
                [0.7, 0.1],
                [0.12, 0.8],
                [0, 1],
            ],
            4,
        );
        mesh.sphere('gold', [0, 6.2, 0], 0.08, 8);
        for (let side = 0; side < 4; side++) {
            mesh.withFrame({ position: [0, 0], turns: side as 0 | 1 | 2 | 3 }, () => {
                mesh.box('fairCream', [-0.58, 4.12, 0.7], [0.58, 5.0, 0.73]);
                for (const length of [0.34, 0.22]) {
                    const angle = random.range(0, Math.PI * 2);
                    mesh.tube(
                        'metalDark',
                        [0, 4.56, 0.76],
                        [Math.sin(angle) * length, 4.56 + Math.cos(angle) * length, 0.76],
                        0.016,
                        4,
                    );
                }
            });
        }
        detailClockTower(context, trim);
        context.addBoxCollider({ x0: -0.9, z0: -0.9, x1: 0.9, z1: 0.9 });
    });

/** A clock tower's mouldings, step plinth, hour marks and bezels on every face, belfry louvres and its ball finial. */
const detailClockTower = (context: ChunkContext, trim: MaterialKey): void => {
    const { mesh } = context;
    mesh.box('concrete', [-0.8, 0.2, -0.8], [0.8, 0.28, 0.8]);
    mesh.box(trim, [-0.62, 0.9, -0.62], [0.62, 0.98, 0.62]);
    mesh.box(trim, [-0.38, 3.88, -0.38], [0.38, 4.0, 0.38]);
    mesh.box('gold', [-0.74, 5.1, -0.74], [0.74, 5.16, 0.74]);
    mesh.box(trim, [-0.74, 3.96, -0.74], [0.74, 4.04, 0.74]);
    for (const side of [0, 1, 2, 3] as const)
        mesh.withFrame({ position: [0, 0], turns: side }, () => {
            thinRing(mesh, 'gold', [0, 4.56, 0.74], 0.43, 'z');
            for (let hour = 0; hour < 12; hour++) {
                const angle = (hour / 12) * Math.PI * 2;
                const reach = hour % 3 ? 0.36 : 0.34;
                mesh.box(
                    'metalDark',
                    [Math.sin(angle) * reach - 0.012, 4.56 + Math.cos(angle) * reach - 0.012, 0.735],
                    [Math.sin(angle) * reach + 0.012, 4.56 + Math.cos(angle) * reach + 0.012, 0.745],
                );
            }
            stud(mesh, 'gold', [0, 4.56, 0.77], 0.04);
        });
    thinRing(mesh, 'gold', [0, 5.6, 0], 0.3, 'y');
};

/**
 * A bandstand: a round deck one step up, ringed by slim posts under a pointed striped roof, a stool and a
 * music stand left behind. The deck is walkable from every side.
 */
export const addBandstand = (
    context: ChunkContext,
    placement: PropPlacement,
    radius: number,
    stripe: FairStripe,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [paint, trim] = stripe;
        const deck = 0.3;
        mesh.cylinder('concrete', [0, 0], radius, [-0.2, deck], { segments: 18 });
        context.addFloorPolygon(
            Array.from({ length: 12 }, (_, step): Vec3 => onCircle((step / 12) * Math.PI * 2, radius, deck)),
        );
        const posts = 6;
        for (let post = 0; post < posts; post++) {
            const angle = ((post + 0.5) / posts) * Math.PI * 2;
            const [x, , z] = onCircle(angle, radius - 0.3, 0);
            mesh.cylinder(trim, [x, z], 0.07, [deck, 3.1], { segments: 8 });
            context.addCircleCollider([x, z], 0.1);
        }
        mesh.torus(paint, [0, 3.1, 0], radius - 0.3, 0.05, { axis: 'y' });
        mesh.disc(paint, [0, 0], [0, radius + 0.3], 3.1, 'down');
        mesh.lathe(
            paint,
            [0, 3.1, 0],
            [
                [radius + 0.3, 0],
                [radius + 0.3, 0.1],
                [radius * 0.3, 0.9],
                [0.04, 1.4],
                [0, 1.45],
            ],
            18,
        );
        mesh.tube('gold', [0, 4.5, 0], [0, 4.9, 0], 0.02, 5);
        mesh.box('woodPanel', [0.2, deck, -0.5], [0.6, deck + 0.45, -0.1]);
        mesh.tube('metalDark', [-0.6, deck, 0.3], [-0.6 + random.range(-0.1, 0.1), deck + 1.1, 0.3], 0.012, 4);
        detailBandstand(context, radius, deck, stripe);
    });

/** A bandstand's post bases and capitals with gilt balls, a gilt ring on the deck, an eaves moulding and a finial ball. */
const detailBandstand = (context: ChunkContext, radius: number, deck: number, [, trim]: FairStripe): void => {
    const { mesh } = context;
    const posts = 6;
    for (let post = 0; post < posts; post++) {
        const angle = ((post + 0.5) / posts) * Math.PI * 2;
        const [x, , z] = onCircle(angle, radius - 0.3, 0);
        mesh.cylinder(trim, [x, z], 0.1, [deck, deck + 0.12], { segments: 8 });
        mesh.cylinder(trim, [x, z], 0.1, [3.0, 3.1], { segments: 8 });
        mesh.sphere('gold', [x, 3.18, z], 0.06, 6);
        thinRing(mesh, 'gold', [x, deck + 0.14, z], 0.075, 'y');
    }
    thinRing(mesh, 'gold', [0, deck + 0.002, 0], radius - 0.05, 'y');
    thinRing(mesh, trim, [0, 3.1, 0], radius + 0.3, 'y');
    mesh.sphere('gold', [0, 4.95, 0], 0.07, 8);
};
