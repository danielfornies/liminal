import { freshDreamer } from '../../design/dreamer';
import { isSeen, mannerFor, type SignKind, sensingConfig, settlesAfter, signKinds } from '../../design/sensing';
import type { Dreamer } from '../../types/dreamer';
import type { Vec2 } from '../../types/geometry';
import { type Mood, moods } from '../../types/moods';
import { type Sensed, Sensing, type SensingState } from '../Sensing';
import type { FoundWay } from '../WayThrough';

/** Straight on along x for ten metres, out of the room at eight. */
const wayOn: FoundWay = {
    places: Array.from({ length: 34 }, (_, index) => [index * 0.3, 0, 0]),
    leaves: [8, 0],
};
const step = 0.1;

const answered = (...answers: ('opened' | 'passed')[]): Dreamer => ({
    ...freshDreamer(),
    knocks: answers.map((answer, index) => ({ door: `${index}`, answer })),
});

/** Someone in a place that has all of `has`, and what is given them. */
const someone = (has: readonly SignKind[] = signKinds, only?: SignKind) => {
    const given: { kind: string; at: number; from?: Vec2 }[] = [];
    let seconds = 0;
    const sensing = new Sensing(
        {
            has: (kind) => has.includes(kind),
            call: (_, from) => given.push({ kind: 'call', at: seconds, from }),
            knock: () => given.push({ kind: 'knock', at: seconds }),
            shutBehind: (sensed: Sensed) => given.push({ kind: 'shutBehind', at: seconds, from: sensed.heading }),
        },
        only,
    );
    const live = (length: number, state: Partial<SensingState> = {}) => {
        for (let passed = 0; passed < length; passed += step) {
            seconds += step;
            sensing.update({
                deltaSeconds: step,
                still: true,
                position: [0, 0],
                mood: 'serene',
                dreamer: freshDreamer(),
                way: () => wayOn,
                ...state,
            });
        }
    };
    return { sensing, given, live };
};

