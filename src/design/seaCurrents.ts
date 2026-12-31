import { openSpanOf, wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { distanceBetween } from '../shared/geometry';
import { middleOfSpan, smoothstep } from '../shared/math';
import { hashUnit } from '../shared/random';
import type { ChunkInfo, Current, SeaDraw, SeaSill } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { sides } from '../types/world';
import { worldConfig } from './worldConfig';

/**
 * How the sea drains out of some of the rooms it has come into (`drowned.ts`), by the way on. It pulls at whoever wades there
 * by `pace` metres a second where it stands at the `waist`, always slower than they walk, and hardly where it is lower. It
 * lets them go within `slackens` metres of the opening, short of its door. Water lower than `least` only stands.
 */
const currentConfig = { odds: 0.55, least: 0.3, waist: 0.88, pace: 0.42, slackens: 2.6 } as const;

/** How the sea goes out of a room, in the room's own coordinates, where it does: by the way on, if that is as low as the room. */
export const currentIn = ({ worldSeed, coordinates, record, edges, onward }: ChunkInfo): Current | undefined => {
    const { odds, least, pace, waist } = currentConfig;
    const { drowned = 0 } = record;
    if (!onward || drowned < least || hashUnit(worldSeed, 'current', coordinates.x, coordinates.z) >= odds)
        return undefined;

    const { shape, rise } = edges[onward];
    const span = openSpanOf(shape);
    if (!span || rise > 0.05) return undefined;

    const [x, , z] = wallFacePoint(onward, middleOfSpan(span), 0);
    return { to: [x, z], pace: pace * Math.min(1, drowned / waist) };
};

/** Two waters less than this far apart in height, in metres, are one. */
const oneLevel = 0.01;

/** Where the sea falls out of a room into lower ones, in the room's own coordinates: a room beyond that is as wet holds it back. */
export const sillsOf = ({ edges, record }: Pick<ChunkInfo, 'edges' | 'record'>): SeaSill[] => {
    const { drowned: level } = record;
    if (!level) return [];

    return sides.flatMap((side) => {
        const { shape, neighbor, rise, level: floor } = edges[side];
        const span = openSpanOf(shape);
        const sea = rise + (neighbor.drowned ?? Number.NEGATIVE_INFINITY);
        const beyond = Math.max(floor, sea);
        if (!span || level - beyond < oneLevel) return [];

        const [from, to] = span.map((along) => wallFacePoint(side, along, 0));
        const [x, , z] = wallFaceNormal(side);
        return [
            {
                ends: [
                    [from[0], from[2]],
                    [to[0], to[2]],
                ],
                way: [-x, -z],
                level,
                beyond,
                floor,
                ontoSea: sea > floor,
            },
        ];
    });
};

/**
 * How a current sets in where the sea is let out or comes back (`draining.ts`), so that no quiet water is ever seen to start:
 *
 * - it is felt by the door first, and `spreads` out from there, in metres a second, no further than `reach` metres.
 * - all of it is felt within the `whole` of that reach, and less and less of it beyond.
 * - it keeps to the rooms the door belongs to, and dies away over `edge` metres along their other sides.
 */
export const drawConfig = { reach: 12, spreads: 1.1, whole: 0.25, edge: 2 } as const;

/** The corners of the rooms a door belongs to: the two it stands between, or the one it stands in. */
export const roomsOfDoor = (door: Vec2): readonly [Vec2, Vec2] => {
    const { chunkSize } = worldConfig;
    const spans = door.map((at): Vec2 => {
        const border = Math.round(at / chunkSize) * chunkSize;
        const from = Math.floor(at / chunkSize) * chunkSize;
        return Math.abs(at - border) < 0.5 ? [border - chunkSize, border + chunkSize] : [from, from + chunkSize];
    });
    const [x, z] = spans;
    return [
        [x[0], z[0]],
        [x[1], z[1]],
    ];
};

/** How much of the draw is felt at a point, from 0 to 1. */
export const drawFelt = ({ to, felt, within: [least, most] }: SeaDraw, [x, z]: Vec2): number => {
    const { whole, edge } = drawConfig;
    const inside = Math.min(x - least[0], most[0] - x, z - least[1], most[1] - z);
    return (1 - smoothstep(felt * whole, felt + 1e-3, distanceBetween(to, [x, z]))) * smoothstep(0, edge, inside);
};

/** How the sea carries a body at a point while it is drawn to or from a door, in metres a second along `x` and `z`. */
export const drawnBy = (draws: SeaDraw, position: Vec2): Vec2 =>
    carriedBy({ ...draws, pace: draws.pace * drawFelt(draws, position) }, position);

/** How the current of a room carries a body at a point, in metres a second along `x` and `z`. */
export const carriedBy = ({ to, pace }: Current, [x, z]: Vec2): Vec2 => {
    const [dx, dz] = [to[0] - x, to[1] - z];
    const away = Math.hypot(dx, dz);
    if (away < 1e-3) return [0, 0];

    const speed = (pace * smoothstep(currentConfig.slackens / 2, currentConfig.slackens, away)) / away;
    return [dx * speed, dz * speed];
};
