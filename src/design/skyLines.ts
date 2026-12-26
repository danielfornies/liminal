import { smoothstep } from '../shared/math';
import { hashUnit } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { type ChunkRecord, type Side, sides, type ZoneId } from '../types/world';
import { worldConfig } from './worldConfig';
import { zones } from './zones';

/**
 * How the ways over the clouds run from room to room. Each room opens on the neighbour that leads furthest
 * on, and on the one that leads furthest back. Neighbours choose alike, so the ways run side by side in long
 * lines, join only where one runs out, and none of them comes to a dead end.
 */
export const skyLineConfig = {
    /** Odds of a bridge between two lines side by side, on one level. */
    bridgeOdds: 0.05,
    /** The least a neighbour must lie on or back along the way to be chosen, from 0 (beside it) to 1 (straight on). */
    leastOnward: 0.12,
    /** What a neighbour's worth falls by for each metre it lies above or below: a level way goes first. */
    climbCost: 0.02,
    /** How much higher the ways hang than their own level would have them, over the land and the clouds. */
    altitude: 36,
    /**
     * How high the ways set off over the land they are climbed to from, at the least and the most, and how much
     * lower or higher they may lie for each room further in.
     */
    lift: { least: 36, most: 45, lower: 9, higher: 13.5 },
    /** The most the room at the foot of the sky climbs, from the land up to the ways. */
    ascent: 58.5,
    /** The most it climbs in the worlds whose lanes keep one level the whole way, over land that falls away under them. */
    ascentToSwells: 76.5,
    /** How far under the ground the floor of the crater lies where the ways come down to a deep place (`deepPlaces`): deeper than hell is high, so the land lies over it. */
    crater: 13.5,
    /** How broad the bank down from the ground to that floor is. */
    bank: 3.2,
    /** The way the lines run where a world has no journey, such as a preview of one zone. */
    aimless: [1, 0] as Vec2,
} as const;

/** Whether a zone is one of the ways over the clouds, fair or fallen into hell on earth. */
export const isSkyway = (zone: ZoneId): boolean => zones[zone].aloft !== undefined;

/** The room at the foot of the sky in each zone over the clouds, where the ways are climbed to from the land. */
export const skyFeet = { skyway: 'skyFoot', fallenSky: 'fallenFoot' } as const;

/** The room outside the door of a home that hangs among the clouds, where the ways are climbed to from its own floor. */
export const skyThresholds = { skyway: 'cloudTower', fallenSky: 'stormTower' } as const;

/** Whether a room stands on the land: any but one over the clouds, and of those the ones at the foot of the sky. */
export const standsOnLand = ({ zone, archetype }: Pick<ChunkRecord, 'zone' | 'archetype'>): boolean =>
    !isSkyway(zone) || Object.values<string>(skyFeet).includes(archetype);

/** How far a point of a chunk lies from the nearest of some of its sides, at most the breadth of the chunk. */
const nearestOf = ([x, z]: Vec2, beside: readonly Side[]): number => {
    const size = worldConfig.chunkSize;
    const toSide = { n: z, s: size - z, w: x, e: size - x } as const;
    return Math.min(size, ...beside.map((side) => toSide[side]));
};

/** How far the land has fallen at a point of a chunk in the air, `depth` in all, away from the sides where land stands. */
export const landFall = (depth: number, point: Vec2, standing: readonly Side[]): number =>
    depth * smoothstep(0, worldConfig.chunkSize, nearestOf(point, standing));

/** How much of the height of the ground round a crater its bank still has at a point: all of it at the `banked` sides, none at the floor. */
export const craterBank = (point: Vec2, banked: readonly Side[]): number =>
    1 - smoothstep(0, skyLineConfig.bank, nearestOf(point, banked));

/** The plain way through a room in each zone over the clouds. */
export const plainWays = { skyway: 'cloudWalk', fallenSky: 'fallenWalk' } as const;

const steps: Record<Side, Vec2> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

/** A side a room could open on, and how far its neighbour's floor lies above or below. */
export type SkyChoice = { side: Side; rise: number };

/**
 * The sides a room over the clouds opens on, of those it could (`choices`), where the walk runs along
 * `heading`: the best way on and the best way back. Where there is only one of them, the best other side as well,
 * so nobody has to turn back.
 */
export const skyWaysFrom = (choices: readonly SkyChoice[], heading: Vec2): Side[] => {
    const { leastOnward, climbCost } = skyLineConfig;
    const worthOf = (sense: 1 | -1) =>
        choices
            .map(({ side, rise }) => {
                const [dx, dz] = steps[side];
                const onward = sense * (dx * heading[0] + dz * heading[1]);
                return { side, onward, worth: onward - Math.abs(rise) * climbCost };
            })
            .sort((a, b) => b.worth - a.worth || sides.indexOf(a.side) - sides.indexOf(b.side));
    const ways = ([1, -1] as const).flatMap((sense) => {
        const best = worthOf(sense).find(({ onward }) => onward > leastOnward);
        return best ? [best.side] : [];
    });
    if (ways.length !== 1) return ways;

    const other = worthOf(1).find(({ side }) => side !== ways[0]);
    return other ? [...ways, other.side] : ways;
};

/** Whether a bridge joins two lines side by side across the edge `key`. */
export const bridgesLines = (seed: number, key: string): boolean =>
    hashUnit(seed, 'sky bridge', key) < skyLineConfig.bridgeOdds;
