import { seaLockConfig } from '../../design/seaLock';
import { type BasinFlow, LockBasin } from '../LockBasin';

const frame = 1 / 30;

/** Seconds until `basin` is `done`, or 40 where it never is; `watch` sees each frame. */
const runFor = (basin: LockBasin, flow: BasinFlow, done: () => boolean, watch?: () => void): number => {
    let seconds = 0;
    while (!done() && seconds < 40) {
        basin.update(frame, flow);
        seconds += frame;
        watch?.();
    }
    return seconds;
};

describe('LockBasin', () => {
    it('drains a full chamber in the time it takes to watch it go, and never owes any water', () => {
        const basin = new LockBasin();
        let last = basin.level;
        const seconds = runFor(
            basin,
            'draining',
            () => basin.level < 0.012,
            () => {
                expect(Math.min(...basin.depth)).toBeGreaterThanOrEqual(0);
                expect(basin.level).toBeLessThanOrEqual(last + 1e-4);
                last = basin.level;
            },
        );
        expect(seconds).toBeGreaterThan(10);
        expect(seconds).toBeLessThan(24);
    });

    it('opens a whirl over the drain that turns one way round it', () => {
        const basin = new LockBasin();
        runFor(basin, 'draining', () => basin.level < 1.2);
        const [x, z] = seaLockConfig.drain.at;
        expect(basin.depthAt([x, z])).toBeLessThan(basin.level * 0.4);
        let turning = 0;
        for (let cell = 0; cell < basin.depth.length; cell++) {
            const column = cell % basin.columns;
            const row = Math.floor(cell / basin.columns);
            const dx = ((column + 0.5) / basin.columns) * 3 - 1.5 - x;
            const dz = ((row + 0.5) / basin.rows) * 4.2 - 2.1 - z;
            if (Math.hypot(dx, dz) < 0.9) turning += dx * basin.alongZ[cell] - dz * basin.alongX[cell];
        }
        expect(turning).toBeGreaterThan(0);
    });

    it('fills from its pipes to the ceiling, and no higher', () => {
        const basin = new LockBasin();
        basin.fill(0);
        const seconds = runFor(basin, 'filling', () => basin.level > seaLockConfig.height - 0.06);
        expect(seconds).toBeGreaterThan(9);
        expect(seconds).toBeLessThan(20);
        expect(Math.max(...basin.depth)).toBeLessThanOrEqual(seaLockConfig.height + 1e-4);
    });

    it('keeps the water it has while a body wades through it', () => {
        const basin = new LockBasin();
        basin.fill(0.8);
        for (let seconds = 0; seconds < 3; seconds += frame)
            basin.update(frame, 'still', { at: [0, Math.sin(seconds * 2)], velocity: [0, 2 * Math.cos(seconds * 2)] });
        expect(basin.level).toBeCloseTo(0.8, 2);
        expect(Math.max(...basin.depth)).toBeGreaterThan(0.805);
    });
});
