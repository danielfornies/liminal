import type { ChunkContext } from '../../construction/ChunkContext';
import { addWaterSheet } from '../../construction/elements/fallingWater';
import { type RaisedOpening, raisedOpenings } from '../../construction/elements/levels';
import { addBulb } from '../../construction/elements/lighting';
import { addEdgeGuard } from '../../construction/elements/organic';
import { addGrating } from '../../construction/props/sprawlProps';
import type { Vec2, Vec3 } from '../../types/geometry';
import { solidForms, stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { roofWithBarrel } from './grandKit';
import { buildStairHall, raisedCeiling, raisedOpeningWithin } from './levels';
import { axisFrame } from './recipes';
import { buildFlight, type FlightGround, flightReach, headDepth, layFlight, layGreatSteps } from './straightFlight';

/** How wide the flight may be, the widest first, and half the width of the water down its middle. */
const flightWidths = [8.4, 7.2, 6.2] as const;
const channel = 1.1;

/** The water: out of a slot under the doorway's sill, down a stair of its own and away through a grating at the foot. */
const runWater = (context: ChunkContext, opening: RaisedOpening, ground: FlightGround): void => {
    const { frame, middle, run } = ground;
    const across: Vec2 = [middle - channel, middle + channel];
    const [nx, nz] = [Math.cos(frame.heading), Math.sin(frame.heading)];
    const count = Math.max(3, Math.round(opening.level / 0.75));
    const rise = opening.level / count;
    const at = (along: number, depth: number, y: number): Vec3 => {
        const [x, z] = frame.point(along, depth);
        return [x, y, z];
    };
    layGreatSteps(context, opening, ground, { across, count, stone: 'sewerSlime' }, ({ top, front, back }) => {
        const [a, b] = across;
        addWaterSheet(
            context,
            [
                at(a, front + 0.03, top - rise),
                at(b, front + 0.03, top - rise),
                at(b, front + 0.03, top),
                at(a, front + 0.03, top),
            ],
            [nx, 0, nz],
        );
        addWaterSheet(
            context,
            [
                at(a, front + 0.03, top + 0.015),
                at(b, front + 0.03, top + 0.015),
                at(b, back, top + 0.015),
                at(a, back, top + 0.015),
            ],
            [0, 1, 0],
        );
    });
    for (const along of across)
        addEdgeGuard(context, frame.point(along, headDepth), frame.point(along, headDepth + run), [opening.level, 0], {
            style: 'railing',
            material: 'metalRust',
        });
    addGrating(context, frame.rect(across, [0.3, headDepth]), opening.level + 0.02, 0.03);
    addGrating(context, frame.rect(across, [headDepth + run, headDepth + run + 1]), 0.02, 0.03);
    context.addEmitter('fountain', at(middle, headDepth + run, 0.6));
};

/**
 * A flight sewer: a brick tunnel the height of two, one broad stair straight up it to the sewer above, and the water coming
 * down the middle of the stair by steps of its own. A bulb hangs over its head and another before its foot, where it lights the steps from the front.
 */
export const flightSewer: Archetype = {
    zone: 'sewer',
    label: 'Flight sewer',
    weight: 0,
    connector: 2.6,
    takesStairs: false,
    build: (context) => {
        const opening = raisedOpeningWithin(context, flightReach);
        const isOnly = raisedOpenings(context).length === 1;
        const ground = opening && isOnly ? layFlight(context, opening, flightWidths) : undefined;
        if (!opening || !ground) {
            buildStairHall(context);
            return;
        }
        const { frame, middle, run } = ground;
        const spring = Math.max(opening.level + 2.4, raisedCeiling(context, 2.6));
        const axis = opening.side === 'n' || opening.side === 's' ? 'z' : 'x';
        roofWithBarrel(context, axisFrame(axis), { spring, rise: 2.6, ribEvery: 3.2 });
        const look = stairLookFor(context, { allowed: solidForms });
        buildFlight(context, opening, ground, { stone: 'sewerConcrete', look });
        runWater(context, opening, ground);
        for (const [depth, height] of [
            [headDepth * 0.7, opening.level + 3.2],
            [headDepth + run + 0.9, 3.1],
        ] as const) {
            const [x, z] = frame.point(middle, depth);
            addBulb(context, [x, height, z], {
                material: 'sewerLamp',
                candela: 46,
                state: 'lit',
                cableTop: spring + 2.4,
            });
        }
        context.addSight(frame.point(middle, headDepth + run / 2), 3, 'wondrous');
    },
};
