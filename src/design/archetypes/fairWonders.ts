/**
 * The landmarks of the fairs, worth the walk to: a great wheel walked under, a helter-skelter climbed, a
 * scenic railway whose track runs on from room to room, a big top to walk into, a maze of mirrors with a
 * carousel at its heart and the dark of a ghost ride on foot.
 */
import type { ChunkContext } from '../../construction/ChunkContext';
import { addCanvasRoof, addCanvasWall, addCoasterTrack, canvases } from '../../construction/elements/fairStructures';
import { addGlow } from '../../construction/elements/lighting';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addSpiralStair } from '../../construction/elements/stairs';
import {
    addCarousel,
    addFerrisWheel,
    addFestoon,
    addGlyphSign,
    addTicketBooth,
    type FairLights,
    type FairStripe,
} from '../../construction/props/fairProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hashUnit } from '../../shared/random';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ZoneId } from '../../types/world';
import { spiralOf, stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { abandonedFair, type FairStyle, festoonPole, lightsOf, litter, seating, stringFestoons } from './fair';
import { layPark, plantPark } from './fairPark';
import { axisFrame, preferredAxis, randomTurns, turnsToward } from './recipes';

/** A point `radius` out from `centre` at `angle`. */
const out = ([x, z]: Vec2, angle: number, radius: number): Vec2 => [
    x + Math.cos(angle) * radius,
    z + Math.sin(angle) * radius,
];

const lifted = ([x, z]: Vec2, y: number): Vec3 => [x, y, z];

/** A ticket booth at `position`, turned to face `hub`, if the ground there is free. */
const booth = (context: ChunkContext, style: FairStyle, position: Vec2, hub: Vec2): void => {
    if (!context.placement.claim(rectAround(position, 0.95))) return;

    addTicketBooth(
        context,
        { position, turns: turnsToward([hub[0] - position[0], hub[1] - position[1]]) },
        context.random.pick(style.stripes),
        lightsOf(context, style),
    );
};

/** A few poles round the room with festoons from one to the next. */
const festoons = (context: ChunkContext, style: FairStyle, count: number): void => {
    const { random, size } = context;
    const paint = random.pick(style.stripes)[0];
    const poles: (Vec3 | undefined)[] = [];
    for (let pole = count; pole > 0; pole--)
        poles.push(festoonPole(context, [random.range(1.8, size - 1.8), random.range(1.8, size - 1.8)], 3.8, paint));
    stringFestoons(context, style, poles);
};

/**
 * A great wheel raised on its frames so far overhead that the midway runs on beneath it: its gondolas hang
 * over the paths and its crown stands high over the whole fair, seen from rooms away.
 */
export const greatWheel = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Under the great wheel',
    weight: 1,
    standsTall: true,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const centre = frame.point(size / 2, size / 2);
        const radius = random.range(6.6, 7);
        const spread = radius * 0.55;
        context.flatten(rectAround(centre, size / 2 - 1));
        const feet = [-1, 1].flatMap((end) =>
            [-1.7, 1.7].map((side) => frame.point(size / 2 + end * spread, size / 2 + side)),
        );
        for (const foot of feet) context.placement.reserve(rectAround(foot, 0.5));
        addFerrisWheel(context, { position: centre, turns: frame.facingAcross(1) }, radius, {
            stripe: random.pick(style.stripes),
            lights: lightsOf(context, style, 0.25),
            rusted: style.rusted,
            lift: 2.7,
        });
        const park = layPark(context, centre);
        booth(
            context,
            style,
            frame.point(size / 2 + random.pick([-1.8, 1.8]), size / 2 + random.pick([-3.6, 3.6])),
            centre,
        );
        for (let each = random.integer(1, 3); each > 0; each--)
            seating(context, [random.range(2, size - 2), random.range(2, size - 2)]);
        festoons(context, style, random.integer(3, 4));
        litter(context, random.integer(1, 4));
        plantPark(context, park);
    },
});

/** How the climbable helter-skelter stands: its post, the reach of its stair and the height of its deck, in metres. */
const climb = { inner: 1.05, outer: 2.85, deck: 5.2, sweep: 4.8, deckArc: 2.5 } as const;

