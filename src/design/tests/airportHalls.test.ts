import { describe, expect, test } from 'vitest';
import { type ChunkCoordinates, type Side, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { airportConfig, airportPlaceAt, airportSide, isField } from '../airportHalls';
import { isConnector } from '../archetypes';
import { parseSteps } from '../dreamSteps';

const around: ChunkCoordinates[] = Array.from({ length: 24 * 24 }, (_, index) => ({
    x: (index % 24) - 18,
    z: Math.floor(index / 24) - 36,
}));

describe('the airport', () => {
    const { steps } = parseSteps('office,airport,airport,parking');
    const layout = new WorldLayout(7, { ...emptySave(), steps });
    const rooms = around
        .filter((chunk) => layout.zoneOf(chunk) === 'airport')
        .map((chunk) => ({ chunk, info: layout.commitInfo(chunk) }));

    test('has every row it is laid in, each of its own rooms', () => {
        expect(rooms.length).toBeGreaterThan(100);
        for (const row of airportConfig.rows) {
            const laid = rooms.filter(({ chunk }) => airportPlaceAt(7, chunk).row === row);
            const own = Object.keys(airportConfig.rooms[row]);
            expect(laid.length, row).toBeGreaterThan(8);
            expect(
                laid.filter(({ info }) => own.includes(info.record.archetype)).length / laid.length,
                row,
            ).toBeGreaterThan(0.7);
        }
    });

    test('looks out on its field through glass, the same from both sides', () => {
        let panes = 0;
        for (const { chunk, info } of rooms)
            for (const side of sides) {
                if (airportSide(info, side) !== 'glass') continue;

                panes++;
                const beyond = layout.commitInfo(neighborOf(chunk, side));
                const back = sides.find((each): each is Side => {
                    const next = neighborOf(beyond.coordinates, each);
                    return next.x === chunk.x && next.z === chunk.z;
                });
                expect(back && airportSide(beyond, back)).toBe('glass');
            }
        expect(panes).toBeGreaterThan(20);
    });

    test('has no stair out on the field from one airport to the next', () => {
        const stairs = rooms.filter(({ chunk, info }) => {
            const { row } = airportPlaceAt(7, chunk);
            const isAmong = sides.every((side) => info.edges[side].neighbor.zone === 'airport');
            return isAmong && !['concourse', 'gates'].includes(row) && isConnector(info.record.archetype);
        });
        expect(stairs.map(({ chunk }) => `${chunk.x},${chunk.z}`)).toEqual([]);
        expect(rooms.some(({ info }) => isField(info.record.archetype))).toBe(true);
    });

    test('is laid in no world planned before it', () => {
        const older = new WorldLayout(7, { ...emptySave(), journey: 56 });
        expect(around.filter((chunk) => older.zoneOf(chunk) === 'airport')).toEqual([]);
    });
});
