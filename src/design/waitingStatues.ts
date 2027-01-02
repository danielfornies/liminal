import { lerp } from '../shared/math';
import type { ChunkInfo } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { Mood } from '../types/moods';

/**
 * Who is still waiting where people used to wait for something to leave: statues, in the seats and in the queue, with their cases beside
 * them. Only some moods have them, and the firmer the mood holds a room, the more there are.
 */
type Waiting = {
    /** The share of the seats that are taken, where the mood has hardly any hold and where it has all of it. */
    seated: Vec2;
    /** How many stand in line at a desk, likewise. */
    queue: Vec2;
    /** They have all turned round to face whoever comes in. */
    isTurned?: true;
};

const waitingConfig: Partial<Record<Mood, Waiting>> = {
    lonely: { seated: [0.02, 0.05], queue: [0, 1] },
    melancholy: { seated: [0.02, 0.07], queue: [0, 2] },
    dreamy: { seated: [0, 0.06], queue: [0, 3] },
    eerie: { seated: [0.05, 0.14], queue: [2, 5] },
    creepy: { seated: [0.08, 0.2], queue: [3, 6] },
    menacing: { seated: [0.03, 0.1], queue: [4, 7], isTurned: true },
};

/** Who waits in a room: what share of its seats they take, how many of them stand in line, and whether those have turned to face whoever comes in. */
export const waitingIn = ({
    record: { mood, hold = 0 },
}: Pick<ChunkInfo, 'record'>): { seated: number; queue: number; isTurned: boolean } => {
    const waiting = mood && waitingConfig[mood];
    return {
        seated: waiting ? lerp(...waiting.seated, hold) : 0,
        queue: waiting ? Math.round(lerp(...waiting.queue, hold)) : 0,
        isTurned: !!waiting?.isTurned,
    };
};