/** The deck round the top of the climbable helter-skelter, from `from` radians, with its rail. */
const skelterDeck = (context: ChunkContext, centre: Vec2, from: number, [paint, trim]: FairStripe): void => {
    const { mesh } = context;
    const { inner, outer, deck, deckArc } = climb;
    const pieces = 7;
    for (let piece = 0; piece < pieces; piece++) {
        const [a, b] = [from + (deckArc * piece) / pieces, from + (deckArc * (piece + 1)) / pieces];
        const outline = [out(centre, a, inner), out(centre, a, outer), out(centre, b, outer), out(centre, b, inner)];
        mesh.prism(piece % 2 ? trim : 'woodPanel', outline, [deck - 0.24, deck], { sides: paint });
        context.addFloorPolygon(outline.map(([x, z]): Vec3 => [x, deck, z]));
        context.addPolygonCollider(outline, { bottom: deck - 0.24, top: deck - 0.02 });
    }
    const rail = (a: Vec2, b: Vec2) => {
        mesh.tube(paint, lifted(a, deck + 1.05), lifted(b, deck + 1.05), 0.045, 5);
        mesh.tube(trim, lifted(a, deck + 0.55), lifted(b, deck + 0.55), 0.025, 4);
        mesh.tube(paint, lifted(a, deck), lifted(a, deck + 1.05), 0.035, 4);
        mesh.tube(paint, lifted(b, deck), lifted(b, deck + 1.05), 0.035, 4);
        context.addSegmentCollider(a, b, 0.06, { bottom: deck, top: deck + 1.05 });
    };
    for (let piece = 0; piece < pieces; piece++) {
        const [a, b] = [from + (deckArc * piece) / pieces, from + (deckArc * (piece + 1)) / pieces];
        rail(out(centre, a, outer - 0.06), out(centre, b, outer - 0.06));
    }
    rail(out(centre, from + deckArc, inner), out(centre, from + deckArc, outer - 0.06));
    context.addRail(out(centre, from + 0.4, outer - 0.06), out(centre, from + 1.2, outer - 0.06), deck, 1.05);
};

/** The slide of the helter-skelter winding round outside its stair, from the deck to a mat on the ground. */
const skelterSlide = (context: ChunkContext, centre: Vec2, from: number, paint: MaterialKey): void => {
    const { mesh } = context;
    const radius = climb.outer + 0.35;
    const [sweep, steps] = [4.5, 36];
    const at = (step: number, reach: number, rise: number): Vec3 =>
        lifted(
            out(centre, from + (sweep * step) / steps, reach),
            climb.deck - ((climb.deck - 0.25) * step) / steps + rise,
        );
    for (let step = 0; step < steps; step++) {
        mesh.tube('fairBone', at(step, radius, 0), at(step + 1, radius, 0), 0.22, 5);
        for (const [reach, rise] of [
            [radius + 0.24, 0.24],
            [radius - 0.24, 0.2],
        ])
            mesh.tube(paint, at(step, reach, rise), at(step + 1, reach, rise), 0.05, 4);
        const [x, y, z] = at(step, radius, 0);
        if (y < 1.6) context.addCircleCollider([x, z], 0.3, { bottom: 0, top: y + 0.2 });
        else if (step % 6 === 0)
            mesh.tube(
                'metalDark',
                [x, y, z],
                lifted(out(centre, from + (sweep * step) / steps, climb.inner), y - 0.6),
                0.035,
                4,
            );
    }
    const [x, , z] = at(steps, radius, 0);
    mesh.box('fairTeal', [x - 0.5, 0, z - 0.5], [x + 0.5, 0.06, z + 0.5]);
};

/**
 * A helter-skelter to be climbed: a stair winding up round its striped tower to a deck under the lamp, the
 * slide coiling down outside, and the whole fair to be looked over from the top.
 */
