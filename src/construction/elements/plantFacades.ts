import { isOpenYard } from '../../design/openYards';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import { hash, SeededRandom, valueNoise } from '../../shared/random';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { drawGreatFan } from '../props/machineProps';
import { yardBeacon } from '../props/yardProps';
import type { Bay, FacadeBuilder, FacadeSite } from './facadeSite';
import { addSmoke } from './plumes';

/**
 * What stands where a yard closes: never a wall, but the face of a mountain of plant. At a body's height it is
 * furnace mouths, manifolds and shutters; over that, decks carry vessels, ducts, hoppers, fans and tanks out over
 * the way, one tier on another, each set back or pushed forward as if nobody had ever drawn a plan; and out of the
 * top of it chimneys go on up until the smog has them.
 */

/** How high the heap of plant rises along an edge, in metres, and how far apart its summits lie. */
export const plantHeap = { lowest: 12, highest: 38, wavelength: 41 } as const;

/** How high the plant is heaped at a world point: the same from both sides of an edge, so its two faces share a summit. */
export const plantHeightAt = (seed: number, [x, z]: Vec2): number => {
    const { lowest, highest, wavelength } = plantHeap;
    const swell = 0.5 + 0.75 * valueNoise(x / wavelength, z / wavelength, hash(seed, 'plant'));
    return lowest + (highest - lowest) * clamp(swell, 0, 1) ** 1.5;
};

/**
 * How high the plant may be heaped at most over a wall `wall` metres high on `side` of a chunk: just over whatever stands
 * behind it where the yard on either side lies open, so that its sky comes down low.
 */
export const plantLimitOf = (
    { record, edges }: Pick<ChunkInfo, 'record' | 'edges'>,
    side: Side,
    wall: number,
): number =>
    [record, edges[side].neighbor].some(({ archetype }) => isOpenYard(archetype)) ? wall + 1 : Number.POSITIVE_INFINITY;

/** Where lamps burn in a heap: the odds of one to each cell of its face, and how low the lowest hangs. All in metres. */
const heapLamps = { odds: 0.16, cell: [3.2, 4.8], lowest: 5.5, window: [0.42, 0.62] } as const;

/** A lamp in a heap: how far along its edge it hangs, as a share of it, and how high. */
type HeapLamp = { share: number; y: number };

/**
 * The lamps in the heap over an edge from `from` to `to` in the world, under `most`. A heap and its likeness from afar
 * burn the same ones, so none of them moves as the player comes up to it.
 */
export const plantLamps = (seed: number, from: Vec2, to: Vec2, most: number): HeapLamp[] => {
    const { odds, cell, lowest } = heapLamps;
    const along = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) ? 0 : 1;
    const [start, end] = [from[along], to[along]];
    const across = Math.round(from[1 - along]);
    const lamps: HeapLamp[] = [];
    for (let column = Math.floor(Math.min(start, end) / cell[0]); column * cell[0] < Math.max(start, end); column++)
        for (let row = 0; lowest + row * cell[1] < Math.min(most, plantHeap.highest); row++) {
            const random = new SeededRandom(hash(seed, along, across, column, row, 'plant lamps'));
            if (!random.chance(odds)) continue;

            const share = ((column + random.next()) * cell[0] - start) / (end - start);
            const y = lowest + (row + random.next()) * cell[1];
            const [x, z] = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
            if (share >= 0 && share < 1 && y + 1 < Math.min(most, plantHeightAt(seed, [x, z])))
                lamps.push({ share, y });
        }
    return lamps;
};

const steels = ['rustDeep', 'rustBright', 'sootyIron', 'rustDeep', 'machineGreen'] as const;
const claddings = ['worksPlate', 'worksConcrete', 'worksSheeting', 'worksBrick'] as const satisfies MaterialKey[];

/** Whatever plant is heaped against: a yard's side, or the flank of a mountain of it. */
export type PlantSite = Pick<FacadeSite, 'mesh' | 'random' | 'context'>;

/** A stretch of the face: along the wall, up it, how far its front stands out, and how often a window in it is lit. */
type Tier = { span: Vec2; heights: Vec2; front: number; litOdds?: number };

