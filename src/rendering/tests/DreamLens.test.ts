import { DreamLens, dreamLensConfig } from '../DreamLens';

const { plausible, strangest } = dreamLensConfig.nearer;
/** How many times nearer the middle of the view comes at a bend. */
const nearerAt = (bend: number) => 1 / (1 - bend);

describe('DreamLens', () => {
    test('begins as the place has it, and never past the strangest', () => {
        expect(nearerAt(new DreamLens().update(0, 'serene', 0))).toBeCloseTo(plausible);
        expect(nearerAt(new DreamLens().update(0, 'menacing', 3))).toBeCloseTo(strangest);
    });

    test('deepens so slowly that no second of it shows, and eases again after', () => {
        const lens = new DreamLens();
        let bend = lens.update(0, 'serene', 0);
        const play = (seconds: number, dread: number) => {
            let most = 0;
            for (let second = 0; second < seconds; second++) {
                const next = lens.update(1, 'serene', dread);
                most = Math.max(most, Math.abs(nearerAt(next) - nearerAt(bend)));
                bend = next;
            }
            return most;
        };
        expect(play(90, 1)).toBeLessThan(0.006);
        expect(nearerAt(bend)).toBeCloseTo(strangest, 2);
        play(90, 0);
        expect(nearerAt(bend)).toBeCloseTo(plausible, 2);
    });
});
