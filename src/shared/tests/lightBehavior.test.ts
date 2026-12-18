import { lightColor, lightLevel } from '../lightBehavior';

describe('lightLevel', () => {
    test('a steady light is always fully on', () => {
        expect(lightLevel({ kind: 'steady' }, 12.3, 5)).toBe(1);
    });

    test('a blinking light is on only for its duty', () => {
        const blink = { kind: 'blink', periodSeconds: 2, duty: 0.5 } as const;
        expect(lightLevel(blink, 0.5, 1)).toBeCloseTo(1);
        expect(lightLevel(blink, 1.5, 1)).toBe(0);
    });

    test('a pulsing light never drops below its minimum', () => {
        const pulse = { kind: 'pulse', periodSeconds: 3, minimum: 0.4 } as const;
        for (let seconds = 0; seconds < 6; seconds += 0.1) {
            expect(lightLevel(pulse, seconds, 9)).toBeGreaterThanOrEqual(0.4 - 1e-9);
        }
    });

    test('the same seed and time give the same level', () => {
        expect(lightLevel({ kind: 'flicker' }, 4.2, 77)).toBe(lightLevel({ kind: 'flicker' }, 4.2, 77));
    });
});

describe('lightColor', () => {
    test('a cycling light steps through its colours', () => {
        const cycle = { kind: 'cycle', periodSeconds: 1, colors: [0xff0000, 0x00ff00] } as const;
        const seen = new Set([0, 1, 2, 3].map((seconds) => lightColor(cycle, 0xffffff, seconds + 0.5, 3)));
        expect(seen).toEqual(new Set([0xff0000, 0x00ff00]));
    });

    test('other lights keep their colour', () => {
        expect(lightColor({ kind: 'buzz' }, 0x123456, 2, 1)).toBe(0x123456);
    });
});
