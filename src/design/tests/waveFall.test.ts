import {
    advanceWaveFall,
    heartbeatsUnder,
    type UnderTheWave,
    type WaveFall,
    waveFallConfig,
    waveHanging,
} from '../waveFall';

const { grace, patience, comes, passes, breaks, under: held } = waveFallConfig;
const step = 0.25;

const under = (how: Partial<UnderTheWave> = {}): UnderTheWave => ({
    deltaSeconds: step,
    isDue: true,
    isExposed: true,
    isFaced: true,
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
