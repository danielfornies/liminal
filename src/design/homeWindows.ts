import type { ChunkInfo } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { type ChunkRecord, oppositeSide, type Side } from '../types/world';
import { bedroomConfig } from './worldConfig';

/**
 * The windows of a home that stands on a street (`streetNetwork.ts`). By day they are holes in its walls with a pane in them: the
 * street is seen from the rooms, and the rooms from the street. Once the dream is over nothing lies outside, and they look out
 * on a painted sky like those of any other home.
 */

/** The `variant` of the rooms of a home on a street, and the finish they are done out in on the day the dream sets off. */
export const streetHome = { variant: 1, daylight: 2 } as const;

/**
 * A window on an edge of a room of the home: along it, sill and head, how many panes across, and how far up its rail runs.
 * `frosted` glass lets the light in and nothing else.
 */
export type HomeWindow = { side: Side; span: Vec2; heights: Vec2; panes: number; rail: number; frosted?: true };

const bedroomWindow: HomeWindow = {
    side: bedroomConfig.window.side,
    span: [...bedroomConfig.window.span],
    heights: [...bedroomConfig.window.heights],
    panes: 2,
    rail: 0.64,
};

const homeWindows: Partial<Record<ChunkRecord['archetype'], readonly HomeWindow[]>> = {
    bedroom: [bedroomWindow],
    house: [
        // The living room: a wide one on the street, and two on the garden next door.
        { side: 'w', span: [1.9, 5.3], heights: [0.5, 2.2], panes: 3, rail: 0.82 },
        { side: 'n', span: [1.2, 3], heights: [0.85, 2.15], panes: 2, rail: 0.64 },
        { side: 'n', span: [6.4, 8.2], heights: [0.85, 2.15], panes: 2, rail: 0.64 },
        // Beside the front door, and over the bath.
        { side: 'w', span: [7.66, 8.06], heights: [0.5, 2.05], panes: 1, rail: 0.5, frosted: true },
        { side: 'w', span: [13.5, 14.7], heights: [1.4, 2.1], panes: 2, rail: 0.5, frosted: true },
    ],
};

/** Whether a room is of a home on a street. */
export const isStreetHome = ({ zone, variant }: Pick<ChunkRecord, 'zone' | 'variant'>): boolean =>
    variant === streetHome.variant && ['bedroom', 'realBedroom', 'house'].includes(zone);

/** Whether the street lies outside a room of the home, in the light of day. */
export const isOnTheDay = (record: ChunkRecord): boolean =>
    isStreetHome(record) && record.zone === 'bedroom' && record.finish === streetHome.daylight;

/** The windows of a room of a home on a street. */
export const windowsOf = ({ archetype }: Pick<ChunkRecord, 'archetype'>): readonly HomeWindow[] =>
    homeWindows[archetype] ?? [];

/** The windows through the wall on `side` of a room, whichever side of it the home stands on; none but on the day. */
export const windowsThrough = ({ record, edges }: Pick<ChunkInfo, 'record' | 'edges'>, side: Side): HomeWindow[] => {
    const { neighbor } = edges[side];
    const [home, out] = isOnTheDay(record) ? [record, side] : [neighbor, oppositeSide[side]];
    return isOnTheDay(home) ? windowsOf(home).filter((window) => window.side === out) : [];
};
