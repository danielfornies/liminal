import { describe, expect, test } from 'vitest';
import { ChunkContext } from '../../construction/ChunkContext';
import { buildWalkGraph, flood, isEntered, openingCells } from '../../construction/walkGraph';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { archetypes } from '../archetypes';
import { parseSteps } from '../dreamSteps';
import { metroFinishAt, metroLineConfig } from '../metroLines';

const seeds = [3, 5, 11];
const { steps } = parseSteps('street,metro,metro,megablock');
const { modern } = metroLineConfig.finishes;
const around = Array.from({ length: 60 * 60 }, (_, index) => ({
    x: (index % 60) - 30,
    z: Math.floor(index / 60) - 45,
}));

describe('the stations of the metro built lately', () => {
    test('can be walked from every way in to every other, past the glass along their platforms and through their gates', () => {
        const met = { metroPlatform: 0, metroTicketHall: 0 };
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, { ...emptySave(), steps });
            void layout.exit;
            const late = around
                .filter((chunk) => layout.zoneOf(chunk) === 'metro' && metroFinishAt(seed, chunk) === modern)
                .map((chunk) => layout.commitInfo(chunk));
            for (const info of late) {
                const { archetype } = info.record;
                if ((archetype !== 'metroPlatform' && archetype !== 'metroTicketHall') || met[archetype] >= 14)
                    continue;

                met[archetype]++;
                const context = new ChunkContext(info);
                archetypes[archetype].build(context);
                const graph = buildWalkGraph(context);
                const [first, ...others] = openingCells(context, graph);
                if (!first) continue;

                const reached = flood(graph, first.cells);
                for (const { side, cells } of others)
                    expect(
                        isEntered(graph, reached, cells),
                        `seed ${seed} at ${info.coordinates.x},${info.coordinates.z}: ${side} cut off from ${first.side}`,
                    ).toBe(true);
            }
        }
        expect(met.metroPlatform).toBeGreaterThan(4);
        expect(met.metroTicketHall).toBeGreaterThan(1);
    }, 120_000);

    test('stand in no world planned before them', () => {
        const older = new WorldLayout(3, { ...emptySave(), steps, journey: 59 });
        void older.exit;
        expect(around.some((chunk) => metroFinishAt(3, chunk) === modern)).toBe(false);
    });
});
