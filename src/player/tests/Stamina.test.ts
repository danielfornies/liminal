import { Stamina, staminaLimits } from '../Stamina';

const run = (stamina: Stamina, running: boolean, seconds: number) => {
    for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += 1 / 60) stamina.update(running, 1 / 60);
};

describe('stamina', () => {
    test('runs freely for the first ten seconds', () => {
        const stamina = new Stamina();
        run(stamina, true, staminaLimits.runSeconds - 0.1);
        expect(stamina.winded).toBe(false);
    });

    test('is winded once, after running over ten seconds straight', () => {
        const stamina = new Stamina();
        const winded: number[] = [];
        stamina.onWinded = (seconds) => winded.push(seconds);
        run(stamina, true, staminaLimits.runSeconds + 0.1);
        expect(stamina.winded).toBe(true);
        run(stamina, true, 1);
        expect(winded).toEqual([staminaLimits.recoverSeconds]);
    });

    test('a break in the run starts the count again', () => {
        const stamina = new Stamina();
        run(stamina, true, 8);
        run(stamina, false, 0.2);
        run(stamina, true, 8);
        expect(stamina.winded).toBe(false);
    });

    test('catches its breath after five seconds, then counts from nothing', () => {
        const stamina = new Stamina();
        run(stamina, true, staminaLimits.runSeconds + 0.1);
        run(stamina, true, staminaLimits.recoverSeconds - 0.1);
        expect(stamina.winded).toBe(true);
        run(stamina, true, 0.2);
        expect(stamina.winded).toBe(false);
        expect(stamina.runningSeconds).toBeLessThan(1);
    });
});
