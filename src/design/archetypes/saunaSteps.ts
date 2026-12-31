import { addFlushLight } from '../../construction/props/grandProps';
import { addSaunaStove } from '../../construction/props/saunaProps';
import { polar } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import { solidForms, stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { raisedCeiling } from './levels';
import { footprintOf, turnsToward } from './recipes';
import { buildFlight, headDepth, layGreatSteps, layOnlyFlight } from './straightFlight';

/** The share of the flight's width that is benches, on either side of the steps. */
const benched = 0.3;

/**
 * A sauna for a hundred: tier over tier of benches the whole height of the hall either side of a wooden flight, all of them
 * looking down at one small stove. It is lit.
 */
export const benchSteps: Archetype = {
    zone: 'sauna',
    label: 'A sauna for a hundred',
    weight: 0,
    connector: 2.6,
    takesStairs: false,
    build: (context) => {
        const flight = layOnlyFlight(context, [9.4, 8.2, 7]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, width, run } = ground;
        context.raiseCeiling(raisedCeiling(context, 2.7));
        const look = stairLookFor(context, { allowed: solidForms });
        buildFlight(context, opening, ground, { stone: 'saunaWood', look });
        const turns = turnsToward(polar([0, 0], frame.heading, 1));
        const [left, right] = [middle - width / 2, middle + width / 2];
        const spans: Vec2[] = [
            [left, left + width * benched],
            [right - width * benched, right],
        ];
        for (const across of spans)
            layGreatSteps(
                context,
                opening,
                ground,
                { across, count: Math.round(opening.level / 0.45), stone: 'saunaBench' },
                ({ foot, top, front, back }) =>
                    context.withFrame(
                        {
                            position: frame.point(middleOfSpan(across), (front + back) / 2),
                            turns,
                            elevation: foot,
                        },
                        () => context.addSeat([0, top - foot, 0.05], { span: (across[1] - across[0]) / 2 - 0.4 }),
                    ),
            );
        const stove = {
            position: frame.point(middle, headDepth + run + 2.2),
            turns: turnsToward(polar([0, 0], frame.heading, -1)),
        };
        if (context.placement.claim(footprintOf(stove, [1.3, 1.3]))) addSaunaStove(context, stove);
        for (const depth of [headDepth / 2, headDepth + run * 0.6])
            addFlushLight(context, frame.point(middle, depth), 16);
        context.addSight(frame.point(middle, headDepth + run / 2), 2.5, 'nostalgic');
    },
};
