import { typedEntries, typedKeys } from '../../shared/objects';
import { archetypes, archetypeWeights } from '../archetypes';
import { meetingConfig, metOdds, zonesSuiting } from '../meetings';

const shareOf = (odds: Partial<Record<string, number>>, suits: (id: string) => boolean): number => {
    const entries = Object.entries(odds);
    const sum = (kept: typeof entries) => kept.reduce((total, [, weight]) => total + (weight ?? 0), 0);
    return sum(entries.filter(([id]) => suits(id))) / sum(entries);
};

describe('rooms that suit what they border', () => {
    test('no room is listed beside its own zone', () => {
        for (const id of typedKeys(archetypes)) expect(zonesSuiting(id)).not.toContain(archetypes[id].zone);
    });

    test('come up more beside it, and every other room still may', () => {
        const odds = archetypeWeights('cathedral');
        const beside = metOdds(odds, ['catacombs'], 0.2);
        const suits = (id: string) => id === 'crypt' || id === 'sacristy' || id === 'burntChapel' || id === 'batDome';
        expect(shareOf(beside, suits)).toBeGreaterThan(shareOf(odds, suits) * 2);
        expect(shareOf(beside, suits)).toBeLessThanOrEqual(meetingConfig.share + 1e-6);
        for (const [id, weight] of typedEntries(odds)) if (weight) expect(beside[id]).toBeGreaterThan(0);
    });

    test('come up no more where the world frays, nor beside a place none of them suits', () => {
        const odds = archetypeWeights('cathedral');
        expect(metOdds(odds, ['catacombs'], 0.9)).toBe(odds);
        expect(metOdds(odds, ['furnitureStore'], 0.2)).toBe(odds);
    });
});
