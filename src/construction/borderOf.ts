import { zones } from '../design/zones';
import type { Side } from '../types/world';
import type { LandBorder } from '../types/zones';
import type { ChunkContext } from './ChunkContext';

/**
 * What stands on `side` of a chunk in place of a wall, where its zone has a border of its own: only toward
 * open land, so that no building beside it is ever seen into.
 */
export const borderOf = ({ info }: Pick<ChunkContext, 'info'>, side: Side): LandBorder | undefined => {
    const { border } = info.zone.form ?? {};
    return border && zones[info.edges[side].neighbor.zone].enclosure === 'outdoor' ? border : undefined;
};