export const helterClimb = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Climb the helter-skelter',
    weight: 1,
    standsTall: true,
    takesStairs: false,
    build: (context) => {
        const { size, random, mesh } = context;
        const centre: Vec2 = [size / 2 + random.range(-0.6, 0.6), size / 2 + random.range(-0.6, 0.6)];
        const { inner, outer, deck, sweep } = climb;
        context.flatten(rectAround(centre, outer + 1.4));
        context.placement.reserve(rectAround(centre, outer + 0.8));
        const stripe = random.pick(style.stripes);
        const [paint, trim] = stripe;
        const start = random.range(0, Math.PI * 2);
        addSpiralStair(context, {
            center: centre,
            inner,
            outer,
            startAngle: start,
            sweep,
            from: 0,
            to: deck,
            post: paint,
            ...spiralOf(stairLookFor(context)),
        });
        skelterDeck(context, centre, start + sweep, stripe);
        skelterSlide(context, centre, start + 1.4, trim);
        // The tower going on up past the deck, its stripes, its lamp room and its flag.
        for (let band = 0; band < 5; band++) {
            const [low, high] = [deck + band * 0.75, deck + (band + 1) * 0.75];
            const radius = inner - band * 0.08;
            mesh.cylinder(band % 2 ? paint : trim, centre, radius, [low, high], {
                topRadius: radius - 0.08,
                segments: 12,
            });
        }
        context.addCircleCollider(centre, inner, { bottom: deck, top: deck + 2 });
        const crown = deck + 3.75;
        mesh.cylinder('fairSoot', centre, 0.6, [crown, crown + 0.55], { segments: 10 });
        mesh.cylinder(paint, centre, 0.95, [crown + 0.55, crown + 1.5], { topRadius: 0.05, segments: 12 });
        mesh.tube('gold', lifted(centre, crown + 1.5), lifted(centre, crown + 2.4), 0.03, 4);
        const lights = lightsOf(context, style, 0.5);
        const park = layPark(context, out(centre, start, outer + 1.3));
        for (let pole = 0; pole < 4; pole++) {
            const tie = festoonPole(context, out(centre, start + 0.8 + pole * 1.6, random.range(5.2, 6.4)), 3.4, trim);
            if (tie) addFestoon(context, lifted(centre, crown + 0.5), tie, random.range(0.9, 1.6), lights);
        }
        booth(context, style, out(centre, start - 0.7, outer + 2.2), centre);
        litter(context, random.integer(1, 3));
        plantPark(context, park);
    },
});

/** How high the coaster's lines run over the ground at a point of the world, along x. */
const lineHeight = (x: number): number => 6.4 + 1.3 * Math.sin(x / 5.9) + 0.6 * Math.sin(x / 2.1);

/** How far in from a room's north side the coaster's lines run, in metres, and how often a row of rooms has one. */
const coasterLine = { inset: 1.9, odds: 0.3 } as const;

const outdoorFairs: ReadonlySet<ZoneId> = new Set(['fair', 'nightFair', 'ghostPark']);

/** The track over the ground at chunk coordinates `[x, z]`, as high over it as the line runs there. */
const overGround = (context: ChunkContext, [x, z]: Vec2): Vec3 => [
    x,
    context.groundHeight([x, z]) + lineHeight(context.origin[0] + x),
    z,
];

/** The paint and the timber of a room's scenic railway, rusted in the overgrown park. */
const railway = (context: ChunkContext): { paint: MaterialKey; timber: MaterialKey } =>
    context.info.record.zone === 'ghostPark'
        ? { paint: 'metalRust', timber: 'deadwood' }
        : { paint: 'fairRed', timber: 'fairCream' };

/**
 * The scenic railway carried on across a row of fair rooms: some rows of the world have its track running
 * along them high overhead, on into the next room and the next, so it can be followed.
 */
export const addCoasterLine = (context: ChunkContext): void => {
    const { info, size } = context;
    if (!outdoorFairs.has(info.record.zone) || !context.isOutdoor) return;
    if (hashUnit(info.worldSeed, 'coaster', info.coordinates.z) >= coasterLine.odds) return;

    const path = Array.from({ length: 17 }, (_, index) =>
        overGround(context, [(index * size) / 16, coasterLine.inset]),
    );
    addCoasterTrack(context, { path, ...railway(context), bent: 4 });
};

/**
 * The scenic railway's yard: the track comes in high from one side, climbs and dives in a great coil over
 * the room, the paths threading between its timbers, and runs out the far side to wherever it goes next.
 */
