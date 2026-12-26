import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import type { SlotInput } from '../MeshBatcher';
import { neonColors } from './cityProps';
import { type Face, faceBox, facePoint, faceQuad } from './sprawlProps';

/**
 * The shop signs of the neon rain: bent tubes and boards that spell nothing. Each is a motif (rings, waves, a
 * spiral, a half sun) with or without a row of characters in no alphabet. Many blink, some swap one motif for
 * another, and arrows run. A chunk draws all its glowing parts at once however they blink, so what a sign
 * costs is its triangles and, where it lights the street, its lamp.
 */

/** Lines drawn in a square a metre wide about the origin, to be scaled to a sign. */
type Strokes = readonly (readonly Vec2[])[];

/** The most lamps the signs of one chunk light the street with; the rest only glow. */
const mostSignLamps = 13;

const arc = (radius: number, from: number, to: number, steps: number): Vec2[] =>
    Array.from({ length: steps + 1 }, (_, step) => {
        const angle = (from + ((to - from) * step) / steps) * Math.PI * 2;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    });

const loop = (points: readonly Vec2[]): Vec2[] => [...points, points[0]];

const polygon = (corners: number, radius: number, turn = 0): Vec2[] => arc(radius, turn, 1 + turn, corners);

const motifs = {
    rings: (random) => [arc(0.48, 0.05, 0.95, 12), arc(0.33, random.range(0.2, 0.5), 1.4, 9), arc(0.17, 0, 1, 7)],
    waves: () =>
        [-0.28, 0, 0.28].map((lift) =>
            Array.from(
                { length: 11 },
                (_, step): Vec2 => [step / 10 - 0.5, lift + Math.sin((step / 10) * Math.PI * 3) * 0.12],
            ),
        ),
    bolt: () => [
        [
            [0.12, 0.5],
            [-0.22, 0.02],
            [0.08, 0.02],
            [-0.12, -0.5],
        ],
        [
            [0.36, 0.3],
            [0.14, -0.02],
            [0.34, -0.02],
            [0.2, -0.32],
        ],
    ],
    peaks: () =>
        [0.5, 0.32, 0.14].map((half): Vec2[] => [
            [-half, -0.42 + (0.5 - half) * 0.3],
            [0, half * 1.7 - 0.42],
            [half, -0.42 + (0.5 - half) * 0.3],
        ]),
    petals: (random) => {
        const count = random.integer(5, 7);
        return Array.from({ length: count }, (_, petal) => {
            const angle = (petal / count) * Math.PI * 2;
            const at = (reach: number, aside: number): Vec2 => [
                Math.cos(angle + aside) * reach,
                Math.sin(angle + aside) * reach,
            ];
            return loop([at(0.12, 0), at(0.34, -0.3), at(0.5, 0), at(0.34, 0.3)]);
        });
    },
    levels: (random) =>
        [-0.4, -0.2, 0, 0.2, 0.4].map((x): Vec2[] => [
            [x, -0.45],
            [x, random.range(-0.2, 0.48)],
        ]),
    crescent: () => [
        [...arc(0.48, 0.12, 0.88, 11), ...arc(0.36, 0.8, 0.2, 9).map(([x, y]): Vec2 => [x + 0.14, y])],
        polygon(4, 0.1).map(([x, y]): Vec2 => [x + 0.3, y]),
    ],
    hive: () => [polygon(6, 0.5), polygon(6, 0.32, 1 / 12), polygon(3, 0.16, 0.25)],
    spiral: () => [
        Array.from({ length: 22 }, (_, step): Vec2 => {
            const angle = step * 0.62;
            return [Math.cos(angle) * (0.05 + step * 0.0205), Math.sin(angle) * (0.05 + step * 0.0205)];
        }),
    ],
    halfSun: () => [
        arc(0.24, 0, 0.5, 8).map(([x, y]): Vec2 => [x, y - 0.3]),
        ...Array.from({ length: 7 }, (_, ray): Vec2[] => {
            const angle = (ray / 6) * Math.PI;
            return [0.32, 0.54].map((reach): Vec2 => [Math.cos(angle) * reach, Math.sin(angle) * reach - 0.3]);
        }),
        [
            [-0.5, -0.38],
            [0.5, -0.38],
        ],
    ],
    orbit: () => [
        polygon(10, 0.17),
        arc(0.5, 0, 1, 14).map(([x, y]): Vec2 => [x * 0.92 - y * 0.12, y * 0.34 + x * 0.36]),
        polygon(5, 0.06).map(([x, y]): Vec2 => [x + 0.42, y + 0.28]),
    ],
    facets: () => [
        polygon(4, 0.5),
        [
            [-0.5, 0],
            [-0.18, 0.1],
            [0.18, 0.1],
            [0.5, 0],
        ],
        [
            [-0.18, 0.1],
            [0, -0.5],
            [0.18, 0.1],
            [0, 0.5],
            [-0.18, 0.1],
        ],
    ],
} as const satisfies Record<string, (random: SeededRandom) => Strokes>;

