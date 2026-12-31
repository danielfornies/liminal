import type { ChunkContext } from '../../construction/ChunkContext';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addPendant } from '../../construction/elements/lighting';
import { addEdgeGuard } from '../../construction/elements/organic';
import { addNoticeBoard } from '../../construction/props/hallProps';
import { addExitSign, addFireExtinguisher } from '../../construction/props/schoolProps';
import { polar } from '../../shared/geometry';
import type { Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import { wingRandom } from '../moods';
import { solidForms, stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { maybeDaylight } from './grandKit';
import { buildStairHall, climbToTheRest, raisedCeiling, raisedOpeningWithin, raiseOverOpenings } from './levels';
import { turnsToward } from './recipes';
import { hangOnWall } from './schoolKit';
import { buildFlight, type FlightGround, flightReach, headDepth, layFlight, layGreatSteps } from './straightFlight';

/**
 * A school stairwell: a tall hall built round its stair, which doubles back over half landings with a rail the
 * whole way up to every door above, windows as tall as the well, a noticeboard and a fire extinguisher on the walls,
 * and one thing in the open middle of it that goes the whole way up (`stairWells.ts`). It is how one floor of the
 * school reaches the next.
 */
const schoolStairwell: Archetype = {
    zone: 'school',
    label: 'Stairwell',
    weight: 0,
    connector: 2,
    build: (context) => {
        const { random, size } = context;
        raiseOverOpenings(context);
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
    },
};

/** How wide the steps may be, the widest first, the share of them that is for sitting on, and how high a seat is, about. */
const [stepWidths, seatedShare, seatHeight] = [[8.4, 7.4, 6.2] as const, 0.6, 0.45];

/** Cushions in a row on every step meant for sitting on, all of one colour in a stretch of the school. */
const layCushions = (context: ChunkContext, opening: RaisedOpening, ground: FlightGround): void => {
    const { frame, middle, width } = ground;
    const across: Vec2 = [middle - width / 2, middle - width / 2 + width * seatedShare];
    const cover = wingRandom(context.info, 'step cushions').pick([
        'plasticRed',
        'plasticYellow',
        'paintGreen',
        'velvet',
    ] as const);
    const turns = turnsToward(polar([0, 0], frame.heading, 1));
    const count = Math.round(opening.level / seatHeight);
    const places = Math.floor((across[1] - across[0] - 0.4) / 0.95);
    const pitch = (across[1] - across[0]) / places;
    layGreatSteps(context, opening, ground, { across, count, stone: 'deskOak' }, ({ foot, top, front, back }) => {
        for (let place = 0; place < places; place++)
            context.withFrame(
                {
                    position: frame.point(across[0] + (place + 0.5) * pitch, (front + back) / 2),
                    turns,
                    elevation: foot,
                },
                () => {
                    const seat = top - foot;
                    context.mesh.roundedBox(cover, [-0.21, seat, -0.21], [0.21, seat + 0.07, 0.21], 0.035, 2);
                    context.addSeat([0, seat + 0.07, 0.05]);
                },
            );
    });
    addEdgeGuard(
        context,
        frame.point(across[1] + 0.04, headDepth),
        frame.point(across[1] + 0.04, headDepth + ground.run),
        [opening.level, 0],
        { style: 'railing', material: 'metalPaint' },
    );
};

/**
 * A hall with one broad flight up to the floor above, more than half of it oak steps as tall as a seat with a cushion in every place:
 * where the whole school sits to be told something. The windows are as tall as the hall. Whoever was to speak never came.
 */
const sittingSteps: Archetype = {
    zone: 'school',
    label: 'Sitting steps',
    weight: 0,
    connector: 2.4,
    build: (context) => {
        const opening = raisedOpeningWithin(context, flightReach);
        const ground = opening && layFlight(context, opening, stepWidths);
        if (!opening || !ground) {
            schoolStairwell.build(context);
            return;
        }
        context.raiseCeiling(raisedCeiling(context, 3.6));
        maybeDaylight(context, 1, {
            walls: 2,
            glass: ['backlitPanes', 'backlitMilk'],
            layout: 'tall',
            frame: 'metalPaint',
        });
        const look = stairLookFor(context, { allowed: solidForms });
        buildFlight(context, opening, ground, { stone: 'schoolTerrazzo', look });
        layCushions(context, opening, ground);
        climbToTheRest(context, [opening], [ground.platform, ground.steps]);
        for (const depth of [headDepth * 0.6, headDepth + ground.run * 0.7])
            addPendant(
                context,
                ground.frame.point(ground.middle, depth),
                Math.min(opening.level + 2.6, context.ceilingHeight - 0.8),
            );
        context.addSight(ground.frame.point(ground.middle, headDepth + ground.run / 2), 2, 'nostalgic');
    },
};

export const schoolStairArchetypes = { schoolStairwell, sittingSteps } satisfies Record<string, Archetype>;