export const coasterYard = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Scenic railway',
    weight: 1.2,
    standsTall: true,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(0.2, 1)];
        context.flatten(rectAround(centre, size / 2 - 0.8));
        const park = layPark(context, centre, { plaza: 2.4 });
        const radius = random.range(4.6, 5.4);
        const { inset } = coasterLine;
        const west = overGround(context, [0, inset]);
        const east = overGround(context, [size, inset]);
        // In from the west, once round and a half climbing and diving, and out to the east.
        const turns = 1;
        const steps = 36;
        const coil = Array.from({ length: steps + 1 }, (_, index): Vec3 => {
            const t = index / steps;
            const angle = -Math.PI / 2 - 0.6 - t * (Math.PI * 2 * turns - 1.2);
            const [x, z] = out(centre, angle, radius);
            const swoop = 7.2 + 3.4 * Math.sin(t * Math.PI * 3 + 0.4) - 1.2 * t;
            return [x, context.groundHeight([x, z]) + Math.max(3, swoop), z];
        });
        const join = (from: Vec3, to: Vec3): Vec3[] =>
            [0.25, 0.5, 0.75].map(
                (t): Vec3 => [
                    from[0] + (to[0] - from[0]) * t,
                    from[1] + (to[1] - from[1]) * t,
                    from[2] + (to[2] - from[2]) * t,
                ],
            );
        const path = [west, ...join(west, coil[0]), ...coil, ...join(coil[steps], east), east];
        const lines = railway(context);
        addCoasterTrack(context, { path, ...lines, bent: 3 });
        // A car left at the top of a climb.
        const [x, y, z] = coil[random.integer(6, steps - 6)];
        const [paint, trim] = random.pick(style.stripes);
        context.mesh.roundedBox(paint, [x - 0.6, y + 0.1, z - 0.6], [x + 0.6, y + 0.7, z + 0.6], 0.16, 1);
        context.mesh.box(trim, [x - 0.62, y + 0.4, z - 0.62], [x + 0.62, y + 0.5, z + 0.62]);
        booth(context, style, [centre[0] + random.pick([-2.6, 2.6]), centre[1] + random.pick([-2.6, 2.6])], centre);
        if (context.placement.claim(rectAround(centre, 1, 0.3)))
            addGlyphSign(
                context,
                { position: centre, turns: randomTurns(random) },
                { width: 1.8, lights: lightsOf(context, style, 0.3) },
            );
        festoons(context, style, random.integer(2, 4));
        litter(context, random.integer(1, 4));
        plantPark(context, park);
    },
});

/** The corners of a regular outline of `count` sides `radius` round `centre`, the first at `turn`. */
const ringOf = (centre: Vec2, radius: number, count: number, turn = 0): Vec2[] =>
    Array.from({ length: count }, (_, index) => out(centre, turn + (index / count) * Math.PI * 2, radius));

/** A big top's benches: two tiers in arcs between the flaps, their backs to the canvas. */
const bleachers = (context: ChunkContext, centre: Vec2, flaps: readonly number[], paint: MaterialKey): void => {
    const { mesh } = context;
    const count = 24;
    for (let index = 0; index < count; index++) {
        const angle = ((index + 0.5) / count) * Math.PI * 2;
        const nearFlap = flaps.some(
            (flap) => Math.abs(Math.atan2(Math.sin(angle - flap), Math.cos(angle - flap))) < 0.5,
        );
        if (nearFlap) continue;

        for (const [radius, height] of [
            [4.3, 0.42],
            [5.15, 0.78],
        ]) {
            const half = (Math.PI / count) * radius;
            const [x, z] = out(centre, angle, radius);
            const yaw = Math.PI / 2 - angle;
            mesh.orientedBox('plankOld', [x, height, z], [half * 2, 0.07, 0.42], [0, yaw, 0]);
            mesh.orientedBox(paint, [x, height / 2, z], [half * 1.7, height, 0.06], [0, yaw, 0]);
            const [tx, tz] = [-Math.sin(angle) * half, Math.cos(angle) * half];
            context.addSegmentCollider([x - tx, z - tz], [x + tx, z + tz], 0.18);
        }
    }
};

/** The big top's two masts, festooned down to the wall, with a trapeze's ropes and bar between them. */
const trapezePoles = (context: ChunkContext, centre: Vec2, radius: number, peak: number, lights: FairLights): void => {
    const { mesh } = context;
    for (const sign of [-1, 1]) {
        const pole: Vec2 = [centre[0] + sign * 3, centre[1]];
        mesh.tube('oakBeam', lifted(pole, 0), lifted(pole, peak - 1.4), 0.12, 6);
        context.addCircleCollider(pole, 0.14);
        for (const angle of [sign > 0 ? 0.8 : 2.3, sign > 0 ? -0.8 : -2.3])
            addFestoon(context, lifted(pole, 5.4), lifted(out(centre, angle, radius - 0.3), 3.1), 0.5, lights);
        // The trapeze's ropes and bar.
        const hang: Vec2 = [centre[0] + sign * 0.55, centre[1]];
        mesh.tube('rubber', lifted(hang, peak - 0.9), lifted(hang, 4.6), 0.012, 3);
    }
    mesh.tube('chrome', [centre[0] - 0.65, 4.6, centre[1]], [centre[0] + 0.65, 4.6, centre[1]], 0.03, 5);
};

/** The ring: its sawdust, its curb to step over and a drum left in the middle of it. */
const sawdustRing = (context: ChunkContext, centre: Vec2, [paint, trim]: FairStripe): void => {
    const { mesh, random } = context;
    mesh.disc('cardboard', centre, [0, 2.7], 0.012);
    for (const [index, [x, z]] of ringOf(centre, 2.8, 20).entries()) {
        const angle = (index / 20) * Math.PI * 2;
        mesh.orientedBox(index % 2 ? paint : trim, [x, 0.12, z], [0.24, 0.24, 0.86], [0, -angle, 0]);
    }
    const drum = out(centre, random.range(0, Math.PI * 2), random.range(0, 1.2));
    mesh.cylinder(paint, drum, 0.55, [0, 0.8], { topRadius: 0.42, segments: 12 });
    mesh.cylinder('gold', drum, 0.46, [0.8, 0.86], { segments: 12 });
    context.addCircleCollider(drum, 0.55);
};

