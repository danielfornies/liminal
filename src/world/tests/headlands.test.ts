import { middleOf } from '../../design/coast';
import { bayNear } from '../../design/coastBays';
import { alongShore } from '../../design/coastLand';
import { worldConfig } from '../../design/worldConfig';
import { type ChunkCoordinates, sides, type ZoneId } from '../../types/world';
import { chunkAt, chunkKey, chunkOfKey, edgeKey, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, type WorldSave } from '../worldSave';

const dreamOf = (...zones: ZoneId[]): WorldSave => ({ ...emptySave(), steps: zones.map((zone) => ({ zone })) });

const dreams = {
    drift: emptySave,
    'Far Weather': () => ({ ...emptySave(), preset: 'farWeather' }),
    'a dream of a hotel': () => dreamOf('hotel'),
    'a dream of a hotel and a street': () => dreamOf('hotel', 'street'),
    'a dream of a wood, a cathedral and the metro': () => dreamOf('forest', 'cathedral', 'metro'),
} satisfies Record<string, () => WorldSave>;

const seeds = [2, 3, 5];

/** How far out from the waterline the sea is still waded rather than walked along the bed of, in metres. */
const wades = 12;

/** A beach of a walk: whether it is a cove's, where along it the ways inland are, and how far it can be walked either way, in metres along the shore. */
type Beach = { isCove: boolean; ways: number[]; reach: [number, number] };

/** Every beach of a walk that a way leads down to, as far as it can be walked from there without going down on the bed. */
const beachesOf = (layout: WorldLayout): Beach[] => {
    const isWalked = (chunk: ChunkCoordinates) =>
        layout.isSea(chunk) &&
        layout.landsEndBy(chunk) === 'beach' &&
        layout.seaAt(middleOf(chunk), layout.seaLevelNear(chunk) ?? 0).out < wades;
    const landings = new Map(
        [...(layout.journey?.places ?? [])].flatMap(([key, { along: from }]) => {
            const room = chunkOfKey(key);
            return sides
                .filter((side) => isWalked(neighborOf(room, side)))
                .filter((side) => layout.edge(edgeKey(room, side)).kind !== 'wall')
                .map((side) => neighborOf(room, side))
                .map((shore) => [chunkKey(shore), { shore, along: from }] as const);
        }),
    );
    const along = (chunk: ChunkCoordinates) => alongShore(middleOf(chunk), layout.outToSea);
    const bays = layout.journey?.bays;
    const seen = new Set<string>();
    const beaches: Beach[] = [];
    for (const [key, room] of landings) {
        if (seen.has(key)) continue;

        seen.add(key);
        const beach = [room.shore];
        for (const chunk of beach)
            for (const side of sides) {
                const next = neighborOf(chunk, side);
                if (seen.has(chunkKey(next)) || !isWalked(next)) continue;
                if (layout.edge(edgeKey(chunk, side)).kind === 'wall') continue;

                seen.add(chunkKey(next));
                beach.push(next);
            }
        const ways = beach.filter((chunk) => landings.has(chunkKey(chunk))).map(along);
        const reach = beach.map(along);
        beaches.push({
            isCove: bays !== undefined && bays.kinds[bayNear(bays, room.along) ?? 0] === 'cove',
            ways: ways.sort((a, b) => a - b),
            reach: [Math.min(...reach), Math.max(...reach)],
        });
    }
    return beaches;
};

/** How far the beach goes on past the last way inland at either end of it, in metres. */
const pastTheLastWay = ({ ways, reach: [from, to] }: Beach): number =>
    Math.max(ways[0] - from, to - ways[ways.length - 1]);

describe('the headlands a beach ends at', () => {
    test.each(Object.entries(dreams))('%s: no beach goes on long past its last way inland', (_, saveOf) => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, saveOf());
            const beaches = beachesOf(layout);
            expect(beaches.length).toBeGreaterThan(0);
            for (const beach of beaches) {
                // A cove has one way down, near the middle of it.
                expect(pastTheLastWay(beach), `seed ${seed}`).toBeLessThan(beach.isCove ? 135 : 90);
            }
        }
    });

    test('nobody is put down, nor let out of the deep, past a headland', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, dreamOf('hotel', 'street'));
            const past = [...(layout.journey?.spine ?? [])]
                .filter((_, index) => index % 4 === 0)
                .flatMap(({ x, z }) =>
                    Array.from({ length: 12 }, (_, out) => ({
                        x: Math.floor(x + layout.outToSea[0] * out),
                        z: Math.floor(z + layout.outToSea[1] * out),
                    })),
                )
                .filter((chunk) => layout.isSea(chunk) && !layout.leadsAshore(chunk));
            expect(past.length).toBeGreaterThan(0);
            for (const chunk of past) {
                expect(layout.chunk(chunk).archetype).not.toBe('seaHatch');
                const beach = layout.beachNear(chunk);
                if (!beach) continue;

                expect(layout.leadsAshore(chunkAt(...beach.position, worldConfig.chunkSize))).toBe(true);
            }
        }
    });

    test('a dream planned before its beaches had headlands keeps them as long as they were', () => {
        const layout = new WorldLayout(2, { ...dreamOf('hotel', 'street'), journey: 60 });
        expect(Math.max(...beachesOf(layout).map(pastTheLastWay))).toBeGreaterThan(300);
    });
});
