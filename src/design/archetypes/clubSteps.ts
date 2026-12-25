import type { ChunkContext } from '../../construction/ChunkContext';
import { addNeonTube } from '../../construction/elements/fittings';
import type { RaisedOpening } from '../../construction/elements/levels';
import { clubBlink } from '../../construction/props/clubProps';
import type { Vec3 } from '../../types/geometry';
import { type StairLook, solidForms, stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { raisedCeiling } from './levels';
import { buildFlight, type FlightGround, headDepth, layOnlyFlight } from './straightFlight';

/** The frames over the flight: how many, how far beside it and how high over the steps they stand, and how long the dark takes up them. */
const frames = { count: 9, beside: 0.35, height: 2.9, seconds: 4.5 } as const;

/** Frames of one red line standing over the flight, each a little higher than the last. They go out one after another, from the foot up. */
const raiseFrames = (
    context: ChunkContext,
    { level }: RaisedOpening,
    { frame, middle, width, run }: FlightGround,
): void => {
    const reach = width / 2 + frames.beside;
    for (let index = 0; index < frames.count; index++) {
        const share = index / (frames.count - 1);
        const [foot, top] = [level * share, level * share + frames.height];
        const at = (along: number, height: number): Vec3 => {
            const [x, z] = frame.point(along, headDepth + run * (1 - share));
            return [x, height, z];
        };
        addNeonTube(
            context,
            [at(middle - reach, foot), at(middle - reach, top), at(middle + reach, top), at(middle + reach, foot)],
            {
                material: 'neonRed',
                behavior: clubBlink(index, frames.count, frames.seconds, 0.86),
                candela: index % 3 === 1 ? 7 : 0,
                radius: 0.022,
            },
        );
    }
};

/**
 * The way in: a black flight through nine frames of red light, one standing over the other up to the door. The dark walks up
 * through them ahead of whoever climbs.
 */
export const redFrames: Archetype = {
    zone: 'club',
    label: 'Red frames',
    weight: 0,
    connector: 2.6,
    takesStairs: false,
    build: (context) => {
        const flight = layOnlyFlight(context, [5, 4.2, 3.4]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, run } = ground;
        context.raiseCeiling(raisedCeiling(context, 3.4));
        const { guard } = stairLookFor(context, { allowed: solidForms });
        const look: StairLook = { material: 'clubFloor', finish: { form: 'chevroned', trim: 'neonRed' }, guard };
        buildFlight(context, opening, ground, { stone: 'clubBlack', look });
        raiseFrames(context, opening, ground);
        context.addSight(frame.point(middle, headDepth + run / 2), 2.5, 'dreadful');
    },
};
