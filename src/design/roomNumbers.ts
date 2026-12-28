import { hash, SeededRandom } from '../shared/random';
import type { Axis } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { elevationConfig } from './elevation';
import type { NumberManner } from './hotelStars';
import { worldConfig } from './worldConfig';

/**
 * What stands on the doors of a hotel. A number is its floor and then its place along the corridor, the odd ones down
 * one side and the even ones down the other, so it grows as one walks and jumps by a hundred up a stair. It is worked
 * out from where the door is, and so a corridor that runs on from room to room counts on through them.
 */

/** Rooms counted along one side of a corridor in each chunk, and chunks before a corridor's count begins again. */
const slots = 6;
const chunksCounted = 8;

const modulo = (value: number, by: number): number => ((value % by) + by) % by;

/** Where a door is: along a corridor running along `axis`, `along` metres down its chunk, on its odd side or not, `level` metres up. */
export type DoorPlace = {
    chunk: ChunkCoordinates;
    axis: Axis;
    along: number;
    isOdd: boolean;
    /** The height of its floor in the world, in metres. */
    level: number;
};

/** The floor at `level`, as its doors say it: the first where the walk set off, and those underground with a nought before them. */
export const floorLabel = (level: number): string => {
    const floor = Math.round(level / elevationConfig.storey);
    return floor >= 0 ? String(floor + 1) : `0${-floor}`;
};

/** A door's place along its corridor, counted from 1. */
const placeOf = ({ chunk, axis, along, isOdd }: DoorPlace): number => {
    const [down, across] = axis === 'x' ? [chunk.x, chunk.z] : [chunk.z + chunksCounted / 2, chunk.x];
    const block = modulo(down + across * 3, chunksCounted);
    const slot = Math.min(slots - 1, Math.floor((along / worldConfig.chunkSize) * slots));
    return (block * slots + slot) * 2 + (isOdd ? 1 : 2);
};

const twoDigits = (place: number): string => String(place).padStart(2, '0');

/**
 * What a door says in a wing that numbers its doors in `manner`, whose stream of its own starts from `wing`. An `orderly`
 * hotel has no thirteenth room but a 12A. Others leave out whole runs, count down, have one number for every door, or
 * have gone on counting long after there were rooms.
 */
export const roomNumber = (place: DoorPlace, manner: NumberManner, wing: number): string => {
    const [floor, count] = [floorLabel(place.level), placeOf(place)];
    switch (manner) {
        case 'orderly':
            return floor + (count === 13 ? '12A' : twoDigits(count));
        case 'skipping':
            return floor + twoDigits((count + Math.floor(count / 5) * 7) % 100);
        case 'falling':
            return floor + twoDigits(slots * chunksCounted * 2 + 1 - count);
        case 'stuck':
            return floor + twoDigits(new SeededRandom(hash(wing, 'stuck')).integer(1, 99));
        case 'runaway':
            return floor + String(count * count * 37 + new SeededRandom(hash(wing, 'runaway')).integer(100, 900));
    }
};
