import type { DreamerPose } from '../construction/props/dreamer/poses';
import type { Vec3 } from './geometry';
import type { Seat } from './world';

export const statueAnswers = ['fled', 'approached', 'rested', 'stared', 'passed'] as const;
/**
 * What the dreamer did on finding the statue: ran from it, walked up to it, sat down near it, held it in view,
 * or saw it and walked on.
 */
export type StatueAnswer = (typeof statueAnswers)[number];

/**
 * What the statue remembers of the dreamer, kept in the save: how many times it was seen behind them and ahead
 * of them, how near it has come, from 0 to 3, how they answered it last, and how it stood then.
 */
export type StatueMemory = {
    behind: number;
    ahead: number;
    nearness: number;
    last?: StatueAnswer;
    pose?: DreamerPose;
    /** How many times the dreamer answered it each way: none of the answers given before they were counted. */
    answers?: Partial<Record<StatueAnswer, number>>;
};

/** Where the statue stands in the world, its feet at `feet`, turned `turn` radians from +z; `seat` is what it sits on. */
export type Standing = { feet: Vec3; turn: number; seat?: Seat };
