import { lerp, smoothstep } from '../shared/math';
import type { Vec3 } from '../types/geometry';

/**
 * How the ground goes under someone the great wave is coming down on (`waveFall.ts`): a tremble that never lets up, long
 * heaves under it, and blows that come at no beat anybody could learn, each throwing the head aside. Distances in metres,
 * angles in radians, at its hardest.
 */
const quakeConfig = {
    trembles: 0.011,
    heaves: 0.045,
    throws: { moves: 0.09, nods: 0.045, rolls: 0.075 },
    /** The share of someone's pace a blow takes from them. */
    staggers: 0.75,
} as const;

/** How far the ground has moved the eye, how far it has thrown the head forward and over, and what it leaves of their pace. */
export type Quake = { moves: Vec3; nods: number; rolls: number; pace: number };

export const stillGround: Quake = { moves: [0, 0, 0], nods: 0, rolls: 0, pace: 1 };

/** How hard a blow lands at this moment, from 0 to 1. */
const blowAt = (seconds: number): number =>
    smoothstep(
        0.42,
        1,
        (Math.sin(seconds * 2.13) + Math.sin(seconds * 3.71 + 1.3) + Math.sin(seconds * 5.9 + 4)) / 2.4,
    );

/** The ground, `seconds` into the dream, shaking as hard as `force`, from 0 to 1. */
export const quakeAt = (seconds: number, force: number): Quake => {
    if (force < 1e-3) return stillGround;

    const { trembles, heaves, throws, staggers } = quakeConfig;
    const wave = (hertz: number, phase: number) => Math.sin(seconds * hertz * Math.PI * 2 + phase);
    const blow = blowAt(seconds);
    const fine = trembles * force * (1 + blow);
    const slow = heaves * force ** 1.5;
    const thrown = blow * force;
    return {
        moves: [
            wave(11.3, 0) * fine + wave(1.7, 1) * slow + wave(6.1, 2) * thrown * throws.moves,
            wave(14.9, 1) * fine + wave(2.3, 3) * slow * 0.7 - Math.abs(wave(7.3, 0)) * thrown * throws.moves,
            wave(12.7, 2) * fine + wave(1.3, 5) * slow + wave(5.3, 4) * thrown * throws.moves,
        ],
        nods: (wave(8.7, 0) * 0.12 + wave(1.9, 2) * 0.35 + wave(5.1, 1) * blow) * force * throws.nods,
        rolls: (wave(9.7, 3) * 0.1 + wave(1.1, 0) * 0.4 + wave(4.3, 2) * blow) * force * throws.rolls,
        pace: lerp(1, 1 - staggers, thrown),
    };
};
