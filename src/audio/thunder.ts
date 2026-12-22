import { clamp, lerp } from '../shared/math';
import type { NoiseBank } from './soundBeds';
import type { Output } from './soundEvents';

/** Recordings of thunder, served from `public/sounds/thunder/`: CC0, credited in its `CREDITS.md`. */
const thunderRecordings = {
    near: ['thunder-near-1', 'thunder-near-2', 'thunder-near-3', 'thunder-near-4'],
    far: ['thunder-far-1', 'thunder-far-2', 'thunder-far-3'],
} as const;

type Distance = keyof typeof thunderRecordings;

export const thunderConfig = {
    /** Metres a second: how long the thunder takes to reach the player after the flash. */
    speedOfSound: 343,
    /** The most seconds a peal comes after its flash, however far off the strike. */
    longestDelay: 25,
    /** Strikes nearer than this, in metres, crack; further off they only rumble. */
    nearMeters: 2000,
    /** How loud a strike this many metres off sounds, falling off further away as `falloff` says. */
    loudest: { level: 0.9, meters: 300, falloff: 0.45 },
    /** The air dulls a far peal: the highest it carries, in hertz, at `loudest.meters`, and the lowest. */
    brightest: 8000,
    dullest: 150,
    /** Under a roof the thunder is this much quieter, and its highs this much duller, at the most. */
    indoors: { level: 0.45, highs: 0.15 },
} as const;

/**
 * A peal of thunder to sound: how far off the strike fell, from which side (-1 left to 1 right), how open to
 * the sky the player stands, and whether the storm lies below, in a sea of cloud under the player's feet.
 */
export type Peal = { meters: number; pan: number; open: number; below?: true };

/** How far under the ears, in radians, thunder from a storm below seems to come from. */
export const thunderBelow = -0.7;

/**
 * Thunder after lightning. It plays recordings once they have loaded, and until then, or if they cannot
 * load, a rumble of filtered noise. Near strikes crack and roll; far ones only rumble, low and dull.
 */
export class Thunder {
    private readonly recordings: Record<Distance, AudioBuffer[]> = { near: [], far: [] };

    constructor(
        private readonly context: AudioContext,
        private readonly output: Output,
        private readonly noise: NoiseBank,
    ) {
        for (const distance of ['near', 'far'] as const)
            for (const name of thunderRecordings[distance]) void this.load(distance, name);
    }

    /** Sounds the thunder of `peal` into `output`, as long after its flash as the sound takes to come. */
    peal({ meters, pan, open }: Peal, output: Output = this.output): void {
        const { context } = this;
        const start = context.currentTime + Math.min(meters / thunderConfig.speedOfSound, thunderConfig.longestDelay);
        const { loudest, brightest, dullest, indoors } = thunderConfig;
        const away = loudest.meters / Math.max(meters, loudest.meters);
        const level = loudest.level * away ** loudest.falloff * lerp(indoors.level, 1, open);
        const highs = (dullest + brightest * away ** 0.8) * lerp(indoors.highs, 1, open);
        const dull = context.createBiquadFilter();
        dull.type = 'lowpass';
        dull.frequency.value = clamp(highs, dullest, 20_000);
        const volume = context.createGain();
        volume.gain.value = level;
        dull.connect(volume);
        output(volume, lerp(0.9, 0.4, open), clamp(pan, -0.8, 0.8));
        const distance: Distance = meters < thunderConfig.nearMeters ? 'near' : 'far';
        const recordings = this.recordings[distance];
        if (recordings.length) {
            const source = context.createBufferSource();
            source.buffer = recordings[Math.floor(Math.random() * recordings.length)];
            source.playbackRate.value = lerp(0.85, 1.08, Math.random());
            source.connect(dull);
            source.start(start);
            return;
        }
        this.rumble(dull, start, distance === 'near');
    }

    /** A peal made of noise: a crack for a near strike, then a long roll swelling and dying a few times. */
    private rumble(into: AudioNode, start: number, near: boolean): void {
        const { context, noise } = this;
        const seconds = near ? lerp(4, 7, Math.random()) : lerp(5, 9, Math.random());
        const source = context.createBufferSource();
        source.buffer = noise.brown;
        source.loop = true;
        const low = context.createBiquadFilter();
        low.type = 'lowpass';
        low.frequency.value = near ? 420 : 160;
        const envelope = context.createGain();
        const curve = new Float32Array(64);
        const swells = 2 + Math.floor(Math.random() * 3);
        const peaks = Array.from({ length: swells }, () => Math.random() * 0.7);
        for (let i = 0; i < curve.length; i++) {
            const t = i / (curve.length - 1);
            const rolling = Math.max(...peaks.map((at) => Math.exp(-(((t - at) / 0.12) ** 2))));
            curve[i] = (near && t < 0.04 ? 1 : 0.35 + 0.65 * rolling) * (1 - t) ** 1.5 * Math.min(1, t * 40);
        }
        envelope.gain.setValueCurveAtTime(curve, start, seconds);
        source.connect(low).connect(envelope).connect(into);
        source.start(start, Math.random() * noise.brown.duration);
        source.stop(start + seconds + 0.1);
        if (!near) return;

        const crack = context.createBufferSource();
        crack.buffer = noise.white;
        const bright = context.createBiquadFilter();
        bright.type = 'bandpass';
        bright.frequency.value = 1800;
        bright.Q.value = 0.4;
        const snap = context.createGain();
        snap.gain.setValueAtTime(0.0001, start);
        snap.gain.exponentialRampToValueAtTime(0.8, start + 0.01);
        snap.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
        crack.connect(bright).connect(snap).connect(into);
        crack.start(start, Math.random() * (noise.white.duration - 1));
        crack.stop(start + 0.7);
    }

    private async load(distance: Distance, name: string): Promise<void> {
        try {
            const response = await fetch(`${import.meta.env.BASE_URL}sounds/thunder/${name}.m4a`);
            if (!response.ok) return;

            this.recordings[distance].push(await this.context.decodeAudioData(await response.arrayBuffer()));
        } catch {
            // The rumble of noise stands in.
        }
    }
}
