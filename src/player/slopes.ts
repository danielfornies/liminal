import { clamp } from '../shared/math';
import type { Gait } from '../types/gait';
import type { Vec2 } from '../types/geometry';
import { curveThrough } from './motion';

/**
 * What a slope does to the body, by how steep it is the way the body goes: metres up for each metre along, below 0 going
 * down. The streets of home climb by up to about 0.15, and stairs by 0.5 and more.
 */
export const slopeConfig = {
    /** Metres of way over which the legs feel the ground turn steeper, so that a flight of stairs is one slope to them. */
    feltOver: 1.6,
    /** Steeper than this, up or down, is no harder. */
    steepest: 0.6,
    /** The share of the pace on level ground. An easy way down carries the body along, and a steep one makes it careful. */
    pace: {
        walking: [
            [-0.6, 0.82],
            [-0.25, 0.95],
            [-0.1, 1.06],
            [0, 1],
            [0.15, 0.87],
            [0.3, 0.77],
            [0.6, 0.72],
        ],
        running: [
            [-0.6, 0.7],
            [-0.25, 0.92],
            [-0.1, 1.08],
            [0, 1],
            [0.15, 0.78],
            [0.3, 0.66],
            [0.6, 0.6],
        ],
    },
    /** How many times as fast a run spends the strength. */
    spending: [
        [-0.6, 1],
        [-0.25, 0.6],
        [-0.1, 0.35],
        [0, 1],
        [0.15, 2.2],
        [0.3, 3.2],
        [0.6, 4],
    ],
    /** How steep a way up gives a walking body nothing back. It never tires one. */
    noRestFrom: 0.12,
} as const satisfies {
    pace: Record<'walking' | 'running', readonly Vec2[]>;
    spending: readonly Vec2[];
} & Record<'feltOver' | 'steepest' | 'noRestFrom', number>;

/** How steep the ground feels after `along` more metres of it, `up` metres higher, where it felt as steep as `before`. */
export const slopeFelt = (before: number, along: number, up: number): number => {
    const { feltOver, steepest } = slopeConfig;
    return clamp(before * Math.exp(-along / feltOver) + up / feltOver, -steepest, steepest);
};

/** The share of its pace on level ground a body keeps on a `slope`. */
export const paceOn = (slope: number, gait: Gait): number =>
    curveThrough(slopeConfig.pace[gait === 'walking' ? 'walking' : 'running'], slope);

/** How many times as fast a run on a `slope` spends the strength. */
export const spendingOn = (slope: number): number => curveThrough(slopeConfig.spending, slope);

/** The share of its strength that walking on a `slope` gives back. */
export const restOn = (slope: number): number => clamp(1 - slope / slopeConfig.noRestFrom, 0, 1);
