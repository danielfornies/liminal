import { isOpenYard } from '../design/openYards';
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
    const { zone: beyond, archetype } = info.edges[side].neighbor;
    // An open yard has a low bank towards the yards beside it, on both their sides, so that it is seen into and out of.
    if (beyond === info.record.zone && [info.record.archetype, archetype].some(isOpenYard)) return 'slagbank';
    if (border === 'cliff') return beyond === info.record.zone ? border : undefined;

    return border && zones[beyond].enclosure === 'outdoor' ? border : undefined;
};
