import { zones } from '../design/zones';
import type { DoorMotion, DoorStyle } from '../types/doors';
import type { FootstepSurface, ZoneId } from '../types/world';
import { type SoundBed, soundBeds } from '../types/zones';
import { birdsong } from './birdsong';
import { gasping } from './breathless';
import { type DoorPlacement, doorSound } from './doorSounds';
import { breath, knockBeside, ringing, runner, slam, swell, whisper } from './dread';
import { MusicDirector } from './MusicDirector';
import { bedVoices, filter, gain, makeBed, type NoiseBank, noiseBuffer, stereoLoop } from './soundBeds';
import {
    crackle,
    distantEvents,
    noiseBurst,
    type Output,
    type Placement,
    rainTick,
    type SoundPlace,
    soundPlaces,
    thump,
    type Voice,
} from './soundEvents';
import { drip, lap, runoff, splash, WadingSound, type WadingState, wadeStep } from './water';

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
 * `reverb` is how much of the step reaches the hall: soft ground swallows it. Steps in water are the wading
 * voices' own.
 */
type StepVoice = {
    layers: StepLayer[];
    toe?: { delay: number; level: number };
    grains?: { count: number; spread: number; frequency: number; q: number; gain: number };
    reverb: number;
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
        reverb: 1.2,
    },
    concrete: {
        layers: [
            { frequency: 1900, q: 1.4, seconds: 0.03, gain: 0.25, attack: 0.001 },
            { frequency: 650, q: 2, seconds: 0.04, gain: 0.15, attack: 0.001 },
            { frequency: 95, q: 1, seconds: 0.06, gain: 0.05, thump: true },
        ],
        toe: { delay: 0.08, level: 0.5 },
        reverb: 1,
    },
    wood: {
        layers: [
            { frequency: 2400, q: 2, seconds: 0.015, gain: 0.15, attack: 0.001 },
            { frequency: 520, q: 5, seconds: 0.08, gain: 0.225, attack: 0.001 },
            { frequency: 190, q: 6, seconds: 0.14, gain: 0.15, attack: 0.002 },
            { frequency: 110, q: 1, seconds: 0.07, gain: 0.04, thump: true },
        ],
        toe: { delay: 0.07, level: 0.55 },
        reverb: 0.8,
    },
    carpet: {
        layers: [
            { frequency: 320, q: 0.7, seconds: 0.12, gain: 0.3 },
            { frequency: 1800, q: 0.5, seconds: 0.08, gain: 0.04, delay: 0.02 },
            { frequency: 80, q: 1, seconds: 0.07, gain: 0.03, thump: true },
        ],
        toe: { delay: 0.08, level: 0.25 },
        reverb: 0.25,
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
        reverb: 1.2,
    },
    sand: {
        layers: [{ frequency: 450, q: 0.5, seconds: 0.14, gain: 0.14 }],
        grains: { count: 9, spread: 0.13, frequency: 1700, q: 0.6, gain: 0.1 },
        reverb: 0.15,
    },
    gravel: {
        layers: [{ frequency: 220, q: 0.8, seconds: 0.08, gain: 0.2 }],
        grains: { count: 10, spread: 0.12, frequency: 2400, q: 1.3, gain: 0.2 },
        reverb: 0.4,
    },
    grass: {
        layers: [{ frequency: 650, q: 0.5, seconds: 0.1, gain: 0.1 }],
        grains: { count: 11, spread: 0.14, frequency: 3600, q: 0.6, gain: 0.07 },
        reverb: 0.15,
    },
} as const satisfies Record<Exclude<FootstepSurface, 'water'>, StepVoice>;

/** Accents that come with a bed, so many a second when the bed plays at full level. */
const bedAccents: readonly { bed: SoundBed; voice: Voice; perSecond: number }[] = [
    { bed: 'water', voice: drip, perSecond: 0.3 },
    { bed: 'water', voice: lap, perSecond: 0.45 },
    { bed: 'rain', voice: rainTick, perSecond: 5 },
    { bed: 'fire', voice: crackle, perSecond: 7 },
    {
        bed: 'birds',
        voice: (context, output, _noise, places) => birdsong(context, output, places.outdoors),
        perSecond: 0.3,
    },
];

