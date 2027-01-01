import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunkOfKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { estatePlaceAt } from '../hillEstate';
import { homeRailway, homeRailwayConfig, railTunnelAt, railwayEdge } from '../homeRailway';
import { homeStreetsAt, journeyPlan, wayFromHomeAt } from '../journey';
import { metroPlaceAt } from '../metroLines';

/** The last is a world whose walk leaves no room for a tunnel. */
const worlds = [2, 5, 8, 11, 16, 20, 41, 3].map((seed) => {
    const layout = new WorldLayout(seed, emptySave());
    void layout.exit;
    return { seed, layout, railway: homeRailway(seed) };
});

const isOnLine = (seed: number, chunk: ChunkCoordinates): boolean =>
    homeStreetsAt(seed, chunk) === 'leaving' &&
    !railTunnelAt(seed, chunk) &&
    ['railway', 'levelCrossing'].includes(estatePlaceAt(seed, chunk));

describe('the railway of the streets of home', () => {
    test('is one line in every world, crossed by a side street at least once, and all of it is come to on foot', () => {
        for (const { seed, layout, railway } of worlds) {
            const line = [...journeyPlan(seed).places.keys()].map(chunkOfKey).filter((chunk) => isOnLine(seed, chunk));
            expect(railway?.row, `${seed}`).toBeDefined();
            expect(line.length, `${seed}`).toBeGreaterThan(7);
            expect(new Set(line.map(({ x }) => x)).size, `${seed}`).toBe(1);
            expect(
                line.some((chunk) => estatePlaceAt(seed, chunk) === 'levelCrossing'),
                `${seed}`,
            ).toBe(true);

            const walked = [layout.dreamDoors[0].beyond];
            const reached = new Set(walked.map(chunkKey));
            for (const chunk of walked)
                for (const side of sides) {
                    const next = neighborOf(chunk, side);
                    if (reached.has(chunkKey(next)) || homeStreetsAt(seed, next) !== 'leaving') continue;
                    if (layout.edge(edgeKey(chunk, side)).kind === 'wall') continue;

                    reached.add(chunkKey(next));
                    walked.push(next);
                }
            for (const chunk of line) expect(reached.has(chunkKey(chunk)), `${seed} ${chunkKey(chunk)}`).toBe(true);
        }
    });

    test('goes on into the ground, through a station of the metro, and out into the city', () => {
        const dug = worlds.flatMap(({ railway, ...world }) =>
            railway?.tunnel ? [{ ...world, tunnel: railway.tunnel }] : [],
        );
        expect(dug.length).toBeGreaterThanOrEqual(worlds.length - 1);
        for (const { seed, layout, tunnel } of dug) {
            const rooms = [...tunnel.rooms.keys()].map(chunkOfKey);
            const line = rooms.filter((chunk) => !railTunnelAt(seed, chunk)?.isBehind);
            expect(line.length, `${seed}`).toBeGreaterThanOrEqual(homeRailwayConfig.tunnel.least);
            expect(
                line.some((chunk) => metroPlaceAt(seed, chunk).part === 'platform'),
                `${seed}`,
            ).toBe(true);
            for (const chunk of line) {
                expect(layout.zoneOf(chunk), `${seed} ${chunkKey(chunk)}`).toBe('metro');
                expect(['metroTunnel', 'metroPlatform']).toContain(layout.chunk(chunk).archetype);
                expect(layout.elevation(chunk)).toBe(0);
            }
            const mouth = sides.map((side) => [side, neighborOf(tunnel.first, side)] as const);
            const [way] = mouth.filter(([, beside]) => railwayEdge(seed, [tunnel.first, beside]) === 'mouth');
            expect(layout.edge(edgeKey(tunnel.first, way[0])).kind, `${seed}`).toBe('wide');
            expect(isOnLine(seed, way[1]), `${seed}`).toBe(true);
            const out = rooms.flatMap((chunk) =>
                sides.filter((side) => {
                    const beyond = neighborOf(chunk, side);
                    const isOut = !railTunnelAt(seed, beyond) && !homeStreetsAt(seed, beyond);
                    return isOut && layout.edge(edgeKey(chunk, side)).kind !== 'wall';
                }),
            );
            expect(out.length, `${seed}`).toBeGreaterThan(0);
            expect(wayFromHomeAt(seed, { x: tunnel.first.x + 0.5, z: tunnel.first.z + 0.5 })).toBe('city');
        }
    });
});
