import { RunKey, runKeyConfig } from '../RunKey';

const { tap, rests } = runKeyConfig;

describe('the run key', () => {
    test('tapped, sets off a jog that goes on by itself, and tapped again ends it', () => {
        const key = new RunKey();
        key.press(1);
        expect(key.release(1 + tap / 2)).toBe(true);
        expect(key.gaitAt(60, true)).toBe('jogging');
        key.press(60);
        expect(key.release(60 + tap / 2)).toBe(false);
        expect(key.gaitAt(61, true)).toBe('walking');
    });

    test('held, sprints until it is let go of, and goes on as before', () => {
        const key = new RunKey();
        key.press(1);
        expect(key.gaitAt(1 + tap / 2, true)).toBe('jogging');
        expect(key.gaitAt(1 + tap, true)).toBe('sprinting');
        key.release(4);
        expect(key.gaitAt(4.1, true)).toBe('walking');

        key.press(5);
        key.release(5.1);
        key.press(6);
        expect(key.gaitAt(7, true)).toBe('sprinting');
        key.release(7);
        expect(key.gaitAt(7.1, true)).toBe('jogging');
    });

    test('a jog outlasts a change of heading, but not standing still', () => {
        const key = new RunKey();
        key.press(0);
        key.release(0.1);
        expect(key.gaitAt(1, true)).toBe('jogging');
        key.gaitAt(1 + rests / 2, false);
        expect(key.gaitAt(1 + rests, true)).toBe('jogging');
        key.gaitAt(1 + rests * 2.5, false);
        expect(key.gaitAt(1 + rests * 3, true)).toBe('walking');
    });
});
