import type { ChunkContext } from '../../construction/ChunkContext';
import type { Tunnel } from '../../construction/elements/tunnel';
import { layOnLining } from '../../construction/elements/tunnelFittings';
import { graffitiPieces, graffitiStencils, graffitiTags } from '../../materials/wallSheets';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { type WearState, wearStateOf } from '../wear';
import { metroWearOf } from './metro';

/** How many pieces and how many quick names are sprayed over the walls of a room of the metro, at least and at most, by how far gone it is. */
const sprayedOver: Record<WearState, { pieces: Vec2; tags: Vec2 }> = {
    kept: { pieces: [0, 0], tags: [0, 0] },
    tired: { pieces: [0, 0], tags: [0, 2] },
    left: { pieces: [0, 2], tags: [1, 4] },
    wrecked: { pieces: [2, 4], tags: [3, 7] },
};

/**
 * What has been sprayed on the curved walls of a tunnel, a platform or a passage since it was last cleaned. It draws from a stream of its
 * own, so that nothing else in the room moves for it. `foot` is how high the floor is that whoever did it stood on.
 */
export const sprayLining = (context: ChunkContext, tunnel: Tunnel, foot = 0): void => {
    const { worldSeed, coordinates } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'metro paint'));
    const { pieces, tags } = sprayedOver[wearStateOf(metroWearOf(context))];
    const spray = (cells: typeof graffitiPieces, [wide, tall]: Vec2, low: number): void => {
        layOnLining(context, tunnel, {
            material: 'graffiti',
            cell: random.pick(cells),
            size: [wide, tall],
            height: foot + low + tall / 2,
            path: random.integer(0, 7),
            along: random.next(),
        });
    };
    for (let piece = random.integer(...pieces); piece > 0; piece--) {
        const wide = random.range(1.7, 2.7);
        spray(graffitiPieces, [wide, wide / 2], random.range(0.2, 0.5));
    }
    for (let tag = random.integer(...tags); tag > 0; tag--) {
        const wide = random.range(0.4, 0.85);
        spray([...graffitiTags, ...graffitiStencils], [wide, wide], random.range(0.55, 1.1));
    }
};
