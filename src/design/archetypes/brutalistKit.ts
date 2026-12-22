import type { ChunkContext } from '../../construction/ChunkContext';
import { addTroffer } from '../../construction/elements/lighting';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Axis } from '../../types/geometry';
import { worldConfig } from '../worldConfig';
import { gridCenters } from './recipes';

/** A few troffers over the hall, dead as often as not, left off where the day already lights it. */
export const dimLights = (context: ChunkContext, spacing: number, deadOdds: number): void => {
    for (const x of gridCenters(context.size, spacing))
        for (const z of gridCenters(context.size, spacing)) {
            const dead = context.lampsOffAt([x, z]) || context.random.chance(deadOdds);
            addTroffer(context, [x, z], 'x', dead ? 'dead' : 'lit');
        }
};

export type RibOptions = {
    /** The way each rib runs. */
    axis: Axis;
    /** Where the first rib's axis stands across the room, then every `pitch` after it. */
    offset: number;
    pitch: number;
    width: number;
    depth: number;
    material: MaterialKey;
};

/**
 * Ribs of cast concrete hanging `depth` below a soffit at `top`, wall to wall, as the downstands of a beam
 * grid or the ribs of a waffle slab do: the soffit shows between them.
 */
export const addRibs = (context: ChunkContext, top: number, options: RibOptions): void => {
    const { axis, offset, pitch, width, depth, material } = options;
    const [from, to] = [worldConfig.wallHalfThickness, context.size - worldConfig.wallHalfThickness];
    for (let line = offset; line < context.size; line += pitch)
        context.mesh.box(
            material,
            axis === 'x' ? [from, top - depth, line - width / 2] : [line - width / 2, top - depth, from],
            axis === 'x' ? [to, top, line + width / 2] : [line + width / 2, top, to],
            ['top'],
        );
};
