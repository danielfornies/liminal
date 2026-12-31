import { waveFallConfig } from '../../design/waveFall';
import { WaveFalling } from '../WaveFalling';

const step = 0.05;

/** The wave let come in over somebody who stares at it and never gets away, with what they see of it as it does. */
const taken = () => {
    const told: string[] = [];
    const say = (what: string) => () => {
        told.push(what);
    };
    const wave = new WaveFalling(false, {
        breaks: say('breaks'),
        strikes: say('strikes'),
        take: say('takes'),
        pass: say('passes'),
        gone: say('gone'),
    });
    const seen: Pick<WaveFalling, 'closes' | 'light' | 'isQuiet' | 'underFor' | 'pours' | 'floods'>[] = [];
    const { grace, comes, breaks, under } = waveFallConfig;
    for (let t = 0; t < grace + comes + breaks + under + 1; t += step) {
        wave.update({ deltaSeconds: step, isDue: true, isExposed: true, isFaced: true });
        const { closes, light, isQuiet, underFor, pours, floods } = wave;
        seen.push({ closes, light, isQuiet, underFor, pours, floods });
    }
    return { told, seen };
};

test('its crest comes down and never goes back up, quiet once, before it strikes and has them', () => {
    const { told, seen } = taken();
    expect(told).toEqual(['breaks', 'strikes', 'takes']);
    const before = seen.slice(
        0,
        seen.findIndex(({ underFor }) => underFor !== undefined),
    );
    for (const [index, { closes, light }] of before.slice(1).entries()) {
        expect(closes).toBeGreaterThanOrEqual(before[index].closes);
        expect(light).toBeLessThanOrEqual(before[index].light + 1e-9);
        expect(closes - before[index].closes).toBeLessThan(0.05);
    }
    expect(before.at(-1)?.closes).toBeGreaterThan(0.95);
    expect(before.at(-1)?.pours).toBe(1);
    expect(before.find(({ closes }) => closes > 0)?.pours).toBe(0);
    const quiet = before.filter(({ isQuiet }) => isQuiet).length * step;
    expect(quiet).toBeCloseTo(waveFallConfig.quiet, 0);
    expect(before.at(-1)?.isQuiet).toBe(true);
});

test('it comes in one run, never drawing back and never by jerks', () => {
    const wave = new WaveFalling(false, {
        breaks: () => undefined,
        strikes: () => undefined,
        take: () => undefined,
        pass: () => undefined,
        gone: () => undefined,
    });
    const { grace, comes, over } = waveFallConfig;
    const off: number[] = [];
    for (let t = 0; t < grace + comes - step; t += step) {
        wave.update({ deltaSeconds: step, isDue: true, isExposed: true, isFaced: true });
        if (wave.come > 0) off.push(wave.away);
    }
    expect(off[0]).toBeGreaterThan(wave.hungAway * 0.99);
    expect(off.at(-1)).toBeLessThan(over.away * 1.1);
    expect(wave.overShore).toBeGreaterThan(0.95);
    const paces = off.slice(1).map((away, index) => (off[index] - away) / step);
    for (const [index, pace] of paces.entries()) {
        expect(pace).toBeGreaterThan(0);
        if (index > 0) expect(Math.abs(pace - paces[index - 1])).toBeLessThan(1.5);
    }
});

test('the sea it drew out is back round them before it strikes, and is not there before it is near', () => {
    const { seen } = taken();
    const before = seen.filter(({ underFor }) => underFor === undefined);
    for (const [index, { floods }] of before.slice(1).entries()) {
        const rises = floods - before[index].floods;
        if (floods > 0 && before[index].closes <= 1) expect(rises).toBeLessThan(0.08);
        expect(rises).toBeGreaterThanOrEqual(-1e-9);
        if (floods === 1) break;
    }
    expect(before.find(({ closes }) => closes > 0.01)?.floods).toBeLessThan(0.35);
    expect(before.find(({ pours }) => pours > 0.9)?.floods).toBe(1);
});
