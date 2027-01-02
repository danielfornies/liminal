import { describe, expect, test } from 'vitest';
import { type ChunkCoordinates, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { parseSteps } from '../dreamSteps';
import { metroLineConfig, metroPlaceAt, metroSwing, metroWay, walkSwing } from '../metroLines';

const around: ChunkCoordinates[] = Array.from({ length: 24 * 24 }, (_, index) => ({
    x: (index % 24) - 14,
    z: Math.floor(index / 24) - 18,
}));

describe('the lines of the metro', () => {
    const { steps } = parseSteps('metro,metro,metro');
    const layout = new WorldLayout(7, { ...emptySave(), steps });
    const inMetro = around.filter((chunk) => layout.zoneOf(chunk) === 'metro');

    test('hold tunnels, and stations every so far along, with their rooms behind', () => {
        const rooms = inMetro.map((chunk) => ({
            part: metroPlaceAt(7, chunk).part,
            archetype: layout.commitInfo(chunk).record.archetype as string,
        }));
        for (const [part, room] of [
            ['tunnel', 'metroTunnel'],
            ['platform', 'metroPlatform'],
        ] as const) {
            const laid = rooms.filter((found) => found.part === part);
            expect(laid.length).toBeGreaterThan(10);
            expect(laid.filter(({ archetype }) => archetype === room).length / laid.length).toBeGreaterThan(0.6);
        }
        const behind = new Set<string>(Object.keys(metroLineConfig.rooms.behind));
        expect(rooms.some(({ part, archetype }) => part === 'behind' && behind.has(archetype))).toBe(true);
    });

    test('run on from room to room with nothing between, but where the journey keeps two stretches apart, and swing by no step', () => {
        let [met, through] = [0, 0];
        for (const chunk of inMetro)
            for (const side of sides) {
                const next = neighborOf(chunk, side);
                if (layout.zoneOf(next) !== 'metro' || metroWay(7, [chunk, next]) !== 'through') continue;

                const { shape, rise } = layout.commitInfo(chunk).edges[side];
                if (rise !== 0) continue;

                met++;
                if (shape.kind === 'open') through++;
                if (side !== 'e' && side !== 's') continue;

                const [here, there] = [metroPlaceAt(7, chunk), metroPlaceAt(7, next)];
                expect(metroSwing(7, here, 16)).toBeCloseTo(metroSwing(7, there, 0), 5);
            }
        expect(through).toBeGreaterThan(100);
        expect(through / met).toBeGreaterThan(0.85);
    });

    test('have long passages behind them, each one way on from station to station', () => {
        const walks = inMetro.filter((chunk) => metroPlaceAt(7, chunk).part === 'walk');
        expect(walks.length).toBeGreaterThan(20);
        const rooms = walks.map((chunk) => layout.commitInfo(chunk).record.archetype as string);
        const laid = Object.keys(metroLineConfig.rooms.walk);
        expect(rooms.filter((room) => laid.includes(room)).length / rooms.length).toBeGreaterThan(0.8);
        for (const room of laid) expect(rooms).toContain(room);

        let [met, through] = [0, 0];
        for (const chunk of walks)
            for (const side of ['e', 's'] as const) {
                const next = neighborOf(chunk, side);
                const isOn = walks.some(({ x, z }) => x === next.x && z === next.z);
                if (!isOn || metroWay(7, [chunk, next]) !== 'through') continue;

                expect(walkSwing(7, metroPlaceAt(7, chunk), 16)).toBeCloseTo(walkSwing(7, metroPlaceAt(7, next), 0), 5);
                const { shape, rise } = layout.commitInfo(chunk).edges[side];
                if (rise !== 0) continue;

                met++;
                if (shape.kind === 'open') through++;
            }
        expect(met).toBeGreaterThan(8);
        expect(through / met).toBeGreaterThan(0.8);
    });

    test('have no long passages in a world planned before those', () => {
        const older = new WorldLayout(9, { ...emptySave(), journey: 54 });
        expect(around.filter((chunk) => older.zoneOf(chunk) && metroPlaceAt(9, chunk).part === 'walk')).toEqual([]);
    });

    test('are laid in no world planned before them', () => {
        const older = new WorldLayout(7, { ...emptySave(), journey: 37 });
        expect(around.filter((chunk) => older.zoneOf(chunk) === 'metro')).toEqual([]);
    });
});