const motifNames = Object.keys(motifs) as (keyof typeof motifs)[];

/** The strokes a character is put together from, on a lattice three high: no alphabet has the set. */
const characterStrokes: Strokes = [
    [
        [-0.32, 0.42],
        [0.32, 0.42],
    ],
    [
        [-0.32, 0.05],
        [0.32, 0.12],
    ],
    [
        [-0.32, -0.42],
        [0.32, -0.42],
    ],
    [
        [-0.32, 0.42],
        [-0.32, -0.1],
    ],
    [
        [0.32, 0.12],
        [0.32, -0.42],
    ],
    [
        [0, 0.5],
        [0, -0.2],
    ],
    [
        [0.05, 0.05],
        [-0.34, -0.45],
    ],
    [
        [-0.05, -0.05],
        [0.34, -0.3],
    ],
    [
        [-0.16, 0.28],
        [0.16, 0.28],
        [0.16, 0.2],
    ],
];

const characterOf = (random: SeededRandom): Strokes =>
    random.shuffle([...characterStrokes]).slice(0, random.integer(4, 5));

/** Where a sign is drawn: a point `x` along it, `y` up the block and `out` from its board. */
type Surface = (x: number, y: number, out: number) => Vec3;

const drawStrokes = (
    context: ChunkContext,
    slot: SlotInput,
    surface: Surface,
    strokes: Strokes,
    { center, size, radius = 0.022 }: { center: Vec2; size: Vec2 | number; radius?: number },
): void => {
    const [width, height] = typeof size === 'number' ? [size, size] : size;
    const at = ([x, y]: Vec2): Vec3 => surface(center[0] + x * width, center[1] + y * height, radius + 0.015);
    for (const stroke of strokes)
        for (let index = 0; index + 1 < stroke.length; index++)
            context.mesh.tube(slot, at(stroke[index]), at(stroke[index + 1]), radius, 4);
};

const outlineOf = (half: Vec2): Strokes => [
    loop([
        [-half[0], -half[1]],
        [half[0], -half[1]],
        [half[0], half[1]],
        [-half[0], half[1]],
    ]),
];

const steady = { kind: 'steady' } as const satisfies LightBehavior;
const buzz = { kind: 'buzz' } as const satisfies LightBehavior;

/** How a sign burns: most hold steady or shimmer, a third blink or breathe, and a few are failing. */
const burningOf = (random: SeededRandom): LightBehavior => {
    const kind = random.weighted({ steady: 3, buzz: 2.5, slow: 1.2, blink: 1.2, pulse: 0.8, flicker: 0.6 });
    if (kind === 'slow') return { kind: 'blink', periodSeconds: 3.2, duty: 0.72 };
    if (kind === 'blink') return { kind: 'blink', periodSeconds: 1.4, duty: 0.55 };
    if (kind === 'pulse') return { kind: 'pulse', periodSeconds: 4, minimum: 0.2 };
    if (kind === 'flicker') return { kind: 'flicker' };
    return kind === 'buzz' ? buzz : steady;
};

