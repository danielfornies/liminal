import { waveFallConfig } from '../../design/waveFall';
import { WaveFalling } from '../WaveFalling';

const step = 0.05;

/** The wave let come in over somebody who never looks and never gets away, with what they see of it as it does. */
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
    const seen: Pick<WaveFalling, 'closes' | 'light' | 'isQuiet' | 'underFor'>[] = [];
    const { grace, comes, breaks, under } = waveFallConfig;
    for (let t = 0; t < grace + comes.unfaced + breaks + under + 1; t += step) {
        wave.update({ deltaSeconds: step, isDue: true, isExposed: true, isFaced: false });
        const { closes, light, isQuiet, underFor } = wave;
        seen.push({ closes, light, isQuiet, underFor });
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
    const quiet = before.filter(({ isQuiet }) => isQuiet).length * step;
    expect(quiet).toBeCloseTo(waveFallConfig.quiet, 0);
    expect(before.at(-1)?.isQuiet).toBe(true);
});
