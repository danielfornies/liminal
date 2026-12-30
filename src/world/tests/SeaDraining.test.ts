import { describe, expect, test } from 'vitest';
import { drainConfig } from '../../design/draining';
import { drownedConfig } from '../../design/drowned';
import { SeaDraining } from '../SeaDraining';
import { emptySave, parseSave } from '../worldSave';

const door: [number, number] = [4, 2];

describe('the sea let out by a door that knocked', () => {
    test('it sinks slowly by a whole reach of the walk, and goes out by that door until it has', () => {
        const save = emptySave();
        const sea = new SeaDraining(save);
        sea.update(100);
        expect(sea.sunk).toBe(0);
        expect(sea.letOut(door)).toBe(true);
        sea.update(drainConfig.seconds / 2);
        expect(sea.sunk).toBeCloseTo(drainConfig.byKnock / 2);
        expect(sea.toGo).toBeCloseTo(0.5);
        expect(sea.by).toEqual(door);
        sea.update(drainConfig.seconds);
        expect(sea.sunk).toBeCloseTo(drainConfig.byKnock);
        expect(sea.by).toBeUndefined();
    });

    test('each reach of the walk is a door or less from the next, and enough doors empty the deepest', () => {
        const { depths } = drownedConfig;
        for (const [index, depth] of depths.slice(1).entries())
            expect(depths[index] - depth).toBeLessThanOrEqual(drainConfig.byKnock + 1e-9);

        const sea = new SeaDraining(emptySave());
        let doors = 0;
        while (sea.letOut(door)) doors++;
        sea.update(1000);
        expect(doors).toBe(depths.length);
        expect(sea.sunk).toBeGreaterThan(depths[0]);
        expect(sea.isLeft).toBe(false);
    });

    test('a dream come back to is found as far drained as it was left', () => {
        const save = emptySave();
        new SeaDraining(save).letOut(door);
        const kept = parseSave(JSON.parse(JSON.stringify(save)));
        expect(new SeaDraining(kept).sunk).toBeCloseTo(drainConfig.byKnock);
        expect(parseSave({ ...emptySave(), drained: 'all of it' }).drained).toBeUndefined();
    });
});
