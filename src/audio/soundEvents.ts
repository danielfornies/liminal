import { clamp, lerp } from '../shared/math';
import type { NoiseBank } from './soundBeds';

/** Where a one-shot sound goes: dry to the master, `reverb` times as loud into the hall, panned by `pan`. */
export type Output = (node: AudioNode, reverb: number, pan?: number) => void;

/** Where a sound comes from, heard by the player: `pan` from -1 (left) to 1 (right), `level` falling off with distance. */
export type Placement = { pan: number; level: number };

/** The same, with its `bearing` round the head too, as {@link aroundTheHead} has it, so that behind is not in front. */
export type Heard = Placement & { bearing: number };

/** Particular places in a room that sounds come from: the window onto the outdoors, the ticking clock. */
export const soundPlaces = ['outdoors', 'clock'] as const;
export type SoundPlace = (typeof soundPlaces)[number];

/** A one-shot sound; those coming from a particular place, like birds outside the window, sound from `places`. */
export type Voice = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    places: Readonly<Record<SoundPlace, Placement>>,
) => void;

const randomPan = () => Math.random() * 1.6 - 0.8;

/**
 * Places a sound around the head as the ears themselves hear it (HRTF), so on headphones it seems to come
 * from beside or behind rather than from between the ears. `bearing` is in radians from straight ahead,
 * positive to the right and π straight behind, and `elevation` in radians above the ears. Distance changes
 * nothing: a sound's own level says how near it is.
 */
export const aroundTheHead = (context: BaseAudioContext, bearing: number, elevation = 0): PannerNode =>
    new PannerNode(context, {
        panningModel: 'HRTF',
        rolloffFactor: 0,
        positionX: Math.sin(bearing) * Math.cos(elevation),
        positionY: Math.sin(elevation),
        positionZ: -Math.cos(bearing) * Math.cos(elevation),
    });

/** Radians a second a sound heard from somewhere wanders round the player, at its slowest and its fastest. */
const wander = [0.012, 0.04] as const;

/** Turns a sound placed by {@link aroundTheHead} to `bearing`, smoothly. */
export const turnAround = (panner: PannerNode, bearing: number, elevation = 0): void => {
    const now = panner.context.currentTime;
    panner.positionX.setTargetAtTime(Math.sin(bearing) * Math.cos(elevation), now, 0.03);
    panner.positionZ.setTargetAtTime(-Math.cos(bearing) * Math.cos(elevation), now, 0.03);
};

/**
 * A looping sound heard from somewhere in the world rather than inside the head: from a bearing that holds
 * still as the player turns, and wanders slowly round, so a hum or a far crowd is over there, never everywhere.
 */
export class Somewhere {
    readonly panner: PannerNode;
    /** Where it is heard from in the world, as a heading like the player's `yaw`. */
    private heading = Math.random() * 2 * Math.PI;
    private readonly drift = (Math.random() < 0.5 ? -1 : 1) * lerp(wander[0], wander[1], Math.random());

    constructor(context: BaseAudioContext) {
        this.panner = aroundTheHead(context, 0);
    }

    /** Turns it to where a player facing `yaw` hears it, `seconds` after the last turn. */
    turn(yaw: number, seconds: number): void {
        this.heading += this.drift * seconds;
        turnAround(this.panner, yaw - this.heading);
    }
}

/**
 * The sounds that come once from somewhere round the player: a telephone far off, a breath, a knock. Each keeps its
 * place in the world while it lasts, so turning the head towards it brings it in front.
 */
export class PassingSounds {
    private yaw = 0;
    private readonly placed = new Set<{ panner: PannerNode; heading: number; elevation: number; until: number }>();

    constructor(private readonly context: BaseAudioContext) {}

    /** Where to play a sound for up to `seconds`, heard at `bearing` as the player faces now, `elevation` above the ears. */
    place(bearing: number, elevation: number, seconds: number): PannerNode {
        const panner = aroundTheHead(this.context, bearing, elevation);
        this.placed.add({ panner, heading: this.yaw - bearing, elevation, until: this.context.currentTime + seconds });
        return panner;
    }

    /** Turns them all to where a player facing `yaw` hears them. */
    face(yaw: number): void {
        this.yaw = yaw;
        for (const sound of this.placed) {
            if (this.context.currentTime > sound.until) this.placed.delete(sound);
            else turnAround(sound.panner, yaw - sound.heading, sound.elevation);
        }
    }
}

/** The bearing of `pan`, from -1 (left) to 1 (right), turned through the front or, `behind`, through the back. */
export const bearingOf = (pan: number, behind: boolean): number => {
    const ahead = (clamp(pan, -1, 1) * Math.PI) / 2;
    return behind ? (pan < 0 ? -Math.PI : Math.PI) - ahead : ahead;
};

/** Seconds until the next of a random stream of events happening `perSecond` times a second on average. */
export const nextInterval = (perSecond: number): number => -Math.log(1 - Math.random()) / perSecond;

