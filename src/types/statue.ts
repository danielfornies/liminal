import type { DreamerPose } from '../construction/props/dreamer/poses';
import type { Door } from './doors';
import type { Motif } from './dreamer';
import type { Vec2, Vec3 } from './geometry';
import type { Seat } from './world';

export const statueAnswers = [
    'fled',
    'approached',
    'heeded',
    'joined',
    'held',
    'rescued',
    'rested',
    'gathered',
    'left',
    'stared',
    'passed',
] as const;
/**
 * What the dreamer did on finding the statue: ran from it, walked up to it, stopped before its raised palm, took the
 * empty place beside it until the room warmed, took the hand it held out, sat down near it, stayed by a piece it had
 * lost (`world/LostPiece.ts`), held it in view, or saw it and walked on. Of one the dark took, they walked into the dark
 * and `rescued` it, or stood by and `left` it there.
 */
export type StatueAnswer = (typeof statueAnswers)[number];

/**
 * What the statue remembers of the dreamer, kept in the save: how many times it was seen behind them and ahead
 * of them, how near it has come, from 0 to 3, how they answered it last, and how it stood then. `warned` is whether
 * it was seen holding up its palm while the dark came on, and `unburdened` whether it was found without its coat, the
 * last time it is met. `taken` is whether they saw the dark take it (`design/takenByDark.ts`). `retraced`, `wentFirst` and `offered` are whether it was found where they had stood, at a door
 * they left knocking, and holding out its hand. `mirrored` is whether it was found in a looking-glass and nowhere else. `looked` is what they stared at, the latest last, and whether it has been found looking at
 * another such thing (see `design/lookedAt.ts`).
 */
export type StatueMemory = {
    behind: number;
    ahead: number;
    nearness: number;
    last?: StatueAnswer;
    pose?: DreamerPose;
    /** How many times the dreamer answered it each way: none of the answers given before they were counted. */
    answers?: Partial<Record<StatueAnswer, number>>;
    warned?: true;
    taken?: true;
    unburdened?: true;
    mirrored?: true;
    retraced?: true;
    wentFirst?: true;
    offered?: true;
    looked?: { at: Motif[]; found?: true };
};

/** What the statue sits on: every seat it `takes` from the dreamer, and the `free` part it leaves beside it, if any. */
export type StatueSeat = { takes: readonly Seat[]; free?: Seat };

/**
 * A looking-glass on a wall, `middle` its middle, facing the way of `facing` over the floor, `halfWidth` metres to
 * either side, and where in the room someone may stand who is in the glass alone (`world/InTheGlass.ts`).
 */
export type GlassPlace = { middle: Vec3; facing: Vec2; halfWidth: number; stands: Standing };

/**
 * Where the statue stands in the world, its feet at `feet`, turned `turn` radians from +z; `seat` is what it sits on,
 * and `door` the door it has its hand on.
 */
export type Standing = { feet: Vec3; turn: number; seat?: StatueSeat; door?: Door };

/**
 * Somewhere the dreamer lingered: where their feet were, which way they looked longest, and, where they sat, the
 * place on the floor their hips were over.
 */
export type StoodPlace = { feet: Vec3; yaw: number; hips?: Vec2 };