const middleOf = ([from, to]: Vec2): number => (from + to) / 2;

/** What is over this is too high for anyone to see the small parts of, in metres over the floor plane. */
const nearHeight = 8;
const near = ([, y]: Vec3): boolean => y < nearHeight;
/** How many sides something round gets at height `y`: enough to look round from the ground, and no more. */
const sidesAt = (y: number, close: number): number => (y < nearHeight ? close : Math.ceil(close * 0.6));

/** What the plant of a chunk is clad in, near and from afar: one stuff to a chunk, as each further one is another draw. */
export const plantCladding = ({ worldSeed, coordinates }: Pick<ChunkInfo, 'worldSeed' | 'coordinates'>): MaterialKey =>
    claddings[hash(worldSeed, coordinates.x, coordinates.z, 'plant cladding') % claddings.length];

export const claddingOf = ({ context }: PlantSite): MaterialKey => plantCladding(context.info);

/** A flanged pipe along `points`, in the façade's frame. */
const drawPipe = (site: PlantSite, material: MaterialKey, points: readonly Vec3[], radius: number): void => {
    const { mesh } = site;
    for (let index = 0; index + 1 < points.length; index++) {
        const [from, to] = [points[index], points[index + 1]];
        mesh.tube(material, from, to, radius, near(from) && radius > 0.1 ? 6 : 4);
        if (index > 0 && radius > 0.15 && near(from)) mesh.sphere(material, from, radius * 1.06, 5);
        const reach = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
        if (reach < radius * 8 || radius < 0.1 || !near(from)) continue;

        const at = (t: number): Vec3 => [
            from[0] + (to[0] - from[0]) * t,
            from[1] + (to[1] - from[1]) * t,
            from[2] + (to[2] - from[2]) * t,
        ];
        const flange = 0.05 / reach;
        mesh.tube('greasyIron', at(0.5 - flange), at(0.5 + flange), radius + 0.05, 6, true);
    }
};

/** A row of round furnace doors in a riveted front, a few of them glowing at the seams. */
const drawFurnaces = (site: PlantSite, [x0, x1]: Vec2, [low, high]: Vec2): void => {
    const { mesh, random } = site;
    mesh.box('sootyIron', [x0 + 0.1, low, 0], [x1 - 0.1, high - 0.25, 0.1], ['n']);
    const count = Math.max(1, Math.floor((x1 - x0) / 1.5));
    for (let door = 0; door < count; door++) {
        const x = x0 + ((door + 0.5) * (x1 - x0)) / count;
        const y = low + 1.15;
        const lit = random.chance(0.28);
        mesh.tube(lit ? 'furnaceMouth' : 'greasyIron', [x, y, 0.08], [x, y, 0.13], 0.5, 10, true);
        mesh.tube('rustDeep', [x, y, 0.1], [x, y, 0.19], lit ? 0.41 : 0.46, 10, true);
        for (const side of [-1, 1])
            mesh.box('wornSteel', [x - 0.5, y + side * 0.2 - 0.03, 0.16], [x, y + side * 0.2 + 0.03, 0.22]);
        mesh.tube('wornSteel', [x + 0.2, y, 0.18], [x + 0.2, y, 0.27], 0.05, 6, true);
        mesh.box('greasyIron', [x - 0.42, low + 0.12, 0.08], [x + 0.42, low + 0.42, 0.14], ['n']);
    }
};

