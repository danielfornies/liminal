import type { AtmosphereWorld } from '../rendering/atmosphere/atmosphereBlend';
import { edgeKey } from './chunkKeys';
import type { WorldLayout } from './WorldLayout';

/** The plan as the air reads it: each chunk's zone and finish, and the edges between them. */
export const airPlanOf = (layout: WorldLayout): AtmosphereWorld => ({
    placeOf: (coordinates) => ({
        ...layout.chunk(coordinates),
        litBy: layout.lightAshore(coordinates),
        isFlooded: layout.isFlooded(coordinates),
    }),
    edgeOf: (coordinates, side) => layout.edge(edgeKey(coordinates, side)),
});
