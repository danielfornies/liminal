import type { ChunkContext } from '../../construction/ChunkContext';
import { raiseTerminal } from '../../construction/elements/terminalHall';
import { addSeatRow, seatRowSize } from '../../construction/props/airportProps';
import { addFigure } from '../../construction/props/figures';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { airportPlaceAt } from '../airportHalls';
import { waitingIn } from '../waitingStatues';
import { wearOf, wearStateOf } from '../wear';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, fixtureState, footprintOf } from './recipes';

/** What every hall of the airport shares: how it is raised, how its seats are put out, and who stands in line in it. */

/** How the lamps of the halls fare, where they were only turned down for the night and where nobody has been for years. */
const turnedDown = { kept: { flickering: 0.01, dead: 0.42 }, gone: { flickering: 0.16, dead: 0.84 } } as const;

export const frameOf = ({ info }: ChunkContext): { frame: AxisFrame; ahead: Side } => {
    const { axis, ahead } = airportPlaceAt(info.worldSeed, info.coordinates);
    return { frame: axisFrame(axis), ahead };
};

/** The black or the rust of the seats, by how the hall is done out. */
const clothOf = ({ info }: ChunkContext): MaterialKey => (info.record.finish ? 'gateSeatRust' : 'gateSeat');

/** A stream of its own for what has become of a hall, so that nothing else in it moves for that. */
export const wearStream = ({ info: { worldSeed, coordinates } }: ChunkContext, name: string): SeededRandom =>
    new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'airport wear', name));

/** Raises the hall over whatever stands in it, its ceiling, its columns and its lamps, as far gone as its mood has it. */
export const raiseHall = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, info } = context;
    const wear = wearOf(info);
    const { kept, gone } = turnedDown;
    const odds = { flickering: lerp(kept.flickering, gone.flickering, wear), dead: lerp(kept.dead, gone.dead, wear) };
    raiseTerminal(context, frame, {
        state: wearStateOf(wear),
        next: (at) => {
            const state = fixtureState(random, odds, context.blackoutAt(at));
            return context.lampsOffAt(at) ? 'dead' : state;
        },
    });
};

/** A room of the concourse, its lamps hung last. */
export const hall = (
    label: string,
    weight: number,
    fill: (context: ChunkContext, frame: AxisFrame) => void,
): Archetype => ({
    zone: 'airport',
    label,
    weight,
    takesStairs: false,
    keepsSquare: true,
    build: (context) => {
        const { frame } = frameOf(context);
        fill(context, frame);
        raiseHall(context, frame);
    },
});

/** Seats in a row about `at`, where there is floor for them. */
export const placeSeats = (context: ChunkContext, at: Vec2, turns: PropPlacement['turns'], count: number): void => {
    const row: PropPlacement = { position: at, turns };
    if (!context.placement.claim(footprintOf(row, seatRowSize(count)), { borderMargin: 0.6 })) return;

    const random = wearStream(context, `seats ${at.map((part) => part.toFixed(1)).join()}`);
    const torn = { kept: 0, tired: 0.05, left: 0.3, wrecked: 0.65 }[wearStateOf(wearOf(context.info))];
    const { seated } = waitingIn(context.info);
    const taken = Math.min(3, Array.from({ length: count * 2 }, () => random.chance(seated)).filter(Boolean).length);
    addSeatRow(context, row, {
        count,
        cloth: clothOf(context),
        isTorn: random.chance(torn),
        waiting: taken,
        random,
    });
};

/**
 * Statues that stand in line, one to each of `places` from the first, as many as the mood has: dressed for a journey, some with a case in
 * their hands. They face the way `turns` says, or right round where the mood has turned them.
 */
export const standInLine = (context: ChunkContext, places: readonly Vec2[], turns: PropPlacement['turns']): void => {
    const { queue, isTurned } = waitingIn(context.info);
    const random = wearStream(context, 'queue');
    const facing = isTurned ? (((turns + 2) % 4) as PropPlacement['turns']) : turns;
    for (const [place, [x, z]] of places.slice(0, queue).entries()) {
        const at: Vec2 = [x + random.range(-0.12, 0.12), z + random.range(-0.12, 0.12)];
        addFigure(
            context,
            { position: at, turns: facing },
            {
                pose: 'standing',
                crowd: place > 1 ? 'loose' : undefined,
                material: random.pick(['panelConcrete', 'concrete'] as const),
                build: random.pick(['slight', 'average', 'broad'] as const),
                outfit: {
                    garment: random.pick(['coat', 'skirt'] as const),
                    hat: random.pick([undefined, undefined, 'brim', 'cap'] as const),
                    held: random.pick([undefined, 'suitcase', 'suitcase', 'bag'] as const),
                },
            },
        );
    }
};
