import { walkedFor, whenIn } from '../words';

describe('the words of the card', () => {
    test('say how long a world was walked', () => {
        expect(walkedFor(40)).toBe('');
        expect(walkedFor(60)).toBe('1 minute');
        expect(walkedFor(3900)).toBe('1 hour 5 minutes');
    });

    test('say when it was left', () => {
        const now = new Date(2027, 0, 1, 12, 0);
        const at = (...parts: [number, number, number, number, number]) => whenIn(new Date(...parts).getTime(), now);
        expect(at(2027, 0, 1, 9, 5)).toBe('today, 09:05');
        expect(at(2026, 11, 31, 23, 50)).toBe('yesterday, 23:50');
        expect(at(2026, 11, 25, 14, 0)).toBe('25 December 2026, 14:00');
        expect(whenIn(new Date(2027, 0, 1, 9).getTime(), new Date(2027, 2, 1))).toBe('1 January, 09:00');
    });
});