/** The two halves of a sign that swaps between two motifs. */
const swapping = [0, 0.5].map((phase) => ({ kind: 'blink', periodSeconds: 2.4, duty: 0.5, phase }) as const);

/** The candela a sign lights the street with: none once the chunk's signs have lit enough of it. */
const signCandela = (context: ChunkContext, candela: number): number =>
    context.lights.length < mostSignLamps ? candela : 0;

/** Two neon colours that differ. */
const colorPair = (random: SeededRandom): [MaterialKey, MaterialKey] => {
    const [first, second] = random.shuffle([...neonColors]);
    return [first, random.chance(0.25) ? 'neonWhite' : second];
};

/** A motif in tubes, or two that swap, lighting what is before it. */
const glowMotif = (
    context: ChunkContext,
    surface: Surface,
    colors: readonly [MaterialKey, MaterialKey],
    { center, size, light, candela }: { center: Vec2; size: number; light: Vec3; candela: number },
): void => {
    const { random } = context;
    const [name, other] = random.shuffle([...motifNames]);
    const swaps = random.chance(0.28);
    const radius = Math.min(0.05, 0.014 + size * 0.014);
    const burning = swaps ? swapping[0] : burningOf(random);
    addGlow(
        context,
        colors[0],
        { behavior: burning, lightPosition: light, candela: signCandela(context, candela) },
        (slot) => drawStrokes(context, slot, surface, motifs[name](random), { center, size, radius }),
    );
    if (swaps)
        addGlow(context, colors[1], { behavior: swapping[1] }, (slot) =>
            drawStrokes(context, slot, surface, motifs[other](random), { center, size, radius }),
        );
};

/** A row of characters in no alphabet, running along the sign or, where it is taller than wide, down it. */
const glowScript = (
    context: ChunkContext,
    surface: Surface,
    color: MaterialKey,
    { center, size }: { center: Vec2; size: Vec2 },
): void => {
    const down = size[1] > size[0];
    const [length, breadth] = down ? [size[1], size[0]] : size;
    const count = Math.max(1, Math.floor(length / (breadth * 1.15)));
    addGlow(context, color, { behavior: context.random.chance(0.75) ? steady : buzz }, (slot) => {
        for (let index = 0; index < count; index++) {
            const offset = (index - (count - 1) / 2) * (length / count);
            const at: Vec2 = down ? [center[0], center[1] - offset] : [center[0] + offset, center[1]];
            drawStrokes(context, slot, surface, characterOf(context.random), {
                center: at,
                size: breadth * 0.8,
                radius: 0.018,
            });
        }
    });
};

const flatOn =
    (face: Face, along: number, off: number): Surface =>
    (x, y, out) =>
        facePoint(face, along + x, y, off + out);

/**
 * A shop's board over its front, `size` big about `height`, standing `off` the face: a dark panel edged in
 * tube, a motif at one end and a row of characters after it.
 */
export const addShopBoard = (
    context: ChunkContext,
    face: Face,
    [along, height]: Vec2,
    [width, tall]: Vec2,
    off = 0.04,
): void => {
    const { random } = context;
    const [half, up] = [width / 2, tall / 2];
    const colors = colorPair(random);
    faceBox(context, 'darkPaint', face, [along - half, along + half], [height - up, height + up], [off, off + 0.1]);
    const surface = flatOn(face, along, off + 0.1);
    if (random.chance(0.7))
        addGlow(context, colors[1], { behavior: random.chance(0.8) ? steady : burningOf(random) }, (slot) =>
            drawStrokes(context, slot, surface, outlineOf([half - 0.05, up - 0.05]), { center: [0, height], size: 1 }),
        );
    const motif = Math.min(tall - 0.24, width - 0.24);
    const hand = random.pick([-1, 1]);
    const scriptRoom = width - motif - 0.42;
    const middle = scriptRoom > tall * 0.5 ? hand * (half - 0.14 - motif / 2) : 0;
    const light = facePoint(face, along, height - 0.3, off + 0.9);
    glowMotif(context, surface, colors, { center: [middle, height], size: motif, light, candela: 5.5 });
    if (middle)
        glowScript(context, surface, random.pick([colors[1], 'neonWhite'] as const), {
            center: [middle - hand * (motif / 2 + 0.12 + scriptRoom / 2), height],
            size: [scriptRoom, Math.min(0.55, tall - 0.3)],
        });
};