/** Pipes of every size running up out of the ground and in under the deck, valves on them at hand height. */
const drawManifold = (site: PlantSite, [x0, x1]: Vec2, [low, high]: Vec2): void => {
    const { mesh, random } = site;
    for (let x = x0 + 0.2; x < x1 - 0.2; ) {
        const radius = random.pick([0.05, 0.08, 0.12, 0.12]);
        const steel = random.pick(steels);
        const turnsAt = random.range(low + 1.6, high - 0.3);
        const across = clamp(x + random.range(-1.2, 1.2), x0 + 0.2, x1 - 0.2);
        const z = radius + 0.04;
        drawPipe(
            site,
            steel,
            [
                [x, low - 0.2, z],
                [x, turnsAt, z],
                [across, turnsAt, z],
                [across, high, z],
            ],
            radius,
        );
        if (random.chance(0.35)) {
            const y = low + random.range(0.8, 1.4);
            const paint = random.pick(['warningPaint', 'hazardYellow'] as const);
            mesh.tube(paint, [x, y, z + radius + 0.05], [x, y, z + radius + 0.07], 0.13, 8, true);
            mesh.tube('wornSteel', [x, y, z], [x, y, z + radius + 0.07], 0.02, 5);
        }
        x += radius * 2 + random.range(0.12, 0.5);
    }
};

/** A steel shutter, buckled, a hazard board over it and a lamp that has gone on burning. */
const drawShutter = (site: PlantSite, [x0, x1]: Vec2, [low, high]: Vec2): void => {
    const { mesh, random } = site;
    const middle = (x0 + x1) / 2;
    const half = Math.min(1.5, (x1 - x0) / 2 - 0.25);
    const head = Math.min(high - 0.6, low + 2.7);
    for (let slat = low; slat < head - 0.05; slat += 0.24)
        mesh.box(
            'sootyIron',
            [middle - half, slat, 0],
            [middle + half, slat + 0.19, 0.05 + random.range(0, 0.05)],
            ['n'],
        );
    for (const side of [-1, 1])
        mesh.box(
            'rustDeep',
            [middle + side * half - 0.09, low, 0],
            [middle + side * half + 0.09, head + 0.1, 0.17],
            ['n'],
        );
    mesh.box('rustDeep', [middle - half - 0.1, head, 0], [middle + half + 0.1, head + 0.32, 0.24], ['n']);
    for (let stripe = 0; stripe < 7; stripe++) {
        const x = middle - half + ((stripe + 0.25) * half * 2) / 7;
        mesh.box('hazardYellow', [x, head + 0.05, 0.24], [x + half / 7, head + 0.27, 0.25], ['n']);
    }
    if (random.chance(0.6)) mesh.box('sodiumLamp', [middle - 0.2, head + 0.36, 0.05], [middle + 0.2, head + 0.44, 0.2]);
};

/** The iron that holds a deck out over the way: brackets under it, a grating, and a rail along its lip. */
const drawDeck = (site: PlantSite, [x0, x1]: Vec2, y: number, reach: number): void => {
    const { mesh } = site;
    mesh.box('sootyIron', [x0, y - 0.16, 0], [x1, y, reach], ['n']);
    // A rail over the player's head is thinner than a pixel, and costs as much as one within reach.
    if (y > nearHeight) return;

    const brackets = Math.max(2, Math.round((x1 - x0) / 2));
    for (let bracket = 0; bracket < brackets; bracket++) {
        const x = x0 + ((bracket + 0.5) * (x1 - x0)) / brackets;
        mesh.tube('rustDeep', [x, y - 0.95, 0.03], [x, y - 0.12, reach - 0.12], 0.05, 5);
        mesh.tube('rustBright', [x, y, reach - 0.05], [x, y + 1, reach - 0.05], 0.025, 4);
    }
    for (const rail of [0.5, 1])
        mesh.tube('rustBright', [x0, y + rail, reach - 0.05], [x1, y + rail, reach - 0.05], 0.022, 4);
};