describe('keeping still to find the way', () => {
    test('shows nothing to someone who is on the move, or has only just sat down', () => {
        const { sensing, given, live } = someone();
        live(60, { still: false });
        live(sensingConfig.settles - 1);
        expect(sensing.signs).toEqual([]);
        expect(given).toEqual([]);
        live(2);
        expect(sensing.signs).toHaveLength(1);
    });

    test('draws the place back while they stay, and lets it come again', () => {
        const { sensing, live } = someone();
        live(12);
        expect(sensing.soundLeft).toBeCloseTo(mannerFor('serene', freshDreamer()).quiet, 5);
        live(sensingConfig.quietens + 1, { still: false });
        expect(sensing.soundLeft).toBe(1);
    });

    test('never shows a way that is not known', () => {
        for (const way of [() => undefined, () => 'looking' as const]) {
            const { sensing, given, live } = someone();
            live(90, { way });
            expect(sensing.signs).toEqual([]);
            expect(given).toEqual([]);
        }
    });

    test('shows the way in every mood, towards where it leaves the room, by one sign at a time', () => {
        for (const mood of moods) {
            const { sensing, given, live } = someone();
            live(sensingConfig.settles + 5, { mood });
            expect(sensing.signs, mood).toHaveLength(1);
            for (const { kind, from } of given) {
                if (kind === 'call') expect(from).toEqual(wayOn.leaves);
                if (kind === 'shutBehind') expect(from?.[0]).toBeCloseTo(1);
            }
            if (sensing.wind) expect(sensing.wind[0]).toBeCloseTo(1);
        }
    });

    test('has something to show wherever it is, though a place may have next to nothing', () => {
        for (const mood of moods) {
            const { sensing, given, live } = someone(['call']);
            live(sensingConfig.settles + 1, { mood });
            expect(sensing.signs, mood).toEqual(['call']);
            expect(given.map(({ kind }) => kind)).toEqual(['call']);
        }
    });

    test('draws them on from ahead in gentle places, and pushes from behind in dark ones', () => {
        const first = (mood: Mood) => {
            const { sensing, live } = someone();
            live(sensingConfig.settles + 1, { mood });
            return sensing.signs[0];
        };
        for (const mood of ['serene', 'hopeful', 'dreamy', 'curious', 'solitary', 'lonely', 'melancholy'] as const)
            expect(['wind', 'lamp', 'call'], mood).toContain(first(mood));
        for (const mood of ['creepy', 'menacing'] as const)
            expect(['shutBehind', 'lampsBehind'], mood).toContain(first(mood));
    });

    test('does not show it the same way twice running', () => {
        const { sensing, live } = someone();
        const shown = Array.from({ length: 4 }, () => {
            live(sensingConfig.settles + 1);
            const [sign] = sensing.signs;
            live(sensingConfig.outlasts + 1, { still: false });
            return sign;
        });
        for (const [index, sign] of shown.slice(1).entries()) expect(sign).not.toBe(shown[index]);
    });

    test('calls again for someone who stays, always from the same side, and at last shows them something', () => {
        const { sensing, given, live } = someone(['call', 'lamp'], undefined);
        live(sensingConfig.settles + sensingConfig.seesAfter + 30, { mood: 'lonely' });
        expect(given.length).toBeGreaterThan(2);
        expect(new Set(given.map(({ from }) => `${from}`)).size).toBe(1);
        const [least] = sensingConfig.again;
        for (const [index, { at }] of given.slice(1).entries()) expect(at - given[index].at).toBeGreaterThan(least - 1);
        expect(sensing.signs.some(isSeen)).toBe(true);
    });

    test('knocks ahead a moment after a door has shut behind them', () => {
        const { given, live } = someone(['shutBehind', 'knock']);
        live(sensingConfig.settles + sensingConfig.thenKnock + 1, { mood: 'creepy' });
        expect(given.map(({ kind }) => kind)).toEqual(['shutBehind', 'knock']);
        expect(given[1].at - given[0].at).toBeCloseTo(sensingConfig.thenKnock, 0);
    });

    test('sinks the lamps behind them, and leaves those ahead alone', () => {
        const { sensing, live } = someone(['lampsBehind']);
        live(sensingConfig.settles + sensingConfig.lamps.seconds + 1, { mood: 'menacing' });
        expect(sensing.lightLeftAt([-8, 3, 1])).toBeCloseTo(sensingConfig.lamps.least, 5);
        expect(sensing.lightLeftAt([8, 3, 1])).toBe(1);
        live(sensingConfig.outlasts + sensingConfig.lamps.seconds + 1, { still: false });
        expect(sensing.lightLeftAt([-8, 3, 1])).toBe(1);
    });

    test('stays long enough to be followed, and lets go where the way may turn', () => {
        const { sensing, live } = someone(['wind']);
        live(sensingConfig.settles + 2);
        live(4, { still: false, position: [2, 0] });
        expect(sensing.wind).toBeDefined();
        live(1, { still: false, position: [sensingConfig.shows, 0] });
        expect(sensing.wind).toBeUndefined();
        const { sensing: idle, live: idling } = someone(['wind']);
        idling(sensingConfig.settles + 2);
        idling(sensingConfig.outlasts + 1, { still: false });
        expect(idle.wind).toBeUndefined();
    });
});

describe('how someone has walked', () => {
    test('has even a gentle place push them, once they have fled', () => {
        const { sensing, live } = someone();
        live(sensingConfig.settles + 1, { dreamer: answered('passed', 'passed') });
        expect(['shutBehind', 'lampsBehind']).toContain(sensing.signs[0]);
    });

    test('brings it sooner to someone who opened the door that knocked', () => {
        expect(settlesAfter(answered('passed', 'opened'))).toBeLessThan(settlesAfter(freshDreamer()));
        expect(settlesAfter(answered('opened', 'passed'))).toBe(settlesAfter(freshDreamer()));
    });

    test('never leaves them without a sign', () => {
        for (const mood of moods)
            for (const dreamer of [freshDreamer(), answered('passed', 'passed', 'passed'), answered('opened')]) {
                const { signs, calls } = mannerFor(mood, dreamer);
                expect(signs).toContain('call');
                expect(calls.length).toBeGreaterThan(0);
            }
    });
});
