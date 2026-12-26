import { clamp, lerp, smoothstep } from '../shared/math';

/** How water slows, holds up and jostles a body in it. */
const wading = {
    /** How much harder each metre of depth makes a stride, down to `deepest`, where the water is about the chest. */
    dragPerMeter: 1.35,
    deepest: 1.2,
    /** Thick mud holds the legs as water this deep does, wherever less than that stands on it. */
    mud: 0.2,
    /** The speed factor on a pool's steps, which lift the legs out of the water stride by stride. */
    stepsPace: 0.8,
    /** The depth at which the water has all its hold over the stride, about the waist. */
    waist: 0.9,
    /** How far the speed rises and falls as each leg shoves through. */
    surge: 0.35,
    /** How quickly the body gets going and stops, a second, on a dry floor, on a pool's steps and waist-deep. */
    acceleration: { dry: 9, steps: 7, deep: 3.2 },
    /** Sinking: the share of its weight the water carries, how hard it brakes a fall, a second, and from what depth fully. */
    buoyancy: 0.6,
    sinkingDrag: 5,
    submerged: 0.7,
    /** Right under the water the stride lengthens again, to this speed factor, between these depths. */
    under: { pace: 0.62, from: 1.6, to: 2.8 },
    /** Where the sea drops away the water grows heavy: this far above the brink and below it, a step down stops coming. */
    abyss: { above: 1.5, below: 0.7 },
    /**
     * Let go of there, the body is drawn out past the lip at this speed, gathering it by this share a second, with so much of
     * its own way left to it, and the water hardly brakes its fall, a second.
     */
    drawn: { outward: 3.6, gathers: 0.8, steers: 0.6, drag: 0.42 },
} as const;

/** The depth of water that slows a stride as much as what the feet are in: `depth` metres of water, `inMud` or not. */
export const dragDepth = (depth: number, inMud: boolean): number => (inMud ? Math.max(depth, wading.mud) : depth);

/** How much hold water `depth` metres deep has over the stride, from 0 (dry) to 1 (waist-deep). */
export const holdOfWater = (depth: number): number => clamp(depth / wading.waist, 0, 1);

/** The speed factor of a body in water `depth` metres deep, `onSteps` if it climbs or descends a pool's steps. */
export const wadingPace = (depth: number, onSteps: boolean): number => {
    const { under } = wading;
    const wadingDeep = 1 / (1 + wading.dragPerMeter * clamp(depth, 0, wading.deepest));
    const pace = lerp(wadingDeep, under.pace, smoothstep(under.from, under.to, depth));
    return onSteps ? Math.max(pace, wading.stepsPace) : pace;
};

/**
 * What is left of a step that leads from water `depth` metres deep to where it is `ahead`: all of it, short of the
 * abyss, whose brink lies under `brink` metres of water.
 */
export const abyssPace = (depth: number, ahead: number, brink: number): number => {
    const { above, below } = wading.abyss;
    return ahead <= depth || ahead <= brink - above ? 1 : 1 - smoothstep(brink - above, brink + below, ahead);
};

/** The pace under which water that holds a body back at the lip lets it get nowhere. */
export const heldPace = 0.3;

/** How the current past the lip draws a body it has hold of. */
export const { drawn: abyssDraw } = wading;

/** How the speed swells and ebbs over a `stride` (its phase, a footfall at each multiple of pi): 1 on average. */
export const wadingSurge = (depth: number, stride: number): number =>
    1 + wading.surge * holdOfWater(depth) * Math.cos(stride * 2);

/** How quickly, a second, a body in water `depth` metres deep reaches the speed it is after. */
export const wadingAcceleration = (depth: number, onSteps: boolean): number => {
    const { dry, steps, deep } = wading.acceleration;
    return dry + ((onSteps ? steps : deep) - dry) * holdOfWater(depth);
};

/**
 * The speed of a fall `deltaSeconds` later under `gravity`, held up and braked as far as the body is in the water, though
 * hardly braked by water that has it `drawn` down into the abyss.
 */
export const sinkingSpeed = (
    fallSpeed: number,
    depth: number,
    gravity: number,
    deltaSeconds: number,
    drawn = false,
): number => {
    const submerged = clamp(depth / wading.submerged, 0, 1);
    const pulled = fallSpeed + gravity * (1 - wading.buoyancy * submerged) * deltaSeconds;
    return pulled * Math.exp(-(drawn ? wading.drawn.drag : wading.sinkingDrag) * submerged * deltaSeconds);
};
