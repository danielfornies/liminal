import { openSpanOf, wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { distanceBetween } from '../shared/geometry';
import { smoothstep } from '../shared/math';
import { hashUnit } from '../shared/random';
import type { ChunkInfo, Current, SeaSill } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { sides } from '../types/world';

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

    const [x, , z] = wallFacePoint(onward, (span[0] + span[1]) / 2, 0);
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

/** How far from the door it goes out or comes in by the sea is still felt to run, in metres (`draining.ts`). */
export const drawReach = 18;

/** How the sea carries a body at a point while it is drawn to or from a door, or undefined out of that door's reach. */
export const drawnBy = (draws: Current, position: Vec2): Vec2 | undefined =>
    distanceBetween(draws.to, position) < drawReach ? carriedBy(draws, position) : undefined;

/** How the current of a room carries a body at a point, in metres a second along `x` and `z`. */
export const carriedBy = ({ to, pace }: Current, [x, z]: Vec2): Vec2 => {
    const [dx, dz] = [to[0] - x, to[1] - z];
    const away = Math.hypot(dx, dz);
    if (away < 1e-3) return [0, 0];

    const speed = (pace * smoothstep(currentConfig.slackens / 2, currentConfig.slackens, away)) / away;
    return [dx * speed, dz * speed];
};
