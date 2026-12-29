import { describe, expect, test } from 'vitest';
import { type ChunkCoordinates, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { parseSteps } from '../dreamSteps';
import { isOneHall, longAisleConfig, longAislesAt } from '../longAisles';

const around: ChunkCoordinates[] = Array.from({ length: 24 * 20 }, (_, index) => ({
    x: (index % 24) - 14,
    z: Math.floor(index / 24) - 14,
}));

describe('halls of the mainframe that run on', () => {
    const steps = parseSteps('mainframe,mainframe,mainframe').steps;
    const layout = new WorldLayout(7, { ...emptySave(), steps });
    const inHall = around.filter((chunk) => layout.zoneOf(chunk) === 'mainframe' && longAislesAt(7, chunk));

    test('hold their own rooms, and rooms that climb out of them', () => {
        const own = new Set<string>(Object.keys(longAisleConfig.rooms));
        const rooms = inHall.map((chunk) => layout.commitInfo(chunk).record.archetype as string);
        const climbing = ['stairHall', 'spiralHall'];
        expect(rooms.filter((room) => !own.has(room) && !climbing.includes(room))).toEqual([]);
        expect(rooms.filter((room) => room === 'longAisles').length / rooms.length).toBeGreaterThan(0.6);
    });

    test('have nothing between one room and the next, and rows that all run one way', () => {
        let met = 0;
        for (const chunk of inHall)
            for (const side of sides) {
                const next = neighborOf(chunk, side);
                if (layout.zoneOf(next) !== 'mainframe' || !isOneHall(7, [chunk, next])) continue;

                expect(longAislesAt(7, next)).toBe(longAislesAt(7, chunk));
                const { shape, rise } = layout.commitInfo(chunk).edges[side];
                if (rise === 0 && shape.kind === 'open') met++;
            }
        expect(met).toBeGreaterThan(60);
    });

    test('are laid in no world planned before them', () => {
        const older = new WorldLayout(9, { ...emptySave(), journey: 35 });
        expect(around.filter((chunk) => older.zoneOf(chunk) && longAislesAt(9, chunk))).toEqual([]);
    });
});
