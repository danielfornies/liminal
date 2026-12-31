import { servePool } from '../shared/WorkerPool';
import { type Round, workOut } from './rounds';

/** Which round a worker is to work out, and for how many samples a second. */
export type RoundRequest = { round: Round; sampleRate: number };

servePool(
    ({ round, sampleRate }: RoundRequest) => workOut(round, sampleRate),
    (samples) => [samples.buffer],
);