/**
 * The weather as heard: `gust` how hard the wind gusts where the player is and `windHere` how much of it
 * reaches them (both 0 to 1), `shower` how hard it rains as a share of a downpour, and `leaves` how thick
 * leaves are in the air near them, which rustle as the wind gusts.
 */
export type HeardWeather = { gust: number; windHere: number; shower: number; leaves: number };

/** How the weather moves the sound. */
const weatherVoice = {
    /** The wind bed's level, scaled between a lull and the height of a gust. */
    windBed: [0.5, 1.5],
    /** The rain bed's level, scaled between the lightest drizzle and a downpour. */
    rainBed: [0.35, 1.1],
    /** A gust rushing past: its loudest, and the band of noise it rises through as it builds. */
    rush: { level: 0.09, hertz: [240, 820] },
    /** Leaves rustling as a gust shakes them, at their thickest. */
    rustle: { level: 0.03, fullLeaves: 0.06 },
    /** Seconds the sound takes to follow the weather. */
    follow: 0.35,
} as const;

/** The gusts rushing past, the band they rise through, and the leaves they shake. */
type GustVoice = { level: GainNode; band: BiquadFilterNode; rustle: GainNode };

/**
 * A sound of an uneasy moment (see `dread.ts`), placed by `pan`; `seconds` for those that last, `near` from
 * 0 to 1 for a slam.
 */
export type UneasySound =
    | { kind: 'breath' | 'whisper' | 'knock' | 'runner'; pan: number }
    | { kind: 'slam'; pan: number; near: number }
    | { kind: 'swell' | 'ringing'; seconds: number };

/** A step heard again a moment after the player's own, as if someone else's: when, from where, and how loud. */
export type StepEcho = { delay: number; pan: number; level: number };

/** A distant event, picked afresh each time. */
const anyDistantEvent: Voice = (context, output, noise, places) =>
    distantEvents[Math.floor(Math.random() * distantEvents.length)](context, output, noise, places);

/** Seconds until the next of a random stream of events happening `perSecond` times a second on average. */
const nextInterval = (perSecond: number): number => -Math.log(1 - Math.random()) / perSecond;

/**
 * A decaying noise tail, standing in for a large tiled hall's impulse response: different in each ear, and
 * swelling in over its first moments so the early reflections are heard before it.
 */
const impulseResponse = (context: AudioContext, seconds: number): AudioBuffer => {
    const buffer = context.createBuffer(2, Math.floor(context.sampleRate * seconds), context.sampleRate);
    const swell = context.sampleRate * 0.025;
    for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = 0; i < samples.length; i++) {
            samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3 * Math.min(1, i / swell);
        }
    }
    return buffer;
};

/**
 * The first echoes off the nearest walls and floor, arriving at each ear at different moments and a little
 * dulled: what makes a sound seem to stand in a room around the listener rather than inside the head.
 */
const earlyReflections = (context: AudioContext, input: AudioNode, output: AudioNode): void => {
    const dull = filter(context, 'lowpass', 5000);
    const merger = context.createChannelMerger(2);
    const taps = [
        { seconds: 0.011, level: 0.32, ear: 0 },
        { seconds: 0.017, level: 0.3, ear: 1 },
        { seconds: 0.023, level: 0.24, ear: 1 },
        { seconds: 0.029, level: 0.22, ear: 0 },
        { seconds: 0.041, level: 0.16, ear: 0 },
        { seconds: 0.053, level: 0.14, ear: 1 },
    ];
    for (const tap of taps) {
        const delay = context.createDelay(0.1);
        delay.delayTime.value = tap.seconds;
        input.connect(delay).connect(gain(context, tap.level)).connect(merger, 0, tap.ear);
    }
    merger.connect(dull).connect(output);
};

