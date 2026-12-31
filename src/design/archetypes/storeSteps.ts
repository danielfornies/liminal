import type { ChunkContext } from '../../construction/ChunkContext';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addPendant } from '../../construction/elements/lighting';
import { addEdgeGuard } from '../../construction/elements/organic';
import { addBed } from '../../construction/props/grandProps';
import { polar } from '../../shared/geometry';
import type { Vec2 } from '../../types/geometry';
import { wingRandom } from '../moods';
import { solidForms, stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { raisedCeiling } from './levels';
import { turnsToward } from './recipes';
import { buildFlight, type FlightGround, headDepth, layGreatSteps, layOnlyFlight } from './straightFlight';

/** What the walls of a store's room sets are painted. */
export const roomSetColors = ['roomSetSage', 'roomSetClay', 'roomSetNavy', 'roomSetMustard', 'showroomWall'] as const;

/** The share of the flight's width the beds take, how deep a step a bed needs, and how wide its place is. */
const bedded = { share: 0.67, depth: 2.3, pitch: 1.8 } as const;

/** Steps as deep as a bed with beds along each, every one the same bed made up the same way, their feet to the hall. */
const layBeds = (context: ChunkContext, opening: RaisedOpening, ground: FlightGround): void => {
    const { frame, middle, width, run } = ground;
    const across: Vec2 = [middle - width / 2, middle - width / 2 + width * bedded.share];
    const count = Math.max(1, Math.floor(run / bedded.depth));
    const places = Math.floor((across[1] - across[0]) / bedded.pitch);
    const pitch = (across[1] - across[0]) / places;
    const turns = turnsToward(polar([0, 0], frame.heading, 1));
    const cover = wingRandom(context.info, 'bed steps cover').pick(['quilt', 'linen', 'sofaOat', 'velvet'] as const);
    layGreatSteps(context, opening, ground, { across, count, stone: 'birch' }, ({ top, back }) => {
        for (let place = 0; place < places; place++)
            context.withRandom(wingRandom(context.info, 'the bed on every step'), () =>
                context.outOfReach(() =>
                    addBed(
                        context,
                        {
                            position: frame.point(across[0] + (place + 0.5) * pitch, back + 1.15),
                            turns,
                            elevation: top,
                        },
                        cover,
                    ),
                ),
            );
    });
    const edge = across[1] + 0.04;
    addEdgeGuard(context, frame.point(edge, headDepth), frame.point(edge, headDepth + run), [opening.level, 0], {
        style: 'railing',
        material: 'plasticWhite',
    });
};

/**
 * The bed department on a hill: one flight up to the next floor, and beside it steps as deep as a bed with the same bed on
 * every one, made up the same way, all of them facing whoever comes in.
 */
export const bedSteps: Archetype = {
    zone: 'furnitureStore',
    label: 'Steps of beds',
    weight: 0,
    connector: 2.6,
    takesStairs: false,
    build: (context) => {
        const flight = layOnlyFlight(context, [8.4, 7.6, 6.2]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, run } = ground;
        context.raiseCeiling(raisedCeiling(context, 3.2));
        const look = stairLookFor(context, { allowed: solidForms });
        buildFlight(context, opening, ground, { stone: 'birch', look });
        layBeds(context, opening, ground);
        for (const depth of [headDepth * 0.6, headDepth + run * 0.7])
            addPendant(context, frame.point(middle, depth), Math.min(opening.level + 2.4, context.ceilingHeight - 0.8));
        context.addSight(frame.point(middle, headDepth + run / 2), 2.5, 'nostalgic');
    },
};
