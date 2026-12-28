import type { ChunkInfo } from '../types/chunk';
import { starsOfFinish } from './hotelStars';
import { wingRandom } from './moods';

/**
 * What has gone wrong in a hotel of one star. Each such wing has one thing wrong with it from end to end, so that a player
 * who has seen one of them has not seen the next.
 */
export const hotelHorrors = [
    /** Doors nailed up from the outside, days counted on the walls, and a red light under one of them. */
    'boardedUp',
    /** The ceiling down in the corridor, and black water standing under the hole. */
    'flooded',
    /** Bare red bulbs, and one chair with its face to the wall. */
    'redLit',
    /** Iron beds and wheelchairs down a corridor that was never a hospital's. */
    'ward',
    /** No lamps at all: candles along the skirting, and somebody has just lit them. */
    'candlelit',
    /** Sheets hung across the way, and somebody standing among them under one. */
    'sheeted',
    /** Chairs in a row, all turned the same way, and a television playing to them. */
    'audience',
    /** Shop dummies with their faces to the wall, all but one. */
    'dummies',
] as const;
export type HotelHorror = (typeof hotelHorrors)[number];

type HorrorLook = {
    /** How often a wing of one star is this one, against the others. */
    weight: number;
    lamps: { flickering: number; dead: number };
    /** How the doors of its rooms are found. */
    doors: { shut: number; ajar: number; open: number };
};

export const hotelHorrorConfig = {
    /** How often a wing of one star is only poor, against the weights of the horrors. */
    plain: 0.8,
    looks: {
        boardedUp: { weight: 1.2, lamps: { flickering: 0.3, dead: 0.3 }, doors: { shut: 5, ajar: 4, open: 1 } },
        flooded: { weight: 1.1, lamps: { flickering: 0.5, dead: 0.14 }, doors: { shut: 2, ajar: 4, open: 3 } },
        redLit: { weight: 1.1, lamps: { flickering: 0.12, dead: 0.25 }, doors: { shut: 3, ajar: 6, open: 1 } },
        ward: { weight: 1, lamps: { flickering: 0.4, dead: 0.3 }, doors: { shut: 2, ajar: 3, open: 5 } },
        candlelit: { weight: 1, lamps: { flickering: 0.05, dead: 0.95 }, doors: { shut: 3, ajar: 6, open: 1 } },
        sheeted: { weight: 1, lamps: { flickering: 0.25, dead: 0.25 }, doors: { shut: 3, ajar: 4, open: 2 } },
        audience: { weight: 1, lamps: { flickering: 0.2, dead: 0.35 }, doors: { shut: 0, ajar: 1, open: 0 } },
        dummies: { weight: 1, lamps: { flickering: 0.35, dead: 0.3 }, doors: { shut: 4, ajar: 4, open: 1 } },
    } satisfies Record<HotelHorror, HorrorLook>,
    /** How often a guest room in such a wing has something staged in it, and a bathroom has something in its bath. */
    stagedRooms: 0.65,
    blackBaths: 0.4,
    drawnCurtains: 0.45,
};

type Wing = Pick<ChunkInfo, 'worldSeed' | 'coordinates' | 'sameInEveryWorld' | 'record'>;

/** What is wrong with the wing of a hotel a chunk lies in, if it is one of a single star and not only poor. */
export const hotelHorrorOf = (info: Wing): HotelHorror | undefined => {
    if (info.record.zone !== 'hotel' || starsOfFinish(info.record.finish) !== 1) return undefined;

    const { looks, plain } = hotelHorrorConfig;
    const odds = Object.fromEntries(hotelHorrors.map((horror) => [horror, looks[horror].weight]));
    const horror = wingRandom(info, 'hotel horror').weighted<HotelHorror | 'plain'>({
        ...(odds as Record<HotelHorror, number>),
        plain,
    });
    return horror === 'plain' ? undefined : horror;
};
