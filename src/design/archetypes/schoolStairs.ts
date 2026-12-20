import { addBunting } from '../../construction/props/classroomProps';
import { addNoticeBoard } from '../../construction/props/hallProps';
import { addExitSign, addFireExtinguisher } from '../../construction/props/schoolProps';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { maybeDaylight } from './grandKit';
import { buildStairHall } from './levels';
import { hangOnWall } from './schoolKit';
import { schoolEraOf } from './schoolRooms';

/**
 * A school stairwell: a tall hall built round its stair, which doubles back over half landings with a rail the
 * whole way up to every door above, tall windows lighting each landing, a noticeboard and a fire extinguisher
 * on the walls, and in a primary school a string of bunting across the well. It is how one floor of the
 * school reaches the next.
 */
const schoolStairwell: Archetype = {
    zone: 'school',
    label: 'Stairwell',
    weight: 0,
    connector: 2,
    build: (context) => {
        const { random, size } = context;
        maybeDaylight(context, 1, {
            walls: 3,
            glass: ['backlitPanes', 'backlitMilk'],
            layout: 'tall',
            frame: 'metalPaint',
        });
        buildStairHall(context);
        for (const side of sides) {
            const along = random.range(3, size - 3);
            const board = hangOnWall(context, side, along, 1.1, [1, 1.9]);
            if (board && random.chance(0.5)) addNoticeBoard(context, board);
            const spot = hangOnWall(context, side, random.range(2, size - 2), 0.3, [0.5, 1.2]);
            if (spot && random.chance(0.4)) addFireExtinguisher(context, spot);
            const sign = hangOnWall(context, side, random.range(2, size - 2), 0.5, [2.2, 2.4]);
            if (sign && random.chance(0.3)) addExitSign(context, sign);
        }
        if (['infants', 'modern'].includes(schoolEraOf(context)))
            addBunting(context, { position: [size / 2, 1.6], turns: 0, elevation: 0 }, 13, context.ceilingHeight - 0.8);
    },
};

export const schoolStairArchetypes = { schoolStairwell } satisfies Record<string, Archetype>;