/** A filtered burst of noise with a sharp attack: footsteps, ticks and crackles. */
export const noiseBurst = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    sound: {
        frequency: number;
        q: number;
        seconds: number;
        level: number;
        reverb?: number;
        pan?: number;
        /** Seconds from now until it sounds. */
        delay?: number;
        /** Seconds to rise to full level: a hard knock is near instant. */
        attack?: number;
    },
): void => {
    const now = context.currentTime + (sound.delay ?? 0);
    const source = context.createBufferSource();
    source.buffer = noise.white;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = sound.frequency;
    band.Q.value = sound.q;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(sound.level, now + (sound.attack ?? 0.006));
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + sound.seconds);
    source.connect(band).connect(envelope);
    output(envelope, sound.reverb ?? 1, sound.pan);
    source.start(now, Math.random() * (noise.white.duration - sound.seconds - 0.1), sound.seconds + 0.05);
};

/** The dull body of an impact: a low tone dropping in pitch as it dies, felt more than heard. */
export const thump = (
    context: AudioContext,
    output: Output,
    sound: { frequency: number; seconds: number; level: number; reverb?: number; pan?: number; delay?: number },
): void => {
    const now = context.currentTime + (sound.delay ?? 0);
    const oscillator = context.createOscillator();
    oscillator.frequency.setValueAtTime(sound.frequency * 1.6, now);
    oscillator.frequency.exponentialRampToValueAtTime(sound.frequency, now + sound.seconds * 0.4);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(sound.level, now + 0.002);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + sound.seconds);
    oscillator.connect(envelope);
    output(envelope, sound.reverb ?? 1, sound.pan);
    oscillator.start(now);
    oscillator.stop(now + sound.seconds + 0.02);
};

/** A great bank of lamps switched on or off `delay` seconds ago up there: a dull blow, and the iron round it ringing on. */
export const lampsSwitched = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    sound: { delay: number; level: number; pan: number },
): void => {
    const { delay, level, pan } = sound;
    thump(context, output, { frequency: 41, seconds: 1.3, level: 0.5 * level, reverb: 2.6, pan, delay });
    noiseBurst(context, output, noise, {
        frequency: 240,
        q: 1.2,
        seconds: 0.35,
        level: 0.34 * level,
        reverb: 2.6,
        pan,
        delay,
    });
    noiseBurst(context, output, noise, {
        frequency: 620 + Math.random() * 180,
        q: 14,
        seconds: 1.9,
        level: 0.09 * level,
        reverb: 3,
        pan,
        delay: delay + 0.04,
        attack: 0.02,
    });
};

/** A single heavy drop on a sill or a car roof. */
export const rainTick: Voice = (context, output, noise) =>
    noiseBurst(context, output, noise, {
        frequency: 2500 + Math.random() * 3000,
        q: 2,
        seconds: 0.02,
        level: 0.03 + Math.random() * 0.03,
        reverb: 0.3,
        pan: randomPan(),
    });

/** A log or coal snapping in the stove. */
export const crackle: Voice = (context, output, noise) =>
    noiseBurst(context, output, noise, {
        frequency: 2000 + Math.random() * 4000,
        q: 0.9,
        seconds: 0.015 + Math.random() * 0.03,
        level: 0.06 + Math.random() * 0.12,
        reverb: 0.3,
        pan: Math.random() * 0.6 - 0.3,
    });

/** Something heavy falling shut far away: a low thump mostly heard through the hall. */
const distantThud: Voice = (context, output) => {
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    oscillator.frequency.setValueAtTime(70 + Math.random() * 30, now);
    oscillator.frequency.exponentialRampToValueAtTime(38, now + 0.4);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(0.09, now + 0.01);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    oscillator.connect(envelope);
    output(envelope, 3, randomPan());
    oscillator.start(now);
    oscillator.stop(now + 0.75);
};

/** A long metal groan, like a pipe or a beam settling. */
const creak: Voice = (context, output) => {
    const now = context.currentTime;
    const seconds = 0.8 + Math.random() * 1.2;
    const oscillator = context.createOscillator();
    oscillator.type = 'sawtooth';
    const pitch = 120 + Math.random() * 120;
    oscillator.frequency.setValueAtTime(pitch, now);
    oscillator.frequency.linearRampToValueAtTime(pitch * (0.7 + Math.random() * 0.2), now + seconds);
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 6;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(0.05, now + seconds * 0.3);
    envelope.gain.linearRampToValueAtTime(0, now + seconds);
    oscillator.connect(band).connect(envelope);
    output(envelope, 2.5, randomPan());
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.05);
};

/** Two or three knocks on a far door, then nothing. */
const knocks: Voice = (context, output, noise) => {
    const count = 2 + Math.floor(Math.random() * 2);
    const pan = randomPan();
    for (let knock = 0; knock < count; knock++) {
        setTimeout(
            () =>
                noiseBurst(context, output, noise, {
                    frequency: 320,
                    q: 3,
                    seconds: 0.09,
                    level: 0.12,
                    reverb: 3,
                    pan,
                }),
            knock * (300 + Math.random() * 120),
        );
    }
};

/** A metal clank, like a dropped tool or a grate. */
const clank: Voice = (context, output, noise) =>
    noiseBurst(context, output, noise, {
        frequency: 1800 + Math.random() * 1200,
        q: 9,
        seconds: 0.5,
        level: 0.08,
        reverb: 3,
        pan: randomPan(),
    });

/** The unexplained sounds a zone makes now and then. */
export const distantEvents: readonly Voice[] = [distantThud, creak, knocks, clank];
