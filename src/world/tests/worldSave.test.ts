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
});
