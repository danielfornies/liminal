import { clamp } from '../shared/math';
import type { FootstepSurface } from '../types/world';
import type { NoiseBank } from './soundBeds';
import { noiseBurst, type Output, thump } from './soundEvents';
import { wadeStep, wetStep } from './water';

/**
 * One part of a step, `delay` seconds after the foot lands: a band of noise rising to `gain` in `attack`
 * seconds, or with `thump`, a low tone dropping in pitch, the weight of the body arriving.
 */
type StepLayer = {
    frequency: number;
    q: number;
    seconds: number;
    gain: number;
    delay?: number;
    attack?: number;
    thump?: true;
};

/**
 * How a step sounds on each surface. On hard ground it is a sharp click where the heel strikes, the floor's
 * own knock or ring and a dull thump of weight, then the same again, lighter and a little higher, as the toe
 * comes down `toe.delay` seconds later; on loose ground, a scatter of tiny grains crunching under the sole.
 * Now and then the sole scuffs the floor as it rolls off, a soft hiss in a band about `scuff.frequency`.
 * `reverb` is how much of the step reaches the hall: soft ground swallows it. `ground` is how the floor takes
 * a wet foot (see `wetStep`). Steps in water are the wading voices' own.
 */
type StepVoice = {
    layers: StepLayer[];
    toe?: { delay: number; level: number };
    grains?: { count: number; spread: number; frequency: number; q: number; gain: number };
    scuff?: { frequency: number; gain: number };
    reverb: number;
    ground: 'hard' | 'soft' | 'loose';
};

const footstepVoices = {
    tile: {
        layers: [
            { frequency: 3200, q: 1.8, seconds: 0.025, gain: 0.275, attack: 0.001 },
            { frequency: 1700, q: 10, seconds: 0.07, gain: 0.15, attack: 0.001 },
            { frequency: 4300, q: 12, seconds: 0.05, gain: 0.1, attack: 0.001 },
            { frequency: 120, q: 1, seconds: 0.05, gain: 0.04, thump: true },
        ],
        toe: { delay: 0.07, level: 0.45 },
        scuff: { frequency: 3400, gain: 0.03 },
        reverb: 1.2,
        ground: 'hard',
    },
    concrete: {
        layers: [
            { frequency: 1900, q: 1.4, seconds: 0.03, gain: 0.25, attack: 0.001 },
            { frequency: 650, q: 2, seconds: 0.04, gain: 0.15, attack: 0.001 },
            { frequency: 95, q: 1, seconds: 0.06, gain: 0.05, thump: true },
        ],
        toe: { delay: 0.08, level: 0.5 },
        scuff: { frequency: 2400, gain: 0.045 },
        reverb: 1,
        ground: 'hard',
    },
    wood: {
        layers: [
            { frequency: 2400, q: 2, seconds: 0.015, gain: 0.15, attack: 0.001 },
            { frequency: 520, q: 5, seconds: 0.08, gain: 0.225, attack: 0.001 },
            { frequency: 190, q: 6, seconds: 0.14, gain: 0.15, attack: 0.002 },
            { frequency: 110, q: 1, seconds: 0.07, gain: 0.04, thump: true },
        ],
        toe: { delay: 0.07, level: 0.55 },
        scuff: { frequency: 1700, gain: 0.025 },
        reverb: 0.8,
        ground: 'hard',
    },
    carpet: {
        layers: [
            { frequency: 320, q: 0.7, seconds: 0.12, gain: 0.3 },
            { frequency: 1800, q: 0.5, seconds: 0.08, gain: 0.04, delay: 0.02 },
            { frequency: 80, q: 1, seconds: 0.07, gain: 0.03, thump: true },
        ],
        toe: { delay: 0.08, level: 0.25 },
        scuff: { frequency: 1300, gain: 0.035 },
        reverb: 0.25,
        ground: 'soft',
    },
    metal: {
        layers: [
            { frequency: 4200, q: 2.5, seconds: 0.015, gain: 0.225, attack: 0.001 },
            { frequency: 3100, q: 14, seconds: 0.35, gain: 0.15, attack: 0.001 },
            { frequency: 880, q: 12, seconds: 0.4, gain: 0.125, attack: 0.001 },
            { frequency: 1460, q: 16, seconds: 0.3, gain: 0.1, attack: 0.001 },
            { frequency: 110, q: 1, seconds: 0.06, gain: 0.04, thump: true },
        ],
        toe: { delay: 0.07, level: 0.5 },
        scuff: { frequency: 2900, gain: 0.02 },
        reverb: 1.2,
        ground: 'hard',
    },
    sand: {
        layers: [{ frequency: 450, q: 0.5, seconds: 0.14, gain: 0.14 }],
        grains: { count: 9, spread: 0.13, frequency: 1700, q: 0.6, gain: 0.1 },
        reverb: 0.15,
        ground: 'loose',
    },
    gravel: {
        layers: [{ frequency: 220, q: 0.8, seconds: 0.08, gain: 0.2 }],
        grains: { count: 10, spread: 0.12, frequency: 2400, q: 1.3, gain: 0.2 },
        reverb: 0.4,
        ground: 'loose',
    },
    grass: {
        layers: [{ frequency: 650, q: 0.5, seconds: 0.1, gain: 0.1 }],
        grains: { count: 11, spread: 0.14, frequency: 3600, q: 0.6, gain: 0.07 },
        reverb: 0.15,
        ground: 'loose',
    },
} as const satisfies Record<Exclude<FootstepSurface, 'water'>, StepVoice>;

