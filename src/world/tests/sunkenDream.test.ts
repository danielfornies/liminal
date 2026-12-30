import { drownedConfig } from '../../design/drowned';
import { placeOf } from '../../design/journey';
import { sunkenConfig, sunkenSteps } from '../../design/sunkenDream';
import { SeededRandom } from '../../shared/random';
import { chunkOfKey } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave, type WorldSave } from '../worldSave';

const office = { zone: 'office', archetype: 'openPlan' } as const;
const school = { zone: 'school', archetype: 'classroomWing' } as const;
const desert = { zone: 'desert', archetype: 'dunes' } as const;

test('it goes through the places they saw most of that hold the sea, and ends in one that always did', () => {
    for (let seed = 1; seed < 20; seed++) {
        const steps = sunkenSteps([office, office, school, desert, desert, desert], new SeededRandom(seed));
        const zones = steps.map(({ zone }) => zone);
        expect(zones).toHaveLength(sunkenConfig.places + 1);
        expect(new Set(zones).size).toBe(zones.length);
        expect(zones).toEqual(expect.arrayContaining(['office', 'school']));
        expect(zones).not.toContain('desert');
        expect(sunkenConfig.last).toContain(zones.at(-1));
    }
});

const sunken = (): WorldSave => ({
    ...emptySave(),
    steps: [{ zone: 'office' }, { zone: 'hotel' }, { zone: 'metro' }, { zone: 'sewer' }],
    sunken: true,
});

test('the sea stands in it from the first rooms on, lower and lower, and home is dry', () => {
    const layout = new WorldLayout(12, sunken());
    void layout.exit;
    const { journey } = layout;
    const rooms = [...(journey?.places ?? [])]
        .filter(([, { deadEnd }]) => deadEnd === undefined)
        .map(([key]) => chunkOfKey(key))
        .map((chunk) => ({
            record: layout.commitInfo(chunk).record,
            along: (journey && placeOf(journey, chunk)?.along) ?? 0,
        }));
    const drowned = rooms.filter(({ record }) => record.drowned);
    expect(drowned.length / rooms.length).toBeGreaterThan(0.4);
    const level = (from: number, to: number) =>
        Math.max(
            ...drowned.filter(({ along }) => along >= from && along < to).map(({ record }) => record.drowned ?? 0),
        );
    expect(level(0, 6)).toBe(drownedConfig.depths[0]);
    expect(level(42, 60)).toBeLessThan(level(0, 6) / 2);
    expect(layout.commitInfo({ x: 0, z: 0 }).record.drowned).toBeUndefined();
});

test('it is still sunken when it is opened again', () => {
    expect(parseSave(JSON.parse(JSON.stringify(sunken()))).sunken).toBe(true);
    expect(parseSave(JSON.parse(JSON.stringify(emptySave()))).sunken).toBeUndefined();
});
