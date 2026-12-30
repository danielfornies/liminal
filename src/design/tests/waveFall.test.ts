import { advanceWaveFall, type UnderTheWave, type WaveFall, waveFallConfig, waveHanging } from '../waveFall';

const { grace, comes, safe, passes, breaks } = waveFallConfig;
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
    const held = after(comes.unfaced + 1, { isFaced: true }, coming);
    expect(held.state).toBe('comes');
    expect(held.come).toBeLessThan(0.15);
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

test('once it breaks there is no getting away', () => {
    const breaking = after(comes.unfaced + 1, {}, after(grace));
    expect(after(breaks + step, { isExposed: false, isFaced: true }, breaking).state).toBe('over');
});