/** A motif in bare tube on the wall, `size` across, with nothing behind it but the block. */
export const addWallMotif = (context: ChunkContext, face: Face, [along, height]: Vec2, size: number): void => {
    const light = facePoint(face, along, height, 1.6);
    glowMotif(context, flatOn(face, along, 0.05), colorPair(context.random), {
        center: [0, height],
        size,
        light,
        candela: 5 + size * 3.5,
    });
};

/** A tall board flat on the wall: characters down it, a motif at its head, edged in tube. */
export const addBanner = (context: ChunkContext, face: Face, along: number, [bottom, top]: Vec2, width = 0.9): void => {
    const { random } = context;
    const colors = colorPair(random);
    const [half, middle] = [width / 2, (bottom + top) / 2];
    faceBox(context, 'darkPaint', face, [along - half, along + half], [bottom, top], [0.03, 0.14], [face.side]);
    const surface = flatOn(face, along, 0.14);
    addGlow(context, colors[1], { behavior: burningOf(random) }, (slot) =>
        drawStrokes(context, slot, surface, outlineOf([half - 0.05, (top - bottom) / 2 - 0.05]), {
            center: [0, middle],
            size: 1,
        }),
    );
    const size = width - 0.26;
    glowMotif(context, surface, colors, {
        center: [0, top - 0.18 - size / 2],
        size,
        light: facePoint(face, along, middle, 1.4),
        candela: 7,
    });
    const room = top - bottom - size - 0.5;
    if (room > size)
        glowScript(context, surface, colors[0], { center: [0, bottom + 0.16 + room / 2], size: [size, room] });
};

/** A round sign on an arm out from the wall, a motif in a hoop of light on both its faces. */
export const addRoundel = (
    context: ChunkContext,
    face: Face,
    [along, height]: Vec2,
    radius: number,
    reach = 0.22,
): void => {
    const { random, mesh } = context;
    const middle = reach + radius;
    const colors = colorPair(random);
    const point = (offset: number, x: number, y: number) => facePoint(face, along + offset, y, x);
    mesh.tube('darkPaint', point(-0.05, middle, height), point(0.05, middle, height), radius, 16, true);
    mesh.tube('metalDark', point(0, 0, height), point(0, reach + 0.05, height), 0.025, 5);
    const name = random.pick(motifNames);
    const strokes = motifs[name](random);
    // Lit from whichever of its faces looks further into the chunk, so the lamp never leaves it.
    const lampSide = along > context.size / 2 ? -0.5 : 0.5;
    const [hoop, burning] = [random.chance(0.7) ? steady : burningOf(random), burningOf(random)];
    const bothFaces = (draw: (surface: Surface) => void) => {
        for (const sign of [-1, 1]) draw((x, y, out) => point(sign * (0.05 + out), middle + x, y));
    };
    addGlow(context, colors[1], { behavior: hoop }, (slot) =>
        bothFaces((surface) =>
            drawStrokes(context, slot, surface, [polygon(14, radius - 0.04)], { center: [0, height], size: 1 }),
        ),
    );
    addGlow(
        context,
        colors[0],
        { behavior: burning, lightPosition: point(lampSide, middle, height - 0.2), candela: signCandela(context, 5) },
        (slot) =>
            bothFaces((surface) =>
                drawStrokes(context, slot, surface, strokes, { center: [0, height], size: radius * 1.25 }),
            ),
    );
};

/**
 * A board hung out over the street, square to the front, on two arms: a motif and a row of characters on both its faces,
 * edged in tube. `reach` is how far off the front it starts and ends, `heights` its foot and head.
 */
