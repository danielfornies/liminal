import type { ChunkContext } from '../../construction/ChunkContext';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addPool } from '../../construction/elements/pool';
import { addFlight } from '../../construction/elements/stairs';
import { solidForms, stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { addLightPanel, dreamFinishOf } from './dreamRecipes';
import { raisedCeiling } from './levels';
import { buildFlight, type FlightGround, flightTread, headDepth, layOnlyFlight } from './straightFlight';

/** How deep the water stands round the steps, how many of them are under it, and the walk left dry round the room. */
const pool = { depth: 0.6, steps: 4, walk: 1.9 } as const;

/** The pool the flight stands in, and the last of its steps, which go on down to the bottom. */
const floodFoot = (
    context: ChunkContext,
    { side }: RaisedOpening,
    { frame, middle, width, run }: FlightGround,
): void => {
    const { size, mesh } = context;
    const { floor } = context.info.zone.materials;
    const foot = headDepth + run;
    addPool(context, frame.rect([pool.walk, size - pool.walk], [headDepth + 0.5, size - 1.4]), {
        depth: pool.depth,
        copingWidth: 0.3,
        stepsFrom: side === 'n' || side === 's' ? 'e' : 's',
        // Unlit, and throwing no ripples on the ceiling, which cost a frame more than the water does.
        oneOfMany: true,
        finish: dreamFinishOf(context),
    });
    const plinth = frame.rect([middle - width / 2, middle + width / 2], [headDepth + 0.5, foot]);
    mesh.box(floor, [plinth.x0, -pool.depth, plinth.z0], [plinth.x1, 0, plinth.z1], ['top', 'bottom']);
    addFlight(context, {
        ...stairOf(stairLookFor(context, { allowed: solidForms })),
        material: floor,
        sideMaterial: floor,
        start: frame.point(middle, foot + pool.steps * flightTread),
        heading: frame.heading + Math.PI,
        width,
        from: -pool.depth,
        to: 0,
        steps: pool.steps,
        tread: flightTread,
    });
};

/**
 * White steps rising out of still water to a door a storey up. They go on down under it as well, to the bottom, as if the
 * pool were what the hall is slowly climbing out of. There is nothing else in the room.
 */
export const waterSteps: Archetype = {
    zone: 'poolrooms',
    label: 'Steps out of the water',
    weight: 0,
    connector: 1.8,
    takesStairs: false,
    build: (context) => {
        const flight = layOnlyFlight(context, [5.4, 4.6, 3.8]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, run } = ground;
        context.raiseCeiling(raisedCeiling(context, 3));
        const look = stairLookFor(context, { allowed: solidForms });
        buildFlight(context, opening, ground, { stone: context.info.zone.materials.floor, look });
        floodFoot(context, opening, ground);
        // One panel, before the foot, lights every step from the front, and the water.
        addLightPanel(context, frame.point(middle, headDepth + run - 1.2), 1.1);
        context.addSight(frame.point(middle, headDepth + run), 2.5, 'wondrous');
    },
};
