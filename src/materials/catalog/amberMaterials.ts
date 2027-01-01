import { type MaterialSpec, recipe } from '../materialSpec';
import { sunGranulesTexture, writtenScrollTexture } from '../textures/amberTextures';
import { courseStoneTexture, wovenTextileTexture } from '../textures/grandTextures';
import { photoGroundTexture } from '../textures/groundTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { plankTexture } from '../textures/woodTextures';
import { glow, grout, hex, laidAt, plain, swatches, tiles } from './helpers';

const textures = {
    amberStone: tiles({
        seed: 151,
        size: 512,
        columns: 1,
        rows: 2,
        swatches: swatches(['#7a6a58', 4], ['#716250', 3], ['#836f5b', 2]),
        groutWidth: 0.008,
        bevelWidth: 0.004,
        grout: grout('#3a3128', 0.6),
        roughnessRange: [0.35, 0.55],
        brightnessJitter: 0.06,
        grime: 0.1,
    }),
    amberFloor: tiles({
        seed: 152,
        size: 512,
        columns: 2,
        rows: 2,
        swatches: swatches(['#2a2420', 4], ['#26201c', 3], ['#2f2823', 2]),
        groutWidth: 0.006,
        bevelWidth: 0.003,
        grout: grout('#120e0b', 0.4),
        roughnessRange: [0.08, 0.2],
        brightnessJitter: 0.05,
        grime: 0.05,
    }),
    amberCeiling: laidAt([4, 3], (meters) =>
        boardFormedConcreteTexture({ seed: 153, color: hex('#3e352c'), boards: 2, meters }),
    ),
    amberWood: laidAt([2.4, 1.2], (meters) =>
        plankTexture({ seed: 154, color: hex('#7a5330'), boards: 4, gap: 0.02, contrast: 0.16, length: 1.2, meters }),
    ),
    amberSand: laidAt([3.6, 2.4], (meters) => courseStoneTexture({ seed: 8040, color: hex('#b58f5e'), meters })),
    amberSandFloor: tiles({
        seed: 8041,
        size: 512,
        columns: 3,
        rows: 3,
        swatches: swatches(['#a67c4c', 4], ['#9a7244', 3], ['#b48a58', 2]),
        groutWidth: 0.01,
        bevelWidth: 0.005,
        grout: grout('#5a4228', 0.7),
        roughnessRange: [0.4, 0.6],
        brightnessJitter: 0.07,
        grime: 0.12,
    }),
    amberDarkStone: laidAt([3.6, 2.4], (meters) =>
        courseStoneTexture({ seed: 8042, color: hex('#4a3a2e'), courses: 4, meters }),
    ),
    amberBasaltFloor: tiles({
        seed: 8043,
        size: 512,
        columns: 1,
        rows: 1,
        swatches: swatches(['#1c1a1a', 4], ['#242020', 3]),
        groutWidth: 0.004,
        bevelWidth: 0.003,
        grout: grout('#0a0808', 0.4),
        roughnessRange: [0.05, 0.15],
        brightnessJitter: 0.04,
        grime: 0.03,
    }),
    amberCloth: recipe(() =>
        wovenTextileTexture({ seed: 8044, warp: hex('#8a4a2a'), weft: hex('#c08a40'), pattern: hex('#2a1a10') }),
    ),
    amberClothIndigo: recipe(() =>
        wovenTextileTexture({ seed: 8045, warp: hex('#2a3250'), weft: hex('#b09a70'), pattern: hex('#d8b060') }),
    ),
    amberGrain: laidAt([0.8, 0.8], (meters) =>
        photoGroundTexture({ seed: 8047, color: hex('#c4964a'), meters, ground: 'sand' }),
    ),
    writtenScroll: recipe(() => writtenScrollTexture(8048)),
    restingSun: recipe(() => sunGranulesTexture(8049)),
    amberPlaster: laidAt([3, 3], (meters) => plasterTexture({ seed: 8046, color: hex('#d8b88a'), meters })),
};

