import { greatWaveConfig } from '../greatWave';
import {
    advanceWaveFall,
    crestThrown,
    currentUnder,
    heartbeatsUnder,
    spentWaterAt,
    type UnderTheWave,
    type WaveFall,
    waveFallConfig,
    waveFills,
    waveHanging,
    whiteWaterAt,
} from '../waveFall';

const { grace, patience, comes, passes, breaks, under: held } = waveFallConfig;
const step = 0.25;

const under = (how: Partial<UnderTheWave> = {}): UnderTheWave => ({
    deltaSeconds: step,
    isDue: true,
    isExposed: true,
    isFaced: true,
    isSeated: false,
    inland: 0,
    ...how,
});

/** The wave after so many seconds of standing to it so. */
const after = (seconds: number, how: Partial<UnderTheWave> = {}, from: WaveFall = waveHanging()): WaveFall =>
    Array.from({ length: Math.round(seconds / step) }).reduce<WaveFall>(
        (wave) => advanceWaveFall(wave, under(how)),
        from,
    );

test('it hangs there long enough to be seen for what it is, and never comes where it is not due', () => {
    expect(after(grace - 1).state).toBe('hangs');
    expect(after(patience * 2, { isDue: false }).state).toBe('hangs');
    expect(after(patience * 2, { isExposed: false }).state).toBe('hangs');
});

test('it sets out as they stare at it, and in the end however they stand', () => {
    expect(after(grace + 1).state).toBe('comes');
    const turned = after(grace + 1, { isFaced: false });
    expect(turned.state).toBe('hangs');
    expect(after(step, {}, turned).state).toBe('comes');
    expect(after(patience + 1, { isFaced: false }).state).toBe('comes');
});

test('once it has set out nothing they do holds it', () => {
    const coming = after(grace);
    for (const isFaced of [true, false])
        for (const isExposed of [true, false])
            expect(after(comes / 2, { isFaced, isExposed }, coming).come).toBeCloseTo(0.5, 1);
    expect(after(comes + 1, {}, coming).state).toBe('breaks');
});

test('whoever is gone from the shore as it lands hears it go over, and it is done', () => {
    const away = after(comes + step, { isExposed: false }, after(grace));
    expect(away.state).toBe('passes');
    expect(after(passes + 1, { isExposed: false }, away).state).toBe('over');
    expect(after(500, {}, after(passes + 1, {}, away)).state).toBe('over');
});

test('whoever comes back out before then is there when it does', () => {
    const near = after(comes * 0.8, { isExposed: false }, after(grace));
    expect(near.state).toBe('comes');
    expect(after(comes * 0.2 + 1, {}, near).state).toBe('breaks');
});

test('once it breaks there is no getting away, and they are under it a long while before it has them', () => {
    const breaking = after(comes + step, {}, after(grace));
    const struck = after(breaks + step, { isExposed: false }, breaking);
    expect(struck.state).toBe('under');
    expect(after(held / 2, {}, struck).state).toBe('under');
    expect(after(held + step, {}, struck).state).toBe('over');
});

test('under it their heart races, slows and stops before the end', () => {
    const gaps = heartbeatsUnder.slice(1).map((beat, index) => beat - heartbeatsUnder[index]);
    for (const [index, gap] of gaps.slice(1).entries()) expect(gap).toBeGreaterThan(gaps[index]);
    expect(heartbeatsUnder.at(-1)).toBeLessThan(held - 1);
});

test('its crest falls ever faster until it lands, and stays down', () => {
    const { at } = waveFallConfig.throws;
    const falls = Array.from({ length: 11 }, (_, index) => crestThrown((index / 10) * at));
    const paces = falls.slice(1).map((thrown, index) => thrown - falls[index]);
    for (const [index, pace] of paces.slice(1).entries()) expect(pace).toBeGreaterThan(paces[index]);
    expect(falls.at(-1)).toBe(1);
    expect(crestThrown(1)).toBe(1);
});

test('the white water closes on them from both sides as it strikes, without ever halting', () => {
    const shares = Array.from({ length: 41 }, (_, index) => index / 40);
    const fronts = shares.map(whiteWaterAt);
    for (const [index, { foot, burst }] of fronts.slice(1).entries()) {
        expect(foot.away).toBeLessThan(fronts[index].foot.away);
        if (shares[index] > waveFallConfig.throws.at) expect(burst.away).toBeGreaterThan(fronts[index].burst.away);
        if (shares[index + 1] < waveFallConfig.throws.at) expect(burst.high).toBe(0);
    }
    expect(fronts.at(-1)?.foot.away).toBeCloseTo(0);
    expect(fronts.at(-1)?.burst.away).toBeCloseTo(0);
    expect(Math.max(...fronts.map(({ burst }) => burst.high))).toBeGreaterThan(waveFallConfig.white.burst.stands * 0.8);
});

test('before whoever got away it loses way until it stops short of them, stands, and draws back', () => {
    const { short, within, stands } = waveFallConfig.white.reaches;
    const every = 0.5;
    const off = Array.from({ length: passes / every + 1 }, (_, index) => spentWaterAt(index * every).foot);
    const paces = off.slice(1).map(({ away }, index) => (off[index].away - away) / every);
    for (const [index, pace] of paces.slice(1).entries()) expect(pace).toBeLessThanOrEqual(paces[index] + 1e-9);
    expect(Math.min(...off.map(({ away }) => away))).toBeCloseTo(short);
    expect(spentWaterAt(within + stands / 2).foot.away).toBeCloseTo(short);
    expect(paces.at(-1)).toBeLessThan(0);
    expect(off.at(-1)?.high).toBe(0);
    expect(spentWaterAt(passes).splash.high).toBe(0);
});

test('under it the water spends all its way, hangs still, and draws back slower than it came', () => {
    const { spent, back } = waveFallConfig.currents;
    expect(currentUnder(0)).toBe(1);
    expect(currentUnder(spent - 1e-6)).toBeCloseTo(0);
    expect(currentUnder(spent)).toBeCloseTo(0);
    expect(currentUnder(held)).toBeCloseTo(-back);
    expect(spent).toBeLessThan(held);
});

test('it fills more of the view all the way in, and its crest never leaves the sight of someone who looks up at it a little', () => {
    const { height, away } = greatWaveConfig.stances[greatWaveConfig.stances.length - 1];
    const fills = Array.from({ length: 21 }, (_, index) => Math.atan(waveFills(height / away, index / 20)));
    for (const [index, filled] of fills.slice(1).entries()) expect(filled).toBeGreaterThan(fills[index]);
    expect(fills[20] - fills[0]).toBeGreaterThan(Math.PI / 10);
    expect(fills[20]).toBeLessThan(Math.PI / 3);
});
