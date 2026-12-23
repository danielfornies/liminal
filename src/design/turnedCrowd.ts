import type { ChunkContext } from '../construction/ChunkContext';
import { addTurnedFigure, turnedReach } from '../construction/props/turnedFigures';
import { hash, SeededRandom } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { claimFreeSpot } from './archetypes/recipes';
import { type TurnedFigure, turnedConfig, turnedFigures } from './turnedAway';

/**
 * The crowd of a turned hall: figures stood about the floor the room left free, far enough apart to be walked
 * between. Drawn from a stream of its own. Sets `turnRefused` where the floor takes too few.
 */
export const standTurnedCrowd = (context: ChunkContext): void => {
    const { coordinates, worldSeed } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'turned crowd'));
    const { crowd, plinth, onFloor, askew } = turnedConfig;
    // Mostly the draped ones, whose backs are furthest from their fronts.
    const { zenobia, penelope, shepherd, youth, mars } = turnedFigures;
    const bare = random.pick([youth, mars]);
    const wanted = random.integer(crowd.fewest, crowd.most);
    const spots: { figure: TurnedFigure; position: Vec2 }[] = [];
    for (let attempt = 0; attempt < wanted * 3 && spots.length < wanted; attempt++) {
        const figure = random.pick([zenobia, zenobia, zenobia, penelope, penelope, shepherd, bare]);
        const reach = turnedReach(figure);
        const position = claimFreeSpot(context, random, [reach, reach], {
            clearance: 0.45,
            margin: 0.5,
            underOpenings: true,
        });
        if (position) spots.push({ figure, position });
    }
    if (spots.length < crowd.least) {
        context.turnRefused = true;
        return;
    }
    for (const { figure, position } of spots)
        addTurnedFigure(
            context,
            { position, turns: 0 },
            {
                figure,
                plinth: random.chance(onFloor) ? 0 : random.range(plinth[0], plinth[1]),
                askew: random.range(-askew, askew),
            },
        );
};