/**
 * Monumental interiors in a light like late afternoon that never ends: smooth warm stone in blocks the
 * height of a man, dark polished floors that mirror it, low wooden decks, and still water throwing its
 * ripples up the walls.
 */
export const amberMaterials = {
    amberStone: { kind: 'standard', textures: textures.amberStone, repeatMeters: [3.6, 2.4] },
    amberFloor: {
        kind: 'standard',
        textures: textures.amberFloor,
        repeatMeters: [3, 3],
        reflection: { intensity: 0.85 },
    },
    amberCeiling: {
        kind: 'standard',
        ...textures.amberCeiling,
        patches: { cover: 0.09, meters: 1.4, amount: 0.35 },
    },
    amberWood: { kind: 'standard', ...textures.amberWood, footstep: 'wood' },
    amberSand: { kind: 'standard', ...textures.amberSand },
    amberSandFloor: {
        kind: 'standard',
        textures: textures.amberSandFloor,
        repeatMeters: [3, 3],
        footstep: 'tile',
        reflection: { intensity: 0.35 },
    },
    amberDarkStone: { kind: 'standard', ...textures.amberDarkStone },
    amberBasaltFloor: {
        kind: 'standard',
        textures: textures.amberBasaltFloor,
        repeatMeters: [3, 3],
        footstep: 'tile',
        reflection: { intensity: 0.95 },
    },
    /** The same three stones over the roof of a hall, where it stands in the dunes (`construction/elements/templeRoof.ts`). */
    outerAmberStone: { kind: 'standard', textures: textures.amberStone, repeatMeters: [3.6, 2.4], outside: true },
    outerAmberSand: { kind: 'standard', ...textures.amberSand, outside: true },
    outerAmberDark: { kind: 'standard', ...textures.amberDarkStone, outside: true },
    amberCloth: { kind: 'standard', textures: textures.amberCloth, repeatMeters: [2, 3] },
    amberClothIndigo: { kind: 'standard', textures: textures.amberClothIndigo, repeatMeters: [2, 3] },
    amberPlaster: { kind: 'standard', ...textures.amberPlaster },
    /** Fired clay, for jars, basins and lamps. */
    amberClay: plain('#9a5a34', 0.7),
    amberClayPale: plain('#c8a070', 0.8),
    /** Raw grain and flax: sacks and threads. */
    amberSack: plain('#b09866', 0.97),
    /** Threads of raw flax, and the one in twelve dyed with madder. */
    amberThread: { ...plain('#dcbf86', 0.7), castShadow: false },
    amberThreadRed: { ...plain('#a03a24', 0.7), castShadow: false },
    /** Threshed grain, heaped. */
    amberGrain: { kind: 'standard', ...textures.amberGrain, normalScale: 2 },
    /** Parchment written over from edge to edge. */
    writtenScroll: { kind: 'standard', textures: textures.writtenScroll, repeatMeters: [2.4, 2.4] },
    /** The face of the sun seen from close to, burnt down low enough to look at. */
    restingSun: {
        kind: 'emissive',
        color: '#ffb055',
        luminance: 2.6,
        textures: textures.restingSun,
        repeatMeters: [1, 1],
    },
    amberParchment: plain('#d8c490', 0.9),
    /** Still water over a dark floor, the colour of tea. */
    amberWater: { kind: 'water', color: '#4a3412', clarity: 0.55 },
    /** The gold light under the water and along the joints of the stone. */
    amberGlow: glow('#ffaa44', 6),
    amberGlowDim: glow('#ff9a30', 2.4),
    /** Sunlight the colour of honey, slanting through a slot in the stone. */
    amberShaft: { kind: 'volume', color: '#ffb35a', intensity: 0.26, daylight: true },
    /** Dark bronze for rails, plinths and the edges of things. */
    amberBronze: plain('#3a2a1a', 0.35, 0.85),
} as const satisfies Record<string, MaterialSpec>;