/** The floor a puddle lies on, heard through the water over it. */
const puddleFloor = 'concrete';

/** How hard an ordinary walking step comes down; steps are voiced against it. */
const walkingIntensity = 0.62;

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

const jitter = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** One step as it is being voiced: where it goes, and what is settled about it before its parts are played. */
type Voicing = {
    context: AudioContext;
    output: Output;
    noise: NoiseBank;
    voice: StepVoice;
    intensity: number;
    /** How wet the foot is, from 0 to 1, a puddle counting as wet. */
    wet: number;
    /** Whether it is someone else's step, heard after the player's. */
    echo: boolean;
    /** How loud the whole step is heard: less for someone else's. */
    level: number;
    pan: number;
    reverb: number;
    /** Seconds from now until the heel strikes, and from then until the toe does. */
    start: number;
    toeDelay: number;
    /** How slowly the foot rolls from heel to toe, 1 walking, less running. */
    roll: number;
};

/**
 * The heel and then the toe striking: each the voice's layers, a little varied every time. Harder steps are
 * brighter as well as louder, their click standing out over the weight of the body; a wet sole dulls the click.
 */
const strike = ({
    context,
    output,
    noise,
    voice,
    intensity,
    wet,
    echo,
    level,
    pan,
    reverb,
    start,
    toeDelay,
}: Voicing) => {
    // Someone heavier, further off: a little lower.
    const pitch = jitter(0.08) * (echo ? 0.86 : 1);
    const brightness = 0.86 + 0.28 * intensity;
    const relative = intensity / walkingIntensity;
    const click = intensity * relative ** 0.3 * jitter(0.15) * level * (1 - 0.35 * wet);
    const weight = intensity * relative ** -0.2 * jitter(0.15) * level;
    const strikes = [{ delay: start, level: 1, pitch }];
    if (voice.toe) strikes.push({ delay: start + toeDelay, level: voice.toe.level * jitter(0.2), pitch: pitch * 1.12 });
    for (const foot of strikes) {
        for (const layer of voice.layers) {
            const sound = {
                frequency: layer.frequency * foot.pitch * (layer.thump ? 1 : brightness * jitter(0.05)),
                seconds: layer.seconds * jitter(0.1),
                level: layer.gain * foot.level * (layer.thump ? weight : click),
                reverb,
                pan,
                delay: foot.delay + (layer.delay ?? 0),
            };
            if (layer.thump) thump(context, output, sound);
            else noiseBurst(context, output, noise, { ...sound, q: layer.q, attack: layer.attack });
        }
    }
};

