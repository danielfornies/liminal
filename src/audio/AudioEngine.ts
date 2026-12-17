import type { FootstepSurface, ZoneId } from '../types/world';

type Bed = { gain: GainNode };

/** How each footstep surface sounds: a filtered noise burst. */
const footstepVoices = {
    tile: { frequency: 2400, q: 1.4, seconds: 0.09, gain: 0.5 },
    carpet: { frequency: 420, q: 0.7, seconds: 0.11, gain: 0.35 },
    water: { frequency: 900, q: 0.5, seconds: 0.35, gain: 0.45 },
} as const satisfies Record<FootstepSurface, { frequency: number; q: number; seconds: number; gain: number }>;

/** How much reverb each zone has, from 0 (dry) to 1. */
const reverbIntensity: Record<ZoneId, number> = { spa: 0.75, service: 0.45, office: 0.15 };

const noiseBuffer = (context: AudioContext, seconds: number, color: 'white' | 'brown'): AudioBuffer => {
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
    const samples = buffer.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < samples.length; i++) {
        const white = Math.random() * 2 - 1;
        previous = color === 'brown' ? (previous + 0.02 * white) / 1.02 : white;
        samples[i] = color === 'brown' ? previous * 3.5 : white;
    }
    return buffer;
};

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
 * Procedural sound: a lapping-water bed for the spa, a mains hum for fluorescent zones, room tone,
 * footsteps and drips, all through one reverb whose wetness follows the zone.
 */
export class AudioEngine {
    private context?: AudioContext;
    private master?: GainNode;
    private reverbSend?: GainNode;
    private beds?: Record<ZoneId, Bed>;
    private whiteNoise?: AudioBuffer;
    private nextDripSeconds = 0;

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
        this.reverbSend.connect(reverb).connect(this.master);
        this.whiteNoise = noiseBuffer(context, 2, 'white');
        this.beds = {
            spa: this.waterBed(context),
            service: this.humBed(context, 100, 0.03),
            office: this.humBed(context, 120, 0.045),
        };
        this.roomTone(context);
    }

    /** Fades the zone beds and the reverb towards `zone`. */
    setZone(zone: ZoneId): void {
        if (!this.context || !this.beds || !this.reverbSend) return;

        const now = this.context.currentTime;
        for (const [id, bed] of Object.entries(this.beds)) bed.gain.gain.setTargetAtTime(id === zone ? 1 : 0, now, 1.2);
        this.reverbSend.gain.setTargetAtTime(reverbIntensity[zone], now, 1.2);
    }

    footstep(surface: FootstepSurface, intensity: number): void {
        const voice = footstepVoices[surface];
        this.noiseBurst(voice.frequency * (0.9 + Math.random() * 0.2), voice.q, voice.seconds, voice.gain * intensity);
    }

    /** Drips now and then while in the spa. */
    update(zone: ZoneId): void {
        if (!this.context || zone !== 'spa' || this.context.currentTime < this.nextDripSeconds) return;

        this.nextDripSeconds = this.context.currentTime + 1.5 + Math.random() * 5;
        this.drip();
    }

    private output(node: AudioNode, reverbFactor = 1): void {
        if (!this.master || !this.reverbSend || !this.context) return;

        node.connect(this.master);
        const send = this.context.createGain();
        send.gain.value = reverbFactor;
        node.connect(send).connect(this.reverbSend);
    }

    private waterBed(context: AudioContext): Bed {
        const source = context.createBufferSource();
        source.buffer = noiseBuffer(context, 6, 'brown');
        source.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        const swell = context.createGain();
        swell.gain.value = 0.12;
        const lfo = context.createOscillator();
        lfo.frequency.value = 0.13;
        const lfoDepth = context.createGain();
        lfoDepth.gain.value = 0.05;
        lfo.connect(lfoDepth).connect(swell.gain);
        const gain = context.createGain();
        gain.gain.value = 0;
        source.connect(filter).connect(swell).connect(gain);
        this.output(gain, 0.6);
        source.start();
        lfo.start();
        return { gain };
    }

    private humBed(context: AudioContext, fundamental: number, level: number): Bed {
        const gain = context.createGain();
        gain.gain.value = 0;
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = fundamental * 2;
        filter.Q.value = 0.8;
        for (const harmonic of [1, 2, 3, 5]) {
            const oscillator = context.createOscillator();
            oscillator.type = 'sawtooth';
            oscillator.frequency.value = fundamental * harmonic;
            const partial = context.createGain();
            partial.gain.value = level / harmonic;
            oscillator.connect(partial).connect(filter);
            oscillator.start();
        }
        filter.connect(gain);
        this.output(gain, 0.2);
        return { gain };
    }

    private roomTone(context: AudioContext): void {
        const source = context.createBufferSource();
        source.buffer = noiseBuffer(context, 5, 'brown');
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

    private noiseBurst(frequency: number, q: number, seconds: number, level: number): void {
        if (!this.context || !this.whiteNoise) return;

        const now = this.context.currentTime;
        const source = this.context.createBufferSource();
        source.buffer = this.whiteNoise;
        const filter = this.context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = frequency;
        filter.Q.value = q;
        const envelope = this.context.createGain();
        envelope.gain.setValueAtTime(0, now);
        envelope.gain.linearRampToValueAtTime(level, now + 0.008);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
        source.connect(filter).connect(envelope);
        this.output(envelope);
        source.start(now, Math.random() * 1.5, seconds + 0.05);
    }

    private drip(): void {
        if (!this.context) return;

        const now = this.context.currentTime;
        const oscillator = this.context.createOscillator();
        oscillator.frequency.setValueAtTime(1400 + Math.random() * 600, now);
        oscillator.frequency.exponentialRampToValueAtTime(500, now + 0.08);
        const envelope = this.context.createGain();
        envelope.gain.setValueAtTime(0.0001, now);
        envelope.gain.exponentialRampToValueAtTime(0.12, now + 0.005);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        oscillator.connect(envelope);
        this.output(envelope, 2.5);
        oscillator.start(now);
        oscillator.stop(now + 0.15);
    }
}