/** Upright vessels side by side, domed and banded, joined over their heads by one pipe. */
const drawVessels = (site: PlantSite, { span, heights: [low, high], front }: Tier): void => {
    const { mesh, random } = site;
    const radius = Math.min(front * 0.42, (span[1] - span[0]) / 4);
    const count = Math.max(1, Math.floor((span[1] - span[0]) / (radius * 2.3)));
    const steel = random.pick(['rustBright', 'machineGreen', 'rustDeep', 'sootyIron'] as const);
    const z = front - radius - 0.12;
    const heads: Vec3[] = [];
    for (let vessel = 0; vessel < count; vessel++) {
        const x = span[0] + ((vessel + 0.5) * (span[1] - span[0])) / count;
        const top = low + (high - low) * random.range(0.62, 0.92);
        const profile: Vec2[] = [
            [radius * 0.8, 0],
            [radius, 0.3],
            [radius, top - low - radius * 0.7],
            [radius * 0.72, top - low - radius * 0.2],
            [0, top - low],
        ];
        const sides = sidesAt(low, 12);
        mesh.lathe(steel, [x, low, z], profile, sides);
        for (let band = low + 0.9; band < top - radius && low < nearHeight; band += 2.6)
            mesh.cylinder('greasyIron', [x, z], radius + 0.035, [band, band + 0.14], {
                segments: sides,
                capped: false,
            });
        heads.push([x, top + 0.25, z]);
    }
    for (const [x, y, back] of heads) mesh.tube('rustDeep', [x, y - 0.4, back], [x, y, back], 0.09, 6);
    const header = Math.max(...heads.map(([, y]) => y));
    drawPipe(
        site,
        'rustDeep',
        [
            [span[0], header, z],
            [span[1], header, z],
        ],
        0.13,
    );
};

/** A square duct climbing the face in a dog-leg, stiffened with ribs, big enough to live in. */
const drawDuct = (site: PlantSite, { span, heights: [low, high], front }: Tier): void => {
    const { mesh, random } = site;
    const half = Math.min(0.85, (span[1] - span[0]) * 0.24);
    const [from, to] = random.chance(0.5) ? [span[0] + half, span[1] - half] : [span[1] - half, span[0] + half];
    const bend = low + (high - low) * random.range(0.35, 0.6);
    const [back, face] = [0.1, front - 0.1];
    const run = (x: number, [y0, y1]: Vec2): void => {
        mesh.box(claddingOf(site), [x - half, y0, back], [x + half, y1, face], ['n']);
        for (let rib = y0 + 0.5; rib < y1; rib += low < nearHeight ? 1.1 : 1.8)
            mesh.box('rustDeep', [x - half - 0.06, rib, back], [x + half + 0.06, rib + 0.1, face + 0.06], ['n']);
    };
    run(from, [low, bend + half]);
    run(to, [bend - half, high]);
    mesh.box(
        claddingOf(site),
        [Math.min(from, to), bend - half, back],
        [Math.max(from, to), bend + half, face - 0.02],
        ['n'],
    );
};

/** Which way the four sides of a hopper's throat face, from its front round against the clock. */
const hopperFaces: readonly Vec3[] = [
    [0, -0.44, 0.9],
    [0.9, -0.44, 0],
    [0, -0.44, -0.9],
    [-0.9, -0.44, 0],
];

/** Hoppers in a row under a bin, their throats hanging open over a belt that has gone. */
const drawHoppers = (site: PlantSite, { span, heights: [low, high], front }: Tier): void => {
    const { mesh } = site;
    const count = Math.max(1, Math.round((span[1] - span[0]) / 1.9));
    const width = (span[1] - span[0]) / count;
    const throat = low + Math.min(2, (high - low) * 0.45);
    mesh.box(claddingOf(site), [span[0], throat, 0], [span[1], high, front], ['n']);
    for (let hopper = 0; hopper < count; hopper++) {
        const x = span[0] + (hopper + 0.5) * width;
        const ring = (y: number, reach: number): [Vec3, Vec3, Vec3, Vec3] => {
            const z = front / 2;
            const [halfX, halfZ] = [(width / 2) * reach, (front / 2) * reach];
            return [
                [x - halfX, y, z + halfZ],
                [x + halfX, y, z + halfZ],
                [x + halfX, y, z - halfZ],
                [x - halfX, y, z - halfZ],
            ];
        };
        const [top, bottom] = [ring(throat, 1), ring(low + 0.5, 0.22)];
        for (const [index, normal] of hopperFaces.entries()) {
            const next = (index + 1) % 4;
            mesh.quad('rustDeep', [bottom[index], bottom[next], top[next], top[index]], normal);
        }
        mesh.tube('greasyIron', [x, low + 0.15, front / 2], [x, low + 0.6, front / 2], width * 0.12, 8);
        mesh.box('rustBright', [x - width / 2, throat, front], [x - width / 2 + 0.09, high, front + 0.07], ['n']);
    }
};

