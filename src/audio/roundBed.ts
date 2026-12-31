import { WorkerPool } from '../shared/WorkerPool';
import { type Round, workOut } from './rounds';
import type { RoundRequest } from './roundWorker';

/** Seconds a round takes to fade in once it is worked out, since the place it belongs to is there already. */
const fadesIn = 1.5;

/** Has a worker of its own work a round out, which is gone once it has: a phone has no memory for one that waits. */
const workedOut = async (round: Round, sampleRate: number): Promise<Float32Array<ArrayBuffer>> => {
    const pool = new WorkerPool<RoundRequest, Float32Array<ArrayBuffer>>(
        () => new Worker(new URL('./roundWorker.ts', import.meta.url), { type: 'module' }),
        1,
    );
    try {
        return pool.size ? await pool.run({ round, sampleRate }) : workOut(round, sampleRate);
    } finally {
        pool.terminate();
    }
};

/** A bed that is silent, and costs nothing, until `begin`, which may be called again and again. */
export type LateBed = { node: AudioNode; begin: () => void };

/**
 * A bed that plays a round over and over at `level`. Half a minute of sound takes a phone seconds to work out, and megabytes
 * to keep, so neither is asked of it before the first place that sounds so.
 */
export const roundBed = (context: BaseAudioContext, round: Round, level: number): LateBed => {
    const node = context.createGain();
    node.gain.value = 0;
    const play = (samples: Float32Array<ArrayBuffer>) => {
        const buffer = context.createBuffer(1, samples.length, context.sampleRate);
        buffer.copyToChannel(samples, 0);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(node);
        // By the clock, so that two rounds made for the two ears keep together whenever each was done.
        source.start(0, context.currentTime % buffer.duration);
        node.gain.setTargetAtTime(level, context.currentTime, fadesIn / 3);
    };
    let hasBegun = false;
    const begin = () => {
        if (hasBegun) return;

        hasBegun = true;
        workedOut(round, context.sampleRate).then(play, (error: unknown) =>
            console.warn(`The sound of the ${round.kind} could not be made`, error),
        );
    };
    return { node, begin };
};
