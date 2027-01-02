import { drownedConfig } from '../../design/drowned';
import { placeOf } from '../../design/journey';
import type { Mood } from '../../types/moods';
import { chunkOfKey } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

/** The rooms of a dream past its last shore, as they are built once the bay there has had this mood. */
const pastTheShore = (seed: number, mood: Mood) => {
    // How much of it drowns goes by which places lie there, so the worlds are ones that later editions never lay again.
    const save = { ...emptySave(), preset: 'lastTrain' as const, wave: 1, journey: 54 as const };
    const layout = new WorldLayout(seed, save);
    void layout.exit;
    const { journey } = layout;
    const { bays = [] } = journey?.bays ?? {};
    const last = bays.length - 1;
    layout.save.bayMoods = { [last]: mood };
    const rooms = [...(journey?.places ?? [])]
        .filter(([, { along }]) => along > bays[last].to)
        .sort(([, a], [, b]) => a.along - b.along)
        .filter((_, index) => index % 9 === 0);
    return rooms.map(([key]) => {
        const chunk = chunkOfKey(key);
        const { record, edges } = layout.commitInfo(chunk);
        return { record, edges, along: (journey && placeOf(journey, chunk)?.along) ?? 0, past: bays[last].to };
    });
};

test('a black wave leaves the sea in the rooms past the last shore, lower the further on', () => {
    for (const seed of [1, 4]) {
        const rooms = pastTheShore(seed, 'menacing');
        const drowned = rooms.filter(({ record }) => record.drowned);
        expect(drowned.length / rooms.length).toBeGreaterThan(0.3);
        const [first, last] = [drowned[0], drowned[drowned.length - 1]];
        expect(first.record.drowned).toBeGreaterThan(last.record.drowned ?? 0);
        expect(last.record.drowned).toBeGreaterThanOrEqual(drownedConfig.depths[drownedConfig.depths.length - 1]);
    }
});

test('any other wave leaves them dry', () => {
    expect(pastTheShore(1, 'serene').some(({ record }) => record.drowned)).toBe(false);
});
