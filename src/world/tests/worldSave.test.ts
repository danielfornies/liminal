import { emptySave, parseSave } from '../worldSave';

describe('worldSave', () => {
    test('keeps whether the player has woken, home through the exit', () => {
        for (const awake of [true, false]) {
            const save = { ...emptySave(), escaped: { seconds: 60, places: 4 }, awake };
            expect(parseSave(JSON.parse(JSON.stringify(save))).awake).toBe(awake);
        }
        expect(parseSave({ ...emptySave(), awake: 'yes' }).awake).toBeUndefined();
    });

    test('keeps whether the player has gone out through the front door', () => {
        const save = { ...emptySave(), escaped: { seconds: 60, places: 4 }, awake: true, wentOut: true as const };
        expect(parseSave(JSON.parse(JSON.stringify(save))).wentOut).toBe(true);
        expect(parseSave({ ...emptySave(), wentOut: 'yes' }).wentOut).toBeUndefined();
    });

    test('keeps the preset a world was made with; worlds that drift name none', () => {
        expect(parseSave({ ...emptySave(), preset: 'greyHours' }).preset).toBe('greyHours');
        expect(parseSave({ ...emptySave(), preset: 'drift' }).preset).toBeUndefined();
        expect(parseSave({ ...emptySave(), preset: 'nowhere' }).preset).toBeUndefined();
    });

    test('keeps the mood of each place, and reads one this build does not know as none', () => {
        const chunks = {
            '1,0': { zone: 'office', archetype: 'openOffice', variant: 0, mood: 'eerie' },
            '2,0': { zone: 'office', archetype: 'openOffice', variant: 0, mood: 'giddy' },
        };
        const parsed = parseSave({ ...emptySave(), chunks });
        expect(parsed.chunks['1,0'].mood).toBe('eerie');
        expect(parsed.chunks['2,0']).toBeDefined();
        expect(parsed.chunks['2,0'].mood).toBeUndefined();
    });

    test('keeps what the architect reshaped, less anything but keys', () => {
        const edits = { chunks: ['1,-3', 4], edges: ['v:1:-3'] };
        expect(parseSave({ ...emptySave(), edits }).edits).toEqual({ chunks: ['1,-3'], edges: ['v:1:-3'] });
        expect(parseSave({ ...emptySave(), edits: { chunks: ['1,-3'] } }).edits).toEqual({
            chunks: ['1,-3'],
            edges: [],
        });
        expect(parseSave(emptySave()).edits).toBeUndefined();
    });

    test('keeps how often each uneasy moment has played, less what it does not know', () => {
        const unease = { runner: 1, glimpse: 2, roar: 3, swell: -1 };
        expect(parseSave({ ...emptySave(), unease }).unease).toEqual({ runner: 1, glimpse: 2 });
        expect(parseSave(emptySave()).unease).toBeUndefined();
    });

    test('keeps the places of a custom dream, in place of any preset, and drops those the game no longer has', () => {
        const steps = [
            { zone: 'spa', archetype: 'grandPool' },
            { zone: 'nowhere' },
            { zone: 'desert' },
            { zone: 'office', archetype: 'grandPool' },
        ];
        const save = parseSave({ ...emptySave(), preset: 'greyHours', steps });
        expect(save.steps).toEqual([{ zone: 'spa', archetype: 'grandPool' }, { zone: 'desert' }]);
        expect(save.preset).toBeUndefined();
        expect(parseSave({ ...emptySave(), steps: [{ zone: 'nowhere' }] }).steps).toBeUndefined();
    });
});