/** A tank lying along the face on its cradles, its end domes out, a walkway of rungs down its flank. */
const drawLyingTank = (site: PlantSite, { span, heights: [low, high], front }: Tier): void => {
    const { mesh, random } = site;
    const radius = Math.min(front * 0.46, (high - low) * 0.42);
    const [y, z] = [low + radius + 0.3, front - radius - 0.06];
    const [x0, x1] = [span[0] + radius * 0.55, span[1] - radius * 0.55];
    const steel = random.pick(['rustBright', 'machineGreen', 'sootyIron'] as const);
    const sides = sidesAt(low, 12);
    mesh.tube(steel, [x0, y, z], [x1, y, z], radius, sides);
    for (const [x, way] of [
        [x0, -1],
        [x1, 1],
    ] as const)
        mesh.taperedTube(steel, [x, y, z], [x + way * radius * 0.4, y, z], [radius, radius * 0.45], sides);
    for (const share of [0.2, 0.8]) {
        const x = x0 + (x1 - x0) * share;
        mesh.box('sootyIron', [x - 0.12, low, z - radius * 0.8], [x + 0.12, y, z + radius * 0.8]);
        mesh.tube('greasyIron', [x - 0.05, y, z], [x + 0.05, y, z], radius + 0.03, sides);
    }
    const rest = low + radius * 2 + 0.5;
    if (rest < high - 1) mesh.box(claddingOf(site), [span[0], rest, 0], [span[1], high, front * 0.6], ['n']);
};

/** A blank block of the works with a row of small windows, most of them dead. */
const drawBlock = (site: PlantSite, { span, heights: [low, high], front, litOdds = 0.07 }: Tier): void => {
    const { mesh, random } = site;
    mesh.box(claddingOf(site), [span[0], low, -0.1], [span[1], high, front]);
    mesh.box('sootyIron', [span[0] - 0.05, high - 0.18, -0.1], [span[1] + 0.05, high + 0.06, front + 0.08]);
    if (high - low > 3 && span[1] - span[0] > 2.6 && low < 14 && random.chance(0.2)) {
        const radius = Math.min(1.25, (high - low) / 2 - 0.4, (span[1] - span[0]) / 2 - 0.3);
        mesh.withFrame({ position: [middleOf(span), front + 0.03], turns: 0 }, () =>
            drawGreatFan(mesh, [0, middleOf([low, high])], radius, {
                rate: random.range(0.1, 0.4),
                phase: random.next(),
            }),
        );
        return;
    }
    for (let y = low + 1; y < high - 1; y += 2.4)
        for (let x = span[0] + 0.45; x < span[1] - 0.6; x += 0.95) {
            const lit = random.chance(litOdds);
            mesh.box(lit ? 'sodiumLamp' : 'greasyIron', [x, y, front], [x + 0.42, y + 0.62, front + 0.02], ['n']);
        }
};

const tierKinds = { block: drawBlock, vessels: drawVessels, duct: drawDuct, hoppers: drawHoppers, tank: drawLyingTank };

/** Pipes clinging to the face and running off along it, over whatever is there. */
const drawRuns = (site: PlantSite, { span, heights: [low, high], front }: Tier): void => {
    const { random } = site;
    for (let run = low < nearHeight ? random.integer(1, 3) : 1; run > 0; run--) {
        const y = random.range(low + 0.4, high - 0.3);
        const radius = low < nearHeight ? random.pick([0.07, 0.12, 0.2]) : random.pick([0.16, 0.24]);
        const z = front + radius + 0.05;
        const steel = random.pick(steels);
        if (random.chance(0.6))
            drawPipe(
                site,
                steel,
                [
                    [span[0], y, z],
                    [span[1], y, z],
                ],
                radius,
            );
        else {
            const x = random.range(span[0] + 0.3, span[1] - 0.3);
            drawPipe(
                site,
                steel,
                [
                    [x, low, z],
                    [x, high, z],
                ],
                radius,
            );
        }
    }
};

