import type { SampleId } from '../design/sampleLibrary';
import { clamp } from '../shared/math';
import { anyBetween } from '../shared/random';
import type { BasinFlow } from '../world/LockBasin';
import type { LockPhase } from '../world/SeaLock';
import { filter, gain, recordedLoop } from './soundBeds';
import type { Output } from './soundEvents';

/**
 * A lock at the bottom of the sea at work, heard from inside it: its bolts going home, its pump, the water going down the
 * drain or coming in by the pipes, and the last of it sucked through the grate. A lift of the metro has its bolts too, a motor
 * that runs while it goes, and a bell where it stops. All of it is recorded.
 */

/** What runs on for as long as a lock works. */
const running = {
    pump: 'pump-basement',
    draining: 'drain-bathtub',
    filling: 'fill-bathtub',
    motor: 'pump-basement',
} as const satisfies Record<string, SampleId>;
type Running = keyof typeof running;

const once = {
    bolts: 'bolt-strong-door',
    clang: 'clang-hatch',
    gurgle: 'gurgle-bath',
    buzzer: 'buzzer-factory',
    steam: 'steam-release',
    bell: 'lift-bell',
} as const satisfies Record<string, SampleId>;

const lockSounds = {
    levels: {
        pump: 0.5,
        draining: 0.6,
        filling: 0.45,
        bolts: 0.55,
        clang: 0.5,
        gurgle: 0.6,
        buzzer: 0.3,
        steam: 0.26,
        motor: 0.42,
        bell: 0.3,
    } satisfies Record<Running | keyof typeof once, number>,
    /** Recordings of small things are slowed until they are as big as these: a door's lock, a bath's tap and plughole. */
    rates: {
        pump: 0.9,
        draining: 0.8,
        filling: 0.72,
        bolts: 0.68,
        clang: 0.85,
        gurgle: 0.9,
        buzzer: 0.74,
        steam: 0.85,
        motor: 0.6,
        bell: 0.92,
    },
    /** The bolts are thrown this long after the door is home, and the last of them strikes this long after that. */
    boltsAfter: 0.2,
    strikesAfter: 1,
    /** The drain begins to draw air with this many metres left, and runs dry as the recording does. */
    gurglesUnder: 0.44,
    /** Seconds after the last of the work until what ran for it stops. */
    fades: 3,
} as const;

/** What a lock is about, as far as it can be heard. */
export type LockHeard = {
    flow: BasinFlow;
    /** How deep its water stands, in metres. */
    depth: number;
    phase: LockPhase;
    /** Whether it is a lift of the metro rather than a lock. */
    isLift?: boolean;
    /** How far off it is heard, from 0 beside it to 1 out of hearing. */
    far?: number;
    /** Set where nothing works at it: the sea running out of the rooms by a door (`design/draining.ts`). */
    isUnpumped?: true;
};

type Voice = { source: AudioBufferSourceNode; level: GainNode; dull: BiquadFilterNode };

export class LockSound {
    private readonly voices = new Map<Running, Voice>();
    private phase: LockPhase = 'open';
    private hasGurgled = false;
    private gurgle?: GainNode;

    constructor(
        private readonly context: AudioContext,
        private readonly output: Output,
        /** A recording, once it has loaded; asking for it is what loads it. */
        private readonly recording: (id: SampleId) => AudioBuffer | undefined,
    ) {}

    /** Follows the lock the player is in each frame, or none. */
    update(lock?: LockHeard): void {
        if (!lock) {
            this.fallSilent();
            return;
        }
        for (const id of Object.values(once)) this.recording(id);
        const { flow, depth, phase, isLift = false, isUnpumped, far = 0 } = lock;
        const near = 1 - far;
        if (phase !== this.phase) this.enter(phase, isLift);

        const { levels } = lockSounds;
        const runsOut = clamp(depth / 0.5, 0.12, 1);
        this.run('pump', flow === 'still' || isUnpumped ? 0 : levels.pump, 1400);
        this.run('draining', flow === 'draining' ? levels.draining * runsOut * near : 0, 900 + depth * 500);
        const isGoing = isLift && (phase === 'dimming' || phase === 'lighting' || phase === 'riding');
        this.run('motor', isGoing ? levels.motor : 0, 700);
        // A chamber sounds lower the more water it holds under what falls in.
        this.run('filling', flow === 'filling' ? levels.filling * near : 0, 5200 - depth * 1700);
        if (flow !== 'draining') this.hasGurgled = false;
        else if (!this.hasGurgled && depth < lockSounds.gurglesUnder) {
            this.hasGurgled = true;
            this.gurgle = this.play('gurgle', 0, anyBetween(-0.15, 0.15));
        }
    }

    /** Has one of the things that run on heard at `level`, dulled above `brightness` hertz, starting it once it has loaded. */
    private run(id: Running, level: number, brightness: number): void {
        const { context } = this;
        const now = context.currentTime;
        const buffer = this.recording(running[id]);
        const voice = this.voices.get(id) ?? (buffer && level > 0 ? this.start(id, buffer) : undefined);
        voice?.level.gain.setTargetAtTime(level, now, level > 0 ? 0.35 : 0.6);
        voice?.dull.frequency.setTargetAtTime(brightness, now, 0.3);
    }

    private start(id: Running, buffer: AudioBuffer): Voice {
        const { context } = this;
        const source = recordedLoop(context, buffer);
        source.playbackRate.value = lockSounds.rates[id];
        const dull = filter(context, 'lowpass', 1400, 0.5);
        const level = gain(context, 0);
        source.connect(dull).connect(level);
        this.output(level, 0.6);
        const voice = { source, level, dull };
        this.voices.set(id, voice);
        return voice;
    }

    /** What is heard once as it comes to a phase: a buzzer as it takes someone in, its bolts, and the pipes blown clear. */
    private enter(phase: LockPhase, isLift: boolean): void {
        if (this.phase === 'open' && !isLift) this.play('buzzer', 0, 0.1);
        if (phase === 'bolting') {
            if (isLift) this.play('clang', 0, 0);
            else this.throwBolts();
        }
        if (phase === 'releasing' && isLift) this.play('bell', 0, 0);
        if (phase === 'dripping') this.play('steam', 0, 0);
        this.phase = phase;
    }

    /** The bolts run home in the iron one after another, and the last of them rings through the whole drum. */
    private throwBolts(): void {
        const { boltsAfter, strikesAfter } = lockSounds;
        this.play('bolts', boltsAfter, 0.12);
        this.play('clang', boltsAfter + strikesAfter, -0.08);
    }

    private play(id: keyof typeof once, delay: number, pan: number): GainNode | undefined {
        const { context } = this;
        const buffer = this.recording(once[id]);
        if (!buffer) return undefined;

        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = lockSounds.rates[id] * anyBetween(0.97, 1.03);
        const level = gain(context, lockSounds.levels[id]);
        source.connect(level);
        this.output(level, 0.9, pan);
        source.start(context.currentTime + delay);
        return level;
    }

    /** Out of the lock, what ran in it dies away and is let go of. */
    private fallSilent(): void {
        this.phase = 'open';
        this.hasGurgled = false;
        const now = this.context.currentTime;
        this.gurgle?.gain.setTargetAtTime(0, now, 0.3);
        this.gurgle = undefined;
        for (const { source, level } of this.voices.values()) {
            level.gain.setTargetAtTime(0, now, 0.4);
            source.stop(now + lockSounds.fades);
        }
        this.voices.clear();
    }
}
