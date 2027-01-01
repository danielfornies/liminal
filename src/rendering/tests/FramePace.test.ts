import { describe, expect, it, vi } from 'vitest';
import { FramePace, paceConfig, periodOf } from '../FramePace';
import { KeptSharpness } from '../KeptSharpness';

const sixty = 1000 / 60;

const paceOn = (period: number, sharpness = 1) => {
    const heard = { resharpen: vi.fn(), trusted: vi.fn() };
    return { pace: new FramePace(period, sharpness, heard), heard };
};

/** Has frames come `gap` milliseconds apart for `seconds`, each keeping the page busy for `spent`. */
const run = (pace: FramePace, seconds: number, gap: number, spent: number, waiting = 0) => {
    for (let time = 0; time < seconds * 1000; time += gap) pace.note(gap, spent, waiting);
};

describe('the time for work that can wait', () => {
    it('is what the rest of the frame leaves', () => {
        const { pace } = paceOn(sixty);
        run(pace, 2, sixty, 9, 5);
        expect(pace.share(15)).toBeCloseTo((sixty * paceConfig.filled - 4) / 15, 2);
    });

    it('is never less than a share, or rooms would not come', () => {
        const { pace } = paceOn(sixty);
        run(pace, 2, 40, 38);
        expect(pace.share(15)).toBe(paceConfig.leastWork);
    });

    it('is no less a second on a fast screen that a frame cannot keep up with anyway', () => {
        const { pace } = paceOn(1000 / 120);
        run(pace, 2, sixty, 6);
        expect(pace.share(15)).toBeCloseTo((sixty * paceConfig.filled - 6) / 15, 2);
    });
});

describe('the size of the picture', () => {
    it('goes down a step at a time while the graphics card comes late', () => {
        const { pace, heard } = paceOn(sixty);
        run(pace, 30, 2 * sixty, 6);
        expect(heard.resharpen.mock.calls).toEqual([[0.85], [0.7]]);
    });

    it('stays where the page itself is what is slow', () => {
        const { pace, heard } = paceOn(sixty);
        run(pace, 30, 2 * sixty, 30);
        expect(heard.resharpen).not.toHaveBeenCalled();
    });

    it('stays through a hitch now and then, a page put away, and a fast screen drawn to at sixty', () => {
        const { pace, heard } = paceOn(1000 / 120);
        for (let round = 0; round < 60; round++) {
            run(pace, 1, sixty, 6);
            pace.note(200, 6, 0);
            pace.note(60_000, 6, 0);
        }
        expect(heard.resharpen).not.toHaveBeenCalled();
    });

    it('is trusted once, after keeping up for long enough', () => {
        const { pace, heard } = paceOn(sixty);
        run(pace, paceConfig.trustedAfter - 10, sixty, 6);
        expect(heard.trusted).not.toHaveBeenCalled();
        run(pace, 200, sixty, 6);
        expect(heard.trusted.mock.calls).toEqual([[1]]);
    });
});

it('reads the screen by the middle gap', () => {
    expect(periodOf([8.3, 8.4, 8.3, 40, 1])).toBe(8.3);
    expect(periodOf([])).toBeCloseTo(sixty);
});

describe('the sharpness kept from one dream to the next', () => {
    const day = 24 * 60 * 60 * 1000;
    const keep = (most = 1.4) => {
        const values = new Map<string, string>();
        const storage = {
            getItem: (key: string) => values.get(key) ?? null,
            setItem: (key: string, value: string) => void values.set(key, value),
        };
        return (now = 0) => new KeptSharpness(storage, most, () => now);
    };

    it('goes up a step a dream while the machine has time to spare', () => {
        const visit = keep();
        visit().keepsUp(1, true);
        expect(visit().value).toBe(1.2);
        visit().keepsUp(1.2, true);
        visit().keepsUp(1.4, true);
        expect(visit().value).toBe(1.4);
    });

    it('does not try again for a week what came late', () => {
        const visit = keep();
        visit().keepsUp(1, false);
        visit(day).keepsUp(1, true);
        expect(visit(day).value).toBe(1);
        visit(8 * day).keepsUp(1, true);
        expect(visit(8 * day).value).toBe(1.2);
    });

    it('goes back to the plain size once a dream was lost, to the smallest once the lightest was, and never past what a desktop asked for', () => {
        const visit = keep();
        visit().keepsUp(1, true);
        visit().fallBack(true);
        expect(visit().value).toBe(1);
        visit().fallBack(false);
        expect(visit().value).toBe(0.7);
        const desktop = keep(1);
        desktop().keepsUp(1, true);
        expect(desktop().value).toBe(1);
    });
});