export const addStreetBoard = (context: ChunkContext, face: Face, along: number, reach: Vec2, heights: Vec2): void => {
    const { random, mesh } = context;
    const [wide, tall] = [reach[1] - reach[0], heights[1] - heights[0]];
    const [out, height] = [(reach[0] + reach[1]) / 2, (heights[0] + heights[1]) / 2];
    const colors = colorPair(random);
    faceBox(context, 'darkPaint', face, [along - 0.07, along + 0.07], heights, reach);
    for (const y of [heights[0] + 0.12, heights[1] - 0.12])
        mesh.tube('metalDark', facePoint(face, along, y), facePoint(face, along, y, reach[0]), 0.035, 5);
    mesh.tube('metalDark', facePoint(face, along, heights[1] + 1.1), facePoint(face, along, heights[1], out), 0.018, 4);

    const lampSide = along > context.size / 2 ? -1.2 : 1.2;
    const faces = [-1, 1].map(
        (sign): Surface =>
            (x, y, off) =>
                facePoint(face, along + sign * (0.07 + off), y, out + x),
    );
    const bothFaces = (draw: (surface: Surface) => void) => {
        for (const surface of faces) draw(surface);
    };
    addGlow(context, colors[1], { behavior: random.chance(0.7) ? steady : burningOf(random) }, (slot) =>
        bothFaces((surface) =>
            drawStrokes(context, slot, surface, outlineOf([wide / 2 - 0.06, tall / 2 - 0.06]), {
                center: [0, height],
                size: 1,
                radius: 0.028,
            }),
        ),
    );
    const size = Math.min(wide, tall) - 0.34;
    const strokes = motifs[random.pick(motifNames)](random);
    const isTall = tall > wide;
    const center: Vec2 = isTall ? [0, heights[1] - 0.17 - size / 2] : [wide / 2 - 0.17 - size / 2, height];
    addGlow(
        context,
        colors[0],
        {
            behavior: burningOf(random),
            lightPosition: facePoint(face, along + lampSide, heights[0] + 0.3, out),
            candela: signCandela(context, 8),
        },
        (slot) => bothFaces((surface) => drawStrokes(context, slot, surface, strokes, { center, size, radius: 0.03 })),
    );
    const room = (isTall ? tall : wide) - size - 0.6;
    if (room < size * 0.5) return;

    const middle: Vec2 = isTall ? [0, heights[0] + 0.2 + room / 2] : [-wide / 2 + 0.2 + room / 2, height];
    const script: Vec2 = isTall ? [size * 0.8, room] : [room, size * 0.8];
    const color = random.pick([colors[1], 'neonWhite'] as const);
    for (const surface of faces) glowScript(context, surface, color, { center: middle, size: script });
};

/** A sign as big as a room standing on the edge of a roof, `size` wide and high over its `foot`, on a frame of steel. */
export const addRoofSign = (context: ChunkContext, face: Face, [along, foot]: Vec2, [wide, tall]: Vec2): void => {
    const { random, mesh } = context;
    const [half, off] = [wide / 2, -0.5];
    for (const x of [-half + 0.1, 0, half - 0.1]) {
        mesh.tube(
            'metalDark',
            facePoint(face, along + x, foot, off),
            facePoint(face, along + x, foot + tall, off),
            0.05,
            5,
        );
        const back = facePoint(face, along + x, foot, off - 1.4);
        mesh.tube('metalDark', facePoint(face, along + x, foot + tall * 0.8, off), back, 0.035, 4);
    }
    for (const y of [foot + 0.5, foot + tall / 2, foot + tall])
        mesh.tube('metalDark', facePoint(face, along - half, y, off), facePoint(face, along + half, y, off), 0.035, 4);
    const surface = flatOn(face, along, off + 0.05);
    const colors = colorPair(random);
    const size = Math.min(tall - 0.7, wide * 0.4);
    const middle = foot + 0.5 + (tall - 0.5) / 2;
    glowMotif(context, surface, colors, {
        center: [-half + size / 2 + 0.1, middle],
        size,
        light: facePoint(face, along, middle, 2),
        candela: 0,
    });
    const room = wide - size - 0.4;
    glowScript(context, surface, colors[1], {
        center: [half - room / 2, middle],
        size: [room, Math.min(room / 2.4, tall * 0.62)],
    });
};