/** Over this many metres the smog leaves nothing to be seen but the bulk of a thing, and soon not that. */
const smogHides = 33;

/** How high over the ground the chimneys of a cathedral of them go: the great one, those beside it, and the outermost. */
export const spires = { nave: [48, 56], aisle: [31, 39], porch: [20, 27] } as const satisfies Record<string, Vec2>;

/** A chimney out of the top of the heap, ringed and stayed, going up in steps to a lip with a red lamp on it. */
export const drawStack = (
    site: PlantSite,
    [x, z]: Vec2,
    foot: number,
    height: number,
    smokes: boolean,
    radius = site.random.range(0.42, 0.95),
): void => {
    const { mesh, random, context } = site;
    const body = random.pick([claddingOf(site), claddingOf(site), 'rustDeep', 'sootyIron'] as const);
    const stages = height > 18 ? 3 : 2;
    let [y, wide] = [foot - 0.5, radius];
    for (let stage = 0; stage < stages; stage++) {
        const top = foot + (height * (stage + 1)) / stages;
        const next = wide * 0.84;
        mesh.cylinder(body, [x, z], wide, [y, top], { topRadius: next, segments: 8, capped: false });
        mesh.cylinder('greasyIron', [x, z], next + 0.1, [top - 0.25, top + 0.12], { segments: 8 });
        for (let band = y + 3; band < Math.min(top - 1, smogHides); band += 7)
            mesh.cylinder(
                'rustDeep',
                [x, z],
                wide * (1 - ((band - y) / (top - y)) * 0.16) + 0.04,
                [band, band + 0.14],
                { segments: 8, capped: false },
            );
        [y, wide] = [top, next * 0.92];
    }
    if (y < smogHides) mesh.sphere({ material: 'warningRed', animation: yardBeacon }, [x, y + 0.2, z + wide], 0.13, 4);
    if (!smokes) return;

    // One wind blows over every yard, along the world's axes and not the frame's.
    const [fromX, , fromZ] = mesh.toChunk([0, 0, 0]);
    const [leanX, , leanZ] = mesh.fromChunk([fromX + 3.4, 0, fromZ + 1.6]);
    addSmoke(
        context,
        [x, y, z],
        { mouth: wide * 0.9, opens: 4.2, height: random.range(13, 19), lean: [leanX, leanZ] },
        'sootSmoke',
    );
};

/**
 * A cathedral of chimneys out of the top of the heap: one so high that nobody has seen its lip, for the smog has it,
 * and lesser ones stepping down to either side of it, tied to it by flying ducts and pouring their own smoke up after it.
 */
const drawSpires = (site: PlantSite, [x0, x1]: Vec2, foot: number): void => {
    const { mesh, random } = site;
    const middle = middleOf([x0, x1]) + random.range(-0.2, 0.2);
    const apart = Math.min(1.25, (x1 - x0) / 4.4);
    const deep = random.range(0.3, 0.8);
    drawStack(site, [middle, deep], foot, random.range(...spires.nave) - foot, false, random.range(0.85, 1.05));
    for (const side of [-1, 1]) {
        const heights = [random.range(...spires.aisle), random.range(...spires.porch)];
        for (const [index, top] of heights.entries()) {
            const [x, z] = [middle + side * apart * (index + 1), deep + random.range(-0.3, 0.5)];
            const height = Math.max(top - foot, 5);
            drawStack(site, [x, z], foot, height, index === 1 && random.chance(0.45), 0.55 - index * 0.14);
            // A duct flying up from its shoulder to the great one, as a buttress does.
            const from = foot + height * 0.8;
            mesh.tube('rustDeep', [x, from, z], [middle, from + 3.2, deep], 0.13, 5);
        }
    }
    for (const y of [2.2, 6.5])
        mesh.tube(
            'sootyIron',
            [middle - apart * 2, foot + y, deep + 0.4],
            [middle + apart * 2, foot + y, deep + 0.4],
            0.16,
            5,
        );
};

