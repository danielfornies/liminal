import { clamp, lerp } from '../shared/math';
import { servedUrl } from '../shared/served';
import type { NoiseBank } from './soundBeds';
import type { Output } from './soundEvents';
import { type ThunderDistance, thunderRecordings } from './thunderRecordings';
import { unpacked } from './unpacking';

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
    brightest: 16_000,
    dullest: 150,
    /** Under a near crack a far peal rolls on, this loud beside it and so many seconds later. */
    roll: { level: 0.5, after: 0.4 },
    /** How much of a peal the halls echo: all but none of a near crack in the open, which brings its own echoes. */
    echo: { near: 0.12, far: 0.4, indoors: 0.9 },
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
 * Thunder after lightning. Its recordings load at the first strike that wants them, mostly before the sound of it has
 * come. If they have not, or cannot, a rumble of filtered noise stands in. Near strikes crack and roll; far ones only
 * rumble, low and dull.
 */
export class Thunder {
    /** The recordings loaded, the one heard last at the end. */
    private readonly recordings: Record<ThunderDistance, AudioBuffer[]> = { near: [], far: [] };
    /** Settled once the first of the recordings asked for has loaded, or could not. */
    private readonly loading: Partial<Record<ThunderDistance, Promise<void>>> = {};

    constructor(
        private readonly context: AudioContext,
        private readonly output: Output,
        private readonly noise: NoiseBank,
    ) {}

    /** Has the recordings of thunder that far off loaded, and says when there is one to play. */
    ready(distance: ThunderDistance): Promise<void> {
        this.loading[distance] ??= Promise.race(thunderRecordings[distance].map((name) => this.load(distance, name)));
        return this.loading[distance];
    }

    /** Sounds the thunder of `peal` into `output`, as long after its flash as the sound takes to come. */
    peal(peal: Peal, output: Output = this.output): void {
        const seconds = Math.min(peal.meters / thunderConfig.speedOfSound, thunderConfig.longestDelay);
        const start = this.context.currentTime + seconds;
        const distance: ThunderDistance = peal.meters < thunderConfig.nearMeters ? 'near' : 'far';
        const loading = this.ready(distance);
        if (distance === 'near') void this.ready('far');
        if (this.recordings[distance].length) {
            this.sound(peal, distance, start, output);
            return;
        }
        const arrives = new Promise((resolve) => setTimeout(resolve, seconds * 1000));
        void Promise.race([loading, arrives]).then(() => this.sound(peal, distance, start, output));
    }

    private sound({ meters, pan, open }: Peal, distance: ThunderDistance, start: number, output: Output): void {
        const { context } = this;
        const { loudest, brightest, dullest, indoors, echo, roll } = thunderConfig;
        const away = loudest.meters / Math.max(meters, loudest.meters);
        const level = loudest.level * away ** loudest.falloff * lerp(indoors.level, 1, open);
        const highs = (dullest + brightest * away) * lerp(indoors.highs, 1, open);
        const dull = context.createBiquadFilter();
        dull.type = 'lowpass';
        dull.frequency.value = clamp(highs, dullest, 20_000);
        const volume = context.createGain();
        volume.gain.value = level;
        dull.connect(volume);
        output(volume, lerp(echo.indoors, echo[distance], open), clamp(pan, -0.8, 0.8));
        if (!this.recordings[distance].length) {
            this.rumble(dull, start, distance === 'near');
            return;
        }
        this.play(distance, dull, start);
        if (distance === 'far') return;

        const rolling = context.createGain();
        rolling.gain.value = roll.level;
        rolling.connect(dull);
        this.play('far', rolling, start + roll.after);
    }

    /** Any recording of thunder that far off, once one has loaded, for something else as loud. */
    any(distance: ThunderDistance): AudioBuffer | undefined {
        const recordings = this.recordings[distance];
        return recordings[Math.floor(Math.random() * recordings.length)];
    }

    /** Plays a recording of thunder that far off, none of the half of them heard most lately, if any has loaded. */
    private play(distance: ThunderDistance, into: AudioNode, start: number): void {
        const recordings = this.recordings[distance];
        const [recording] = recordings.splice(Math.floor(Math.random() * Math.ceil(recordings.length / 2)), 1);
        if (!recording) return;

        recordings.push(recording);
        const source = this.context.createBufferSource();
        source.buffer = recording;
        source.playbackRate.value = lerp(0.85, 1.08, Math.random());
        source.connect(into);
        source.start(start);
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

    private async load(distance: ThunderDistance, name: string): Promise<void> {
        try {
            const response = await fetch(servedUrl(`sounds/thunder/${name}.m4a`));
            if (!response.ok) return;

            this.recordings[distance].push(await unpacked(this.context, await response.arrayBuffer()));
        } catch {
            // The rumble of noise stands in.
        }
    }
}
