import { clamp } from '../shared/math';
import type { FootstepSurface } from '../types/world';
import type { PlayerSounds } from './playerSounds';
import type { TakePlayback } from './recordedTakes';
import type { NoiseBank } from './soundBeds';
import type { Output } from './soundEvents';
import { wadeStep, wetStep } from './water';

/** A floor a step can land on, each with steps recorded on it (`playerSounds.ts`). Water is waded instead (`wade`). */
type Floor = Exclude<FootstepSurface, 'water'>;

/**
 * How a step sounds on each floor: `level` is how loud a walking step is heard, and `reverb` how much of it
 * reaches the hall, since soft ground swallows it. `ground` is how the floor takes a wet foot (see `wetStep`).
 */
type StepVoice = { level: number; reverb: number; ground: 'hard' | 'soft' | 'loose' };

const footstepVoices = {
    tile: { level: 0.28, reverb: 1.2, ground: 'hard' },
    concrete: { level: 0.33, reverb: 1, ground: 'hard' },
    wood: { level: 0.33, reverb: 0.8, ground: 'hard' },
    carpet: { level: 0.15, reverb: 0.25, ground: 'soft' },
    metal: { level: 0.25, reverb: 1.2, ground: 'hard' },
    sand: { level: 0.14, reverb: 0.15, ground: 'loose' },
    gravel: { level: 0.26, reverb: 0.4, ground: 'loose' },
    grass: { level: 0.2, reverb: 0.15, ground: 'loose' },
    snow: { level: 0.29, reverb: 0.1, ground: 'loose' },
    ice: { level: 0.23, reverb: 0.6, ground: 'hard' },
    mud: { level: 0.3, reverb: 0.15, ground: 'loose' },
} as const satisfies Record<Floor, StepVoice>;

/** The floor a puddle lies on, heard through the water over it. */
const puddleFloor = 'concrete';

/** How a step follows how hard the foot comes down, against the walking steps that were recorded. */
const stepTouch = {
    /** How hard an ordinary walking step comes down. */
    walking: 0.7,
    /** A step's level grows as its intensity against walking, raised to this power. */
    loudness: 1.3,
    /** The lowpass, in hertz, a step is heard through: the softest creeping step and a running one. */
    dullest: 1200,
    brightest: 18_000,
    /** A running step plays this much quicker and higher than a walking one, and a creeping one as much slower. */
    quickening: 0.08,
    /** How much of the highs a soaked sole takes off. */
    wetDulling: 0.45,
    /** Someone else's step is played this much lower: someone heavier, further off. */
    stranger: 0.88,
    /** Seconds from the heel striking until the foot lifts off a walking step. */
    lift: 0.16,
    /** The seconds over which the softest creeping step is set down, its heel not knocking. */
    settingDown: 0.025,
    /** How much heavier the hardest running step lands than a walking one, and how much lighter a creeping one, in dB. */
    weight: { running: 4, creeping: -4 },
    /**
     * A walking foot rolls from heel to toe, heard as two knocks; a running one comes down whole, so past the first
     * thump its take sinks to `share` over about `seconds`, sooner on `hard` ground than where grains go on shifting.
     */
    landing: { after: { hard: 0.055, soft: 0.07, loose: 0.13 }, share: 0.12, seconds: 0.03 },
    /** How far each foot is heard to its own side, from 0 (the middle) to 1, and how much that varies. */
    side: 0.2,
    sideJitter: 0.05,
} as const;

/** A step heard again a moment after the player's own, as if someone else's: when, from where, and how loud. */
export type StepEcho = { delay: number; pan: number; level: number };

export type Step = {
    surface: FootstepSurface;
    /** How hard the foot comes down: about 0.15 creeping crouched, 0.6 walking, 1 running. */
    intensity: number;
    /** In water, how deep; 0 on a floor, even one a puddle lies on. */
    waterDepth: number;
    /** How wet the foot is, from 0 (dry) to 1 (just out of the water). */
    wetness: number;
    /** Which foot: -1 the left, 1 the right. */
    foot: -1 | 1;
    /** Someone else's step on the same floor, heard after the player's, further off. */
    echo?: StepEcho;
};

/** How a puddle's splash sounds: its level at a walking step, and how much quicker than a wading foot's it is, being small. */
const puddleSplash = { level: 0.2, quicker: 1.2, brightness: 12_000, reverb: 0.8 } as const;

const jitter = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/**
 * How a step through water sounds. Recorded feet slap and splash in the `shallows`, recorded legs shove water
 * aside once it is `deep`, both by depth in metres, crossfading between; `level` is each at a walking step.
 * Under them the made water (`wadeStep`) adds its bubbles, drops and water pouring off, at `madeLevel`.
 */
const wadingVoice = {
    shallows: 0.15,
    deep: 0.6,
    level: { wading: 0.4, wadingDeep: 0.61 },
    reverb: 0.7,
    brightest: 16_000,
    dullest: 2500,
    madeLevel: 0.55,
} as const;