/** What the foot of a bay is, from the ground to the first deck. */
const drawFoot = (site: PlantSite, bay: Bay, deck: number): void => {
    const { random } = site;
    if (bay.passage) return;

    const heights: Vec2 = [bay.street, deck - 0.2];
    const kind = random.weighted({ furnaces: 1.2, manifold: 2, shutter: 0.9 });
    if (kind === 'furnaces') drawFurnaces(site, bay.span, heights);
    else if (kind === 'manifold') drawManifold(site, bay.span, heights);
    else drawShutter(site, bay.span, heights);
};

/** The lamps of a tier, each in an iron housing that stands out through whatever machine is there. */
const hangLamps = ({ mesh }: PlantSite, lamps: readonly Vec2[], front: number): void => {
    const [wide, high] = heapLamps.window;
    for (const [x, y] of lamps) {
        mesh.box('greasyIron', [x - 0.08, y - 0.08, 0], [x + wide + 0.08, y + high + 0.1, front + 0.12]);
        mesh.box('sodiumLamp', [x, y, front + 0.12], [x + wide, y + high, front + 0.14], ['n']);
    }
};

/**
 * Heaps tiers on one another up `heights` of the face, the first standing out `reach`, and says where they end. Over
 * `straightTo` each draws in at its sides. `lamps` hang in whichever tier is there.
 */
const heapTiers = (
    site: PlantSite,
    [x0, x1]: Vec2,
    [from, summit]: Vec2,
    { reach, straightTo, lamps }: { reach: number; straightTo: number; lamps: readonly Vec2[] },
): number => {
    const { mesh, random } = site;
    let [low, front] = [from, reach];
    drawDeck(site, [x0, x1], low, front + 0.25);
    while (low < summit) {
        const high = low + random.range(2.8, 6.2);
        const inset = low > straightTo ? random.range(0, (x1 - x0) * 0.16) : 0;
        const tier: Tier = { span: [x0 + inset, x1 - inset], heights: [low, high], front, litOdds: 0 };
        const kind = random.weighted({ block: 2.4, vessels: 1.6, duct: 1.1, hoppers: 0.9, tank: 1.1 });
        // Over the wall there is nothing behind it to stand against.
        if (kind !== 'block')
            mesh.box('sootyIron', [tier.span[0] + 0.15, low, -0.1], [tier.span[1] - 0.15, high, 0.12]);
        tierKinds[kind](site, tier);
        drawRuns(site, tier);
        hangLamps(
            site,
            lamps.filter(([, y]) => y >= low && y < high),
            front,
        );
        low = high;
        front = clamp(front + random.range(-0.75, 0.55), 0.7, 2.5);
        if (random.chance(0.45) && low < summit) drawDeck(site, tier.span, low, front + 0.35);
    }
    return low;
};

/** One face of a mountain of plant, over `span` and up `heights`, standing out up to `reach` before it. */
export const drawPlantFace = (site: PlantSite, [from, to]: Vec2, [low, high]: Vec2, reach: number): void => {
    const bays = Math.max(1, Math.round((to - from) / 3.6));
    for (let bay = 0; bay < bays; bay++) {
        const span: Vec2 = [from + ((to - from) * bay) / bays, from + ((to - from) * (bay + 1)) / bays];
        for (let y = low; y < high - 1.6; ) {
            const top = Math.min(high, y + site.random.range(2.4, 4.4));
            const tier: Tier = { span, heights: [y, top], front: site.random.range(0.45, 1) * reach };
            // A blank wall at eye level is what a yard must never show.
            const block = y < nearHeight ? 0.15 : 1.4;
            tierKinds[site.random.weighted({ block, vessels: 1.8, duct: 1.2, hoppers: 1, tank: 1.2 })](site, tier);
            drawRuns(site, tier);
            y = top;
        }
    }
};

