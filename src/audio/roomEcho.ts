import { clamp, lerp } from '../shared/math';
import type { RoomAcoustics } from './roomAcoustics';
import { filter, gain } from './soundBeds';

export const echoConfig = {
    /** How long each of the echoes kept lasts, in seconds. A room is heard through the two its own lies between. */
    tails: [0.35, 0.9, 2, 4, 7],
    /** The share of its life a tail is made for. What is left after it is some 45 dB down, and the longer a tail the longer it takes to make. */
    made: 0.75,
    /** Seconds the echo takes to become that of another room. */
    follow: 0.5,
    /** How dull the echo of a room that keeps the high notes is, and how clear that of one that gives back all, in hertz. */
    clear: [1800, 9000],
    /** How dull a late echo is, in hertz, and how much of it is heard again as late once more. */
    late: { hertz: 900, again: 0.34, longest: 2.5 },
    /** The high notes left at the end of an echo's life, as the cutoff of what is heard of it then, in hertz. */
    lastHertz: 1200,
    /** The metres from one surface to the next that `firstEchoes` is told for. */
    reach: 6,
} as const;

/** The first echoes off the nearest walls and floor, each in one `ear`, in a room of `echoConfig.reach`. */
const firstEchoes = [
    { seconds: 0.011, level: 0.32, ear: 0 },
    { seconds: 0.017, level: 0.3, ear: 1 },
    { seconds: 0.023, level: 0.24, ear: 1 },
    { seconds: 0.029, level: 0.22, ear: 0 },
    { seconds: 0.041, level: 0.16, ear: 0 },
    { seconds: 0.053, level: 0.14, ear: 1 },
] as const;

/**
 * A tail of noise that dies away to a thousandth over `seconds`, standing in for a room's impulse response: different in
 * each ear, duller as it goes, and swelling in over its first moments so that the first echoes are heard before it.
 */
export const echoTail = (context: BaseAudioContext, seconds: number): AudioBuffer => {
    const { sampleRate } = context;
    const length = Math.floor(sampleRate * seconds * echoConfig.made);
    const buffer = context.createBuffer(2, length, sampleRate);
    const swell = sampleRate * Math.min(0.025, seconds / 20);
    const fade = 10 ** (-3 / (sampleRate * seconds));
    const last = 1 - Math.exp((-2 * Math.PI * echoConfig.lastHertz) / sampleRate);
    for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);
        let [level, heard] = [1, 0];
        for (let i = 0; i < length; i++) {
            heard += (Math.random() * 2 - 1 - heard) * lerp(1, last, Math.sqrt(i / length));
            samples[i] = heard * level * Math.min(1, i / swell);
            level *= fade;
        }
    }
    return buffer;
};

/** How much of each tail is heard in a room whose own echo lasts `seconds`, as shares of its loudness that add up to one. */
export const tailShares = (seconds: number): number[] => {
    const { tails } = echoConfig;
    const longer = tails.findIndex((tail) => tail >= seconds);
    if (longer === 0) return tails.map((_, index) => Number(index === 0));
    if (longer < 0) return tails.map((_, index) => Number(index === tails.length - 1));

    const [from, to] = [tails[longer - 1], tails[longer]];
    const share = Math.log(seconds / from) / Math.log(to / from);
    return tails.map((_, index) => (index === longer ? share : index === longer - 1 ? 1 - share : 0));
};

/**
 * The echo of the room the player stands in. What is sent to its `input` comes back off the nearest walls and then from all
 * round, for as long and as dull as the room has it (`RoomAcoustics`).
 */
export class RoomEcho {
    readonly input: GainNode;
    private readonly dull: BiquadFilterNode;
    private readonly late: { delay: DelayNode; level: GainNode };
    private readonly first: { delay: DelayNode; seconds: number }[];
    /** How much of each tail is heard, once any room has needed it: each takes memory, and a moment to make. */
    private readonly shares: (GainNode | undefined)[] = echoConfig.tails.map(() => undefined);

    constructor(
        private readonly context: BaseAudioContext,
        output: AudioNode,
    ) {
        this.input = gain(context, 0);
        this.dull = filter(context, 'lowpass', echoConfig.clear[1]);
        this.dull.connect(output);
        const ears = context.createChannelMerger(2);
        ears.connect(this.dull);
        this.late = this.makeLate();
        this.first = firstEchoes.map(({ seconds, level, ear }) => {
            const delay = context.createDelay(0.25);
            delay.delayTime.value = seconds;
            this.input.connect(delay).connect(gain(context, level)).connect(ears, 0, ear);
            return { delay, seconds };
        });
    }

    /** Becomes the echo of a room, over `echoConfig.follow` seconds, or at once as the first. */
    answerAs({ seconds, brightness, reach, late }: RoomAcoustics): void {
        const { clear, follow } = echoConfig;
        const now = this.context.currentTime;
        this.dull.frequency.setTargetAtTime(clear[0] * (clear[1] / clear[0]) ** brightness, now, follow);
        this.late.level.gain.setTargetAtTime(late?.level ?? 0, now, follow);
        // Set between sounds rather than slid to, or what is on its way would rise or sink in pitch.
        if (late) this.late.delay.delayTime.setValueAtTime(late.seconds, now);
        const wider = clamp(reach / echoConfig.reach, 0.25, 4);
        for (const { delay, seconds: usual } of this.first) delay.delayTime.setTargetAtTime(usual * wider, now, follow);
        for (const [index, share] of tailShares(seconds).entries()) {
            if (share > 0) this.shares[index] ??= this.makeTail(echoConfig.tails[index]);
            // Two tails are unlike each other, so their loudness adds up as the squares of their levels do.
            this.shares[index]?.gain.setTargetAtTime(Math.sqrt(share), now, follow);
        }
    }

    /** What comes back off the far side of a drop: late, dull, and then fainter still. */
    private makeLate(): { delay: DelayNode; level: GainNode } {
        const { context } = this;
        const { hertz, again, longest } = echoConfig.late;
        const delay = context.createDelay(longest);
        const level = gain(context, 0);
        const dull = filter(context, 'lowpass', hertz);
        this.input.connect(delay).connect(dull).connect(level).connect(this.dull);
        dull.connect(gain(context, again)).connect(delay);
        return { delay, level };
    }

    private makeTail(seconds: number): GainNode {
        const share = gain(this.context, 0);
        const tail = this.context.createConvolver();
        tail.buffer = echoTail(this.context, seconds);
        this.input.connect(share).connect(tail).connect(this.dull);
        return share;
    }
}
