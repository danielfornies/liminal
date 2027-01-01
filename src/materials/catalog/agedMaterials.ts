import type { MaterialSpec } from '../materialSpec';
import { carvedRockTexture, flakingPaintTexture, oldBrickTexture, roundStoneTexture } from '../textures/agedTextures';
import { hoardingTexture } from '../textures/fairTextures';
import { woodTexture } from '../textures/woodTextures';
import { glow, hex, laidAt } from './helpers';

/** The grey of old lime, and the damp earth between stones. */
const lime = hex('#948a78');
const earth = hex('#2f2920');

/** Limewash over limewash on a wall of the town, two coats of it showing and the render under them. */
const oldWash = (seed: number, color: string, under: string, holds: number) =>
    laidAt([2.6, 2.6], () =>
        flakingPaintTexture({ seed, color: hex(color), under: hex(under), bare: lime, holds, scales: 19 }),
    );

/** Oil paint on a door of sheet iron, red lead under it and rust under that. */
const oldEnamel = (seed: number, color: string) =>
    laidAt([1.4, 1.4], () =>
        flakingPaintTexture({
            seed,
            color: hex(color),
            under: hex('#7c3a2a'),
            bare: hex('#3f281d'),
            holds: 0.64,
            scales: 17,
            size: 512,
        }),
    );

/** The boards of a door of the town, painted once by whoever last cared to, and mostly bare again. */
const oldBoards = (seed: number, color: string) =>
    laidAt([0.9, 0.9], () => hoardingTexture({ seed, color: hex(color), size: 256, boards: 5, holds: 0.6 }));

const textures = {
    boardsTeal: oldBoards(14051, '#2f6062'),
    boardsRose: oldBoards(14052, '#86443a'),
    boardsGreen: oldBoards(14053, '#4c5c40'),
    oldBeam: laidAt([1, 1], (meters) =>
        woodTexture({ seed: 14054, color: hex('#46382b'), contrast: 0.34, wood: 'weatheredWood', meters }),
    ),
    wornBrick: laidAt([1.35, 1.3], () =>
        oldBrickTexture({
            seed: 14001,
            bricks: [hex('#7d4433'), hex('#6d3a2d'), hex('#8a5240'), hex('#5b3129'), hex('#84503a')],
            mortar: hex('#83796a'),
            soot: 0.3,
            columns: 6,
            rows: 16,
        }),
    ),
    sootBrick: laidAt([1.35, 1.3], () =>
        oldBrickTexture({
            seed: 14002,
            bricks: [hex('#553229'), hex('#4a2d27'), hex('#613b30'), hex('#3f2925')],
            mortar: hex('#5c554b'),
            soot: 0.62,
            columns: 6,
            rows: 16,
        }),
    ),
    stockBrick: laidAt([1.35, 1.3], () =>
        oldBrickTexture({
            seed: 14003,
            bricks: [hex('#8b7650'), hex('#7a6646'), hex('#977f5a'), hex('#6e5a42'), hex('#85694a')],
            mortar: hex('#7b7263'),
            soot: 0.4,
            columns: 6,
            rows: 16,
        }),
    ),
    washOchre: oldWash(14011, '#ae8a58', '#b3a283', 0.62),
    washCream: oldWash(14012, '#c2b395', '#a58a68', 0.62),
    washRose: oldWash(14013, '#a4705f', '#b29b7c', 0.61),
    washSage: oldWash(14014, '#85886c', '#aba084', 0.62),
    flakedConcrete: laidAt([2.6, 2.6], () =>
        flakingPaintTexture({
            seed: 14015,
            color: hex('#6d695f'),
            under: hex('#5b574e'),
            bare: hex('#47433c'),
            holds: 0.61,
            scales: 17,
        }),
    ),
    oldEnamelGreen: oldEnamel(14021, '#40584a'),
    oldEnamelBlue: oldEnamel(14022, '#405a6e'),
    oldEnamelRed: oldEnamel(14023, '#7a332b'),
    oldEnamelGrey: oldEnamel(14024, '#77776e'),
    riverCobble: laidAt([2.05, 2.05], (meters) =>
        roundStoneTexture({
            seed: 14031,
            stones: [hex('#6e685c'), hex('#5f5a50'), hex('#7a6e5b'), hex('#676051'), hex('#56524a')],
            joint: earth,
            moss: 0.6,
            meters,
            count: 16,
        }),
    ),
    carvedRock: laidAt([2.1, 2.1], (meters) => carvedRockTexture({ seed: 14041, color: hex('#8a7f6b'), meters })),
};

/** What the damp and the smoke have left on a wall, in blots that never come back. */
const damp = { cover: 0.22, meters: 1.5, amount: 0.42, color: '#2c271f' } as const;

/** Surfaces centuries old, for the old town and the alleys that run up to it. */
export const agedMaterials = {
    /** Hand-laid brick: the red, the black with smoke and the yellow gone brown. */
    wornBrick: { kind: 'standard', ...textures.wornBrick, patches: damp, footstep: 'concrete' },
    sootBrick: { kind: 'standard', ...textures.sootBrick, patches: damp, footstep: 'concrete' },
    stockBrick: { kind: 'standard', ...textures.stockBrick, patches: damp, footstep: 'concrete' },
    /** Limewash coming away from the houses of the old town. */
    washOchre: { kind: 'standard', ...textures.washOchre, patches: damp },
    washCream: { kind: 'standard', ...textures.washCream, patches: damp },
    washRose: { kind: 'standard', ...textures.washRose, patches: damp },
    washSage: { kind: 'standard', ...textures.washSage, patches: damp },
    /** Concrete painted once, a long time ago. */
    flakedConcrete: { kind: 'standard', ...textures.flakedConcrete, patches: damp, footstep: 'concrete' },
    /** The doors, the shutters and the timbers of the old town. */
    boardsTeal: { kind: 'standard', ...textures.boardsTeal, footstep: 'wood' },
    boardsRose: { kind: 'standard', ...textures.boardsRose, footstep: 'wood' },
    boardsGreen: { kind: 'standard', ...textures.boardsGreen, footstep: 'wood' },
    oldBeam: { kind: 'standard', ...textures.oldBeam, footstep: 'wood' },
    /** Doors painted so often that they no longer shut. */
    oldEnamelGreen: { kind: 'standard', ...textures.oldEnamelGreen },
    oldEnamelBlue: { kind: 'standard', ...textures.oldEnamelBlue },
    oldEnamelRed: { kind: 'standard', ...textures.oldEnamelRed },
    oldEnamelGrey: { kind: 'standard', ...textures.oldEnamelGrey },
    /** A window with one candle behind it and curtains the smoke has browned. */
    candleWindow: glow('#ff9a48', 0.5),
    /** River stones set on end, wet and worn to a shine. */
    riverCobble: {
        kind: 'standard',
        ...textures.riverCobble,
        reflection: { intensity: 0.35 },
        puddles: true,
        patches: { cover: 0.2, meters: 1.1, amount: 0.4, color: '#1d1a14' },
        footstep: 'concrete',
    },
    /** The hill itself, cut into steps and the feet of houses. */
    carvedRock: {
        kind: 'standard',
        ...textures.carvedRock,
        patches: { cover: 0.24, meters: 1.3, amount: 0.45, color: '#2b2a1c' },
        footstep: 'concrete',
    },
} as const satisfies Record<string, MaterialSpec>;