/**
 * Procedural sound. Each zone mixes its own soundscape from eleven looping beds (water, hum, buzz,
 * rain, wind, steam, drone, city, fire, birds, clock) with the accents that come with them (drips, rain ticks, crackles,
 * birdsong),
 * distant unexplained events, room tone and footsteps, all through one reverb whose wetness follows the zone.
 * Over it, now and then, a stretch of the recorded music suited to the place (`MusicDirector`).
 */
export class AudioEngine {
    private context?: AudioContext;
    private master?: GainNode;
    private wading?: WadingSound;
    private music?: MusicDirector;
    private musicOn = true;
    private reverbSend?: GainNode;
    private beds?: Map<SoundBed, GainNode>;
    /** What drains out when the place falls silent: every bed, the room tone and the music. */
    private readonly hushes: GainNode[] = [];
    /** Each bed's level as the weather moves it, after the zone's own level. */
    private readonly bedScales = new Map<SoundBed, GainNode>();
    /** The gusts rushing past, and the leaves they shake. */
    private gustVoice?: GustVoice;
    private shower = 1;
    private lastWeather = Number.NEGATIVE_INFINITY;
    private noise?: NoiseBank;
    private zone?: ZoneId;
    private mixedZone?: ZoneId;
    /** Which foot lands next, -1 the left and 1 the right. */
    private foot: -1 | 1 = 1;
    private readonly nextAccent = new Map<string, number>();
    private readonly places = Object.fromEntries(soundPlaces.map((place) => [place, { pan: 0, level: 1 }])) as Record<
        SoundPlace,
        Placement
    >;
    /** The pan and the fall-off with distance of the beds heard from each place. */
    private readonly placedBeds: { place: SoundPlace; panner: StereoPannerNode; near: GainNode }[] = [];

    /** Starts audio; browsers only allow it inside a user gesture. */
    start(): void {
        if (this.context) {
            void this.context.resume();
            return;
        }
        const context = new AudioContext();
        this.context = context;
        this.master = context.createGain();
        this.master.gain.value = 0.8;
        // Everything heard through the air passes this; it closes down to a murmur with the head under water.
        const muffle = context.createBiquadFilter();
        muffle.type = 'lowpass';
        muffle.frequency.value = 20000;
        this.master.connect(muffle).connect(context.destination);
        const reverb = context.createConvolver();
        reverb.buffer = impulseResponse(context, 3.5);
        this.reverbSend = context.createGain();
        this.reverbSend.gain.value = 0;
        this.reverbSend.connect(reverb).connect(this.master);
        earlyReflections(context, this.reverbSend, this.master);
        const noise = { white: noiseBuffer(context, 2, 'white'), brown: noiseBuffer(context, 6, 'brown') };
        this.noise = noise;
        this.beds = new Map(soundBeds.map((bed) => [bed, this.makeBed(context, noise, bed)]));
        this.roomTone(context, noise);
        this.gustVoice = this.makeGusts(context, noise);
        const throughWater: Output = (node, _reverb, pan) => {
            const panner = context.createStereoPanner();
            panner.pan.value = pan ?? 0;
            node.connect(panner).connect(context.destination);
        };
        this.wading = new WadingSound(context, noise, this.output, muffle, throughWater);
        const musicHush = gain(context, 1);
        musicHush.connect(this.master);
        this.hushes.push(musicHush);
        this.music = new MusicDirector(context, musicHush, this.musicOn);
        if (this.zone) this.mix(this.zone);
    }

    /** Whether pieces of the recorded music play now and then over the ambience. */
    get musicEnabled(): boolean {
        return this.musicOn;
    }

    set musicEnabled(on: boolean) {
        this.musicOn = on;
        if (this.music) this.music.enabled = on;
    }

