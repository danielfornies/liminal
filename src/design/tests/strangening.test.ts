import { describe, expect, test } from 'vitest';
import { ChunkContext } from '../../construction/ChunkContext';
import type { ChunkRecord } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { archetypes } from '../archetypes';
import { addOddities, type OddityId, oddityTones } from '../oddities';

/**
 * The oddities let into open offices across a few worlds, their records turned by `turn`: at least one in
 * each where `always`.
 */
const odditiesIn = (turn: Pick<ChunkRecord, 'stranger' | 'held'>, always = false): OddityId[][] =>
    Array.from({ length: 16 }, (_, seed) => seed + 1).flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave(), { zone: 'office', archetype: 'openOffice' });
        return [0, 1, 2, 3, 4].map((index) => {
            const info = layout.commitInfo({ x: 6 + index * 3, z: 4 + index });
            const context = new ChunkContext({ ...info, record: { ...info.record, ...turn } });
            archetypes.openOffice.build(context);
            return addOddities(context, { always });
        });
    });

describe('a dream walked stranger', () => {
    const plain = odditiesIn({});
    const stranger = odditiesIn({ stranger: 1.8 });
    const plainer = odditiesIn({ stranger: 0.6 });

    test('lets oddities into more rooms, or fewer, by the odds the walk gave them', () => {
        const strange = (rooms: OddityId[][]) => rooms.filter((placed) => placed.length).length;
        expect(strange(stranger)).toBeGreaterThan(strange(plain));
        expect(strange(plainer)).toBeLessThan(strange(plain));
    });

    test('lets in more of the oddities whose tone held the eye, and still some of the others', () => {
        const share = (rooms: OddityId[][]) => {
            const all = rooms.flat();
            return all.filter((id) => oddityTones[id] === 'wondrous').length / all.length;
        };
        const held = odditiesIn({ held: 'wondrous' }, true);
        expect(share(held)).toBeGreaterThan(share(odditiesIn({}, true)));
        expect(share(held)).toBeLessThan(1);
    });
});
