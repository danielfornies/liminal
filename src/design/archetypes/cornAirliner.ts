import { addAirliner } from '../../construction/props/airliner';
import { addSuitcases } from '../../construction/props/homeProps';
import { rectAround } from '../../shared/rect';
import { wearOf, wearStateOf } from '../wear';
import type { Archetype } from './archetype';
import { along, plantCorn, waysTo, within } from './countryKit';
import { axisFrame, preferredAxis, turnsToward } from './recipes';

/**
 * An airliner in the corn, come down so gently that it stands on its wheels with not a stalk broken behind it. The door is
 * let down and the lamps are on over the seats. The luggage has been set out in a line for whoever comes for it.
 */
const cornAirliner: Archetype = {
    zone: 'cornfield',
    label: 'The flight that landed',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const heading = random.pick([1, -1] as const);
        const turns = turnsToward(frame.axis === 'x' ? [heading, 0] : [0, heading]);
        // The door is on the plane's +x side, wherever that comes round to.
        const doorSide = frame.axis === 'x' ? -heading : heading;
        // Bare from edge to edge: the plane is as long as the chunk, and the way round it is past its nose or its tail.
        const lot = frame.rect([0, size], [middle - 3.1 + doorSide * 0.6, middle + 3.1 + doorSide * 0.6]);
        const foot = frame.point(middle + heading * 2.78, middle + doorSide * 4);
        const ways = waysTo(context, foot);
        plantCorn(context, [within(lot), along(ways, 1)], { crossings: within(lot) });
        placement.reserve(frame.rect([1.2, size - 1.2], [middle - 1.7, middle + 1.7]));
        placement.reserve(rectAround(foot, 1.2));
        addAirliner(context, { position: [middle, middle], turns, decay: 'whole' }, wearStateOf(wearOf(context.info)));
        // Set out in one straight line under the wing, a pile to a passenger, square to the plane.
        for (let pile = 0; pile < 4; pile++) {
            const at = frame.point(middle + heading * (0.4 - pile * 1.15), middle + doorSide * 2.9);
            if (placement.claim(rectAround(at, 0.45), { borderMargin: 0.3 }))
                addSuitcases(context, { position: at, turns });
        }
        context.addSight(foot, 3, 'nostalgic');
    },
};

export const cornAirlinerArchetypes = { cornAirliner } satisfies Record<string, Archetype>;
