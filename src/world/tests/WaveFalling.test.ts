import type { MetTheWave } from '../../design/washedUp';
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
        wave.update({ deltaSeconds: step, isDue: true, isExposed: true, isFaced: true, inland: 0, isSeated: false });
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

test('it remembers how whoever it takes met it: how much of its way in they watched, and how far they got', () => {
    const { grace, comes, breaks, under } = waveFallConfig;
    const taking = (isFaced: boolean, pace: number) => {
        const takes: MetTheWave[] = [];
        const wave = new WaveFalling(false, {
            breaks: () => undefined,
            strikes: () => undefined,
            take: (met) => takes.push(met),
            pass: () => undefined,
            gone: () => undefined,
        });
        let inland = 3;
        for (let t = 0; t < grace + comes + breaks + under + 1; t += step) {
            if (wave.isComing && wave.underFor === undefined) inland += pace * step;
            const looks = wave.isComing ? isFaced : true;
            wave.update({ deltaSeconds: step, isDue: true, isExposed: true, isFaced: looks, inland, isSeated: false });
        }
        return takes;
    };
    const [stared, ran] = [taking(true, 0), taking(false, 1)];
    expect(stared).toHaveLength(1);
    expect(stared[0].watched).toBeCloseTo(1, 1);
    expect(stared[0].to).toBe(stared[0].from);
    expect(ran[0].watched).toBe(0);
    expect(ran[0].to - ran[0].from).toBeCloseTo(comes + breaks, 0);
});

test('it comes in one run, never drawing back and never by jerks', () => {
    const wave = new WaveFalling(false, {
        breaks: () => undefined,
        strikes: () => undefined,
        take: () => undefined,
        pass: () => undefined,
        gone: () => undefined,
    });
    const { grace, comes, over, breaks, shut } = waveFallConfig;
    const off: number[] = [];
    const come = (seconds: number, note: () => void) => {
        for (let t = 0; t < seconds; t += step) {
            wave.update({
                deltaSeconds: step,
                isDue: true,
                isExposed: true,
                isFaced: true,
                inland: 0,
                isSeated: false,
            });
            note();
        }
    };
    come(grace + comes - step, () => wave.come > 0 && off.push(wave.away));
    expect(off[0]).toBeGreaterThan(wave.hungAway * 0.99);
    expect(off.at(-1)).toBeLessThan(over.away * 1.1);
    expect(wave.overShore).toBeGreaterThan(0.95);
    const paces = off.slice(1).map((away, index) => (off[index] - away) / step);
    for (const [index, pace] of paces.entries()) {
        expect(pace).toBeGreaterThan(0);
        if (index > 0) expect(Math.abs(pace - paces[index - 1])).toBeLessThan(1.5);
    }
    // It breaks at the pace it came in at: nothing of it halts over the beach.
    const breaking = (over.away - shut.away) / breaks;
    expect(Math.abs(breaking - (paces.at(-1) ?? 0))).toBeLessThan(3);
    let lands = Number.NEGATIVE_INFINITY;
    come(breaks - step, () => {
        expect(wave.lands).toBeGreaterThan(lands);
        lands = wave.lands;
    });
});

test('it comes down short of whoever gets away as it comes, and they see it to the end', () => {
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
    const { grace, comes, passes, floods } = waveFallConfig;
    const stand = (seconds: number, isExposed: boolean, note: () => void = () => undefined) => {
        for (let t = 0; t < seconds; t += step) {
            wave.update({ deltaSeconds: step, isDue: true, isExposed, isFaced: true, inland: 0, isSeated: false });
            note();
        }
    };
    stand(grace + comes * 0.8, true);
    let before = wave.floods;
    stand(comes * 0.2 + 0.2, false, () => {
        expect(Math.abs(wave.floods - before)).toBeLessThan(0.08);
        before = wave.floods;
    });
    expect(wave.isPassing).toBe(true);
    expect(wave.isOver).toBe(false);
    expect(wave.lands).toBeLessThan(0);
    expect(wave.deep).toBe(floods.spent);
    stand(passes - 0.5, false, () => {
        expect(Math.abs(wave.floods - before)).toBeLessThan(0.08);
        before = wave.floods;
    });
    expect(wave.floods).toBeLessThan(0.05);
    stand(1, false);
    expect(wave.isOver).toBe(true);
    expect(told).toEqual(['passes', 'gone']);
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