/**
 * A big top standing open: in through one of its flaps to the ring of sawdust, the benches climbing into the
 * shadow round it, a trapeze hanging still and the striped roof going up to its poles.
 */
export const bigTop = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Inside the big top',
    weight: 1.3,
    standsTall: true,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const radius = 6.2;
        context.flatten(rectAround(centre, radius + 1.2));
        context.placement.reserve(rectAround(centre, radius + 0.3));
        context.addRefuge(rectAround(centre, radius * 0.7), 6);
        const canvas = random.pick(canvases);
        const flaps = [0, 1, 2, 3].filter((side) => side < 2 || random.chance(0.6)).map((side) => (side * Math.PI) / 2);
        if (random.chance(0.5)) flaps.forEach((flap, index) => (flaps[index] = flap + Math.PI / 2));
        const walls = ringOf(centre, radius, 28);
        walls.forEach((from, index) => {
            const angle = ((index + 0.5) / walls.length) * Math.PI * 2;
            const open = flaps.some(
                (flap) => Math.abs(Math.atan2(Math.sin(angle - flap), Math.cos(angle - flap))) < 0.24,
            );
            if (!open) addCanvasWall(context, from, walls[(index + 1) % walls.length], 3.1, canvas);
        });
        const peak = random.range(8.4, 9.4);
        addCanvasRoof(context, {
            canvas,
            heights: [3.3, peak],
            eaves: ringOf(centre, radius + 0.15, 14),
            peak: centre,
        });
        const lights = lightsOf(context, style, 0.6);
        trapezePoles(context, centre, radius, peak, lights);
        const [paint, trim] = random.pick(style.stripes);
        sawdustRing(context, centre, [paint, trim]);
        bleachers(context, centre, flaps, paint);
        if (lights !== 'dark')
            addLightCone(context, [centre[0], peak - 1.2, centre[1]], 2.6, {
                material: style.glow(context) === 'neon' ? 'spotMagenta' : 'spotAmber',
                topRadius: 0.25,
                candela: 16,
            });
        else context.addLight([centre[0], 4, centre[1]], { color: 0xffc890, candela: 9, behavior: { kind: 'steady' } });
        for (const corner of [
            [1.3, 1.3],
            [size - 1.3, size - 1.3],
            [size - 1.3, 1.3],
        ] satisfies Vec2[])
            if (random.chance(0.6)) booth(context, style, corner, centre);
        litter(context, random.integer(1, 3));
    },
});

/** The maze of mirrors: its cells along a side, their width and where the first starts, in metres. */
const maze = { cells: 6, width: 2, from: 2, height: 2.6 } as const;

type Cell = [number, number];

/** The cells at the middle of the maze, cleared into one court. */
const court: readonly Cell[] = [
    [2, 2],
    [3, 2],
    [2, 3],
    [3, 3],
];

const cellKey = ([x, z]: Cell): number => z * maze.cells + x;
const wallKey = (a: Cell, b: Cell): string => `${Math.min(cellKey(a), cellKey(b))}:${Math.max(cellKey(a), cellKey(b))}`;

const besideCell = ([x, z]: Cell): Cell[] =>
    (
        [
            [x + 1, z],
            [x - 1, z],
            [x, z + 1],
            [x, z - 1],
        ] satisfies Cell[]
    ).filter(([a, b]) => a >= 0 && b >= 0 && a < maze.cells && b < maze.cells);

/** The walls of a maze left open: a tree of ways out from the court to every cell, and a few loops besides. */
const carve = (context: ChunkContext): Set<string> => {
    const { random } = context;
    const open = new Set<string>();
    for (const a of court) for (const b of court) open.add(wallKey(a, b));
    const visited = new Set(court.map(cellKey));
    const stack: Cell[] = [...court];
    while (stack.length) {
        const cell = stack[stack.length - 1];
        const next = besideCell(cell).filter((each) => !visited.has(cellKey(each)));
        if (!next.length) {
            stack.pop();
            continue;
        }
        const chosen = random.pick(next);
        visited.add(cellKey(chosen));
        open.add(wallKey(cell, chosen));
        stack.push(chosen);
    }
    for (let loop = 0; loop < 6; loop++) {
        const cell: Cell = [random.integer(0, maze.cells - 1), random.integer(0, maze.cells - 1)];
        open.add(wallKey(cell, random.pick(besideCell(cell))));
    }
    return open;
};

