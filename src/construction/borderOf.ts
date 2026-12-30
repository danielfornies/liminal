import { endsInRail } from '../design/cliffs';
import { bankBetween } from '../design/groundBanks';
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
    const { key, neighbor } = info.edges[side];
    const { zone: beyond } = neighbor;
    if (bankBetween(info.record, neighbor) === 'slag') return 'slagbank';
    if (border === 'cliff') return beyond === info.record.zone ? border : undefined;

    if (border === 'terraceRail')
        return endsInRail(info.worldSeed, key, [info.record.zone, beyond]) ? border : undefined;

    return border && zones[beyond].enclosure === 'outdoor' ? border : undefined;
};

/**
 * Whether the wall on `side` stands alone over open land, which has only a border of its own there: whatever its other
 * side is, nothing hides it.
 */
export const standsOverLand = ({ info }: Pick<ChunkContext, 'info'>, side: Side): boolean => {
    const { form, enclosure } = zones[info.edges[side].neighbor.zone];
    return info.zone.enclosure === 'outdoor' && enclosure === 'outdoor' && !!form?.border && form.border !== 'cliff';
};
