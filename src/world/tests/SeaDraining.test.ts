import { describe, expect, test } from 'vitest';
import { drainConfig, drying, floodingConfig } from '../../design/draining';
import { drownedConfig } from '../../design/drowned';
import { worldConfig } from '../../design/worldConfig';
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

/** Takes the sea on for so many seconds, a frame at a time, and gives how far it has sunk at each. */
const passing = (sea: SeaDraining, seconds: number): number[] =>
    Array.from({ length: Math.round(seconds * 30) }, () => {
        sea.update(1 / 30);
        return sea.sunk;
    });

describe('the sea come back into the rooms', () => {
    const { comes, stands, goes, by, over } = floodingConfig;
    const [reach] = drownedConfig.depths.slice(2);

    test('it rises, stands, and goes out as far as it came, and nothing of it is kept', () => {
        const save = emptySave();
        const sea = new SeaDraining(save);
        expect(sea.comeBack(door, reach)).toBe(true);
        expect(sea.comeBack(door, reach)).toBe(false);
        const rising = passing(sea, comes);
        expect(Math.min(...rising)).toBeCloseTo(-by, 1);
        expect(sea.draws?.pace).toBeLessThan(0);
        passing(sea, stands + goes + 8);
        expect(sea.isBack).toBe(false);
        expect(sea.draws).toBeUndefined();
        expect(sea.sunk).toBeCloseTo(0);
        expect(save.drained).toBeUndefined();
    });

    test('it never rises over the eyes of someone who crouches, in the deepest room near', () => {
        for (const deepest of drownedConfig.depths) {
            const sea = new SeaDraining(emptySave());
            if (!sea.comeBack(door, deepest)) continue;

            const highest = deepest - Math.min(...passing(sea, comes + stands));
            expect(highest).toBeLessThan(worldConfig.crouch.eyeHeight);
            expect(highest).toBeLessThanOrEqual(over + 1e-9);
        }
        expect(new SeaDraining(emptySave()).comeBack(door, drownedConfig.depths[0])).toBe(false);
    });

    test('it moves without a jerk, and settles', () => {
        const sea = new SeaDraining(emptySave());
        sea.comeBack(door, reach);
        const levels = passing(sea, comes + stands + goes + 30);
        for (const [index, level] of levels.slice(1).entries())
            expect(Math.abs(level - levels[index])).toBeLessThan(0.004);
        expect(levels.at(-1)).toBe(levels.at(-60));
    });

    test('the walls stay wet as high as it stood, and dry from there down', () => {
        const save = emptySave();
        const sea = new SeaDraining(save);
        expect(sea.wet).toBe(0);
        sea.letOut(door);
        passing(sea, drainConfig.seconds);
        const { wet } = sea;
        expect(wet).toBeGreaterThan(drainConfig.byKnock * 0.7);
        passing(sea, 20);
        expect(sea.wet).toBeCloseTo(wet - 20 * drying.pace, 1);
        passing(sea, drainConfig.byKnock / drying.pace);
        expect(sea.wet).toBeCloseTo(0);
    });
});

test('no current ever starts, stops or turns at once, whatever sets it going', () => {
    const sea = new SeaDraining(emptySave());
    const other: [number, number] = [20, 3];
    const paces: number[] = [0];
    const goesOn = (seconds: number) => {
        for (let frame = 0; frame < seconds * 30; frame++) {
            const before = sea.draws;
            sea.update(1 / 30);
            // It dies away at one door before it runs to another.
            if (before && sea.draws && before.to !== sea.draws.to) expect(before.pace).toBeCloseTo(0, 2);
            paces.push(sea.draws?.pace ?? 0);
        }
    };
    sea.comeBack(door, 0.5);
    goesOn(8);
    sea.letOut(other);
    goesOn(9);
    sea.letOut(door);
    goesOn(80);
    for (const [index, pace] of paces.slice(1).entries())
        expect(Math.abs(pace - paces[index])).toBeLessThanOrEqual(drainConfig.gathers / 30 + 1e-9);
    expect(Math.min(...paces)).toBeLessThan(-0.1);
    expect(Math.max(...paces)).toBeGreaterThan(0.2);
    expect(sea.draws).toBeUndefined();
});
