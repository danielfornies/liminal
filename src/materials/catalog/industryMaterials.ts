import type { Vec2 } from '../../types/geometry';
import { type MaterialSpec, recipe } from '../materialSpec';
import { clinkerTexture, driftedAshTexture } from '../textures/ashTextures';
import { corrugatedTexture } from '../textures/cityTextures';
import { photoGroundTexture } from '../textures/groundTextures';
import { peelingPaintTexture, rivetedPlateTexture, waterStainedConcreteTexture } from '../textures/megaTextures';
import { glow, grout, hex, laidAt, plain, swatches, tiles } from './helpers';

/** What has come down out of the smog for a hundred years, over what was raked out of the furnaces before it. */
const ashColor = hex('#3b3835');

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
    worksFloor: recipe(() => waterStainedConcreteTexture({ seed: 9403, color: hex('#37342f'), stain: hex('#12100e') })),
    worksConcrete: recipe(() =>
        waterStainedConcreteTexture({ seed: 9404, color: hex('#6a655b'), stain: hex('#42301f') }),
    ),
    sootedConcrete: recipe(() =>
        waterStainedConcreteTexture({ seed: 9417, color: hex('#423e37'), stain: hex('#1d150e') }),
    ),
    worksPlate: recipe(() => rivetedPlateTexture({ seed: 9405, color: hex('#46433e'), rust: hex('#6b3a1e') })),
    worksPlateGreen: recipe(() => rivetedPlateTexture({ seed: 9406, color: hex('#46574c'), rust: hex('#5d3a22') })),
    worksBrick: tiles({
        seed: 9409,
        size: 512,
        columns: 4,
        rows: 16,
        staggered: true,
        swatches: swatches(['#4b2a1f', 5], ['#3a231b', 4], ['#5c3425', 3], ['#241a16', 3]),
        groutWidth: 0.09,
        bevelWidth: 0.05,
        grout: grout('#1f1b18', 0.95),
        roughnessRange: [0.7, 0.95],
        grime: 0.95,
    }),
    robotOrange: recipe(() => peelingPaintTexture({ seed: 9416, paint: hex('#8a4316') })),
    wreckTeal: recipe(() => peelingPaintTexture({ seed: 9411, paint: hex('#3f5b56') })),
    wreckOchre: recipe(() => peelingPaintTexture({ seed: 9412, paint: hex('#7d5f2c') })),
    wreckBone: recipe(() => peelingPaintTexture({ seed: 9413, paint: hex('#837b69') })),
    wreckOxblood: recipe(() => peelingPaintTexture({ seed: 9414, paint: hex('#61291f') })),
    worksSheeting: recipe(() => corrugatedTexture({ seed: 9407, color: hex('#544b41'), rust: 0.8, ridges: 12 })),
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
    wreckTeal: { kind: 'standard', textures: textures.wreckTeal, repeatMeters: wreckMeters, metalness: 0.15 },
    wreckOchre: { kind: 'standard', textures: textures.wreckOchre, repeatMeters: wreckMeters, metalness: 0.15 },
    wreckBone: { kind: 'standard', textures: textures.wreckBone, repeatMeters: wreckMeters, metalness: 0.15 },
    wreckOxblood: { kind: 'standard', textures: textures.wreckOxblood, repeatMeters: wreckMeters, metalness: 0.15 },
    /** Cast iron black with grease, and the same worn bright where it runs. */
    greasyIron: plain('#1f1d1b', 0.38, 0.6),
    /** Oil gone thick with dirt, and matt: any gloss gives back a pale sky at a low angle. */
    oilSlick: plain('#0a0908', 0.86),
    wornSteel: plain('#8c8a84', 0.26, 0.85),
    sootyIron: plain('#322c27', 0.72, 0.35),
    rustDeep: plain('#4a2614', 0.88, 0.2),
    rustBright: plain('#80441f', 0.85, 0.2),
    /** What the machines still wear of their paint, in pieces too small in most rooms to be worth a draw of their own. */
    machineGreen: plain('#3b4438', 0.72, 0.2),
    /** A robot's paint, orange once, peeling off its great panels. */
    robotOrange: { kind: 'standard', textures: textures.robotOrange, repeatMeters: wreckMeters, metalness: 0.15 },
    /** Warning stripes and rails, faded: too thin for the rust in them to show, so a plain paint (`paints.ts`). */
    hazardYellow: plain('#8a6618', 0.7, 0.1),
    /** The red of the bands painted round a chimney, faded. */
    warningPaint: plain('#7d2a1c', 0.75),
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
    worksHazeWarm: { kind: 'volume', color: '#ffb066', intensity: 0.11 },
    worksHazeCold: { kind: 'volume', color: '#b9d8ee', intensity: 0.09 },
    sodiumLamp: glow('#ffb45a', 9),
    sootSmoke: { kind: 'plume', substance: 'smoke', color: '#2b2725', opacity: 0.93 },
    ashSmoke: { kind: 'plume', substance: 'smoke', color: '#8c8378', opacity: 0.82 },
    acidSmoke: { kind: 'plume', substance: 'smoke', color: '#a8943c', opacity: 0.8 },
    flareFire: { kind: 'plume', substance: 'fire', color: '#ff7a1c', luminance: 7 },
} as const satisfies Record<string, MaterialSpec>;
