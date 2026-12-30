import {
    advanceWaveFall,
    heartbeatsUnder,
    type UnderTheWave,
    type WaveFall,
    waveFallConfig,
    waveHanging,
} from '../waveFall';

const { grace, comes, heedless, safe, passes, breaks, under: held } = waveFallConfig;
const step = 0.25;

const under = (how: Partial<UnderTheWave> = {}): UnderTheWave => ({
    deltaSeconds: step,
    isDue: true,
    isExposed: true,
    isFaced: false,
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
    expect(after(grace + 1).state).toBe('comes');
    expect(after(grace * 4, { isDue: false }).state).toBe('hangs');
    expect(after(grace * 4, { isExposed: false }).state).toBe('hangs');
});

test('it comes on behind a back, and hardly at all while it is looked at', () => {
    const coming = after(grace);
    expect(after(comes.unfaced + 1, {}, coming).state).toBe('breaks');
    const stared = after(comes.unfaced + 1, { isFaced: true }, coming);
    expect(stared.state).toBe('comes');
    expect(stared.come).toBeLessThan(0.15);
});

test('near enough, it stops minding whether it is looked at', () => {
    const near: WaveFall = { state: 'comes', come: heedless[1], seconds: 0, safeFor: 0 };
    const [stared, ignored] = [true, false].map((isFaced) => after(2, { isFaced }, near).come);
    expect(stared).toBeCloseTo(ignored);
    expect(after(comes.unfaced * 0.3, { isFaced: true }, near).state).toBe('breaks');
});

test('whoever gets away from the shore in time hears it go over, and it is done', () => {
    const near = after(comes.unfaced * 0.8, {}, after(grace));
    const away = after(safe + step, { isExposed: false }, near);
    expect(away.state).toBe('passes');
    expect(after(passes + 1, { isExposed: false }, away).state).toBe('over');
    expect(after(500, {}, after(passes + 1, {}, away)).state).toBe('over');
});

test('a step back out into the open finds it no further off than it was', () => {
    const near = after(comes.unfaced * 0.6, {}, after(grace));
    const out = after(safe / 2, { isExposed: false }, near);
    expect(out.come).toBe(near.come);
    expect(after(step, {}, out).come).toBeGreaterThan(near.come);
});

test('once it breaks there is no getting away, and they are under it a long while before it has them', () => {
    const breaking = after(comes.unfaced + 1, {}, after(grace));
    const struck = after(breaks + step, { isExposed: false, isFaced: true }, breaking);
    expect(struck.state).toBe('under');
    expect(after(held / 2, {}, struck).state).toBe('under');
    expect(after(held + step, {}, struck).state).toBe('over');
});

test('under it their heart races, slows and stops before the end', () => {
    const gaps = heartbeatsUnder.slice(1).map((beat, index) => beat - heartbeatsUnder[index]);
    for (const [index, gap] of gaps.slice(1).entries()) expect(gap).toBeGreaterThan(gaps[index]);
    expect(heartbeatsUnder.at(-1)).toBeLessThan(held - 1);
});
