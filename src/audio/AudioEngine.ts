import { zones } from '../design/zones';
import type { FootstepSurface, ZoneId } from '../types/world';
import { type SoundBed, soundBeds } from '../types/zones';
import { bedVoices, type NoiseBank, noiseBuffer } from './soundBeds';
import { crackle, distantEvents, drip, noiseBurst, type Output, rainTick, type Voice } from './soundEvents';

/** How each footstep surface sounds: a filtered noise burst. */
const footstepVoices = {
    tile: { frequency: 2400, q: 1.4, seconds: 0.09, gain: 0.5 },
    carpet: { frequency: 420, q: 0.7, seconds: 0.11, gain: 0.35 },
    water: { frequency: 900, q: 0.5, seconds: 0.35, gain: 0.45 },
    wood: { frequency: 700, q: 1.2, seconds: 0.1, gain: 0.45 },
    concrete: { frequency: 1600, q: 1, seconds: 0.08, gain: 0.5 },
    metal: { frequency: 3200, q: 4, seconds: 0.14, gain: 0.35 },
    sand: { frequency: 1200, q: 0.4, seconds: 0.16, gain: 0.3 },
    grass: { frequency: 2600, q: 0.5, seconds: 0.14, gain: 0.22 },
} as const satisfies Record<FootstepSurface, { frequency: number; q: number; seconds: number; gain: number }>;

/** Accents that come with a bed, so many a second when the bed plays at full level. */
const bedAccents: readonly { bed: SoundBed; voice: Voice; perSecond: number }[] = [
    { bed: 'water', voice: drip, perSecond: 0.3 },
    { bed: 'rain', voice: rainTick, perSecond: 5 },
    { bed: 'fire', voice: crackle, perSecond: 7 },
];

/** A distant event, picked afresh each time. */
const anyDistantEvent: Voice = (context, output, noise) =>
    distantEvents[Math.floor(Math.random() * distantEvents.length)](context, output, noise);

/** Seconds until the next of a random stream of events happening `perSecond` times a second on average. */
const nextInterval = (perSecond: number): number => -Math.log(1 - Math.random()) / perSecond;

/** A decaying noise tail, standing in for a large tiled hall's impulse response. */
const impulseResponse = (context: AudioContext, seconds: number): AudioBuffer => {
    const buffer = context.createBuffer(2, Math.floor(context.sampleRate * seconds), context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
    }
    return buffer;
};

/**
 * Procedural sound. Each zone mixes its own soundscape from nine looping beds (water, hum, buzz, rain,
 * wind, steam, drone, city, fire) with the accents that come with them (drips, rain ticks, crackles),
 * distant unexplained events, room tone and footsteps, all through one reverb whose wetness follows the zone.
 */
export class AudioEngine {
    private context?: AudioContext;
    private master?: GainNode;
    private reverbSend?: GainNode;
    private beds?: Map<SoundBed, GainNode>;
    private noise?: NoiseBank;
    private zone?: ZoneId;
    private mixedZone?: ZoneId;
    private readonly nextAccent = new Map<string, number>();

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
        this.master.connect(context.destination);
        const reverb = context.createConvolver();
        reverb.buffer = impulseResponse(context, 3.5);
        this.reverbSend = context.createGain();
        this.reverbSend.gain.value = 0;
        this.reverbSend.connect(reverb).connect(this.master);
        const noise = { white: noiseBuffer(context, 2, 'white'), brown: noiseBuffer(context, 6, 'brown') };
        this.noise = noise;
        this.beds = new Map(soundBeds.map((bed) => [bed, this.makeBed(context, noise, bed)]));
        this.roomTone(context, noise);
        if (this.zone) this.mix(this.zone);
    }

    /** Fades the beds and the reverb towards `zone`'s soundscape. */
    setZone(zone: ZoneId): void {
        this.zone = zone;
        this.mix(zone);
    }

    footstep(surface: FootstepSurface, intensity: number): void {
        const { context, noise } = this;
        if (!context || !noise) return;

        const voice = footstepVoices[surface];
        noiseBurst(context, this.output, noise, {
            frequency: voice.frequency * (0.9 + Math.random() * 0.2),
            q: voice.q,
            seconds: voice.seconds,
            level: voice.gain * intensity,
        });
    }

    /** A slow, open chord swelling and fading through the reverb: the way out. */
    exitReached(): void {
        const { context } = this;
        if (!context) return;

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

    /** Plays the accents of the zone's beds and its distant events as their time comes. */
    update(zone: ZoneId): void {
        const { context, noise } = this;
        if (!context || !noise) return;

        if (zone !== this.mixedZone) this.setZone(zone);
        const { beds, eventsPerMinute } = zones[zone].soundscape;
        const streams = [
            { key: 'event', voice: anyDistantEvent, perSecond: eventsPerMinute / 60 },
            ...bedAccents.map(({ bed, voice, perSecond }) => ({
                key: bed,
                voice,
                perSecond: perSecond * (beds[bed] ?? 0),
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
                voice(context, this.output, noise);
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
        const level = context.createGain();
        level.gain.value = 0;
        bedVoices[bed].make(context, noise).connect(level);
        this.output(level, bedVoices[bed].reverb);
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

    private roomTone(context: AudioContext, noise: NoiseBank): void {
        const source = context.createBufferSource();
        source.buffer = noise.brown;
        source.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        const gain = context.createGain();
        gain.gain.value = 0.05;
        source.connect(filter).connect(gain);
        this.output(gain, 0.3);
        source.start();
    }
}
