import { drownedConfig } from '../../design/drowned';
import { placeOf } from '../../design/journey';
import { chunkOfKey } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave, type WorldSave } from '../worldSave';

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