/** One wall of the maze from `from` to `to`: a mirror, now and then painted canvas or lit glass, gilt posts. */
const mazeWall = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    const { mesh, random } = context;
    const { height } = maze;
    const panel = random.weighted<MaterialKey>({ fairMirror: 5, fairCanvas: 1.4, fairCanvasRed: 1, fairPlum: 1 });
    const alongX = from[1] === to[1];
    const size: Vec3 = alongX
        ? [Math.abs(to[0] - from[0]), height - 0.3, 0.06]
        : [0.06, height - 0.3, Math.abs(to[1] - from[1])];
    mesh.orientedBox(panel, [(from[0] + to[0]) / 2, (height - 0.3) / 2 + 0.12, (from[1] + to[1]) / 2], size, [0, 0, 0]);
    mesh.tube('gold', lifted(from, height - 0.14), lifted(to, height - 0.14), 0.045, 5);
    mesh.tube('fairSoot', lifted(from, 0.06), lifted(to, 0.06), 0.06, 4);
    mesh.tube('gold', lifted(from, 0), lifted(from, height), 0.05, 5);
    context.addSegmentCollider(from, to, 0.07);
};

/** The maze's mirrors: a wall wherever the way was not carved, and round its edge a way in on each side. */
const mazeWalls = (context: ChunkContext, open: ReadonlySet<string>): void => {
    const { random } = context;
    const { cells, width, from } = maze;
    const entrances = [0, 1, 2, 3].map(() => random.integer(1, cells - 2));
    const at = (index: number) => from + index * width;
    for (let x = 0; x < cells; x++)
        for (let z = 0; z < cells; z++) {
            if (x + 1 < cells && !open.has(wallKey([x, z], [x + 1, z])))
                mazeWall(context, [at(x + 1), at(z)], [at(x + 1), at(z + 1)]);
            if (z + 1 < cells && !open.has(wallKey([x, z], [x, z + 1])))
                mazeWall(context, [at(x), at(z + 1)], [at(x + 1), at(z + 1)]);
        }
    for (let cell = 0; cell < cells; cell++) {
        const [low, high] = [at(cell), at(cell + 1)];
        if (cell !== entrances[0]) mazeWall(context, [low, from], [high, from]);
        if (cell !== entrances[1]) mazeWall(context, [low, at(cells)], [high, at(cells)]);
        if (cell !== entrances[2]) mazeWall(context, [from, low], [from, high]);
        if (cell !== entrances[3]) mazeWall(context, [at(cells), low], [at(cells), high]);
    }
};

/**
 * A maze of mirrors: walls that give back the walker from every side, round the turns of which, at its
 * heart, a small carousel stands with its organ.
 */
export const mirrorMaze = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Mirror maze',
    weight: 1.1,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const { cells, width, from } = maze;
        const at = (index: number) => from + index * width;
        const centre: Vec2 = [size / 2, size / 2];
        context.flatten(rectAround(centre, size / 2 - 1));
        context.placement.reserve(rectOf(from - 0.3, from - 0.3, size - from + 0.3, size - from + 0.3));
        mazeWalls(context, carve(context));
        const stripe = random.pick(style.stripes);
        addCarousel(context, centre, 1.35, { stripe, lights: lightsOf(context, style, 0.7) });
        const lights = lightsOf(context, style, 0.4);
        for (const [a, b] of [
            [
                [from, from],
                [size - from, size - from],
            ],
            [
                [size - from, from],
                [from, size - from],
            ],
        ] satisfies [Vec2, Vec2][]) {
            addFestoon(context, lifted(a, 3.4), [centre[0], 5, centre[1]], 0.3, lights);
            addFestoon(context, [centre[0], 5, centre[1]], lifted(b, 3.4), 0.3, lights);
            for (const end of [a, b]) context.mesh.tube(stripe[0], lifted(end, 0), lifted(end, 3.4), 0.06, 5);
        }
        for (let each = 0; each < 3; each++)
            context.addLight([at(random.integer(1, cells - 1)), 2.9, at(random.integer(1, cells - 1))], {
                color: random.pick([0xffb0d0, 0xa8d8ff, 0xffd8a0]),
                candela: 4,
                behavior: { kind: 'steady' },
            });
    },
});