    /**
     * Lets the wind rise and fall with the gusts the player sees in the trees, and the rain with the
     * showers. Called every frame; the sound follows a few times a second.
     */
    weather({ gust, windHere, shower, leaves }: HeardWeather): void {
        const { context, gustVoice } = this;
        this.shower = shower;
        if (!context || !gustVoice) return;
        const now = context.currentTime;
        if (now - this.lastWeather < 0.1) return;

        this.lastWeather = now;
        const { windBed, rainBed, rush, rustle, follow } = weatherVoice;
        const showerShare = (shower - 0.3) / 0.7;
        this.bedScales.get('wind')?.gain.setTargetAtTime(windBed[0] + (windBed[1] - windBed[0]) * gust, now, follow);
        this.bedScales
            .get('rain')
            ?.gain.setTargetAtTime(rainBed[0] + (rainBed[1] - rainBed[0]) * showerShare, now, follow * 3);
        gustVoice.level.gain.setTargetAtTime(rush.level * windHere * gust * gust, now, follow);
        gustVoice.band.frequency.setTargetAtTime(rush.hertz[0] + (rush.hertz[1] - rush.hertz[0]) * gust, now, follow);
        const leafy = Math.min(1, leaves / rustle.fullLeaves);
        gustVoice.rustle.gain.setTargetAtTime(rustle.level * leafy * windHere * gust * gust * gust, now, follow);
    }

    /** Fades the beds and the reverb towards `zone`'s soundscape. */
    setZone(zone: ZoneId): void {
        this.zone = zone;
        this.mix(zone);
    }

    /**
     * Where `place` is heard from, as the player stands and turns: the outdoors from a window, where the
     * birds sing, or the clock from its nightstand.
     */
    hearFrom(place: SoundPlace, at: Placement): void {
        this.places[place] = at;
        if (!this.context) return;
        const now = this.context.currentTime;
        for (const placed of this.placedBeds) {
            if (placed.place !== place) continue;
            placed.panner.pan.setTargetAtTime(at.pan, now, 0.05);
            placed.near.gain.setTargetAtTime(at.level, now, 0.05);
        }
    }

    /**
     * A step on `surface`; in water, `waterDepth` is how deep, 0 for a film of water over the floor. With
     * `echo`, it is someone else's step on the same floor, heard after the player's, further off.
     */
    footstep(surface: FootstepSurface, intensity: number, waterDepth = 0, echo?: StepEcho): void {
        const { context, noise } = this;
        if (!context || !noise) return;
        if (surface === 'water') {
            if (!echo) wadeStep(context, this.output, noise, { intensity, depth: waterDepth });
            return;
        }

        const voice: StepVoice = footstepVoices[surface];
        // Each foot lands a little to its own side.
        if (!echo) this.foot = this.foot === 1 ? -1 : 1;
        const pan = echo ? echo.pan : this.foot * (0.1 + Math.random() * 0.06);
        // Someone heavier, further off: a little lower, and more of them heard through the hall.
        const pitch = (0.9 + Math.random() * 0.2) * (echo ? 0.86 : 1);
        const weight = intensity * (0.85 + Math.random() * 0.3) * (echo?.level ?? 1);
        const reverb = voice.reverb * (echo ? 2.2 : 1);
        const start = echo?.delay ?? 0;
        const strikes = [{ delay: start, level: 1, pitch }];
        if (voice.toe)
            strikes.push({
                delay: start + voice.toe.delay * (0.85 + Math.random() * 0.3),
                level: voice.toe.level,
                pitch: pitch * 1.12,
            });
        for (const strike of strikes) {
            for (const layer of voice.layers) {
                const sound = {
                    frequency: layer.frequency * strike.pitch,
                    seconds: layer.seconds,
                    level: layer.gain * weight * strike.level,
                    reverb,
                    pan,
                    delay: strike.delay + (layer.delay ?? 0),
                };
                if (layer.thump) thump(context, this.output, sound);
                else noiseBurst(context, this.output, noise, { ...sound, q: layer.q, attack: layer.attack });
            }
        }
        const { grains } = voice;
        if (!grains) return;
        for (let i = 0; i < grains.count; i++) {
            noiseBurst(context, this.output, noise, {
                frequency: grains.frequency * (0.6 + Math.random() * 0.8),
                q: grains.q,
                seconds: 0.012 + Math.random() * 0.02,
                level: grains.gain * intensity * (echo?.level ?? 1) * (0.4 + Math.random() * 0.6),
                reverb,
                pan: pan + (Math.random() - 0.5) * 0.3,
                delay: start + Math.random() ** 1.5 * grains.spread,
            });
        }
    }