/** A step through water: a recorded splash or shove (see `wadingVoice`) over the bubbles and drops it throws. */
const wade = (context: AudioContext, output: Output, noise: NoiseBank, sounds: PlayerSounds, step: Step): void => {
    const { intensity, waterDepth, foot } = step;
    const { shallows, deep, level, reverb, brightest, dullest, madeLevel } = wadingVoice;
    wadeStep(context, output, noise, { intensity, depth: waterDepth, loudness: madeLevel });
    const depth = clamp((waterDepth - shallows) / (deep - shallows), 0, 1);
    const hardness = clamp(intensity, 0, 1);
    const pace = (hardness - stepTouch.walking) / (1 - stepTouch.walking);
    const weights = { wading: 1 - depth, wadingDeep: depth } as const;
    for (const id of ['wading', 'wadingDeep'] as const) {
        const weight = Math.sqrt(weights[id]);
        if (weight < 0.05) continue;

        const take = sounds.pick(id);
        if (!take) continue;

        // Deep water slows a leg down: the shove plays slower and lower the deeper it is.
        const rate = (1 + 0.06 * pace - (id === 'wadingDeep' ? 0.12 * depth : 0)) * jitter(0.05);
        sounds.play(take, output, {
            rate,
            level: level[id] * weight * (intensity / stepTouch.walking) ** stepTouch.loudness * jitter(0.12),
            brightness: dullest + (brightest - dullest) * hardness,
            pan: foot * stepTouch.side * jitter(0.3),
            reverb,
        });
    }
};

/** How a foot meets the ground: set down softly creeping, rolled from heel to toe walking, all at once running. */
const landingOf = (hardness: number, ground: StepVoice['ground']): Pick<TakePlayback, 'swell' | 'sink' | 'weight'> => {
    const { walking, settingDown, weight, landing } = stepTouch;
    const running = clamp((hardness - walking) / (1 - walking), 0, 1);
    const creeping = clamp(1 - hardness / walking, 0, 1);
    return {
        swell: settingDown * creeping,
        sink: {
            after: landing.after[ground],
            share: 1 - (1 - landing.share) * running,
            seconds: landing.seconds,
        },
        weight: weight.running * running + weight.creeping * creeping,
    };
};

/** The water of a puddle splashing aside under a step played at `rate` and `loud` times as loud as a walking one. */
const splashPuddle = (
    output: Output,
    sounds: PlayerSounds,
    { rate, loud, pan, delay }: { rate: number; loud: number; pan: number; delay: number },
): void => {
    const take = sounds.pick('wading');
    if (!take) return;

    const { quicker, level, brightness, reverb } = puddleSplash;
    sounds.play(take, output, {
        rate: quicker * rate,
        level: level * loud * jitter(0.15),
        brightness,
        pan,
        reverb,
        delay,
    });
};

/**
 * Plays a step: a recorded step on the floor, a different one each time and a little varied. A harder step is
 * louder, brighter, heavier and quicker, and a running one lands in one thump; a creeping one is set down soft
 * and dull. A wet foot slaps and peels on hard floors and squelches on soft ones (see `wetStep`), and dulls the
 * step; a puddle splashes. In deeper water the foot wades instead (`wade`).
 */
export const playFootstep = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    sounds: PlayerSounds,
    step: Step,
): void => {
    const { intensity, echo } = step;
    if (step.surface === 'water' && step.waterDepth > 0) {
        if (!echo) wade(context, output, noise, sounds, step);
        return;
    }
    const puddle = step.surface === 'water';
    const floor = step.surface === 'water' ? puddleFloor : step.surface;
    const take = sounds.pick(floor);
    if (!take) return;

    const voice: StepVoice = footstepVoices[floor];
    const { walking, loudness, dullest, brightest, quickening, wetDulling, stranger, lift, side, sideJitter } =
        stepTouch;
    const wet = clamp(puddle ? Math.max(step.wetness, 0.8) : step.wetness, 0, 1);
    const hardness = clamp(intensity, 0, 1);
    const pace = (hardness - walking) / (1 - walking);
    const rate = (1 + quickening * pace) * jitter(0.025) * (echo ? stranger : 1);
    const loud = (intensity / walking) ** loudness * (echo?.level ?? 1);
    const level = voice.level * loud * jitter(0.06);
    // Each foot lands a little to its own side; more of someone else's step is heard through the hall.
    const pan = echo ? echo.pan : step.foot * side * jitter(sideJitter / side);
    const reverb = voice.reverb * (echo ? 2.2 : 1);
    const delay = echo?.delay ?? 0;
    const brightness = (dullest + (brightest - dullest) * hardness ** 1.5) * (1 - wetDulling * wet);
    sounds.play(take, output, {
        rate,
        level,
        brightness,
        pan,
        reverb,
        delay,
        ...landingOf(hardness, voice.ground),
    });
    if (puddle) splashPuddle(output, sounds, { rate, loud, pan, delay });
    if (wet > 0.04)
        wetStep(context, output, noise, {
            ground: voice.ground,
            wetness: wet,
            intensity,
            puddle: puddle ? 1 : 0,
            level: echo?.level ?? 1,
            pan,
            delay,
            lift: lift / rate,
            reverb,
        });
};