/** Chevrons in a row that light one after the other, running along the wall towards `sign`. */
export const addChaser = (
    context: ChunkContext,
    face: Face,
    [along, height]: Vec2,
    size: number,
    sign: 1 | -1 = 1,
): void => {
    const color = context.random.pick(neonColors);
    const count = 4;
    const surface = flatOn(face, along, 0.05);
    for (let index = 0; index < count; index++) {
        const behavior = { kind: 'blink', periodSeconds: 1.6, duty: 0.4, phase: 1 - index / count } as const;
        const chevron: Strokes = [
            [
                [-0.2 * sign, 0.5],
                [0.2 * sign, 0],
                [-0.2 * sign, -0.5],
            ],
        ];
        const center: Vec2 = [(index - (count - 1) / 2) * size * 0.62 * sign, height];
        addGlow(context, color, { behavior }, (slot) =>
            drawStrokes(context, slot, surface, chevron, { center, size, radius: 0.03 }),
        );
    }
};

const groundTints = ['shopRose', 'shopTeal', 'shopViolet', 'shopAmber', 'shopIce'] as const;

/** The dim picture behind an advert's tubes, in two or three flat tints: a horizon, a set sun in bars, or blocks of a skyline. */
const drawAdvertGround = (context: ChunkContext, face: Face, along: Vec2, heights: Vec2, off: number): void => {
    const { random } = context;
    const [wide, tall] = [along[1] - along[0], heights[1] - heights[0]];
    const [near, far] = random.shuffle([...groundTints]);
    const kind = random.pick(['horizon', 'bars', 'skyline'] as const);
    const strip = (material: MaterialKey, [x0, x1]: Vec2, [y0, y1]: Vec2, lift = 0) =>
        faceQuad(
            context,
            material,
            face,
            [along[0] + x0 * wide, along[0] + x1 * wide],
            [heights[0] + y0 * tall, heights[0] + y1 * tall],
            off + lift,
        );
    if (kind === 'horizon') {
        strip(far, [0.04, 0.96], [0.3, 0.97]);
        strip(near, [0.04, 0.96], [0.03, 0.27]);
    } else if (kind === 'bars')
        for (let bar = 0; bar < 9; bar++)
            strip(bar < 5 ? near : far, [0.04, 0.96], [0.03 + bar * 0.105, 0.05 + bar * 0.115]);
    else {
        strip(far, [0.04, 0.96], [0.03, 0.97]);
        for (let block = 0; block < 6; block++)
            strip('darkPaint', [0.05 + block * 0.15, 0.17 + block * 0.15], [0.03, random.range(0.2, 0.6)], 0.004);
    }
};

/** What an advert shows: a motif metres across in tubes as thick as an arm, or two that swap, and characters under it. */
export const drawAdvertArt = (context: ChunkContext, face: Face, along: Vec2, heights: Vec2, off: number): void => {
    const [width, tall] = [along[1] - along[0], heights[1] - heights[0]];
    const middle = (along[0] + along[1]) / 2;
    drawAdvertGround(context, face, along, heights, off);
    const surface = flatOn(face, middle, off + 0.02);
    const size = Math.min(width * 0.8, tall * 0.62);
    const colors = colorPair(context.random);
    glowMotif(context, surface, colors, {
        center: [0, heights[1] - tall * 0.08 - size / 2],
        size,
        light: facePoint(face, middle, heights[0], 4),
        candela: 0,
    });
    const script = Math.min(width * 0.2, tall * 0.16);
    glowScript(context, surface, 'neonWhite', { center: [0, heights[0] + tall * 0.13], size: [width * 0.84, script] });
};