/** A dry sole scuffing the floor now and then as it rolls off; a wet one sticks to it instead. */
const scuff = ({ context, output, noise, voice, intensity, wet, level, pan, reverb, start, toeDelay }: Voicing) => {
    if (!voice.scuff || Math.random() >= (0.25 + 0.35 * intensity) * (1 - wet)) return;
    noiseBurst(context, output, noise, {
        frequency: voice.scuff.frequency * jitter(0.2),
        q: 0.5,
        seconds: 0.05 + Math.random() * 0.07,
        level: voice.scuff.gain * intensity * level,
        reverb,
        pan,
        delay: start + toeDelay + 0.03,
        attack: 0.02,
    });
};

/** Loose ground crunching under the sole; wet sand and earth pack down, with fewer, duller grains. */
const crunch = ({ context, output, noise, voice, intensity, wet, level, pan, reverb, start, roll }: Voicing) => {
    const { grains } = voice;
    if (!grains) return;
    const count = Math.round(grains.count * (1 - 0.5 * wet));
    for (let i = 0; i < count; i++) {
        noiseBurst(context, output, noise, {
            frequency: grains.frequency * (0.6 + Math.random() * 0.8) * (1 - 0.3 * wet),
            q: grains.q,
            seconds: 0.012 + Math.random() * 0.02,
            level: grains.gain * intensity * level * (0.4 + Math.random() * 0.6),
            reverb,
            pan: pan + (Math.random() - 0.5) * 0.3,
            delay: start + Math.random() ** 1.5 * grains.spread * roll,
        });
    }
};

/**
 * Plays a step. No two sound quite alike. A harder step is brighter and rolls more quickly from heel to toe; a
 * soft one is mostly the weight arriving. A wet foot slaps and peels on hard floors and squelches on soft ones
 * (see `wetStep`); a puddle splashes. In deeper water the wading voices take over.
 */
export const playFootstep = (context: AudioContext, output: Output, noise: NoiseBank, step: Step): void => {
    const { intensity, echo } = step;
    if (step.surface === 'water' && step.waterDepth > 0) {
        if (!echo) wadeStep(context, output, noise, { intensity, depth: step.waterDepth });
        return;
    }
    const puddle = step.surface === 'water';
    const voice: StepVoice = footstepVoices[step.surface === 'water' ? puddleFloor : step.surface];
    // The heel rolls onto the toe more quickly the faster the stride.
    const roll = 1.3 - 0.5 * clamp(intensity, 0, 1);
    const voicing: Voicing = {
        context,
        output,
        noise,
        voice,
        intensity,
        wet: clamp(puddle ? Math.max(step.wetness, 0.8) : step.wetness, 0, 1),
        echo: echo !== undefined,
        level: echo?.level ?? 1,
        // Each foot lands a little to its own side.
        pan: echo ? echo.pan : step.foot * (0.1 + Math.random() * 0.06),
        // More of someone else's step is heard through the hall.
        reverb: voice.reverb * (echo ? 2.2 : 1),
        start: echo?.delay ?? 0,
        toeDelay: (voice.toe?.delay ?? 0.08) * roll * jitter(0.15),
        roll,
    };
    strike(voicing);
    scuff(voicing);
    crunch(voicing);
    if (voicing.wet > 0.04)
        wetStep(context, output, noise, {
            ground: voice.ground,
            wetness: voicing.wet,
            intensity,
            puddle: puddle ? 1 : 0,
            level: voicing.level,
            pan: voicing.pan,
            delay: voicing.start,
            lift: voicing.toeDelay + 0.08,
            reverb: voicing.reverb,
        });
};