/** A painted fright on a flat: a ghost, a devil or a skull, each its own size, with two eyes that brighten and dim. */
const fright = (context: ChunkContext, [x, z]: Vec2, facing: 1 | -1): void => {
    const { mesh, random } = context;
    const kind = random.pick(['ghost', 'ghost', 'devil', 'skull'] as const);
    const scale = random.range(0.7, 1.4);
    const y = random.range(1.1, 2);
    const paint = { ghost: 'fairBone', devil: 'fairRed', skull: 'fairCream' } as const;
    const corner = (dx: number, dy: number): Vec3 => [x + facing * dx * scale, y + dy * scale, z];
    const tilt = random.range(-0.3, 0.3);
    mesh.ellipsoid(
        paint[kind],
        corner(0, 0.2),
        [0.32 * scale, (kind === 'skull' ? 0.34 : 0.46) * scale, 0.04],
        [0, 1, 0],
        0,
        8,
    );
    if (kind === 'ghost')
        mesh.triangle(paint[kind], [corner(-0.32, 0.1), corner(tilt, -0.9), corner(0.32, 0.1)], [0, 0, facing]);
    if (kind === 'skull')
        mesh.box(paint[kind], [x - 0.17 * scale, y - 0.28 * scale, z - 0.03], [x + 0.17 * scale, y, z + 0.03]);
    if (kind === 'devil')
        for (const side of [-1, 1])
            mesh.triangle(
                paint[kind],
                [corner(side * 0.12 - 0.09, 0.56), corner(side * 0.12 + 0.09, 0.56), corner(side * 0.36, 0.98)],
                [0, 0, facing],
            );
    const eyes = kind === 'devil' ? 'bulbWarm' : 'signalRed';
    for (const side of [-0.12, 0.12])
        addGlow(context, eyes, { behavior: { kind: 'pulse', periodSeconds: 3, minimum: 0.2 } }, (slot) =>
            mesh.sphere(slot, [x + side * scale, y + 0.32 * scale, z + facing * 0.05], 0.045 * scale, 5),
        );
};

/** A flat of the dark ride from `from` to `to`, black and painted, stopping whoever walks into it. */
const darkFlat = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    const { mesh, random } = context;
    const height = 3.1;
    const rect = rectOf(from[0] - 0.08, from[1] - 0.08, to[0] + 0.08, to[1] + 0.08);
    mesh.box('fairLacquer', [rect.x0, 0, rect.z0], [rect.x1, height, rect.z1]);
    context.addBoxCollider(rect);
    const alongX = rect.x1 - rect.x0 > rect.z1 - rect.z0;
    const length = alongX ? rect.x1 - rect.x0 : rect.z1 - rect.z0;
    for (let along = 0.6; along < length - 0.4; along += random.range(0.8, 1.6)) {
        const at = (alongX ? rect.x0 : rect.z0) + along;
        const peak = height + random.range(0.2, 0.9);
        const spike: [Vec3, Vec3, Vec3] = alongX
            ? [
                  [at - 0.35, height, from[1]],
                  [at + 0.35, height, from[1]],
                  [at, peak, from[1]],
              ]
            : [
                  [from[0], height, at - 0.35],
                  [from[0], height, at + 0.35],
                  [from[0], peak, at],
              ];
        const normal: Vec3 = alongX ? [0, 0, 1] : [-1, 0, 0];
        mesh.triangle('fairSoot', spike, normal);
        mesh.triangle('fairSoot', [spike[0], spike[2], spike[1]], [-normal[0], 0, -normal[2]]);
        if (alongX) {
            fright(context, [at, rect.z0 - 0.04], -1);
            if (random.chance(0.5)) fright(context, [at + 0.3, rect.z1 + 0.04], 1);
        }
    }
};

/** Where a ghost ride's way runs: the z of its outer flats and the x of its two inner ones. */
type RideWay = { north: number; south: number; first: number; second: number };

/** The ride's rails along the way between its flats, and its car left where it stopped. */
const rideRails = (context: ChunkContext, style: FairStyle, { north, south, first, second }: RideWay): void => {
    const { size, random, mesh } = context;
    const rails: Vec2[] = [
        [2.6, north + 1.3],
        [first - 1, north + 1.6],
        [first - 1, south - 1.3],
        [second - 1.2, south - 1.3],
        [second - 0.9, north + 1.3],
        [size - 2.6, north + 1.3],
    ];
    for (let index = 0; index + 1 < rails.length; index++)
        for (const offset of [-0.3, 0.3])
            mesh.tube(
                'metalRust',
                [rails[index][0] + offset, 0.03, rails[index][1] + offset],
                [rails[index + 1][0] + offset, 0.03, rails[index + 1][1] + offset],
                0.025,
                4,
            );
    const [carX, carZ] = [rails[1][0], random.range(north + 2.4, south - 2.4)];
    const [paint, trim] = random.pick(style.stripes);
    mesh.roundedBox(paint, [carX - 0.45, 0.14, carZ - 0.65], [carX + 0.45, 0.62, carZ + 0.65], 0.14, 1);
    mesh.roundedBox(trim, [carX - 0.45, 0.62, carZ - 0.65], [carX + 0.45, 1.05, carZ - 0.35], 0.08, 1);
    context.addBoxCollider(rectAround([carX, carZ], 0.45, 0.65));
    context.addSeat([carX, 0.62, carZ], { posture: 'upright' });
};

