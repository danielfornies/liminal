import type { Vec2 } from '../../types/geometry';
import { type MaterialSpec, recipe } from '../materialSpec';
import { clinkerTexture, driftedAshTexture } from '../textures/ashTextures';
import { corrugatedTexture } from '../textures/cityTextures';
import { photoGroundTexture } from '../textures/groundTextures';
import { peelingPaintTexture, rivetedPlateTexture, waterStainedConcreteTexture } from '../textures/megaTextures';
import { glow, grout, hex, laidAt, plain, swatches, tiles } from './helpers';

/** What has come down out of the smog for a hundred years, over what was raked out of the furnaces before it. */
const ashColor = hex('#3b3835');

/** A flat paint or bare metal that rust and grease have eaten into, as far as `grime` says, from 0 to 1. */
const filthy = (color: string, roughness: number, metalness: number, grime: number) => ({
    ...plain(color, roughness, metalness),
    grime,
});

/** How much old paint one repeat covers. */
const wreckMeters: Vec2 = [1.7, 1.7];

const textures = {
    slagGround: laidAt([5, 5], (meters) =>
        driftedAshTexture({ seed: 9401, color: ashColor, cinder: hex('#15120f'), meters }),
    ),
    clinker: laidAt([3.4, 3.4], (meters) =>
        clinkerTexture({ seed: 9418, color: hex('#26211d'), rust: hex('#3d2519'), ash: ashColor, meters }),
    ),
    toxicSludge: laidAt([3, 3], (meters) =>
        photoGroundTexture({ seed: 9402, color: hex('#545230'), meters, ground: 'sand', roughness: 0.35 }),
    ),
    worksFloor: recipe(() => waterStainedConcreteTexture({ seed: 9403, color: hex('#333434'), stain: hex('#101112') })),
    worksConcrete: recipe(() =>
        waterStainedConcreteTexture({ seed: 9404, color: hex('#5f605d'), stain: hex('#332a23') }),
    ),
    sootedConcrete: recipe(() =>
        waterStainedConcreteTexture({ seed: 9417, color: hex('#3a3b3a'), stain: hex('#161412') }),
    ),
    worksPlate: recipe(() => rivetedPlateTexture({ seed: 9405, color: hex('#3f4243'), rust: hex('#4a3022') })),
    worksPlateGreen: recipe(() => rivetedPlateTexture({ seed: 9406, color: hex('#414d49'), rust: hex('#463024') })),
    worksBrick: tiles({
        seed: 9409,
        size: 512,
        columns: 4,
        rows: 16,
        staggered: true,
        swatches: swatches(['#3d2a24', 5], ['#2f2320', 4], ['#4a332b', 3], ['#1f1a19', 3]),
        groutWidth: 0.09,
        bevelWidth: 0.05,
        grout: grout('#1f1b18', 0.95),
        roughnessRange: [0.7, 0.95],
        grime: 0.95,
    }),
    robotEnamel: recipe(() => peelingPaintTexture({ seed: 9416, paint: hex('#666a66') })),
    wreckTeal: recipe(() => peelingPaintTexture({ seed: 9411, paint: hex('#3f5b56') })),
    wreckOchre: recipe(() => peelingPaintTexture({ seed: 9412, paint: hex('#5f543a') })),
    wreckBone: recipe(() => peelingPaintTexture({ seed: 9413, paint: hex('#75736a') })),
    wreckOxblood: recipe(() => peelingPaintTexture({ seed: 9414, paint: hex('#4d2a25') })),
    worksSheeting: recipe(() => corrugatedTexture({ seed: 9407, color: hex('#484a49'), rust: 0.7, ridges: 12 })),
};

/**
 * The works: everything it is built of is rusting, soaked in oil or black with soot. Most of it is flat paint, so
 * a hall of machines is drawn in a handful of draws. What glows is molten, burning, or a warning.
 */