const drawPlantBay = (site: FacadeSite, bay: Bay): number => {
    const { random, context, mesh } = site;
    const [x0, x1] = bay.span;
    const [wx, wz] = mesh.worldPoint([middleOf(bay.span), 0, 0]);
    const { worldSeed } = context.info;
    const limit = plantLimitOf(context.info, site.side, site.top);
    const summit = Math.min(plantHeightAt(worldSeed, [wx, wz]), limit);
    const lamps = plantLamps(worldSeed, mesh.worldPoint([x0, 0, 0]), mesh.worldPoint([x1, 0, 0]), limit).map(
        ({ share, y }): Vec2 => [Math.min(x0 + (x1 - x0) * share, x1 - heapLamps.window[0]), y],
    );
    const deck = bay.passage ? bay.passage.heights[1] + 0.75 : Math.max(bay.street + 3.1, 3.1) + random.range(0, 1.1);
    drawFoot(site, bay, deck);
    const low = heapTiers(site, bay.span, [deck, summit], {
        reach: random.range(1.1, 2.2),
        straightTo: site.top,
        lamps,
    });
    const stacks = random.weighted({ none: 1, one: 1.6, two: 0.8, spires: 1.3 });
    if (stacks === 'spires') drawSpires(site, bay.span, low);
    for (let stack = stacks === 'one' ? 1 : stacks === 'two' ? 2 : 0; stack > 0; stack--) {
        const height = random.range(9, 17) + summit * random.range(0.2, 0.75);
        const smokes = stack === 1 && random.chance(0.3);
        drawStack(site, [random.range(x0 + 0.7, x1 - 0.7), random.range(0.2, 0.9)], low, height, smokes);
    }
    return 0.1;
};

/** A yard's closed side: bays as wide as whatever machine was dropped there. */
export const plantFacade: FacadeBuilder = {
    bayWidths: [2.8, 5.4],
    gatewayReach: 0.3,
    drawBay: (site, bay) => {
        let reach = 0;
        // Finer facets would triple what a heap costs, all of it over the player's head.
        site.mesh.withoutRefinement(() => {
            reach = drawPlantBay(site, bay);
        });
        return reach;
    },
};

/**
 * How a heap of plant is drawn from afar, in metres: how many steps its outline takes along an edge, how tall the tiers of
 * each are, how far they stand out and draw in at their sides, how wide a flue up them is, how far over its limit a heap comes
 * to stand, how high whatever lies on top of a wall is, how big its lamps are and how far out they hang, and its chimneys.
 */
export const plantOutline = {
    steps: 5,
    tiers: [6, 10.5],
    foot: { high: 3.4, uneven: [0, 1.1], front: 0.35 },
    front: [0.7, 2.4],
    inset: [0, 0.35],
    /** How many of the tiers are rust and not the cladding, and the decks that run along all of them, by their share of the wall. */
    rusted: 0.2,
    decks: { shares: [0.34, 0.68], thick: 0.35, front: 2.7 },
    flue: { odds: 0.5, wide: [0.35, 0.8] },
    overshoots: 4,
    clutter: [0, 2.6],
    lamp: { size: heapLamps.window, front: 2.75 },
    chimney: { radius: [0.42, 0.95], height: [13, 25], out: [0.2, 0.9], taper: 0.7, sides: 5 },
    spire: { radius: [0.85, 1.05], beside: [0.55, 0.41], apart: 1.05, sidesBeside: 4 },
} as const;

/** The height of each step of the heap along an edge from `from` to `to` in the world, as it shows from afar. */
export const plantSteps = (
    seed: number,
    from: Vec2,
    to: Vec2,
    most: number,
): readonly { height: number; chimney: boolean; spire: boolean }[] =>
    Array.from({ length: plantOutline.steps }, (_, step) => {
        const t = (step + 0.5) / plantOutline.steps;
        const [x, z] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        const ragged = valueNoise(x * 0.9, z * 0.9, hash(seed, 'plant from afar'));
        return {
            height: Math.min(
                plantHeightAt(seed, [x, z]) * (1 + ragged * 0.25),
                most + (ragged * 0.5 + 0.5) * plantOutline.overshoots,
            ),
            chimney: ragged > 0.1,
            spire: ragged > 0.42,
        };
    });
