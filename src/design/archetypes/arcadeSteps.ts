import type { ChunkContext } from '../../construction/ChunkContext';
import type { RaisedOpening } from '../../construction/elements/levels';
import { steadyLight } from '../../types/lights';
import { type StairLook, solidForms, stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { raisedCeiling } from './levels';
import { buildFlight, type FlightGround, flightTread, headDepth, layOnlyFlight, stepsOf } from './straightFlight';

/** Whether a black key stands between each white key of an octave and the next, from C. */
const blackAfter = [true, true, false, true, true, true, false] as const;

/** A white key lit from within on every step, and the black ones standing at the backs of the steps, along one side. */
const layKeys = (context: ChunkContext, opening: RaisedOpening, ground: FlightGround): void => {
    const { mesh } = context;
    const { frame, middle, width } = ground;
    const [left, right] = [middle - width / 2 + 0.05, middle + width / 2 - 0.05];
    const steps = stepsOf(opening, ground);
    const rise = opening.level / steps.length;
    for (const [step, { top, front, back }] of steps.entries()) {
        const white = frame.rect([left, right], [back + 0.01, front + 0.012]);
        mesh.box('backlitMilk', [white.x0, top - rise + 0.03, white.z0], [white.x1, top + 0.012, white.z1], ['bottom']);
        if (step === steps.length - 1 || !blackAfter[step % blackAfter.length]) continue;

        const black = frame.rect([left, left + width * 0.55], [back, back + flightTread * 0.5]);
        mesh.box('darkPaint', [black.x0, top, black.z0], [black.x1, top + rise * 0.6, black.z1], ['bottom']);
    }
};

/**
 * A flight that is a keyboard, a white key lit from within on every step and the black ones standing between
 * them. Nothing else in the hall is lit, and it makes no sound.
 */
export const keyboardSteps: Archetype = {
    zone: 'arcade',
    label: 'Keyboard steps',
    weight: 0,
    connector: 2.6,
    takesStairs: false,
    build: (context) => {
        const flight = layOnlyFlight(context, [7.4, 6.2, 5]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, run } = ground;
        context.raiseCeiling(raisedCeiling(context, 3));
        const { guard } = stairLookFor(context, { allowed: solidForms });
        const look: StairLook = { material: 'darkPaint', finish: { form: 'block' }, guard };
        buildFlight(context, opening, ground, { stone: 'darkPaint', look });
        layKeys(context, opening, ground);
        for (const share of [0.15, 0.55, 0.95]) {
            const [x, z] = frame.point(middle, headDepth + run * (1 - share) + 0.6);
            context.addLight([x, opening.level * share + 1.3, z], {
                color: 0xf4f1ff,
                candela: 9,
                behavior: steadyLight,
            });
        }
        context.addSight(frame.point(middle, headDepth + run / 2), 2.5, 'wondrous');
    },
};