export const industryMaterials = {
    slagGround: {
        kind: 'standard',
        ...textures.slagGround,
        footstep: 'gravel',
        puddles: true,
    },
    /** Fused lumps out of the furnaces, wherever the ash has been blown off them. */
    clinker: { kind: 'standard', ...textures.clinker, footstep: 'gravel' },
    /** Its loose lumps, too small for a shadow of theirs to be missed. */
    looseClinker: { ...plain('#231d18', 0.92), castShadow: false },
    /** Dried chemical waste round the ponds, still wet to look at. */
    toxicSludge: { kind: 'standard', ...textures.toxicSludge, footstep: 'gravel' },
    /** Bright with whatever is dissolved in it, and never quite still. */
    toxicWater: glow('#93b01a', 0.5),
    worksFloor: {
        kind: 'standard',
        textures: textures.worksFloor,
        repeatMeters: [5, 5],
        footstep: 'concrete',
        reflection: { intensity: 0.25 },
    },
    worksConcrete: { kind: 'standard', textures: textures.worksConcrete, repeatMeters: [5, 5] },
    /** The upper walls of the halls, black with what has risen past them. */
    sootedConcrete: { kind: 'standard', textures: textures.sootedConcrete, repeatMeters: [5, 5] },
    worksPlate: { kind: 'standard', textures: textures.worksPlate, repeatMeters: [4, 6] },
    worksPlateGreen: { kind: 'standard', textures: textures.worksPlateGreen, repeatMeters: [4, 6] },
    /** Brick black with a century of soot. */
    worksBrick: { kind: 'standard', textures: textures.worksBrick, repeatMeters: [1, 1.2] },
    worksSheeting: { kind: 'standard', textures: textures.worksSheeting, repeatMeters: [1.8, 1.8], metalness: 0.25 },
    /** What cars, drums and torn plates still wear of their paint, the rust come through most of it. */
    wreckTeal: {
        kind: 'standard',
        textures: textures.wreckTeal,
        repeatMeters: wreckMeters,
        metalness: 0.15,
        grime: 0.5,
    },
    wreckOchre: {
        kind: 'standard',
        textures: textures.wreckOchre,
        repeatMeters: wreckMeters,
        metalness: 0.15,
        grime: 0.5,
    },
    wreckBone: {
        kind: 'standard',
        textures: textures.wreckBone,
        repeatMeters: wreckMeters,
        metalness: 0.15,
        grime: 0.5,
    },
    wreckOxblood: {
        kind: 'standard',
        textures: textures.wreckOxblood,
        repeatMeters: wreckMeters,
        metalness: 0.15,
        grime: 0.45,
    },
    /** Cast iron black with grease, and the same worn bright where it runs. */
    greasyIron: filthy('#1d1e1f', 0.42, 0.6, 0.45),
    /** Oil gone thick with dirt, and matt: any gloss gives back a pale sky at a low angle. */
    oilSlick: plain('#0a0908', 0.86),
    wornSteel: filthy('#66696b', 0.4, 0.85, 0.5),
    /** The shaft of a ram that has run dry for years: scored, matt, and rusting where it no longer slides. */
    scoredSteel: filthy('#4d4e4c', 0.6, 0.6, 0.74),
    sootyIron: filthy('#2d2d2d', 0.72, 0.35, 0.4),
    rustDeep: filthy('#3b2820', 0.88, 0.2, 0.45),
    rustBright: filthy('#573a2b', 0.86, 0.2, 0.42),
    /** What the machines still wear of their paint, in pieces too small in most rooms to be worth a draw of their own. */
    machineGreen: filthy('#3b4542', 0.74, 0.2, 0.56),
    /** What the robots were enamelled in, the grey of a hospital's machines, peeling off their great panels. */
    robotEnamel: {
        kind: 'standard',
        textures: textures.robotEnamel,
        repeatMeters: wreckMeters,
        metalness: 0.15,
        grime: 0.4,
    },
    /** Warning stripes and rails, faded: too thin for the rust in them to show, so a plain paint (`paints.ts`). */
    hazardYellow: filthy('#6b5e38', 0.78, 0.1, 0.62),
    /** The red of the bands painted round a chimney, faded. */
    warningPaint: filthy('#5e2a22', 0.8, 0, 0.45),
    insulatorGlaze: plain('#6f3a24', 0.22),
    moltenSteel: glow('#ff7a1e', 4.2),
    furnaceMouth: glow('#ff5a14', 4.5),
    /** What burns under the gratings of the works' floors, seen from above. */
    underfloorFire: glow('#c4480f', 1.5),
    /** Steel-framed glass no one has washed in a century, the day a long way behind it. */
    sootyGlass: glow('#93a8ae', 1.5),
    arcBlue: glow('#a8c8ff', 16),
    warningAmber: glow('#ffa01e', 6),
    screenGreen: glow('#5dff8a', 1.7),
    /** The air of a hall where a lamp's light crosses it: thin, or the dark behind it goes grey. */
    worksHazeWarm: { kind: 'volume', color: '#e6cfae', intensity: 0.11 },
    worksHazeCold: { kind: 'volume', color: '#b9d8ee', intensity: 0.09 },
    sodiumLamp: glow('#f5d3a0', 9),
    sootSmoke: { kind: 'plume', substance: 'smoke', color: '#2b2725', opacity: 0.93 },
    ashSmoke: { kind: 'plume', substance: 'smoke', color: '#7f8080', opacity: 0.82 },
    acidSmoke: { kind: 'plume', substance: 'smoke', color: '#a8943c', opacity: 0.8 },
    flareFire: { kind: 'plume', substance: 'fire', color: '#ff7a1c', luminance: 7 },
} as const satisfies Record<string, MaterialSpec>;