    /** The feet breaking the water's surface: a splash going in, water running off coming out. */
    waterCrossing(entering: boolean, strength: number, depth: number): void {
        const { context, noise } = this;
        if (!context || !noise) return;

        if (entering) splash(context, this.output, noise, strength);
        else runoff(context, this.output, noise, 0.3 + depth);
    }

    /** Follows the player through the water each frame: legs swishing, water stirring, the head going under. */
    wade(state: WadingState): void {
        this.wading?.update(state);
    }

    /** A door at `at` beginning to open or close, or coming to rest shut. */
    door(
        style: DoorStyle,
        motion: DoorMotion,
        kind: 'open' | 'close' | 'shut',
        at: DoorPlacement,
        seconds: number,
    ): void {
        const { context, noise } = this;
        if (!context || !noise) return;

        doorSound(context, this.output, noise, { style, motion }, kind, at, seconds);
    }

    /**
     * Drains the place's sound towards `level` (1 as it is, 0 silent) over about `seconds`: every bed, the
     * room's own tone and the music, leaving steps and whatever comes next alone in the quiet.
     */
    hush(level: number, seconds: number): void {
        const { context } = this;
        if (!context) return;
        for (const node of this.hushes) node.gain.setTargetAtTime(level, context.currentTime, seconds / 3);
    }

    /** The player gasping for breath after running too long, settling over about `seconds`. */
    gasp(seconds: number): void {
        const { context, noise } = this;
        if (!context || !noise) return;
        gasping(context, this.output, noise, seconds);
    }

    /** Plays a sound of an uneasy moment. */
    uneasy(sound: UneasySound): void {
        const { context, noise } = this;
        if (!context || !noise) return;

        const out = this.output;
        switch (sound.kind) {
            case 'breath':
                return breath(context, out, noise, sound.pan);
            case 'whisper':
                return whisper(context, out, noise, sound.pan);
            case 'knock':
                return knockBeside(context, out, noise, sound.pan);
            case 'runner':
                return runner(context, out, noise, sound.pan);
            case 'slam':
                return slam(context, out, noise, sound.pan, sound.near);
            case 'swell':
                return swell(context, out, sound.seconds);
            case 'ringing':
                return ringing(context, out, sound.seconds);
        }
    }

