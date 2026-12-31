import type { ChunkContext } from '../../construction/ChunkContext';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addTubeLight } from '../../construction/elements/lighting';
import type { GuardOptions } from '../../construction/elements/organic';
import { addEdgeGuard } from '../../construction/elements/organic';
import { addRampFlight } from '../../construction/elements/ramps';
import { addCar, carPaints } from '../../construction/props/car';
import { polar } from '../../shared/geometry';
import type { Archetype } from './archetype';
import { raisedCeiling } from './levels';
import { lightHeadlamps } from './parkingSets';
import { turnsToward } from './recipes';
import { type FlightGround, headDepth, layHead, layOnlyFlight } from './straightFlight';

/** How wide a car standing on the ramp is, wing mirrors and all, and how far off the rail it stopped. */
const [carWidth, carGap] = [2.1, 0.45];

/** The least way a ramp may run for a whole car to stand on it. */
const shortest = 5.4;

const rail = { style: 'railing', material: 'metalPaint', height: 1 } as const satisfies GuardOptions;

/** A car stopped halfway down the ramp, its headlamps on and its driver's door open. Whoever it was got out to look. */
const stopCar = (context: ChunkContext, { level }: RaisedOpening, ground: FlightGround): void => {
    const { random } = context;
    const { frame, middle, width, run } = ground;
    const side = random.pick([-1, 1]);
    const car = {
        position: frame.point(middle + side * (width / 2 - carWidth / 2 - carGap), headDepth + run / 2),
        turns: turnsToward(polar([0, 0], frame.heading, 1)),
        elevation: level / 2,
        pose: { pitch: Math.atan2(level, run) },
    };
    addCar(context, car, random.pick(carPaints));
    lightHeadlamps(context, car, 11);
};

/** The ramp to the next deck, as steep as they are allowed to be, and one car that has stopped on it facing down. */
const carRamp: Archetype = {
    zone: 'parking',
    label: 'Car ramp',
    weight: 0,
    connector: 2.6,
    takesStairs: false,
    build: (context) => {
        const flight = layOnlyFlight(context, [6.4, 5.6]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, width, run } = ground;
        const { level } = opening;
        context.raiseCeiling(raisedCeiling(context, 2.8));
        const sides = [middle - width / 2, middle + width / 2] as const;
        layHead(context, opening, ground, { stone: 'garageConcrete', guard: rail, open: [...sides] });
        addRampFlight(context, {
            from: frame.point(middle, headDepth),
            to: frame.point(middle, headDepth + run),
            halfWidth: width / 2,
            heights: [level, 0],
            thickness: level + 0.05,
            material: 'garageConcrete',
        });
        for (const across of sides)
            addEdgeGuard(
                context,
                frame.point(across, headDepth),
                frame.point(across, headDepth + run),
                [level, 0],
                rail,
            );
        if (run > shortest) stopCar(context, opening, ground);
        addTubeLight(context, frame.point(middle, headDepth / 2), 'x');
        context.addSight(frame.point(middle, headDepth + run / 2), 2.5, 'sombre');
    },
};

export const parkingRampArchetypes = { carRamp } satisfies Record<string, Archetype>;