/** The graveyard at the far end of the way, and its moon. */
const graveyard = (context: ChunkContext, { south, second }: RideWay): void => {
    const { size, random, mesh } = context;
    for (let stone = 0; stone < 6; stone++) {
        const [x, z] = [
            size - 4.6 + (stone % 3) * 0.9 + random.range(-0.2, 0.2),
            south - 0.55 - Math.floor(stone / 3) * 0.9,
        ];
        if (Math.abs(x - second) < 0.5) continue;

        const tall = random.range(0.5, 0.95);
        mesh.orientedBox(
            'fairBone',
            [x, tall / 2, z],
            [0.42, tall, 0.09],
            [random.range(-0.12, 0.12), 0, random.range(-0.15, 0.15)],
        );
        context.addBoxCollider(rectAround([x, z], 0.22, 0.08));
    }
    mesh.ellipsoid('fairCream', [size - 3.6, 2.4, south - 0.14], [0.55, 0.55, 0.03], [0, 1, 0], 0, 12);
};

/**
 * A ghost ride walked on foot: black flats leading one way and then the other under drapes, painted things
 * looming out with red eyes, the ride's rails underfoot and its car left where it stopped, and round the last
 * turn a graveyard under a painted moon.
 */
export const darkRide = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Ghost ride on foot',
    weight: 1,
    takesStairs: false,
    build: (context) => {
        const { size, random, mesh } = context;
        context.flatten(rectAround([size / 2, size / 2], size / 2 - 1));
        context.placement.reserve(rectOf(1.8, 4.4, size - 1.8, size - 4.4));
        context.addRefuge(rectOf(4, 5.4, size - 4, size - 5.4), 3.4);
        const [north, south] = [5, size - 5];
        const [first, second] = [random.range(6, 7.4), random.range(9, 10.4)];
        darkFlat(context, [2.2, north], [size - 4.4, north]);
        darkFlat(context, [4.4, south], [size - 2.2, south]);
        darkFlat(context, [first, north + 0.1], [first, south - 2.6]);
        darkFlat(context, [second, north + 2.6], [second, south - 0.1]);
        // Drapes sagging over the middle of the way, leaving its turns open to the dark overhead.
        for (let x = 4.4; x < size - 4.5; x += 1.2)
            mesh.orientedBox(
                'fairPlum',
                [x + 0.6, 3.05 + random.range(-0.1, 0.1), size / 2],
                [1.1, 0.03, south - north],
                [0, 0, random.range(-0.08, 0.08)],
            );
        const way = { north, south, first, second };
        rideRails(context, style, way);
        graveyard(context, way);
        const lamps = [
            [3.4, north + 0.4, 0xff3a20],
            [first + 0.5, south - 0.5, 0x40ff80],
            [second + 0.5, north + 0.5, 0x8a50ff],
            [size - 3.4, south - 0.8, 0x6fb8ff],
        ] as const;
        for (const [x, z, color] of lamps) {
            mesh.sphere('fairSoot', [x, 0.18, z], 0.12, 6);
            context.addLight([x, 1.1, z], { color, candela: 4, behavior: { kind: 'flicker' } });
        }
        addGlyphSign(
            context,
            { position: [size / 2, 2.6], turns: 0 },
            { width: 2.6, lights: lightsOf(context, style, 0.4) },
        );
        festoons(context, style, random.integer(2, 3));
        litter(context, random.integer(1, 3));
    },
});

/** The landmarks as the fair left to the weather has them. */
export const fairWonderArchetypes = {
    greatWheel: greatWheel(abandonedFair),
    helterClimb: helterClimb(abandonedFair),
    coasterYard: coasterYard(abandonedFair),
    bigTop: bigTop(abandonedFair),
    mirrorMaze: mirrorMaze(abandonedFair),
    darkRide: darkRide(abandonedFair),
} satisfies Record<string, Archetype>;