    /** A slow, open chord swelling and fading through the reverb: the way out. */
    exitReached(): void {
        const { context } = this;
        if (!context) return;

        this.music?.stop();
        const now = context.currentTime;
        [196, 293.66, 392, 587.33].forEach((frequency, index) => {
            const oscillator = context.createOscillator();
            oscillator.type = 'sine';
            oscillator.frequency.value = frequency;
            const gain = context.createGain();
            const start = now + index * 0.18;
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(0.07, start + 0.8);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 5);
            oscillator.connect(gain);
            this.output(gain, 1.4);
            oscillator.start(start);
            oscillator.stop(start + 5.2);
        });
    }

    /**
     * Plays the accents of the zone's beds and its distant events as their time comes, and lets the music
     * follow the place; `strangeness` (0 to 1) is how much the world frays here.
     */
    update(zone: ZoneId, strangeness = 0): void {
        const { context, noise } = this;
        if (!context || !noise) return;

        this.music?.update(zone, strangeness);
        if (zone !== this.mixedZone) this.setZone(zone);
        const { beds, eventsPerMinute } = zones[zone].soundscape;
        const streams = [
            { key: 'event', voice: anyDistantEvent, perSecond: eventsPerMinute / 60 },
            ...bedAccents.map(({ bed, voice, perSecond }) => ({
                key: bed,
                voice,
                perSecond: perSecond * (beds[bed] ?? 0) * (bed === 'rain' ? this.shower : 1),
            })),
        ];
        const now = context.currentTime;
        for (const { key, voice, perSecond } of streams) {
            const next = this.nextAccent.get(key);
            if (perSecond <= 0) {
                this.nextAccent.delete(key);
            } else if (next === undefined) {
                this.nextAccent.set(key, now + nextInterval(perSecond));
            } else if (now >= next) {
                voice(context, this.output, noise, this.places);
                this.nextAccent.set(key, now + nextInterval(perSecond));
            }
        }
    }

    private mix(zone: ZoneId): void {
        if (!this.context || !this.beds || !this.reverbSend) return;

        this.mixedZone = zone;
        const { beds, reverb } = zones[zone].soundscape;
        const now = this.context.currentTime;
        for (const [bed, level] of this.beds) level.gain.setTargetAtTime(beds[bed] ?? 0, now, 1.2);
        this.reverbSend.gain.setTargetAtTime(reverb, now, 1.2);
    }

    private makeBed(context: AudioContext, noise: NoiseBank, bed: SoundBed): GainNode {
        const voice: { reverb: number; from?: SoundPlace } = bedVoices[bed];
        const level = context.createGain();
        level.gain.value = 0;
        const scale = gain(context, 1);
        this.bedScales.set(bed, scale);
        const hush = gain(context, 1);
        this.hushes.push(hush);
        makeBed(context, noise, bed).connect(scale).connect(hush).connect(level);
        if (!voice.from) {
            this.output(level, voice.reverb);
            return level;
        }
        const at = this.places[voice.from];
        const near = gain(context, at.level);
        const panner = context.createStereoPanner();
        panner.pan.value = at.pan;
        level.connect(near).connect(panner);
        this.placedBeds.push({ place: voice.from, panner, near });
        this.output(panner, voice.reverb);
        return level;
    }

    /** Sends `node` dry to the master and `reverbFactor` times as loud into the reverb, panned by `pan`. */
    private readonly output: Output = (node, reverbFactor, pan) => {
        if (!this.master || !this.reverbSend || !this.context) return;

        let out = node;
        if (pan !== undefined) {
            const panner = this.context.createStereoPanner();
            panner.pan.value = pan;
            out = node.connect(panner);
        }
        out.connect(this.master);
        const send = this.context.createGain();
        send.gain.value = reverbFactor;
        out.connect(send).connect(this.reverbSend);
    };

    /**
     * The gusts as they rush past, a band of noise rising as each builds, and the leaves they shake: a
     * bright, papery hiss. Both silent until the weather says otherwise.
     */
    private makeGusts(context: AudioContext, noise: NoiseBank): GustVoice {
        const level = gain(context, 0);
        const band = filter(context, 'bandpass', weatherVoice.rush.hertz[0], 0.8);
        stereoLoop(context, noise.white).connect(band).connect(level);
        this.output(level, 0.35);
        const rustle = gain(context, 0);
        stereoLoop(context, noise.white)
            .connect(filter(context, 'highpass', 2600))
            .connect(filter(context, 'lowpass', 7800))
            .connect(rustle);
        this.output(rustle, 0.1);
        return { level, band, rustle };
    }

    /** The air of the place itself, different in each ear. */
    private roomTone(context: AudioContext, noise: NoiseBank): void {
        const level = gain(context, 0.05);
        const hush = gain(context, 1);
        this.hushes.push(hush);
        stereoLoop(context, noise.brown)
            .connect(filter(context, 'lowpass', 900))
            .connect(hush)
            .connect(level);
        this.output(level, 0.3);
    }
}
