import { hurtLimits, Stamina, staminaLimits } from '../Stamina';

const run = (stamina: Stamina, running: boolean, seconds: number) => {
    for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += 1 / 60) stamina.update(running, 1 / 60);
};

describe('stamina', () => {
    test('runs freely for the first ten seconds', () => {
        const stamina = new Stamina();
        run(stamina, true, staminaLimits.runSeconds - 0.1);
        expect(stamina.winded).toBe(false);
    });

    test('is winded, and fully out of breath, after running over ten seconds straight', () => {
        const stamina = new Stamina();
        run(stamina, true, staminaLimits.runSeconds + 0.1);
        expect(stamina.winded).toBe(true);
        expect(stamina.breathlessness).toBeCloseTo(1, 1);
    });

    test('grows out of breath over a run, and settles once it stops', () => {
        const stamina = new Stamina();
        run(stamina, true, staminaLimits.runSeconds / 2);
        expect(stamina.breathlessness).toBeCloseTo(0.5, 1);
        run(stamina, false, 1);
        const settling = stamina.breathlessness;
        expect(settling).toBeLessThan(0.5);
        expect(settling).toBeGreaterThan(0);
        run(stamina, false, 10);
        expect(stamina.breathlessness).toBe(0);
    });

    test('a short break leaves the body as out of breath as the run made it', () => {
        const stamina = new Stamina();
        run(stamina, true, 6);
        run(stamina, false, 0.2);
        run(stamina, true, 1);
        expect(stamina.breathlessness).toBeGreaterThan(0.55);
    });

    test('breathes easier while it catches its breath, and settles after', () => {
        const stamina = new Stamina();
        run(stamina, true, staminaLimits.runSeconds + 0.1);
        const winded = stamina.breathlessness;
        run(stamina, false, staminaLimits.recoverSeconds / 2);
        const recovering = stamina.breathlessness;
        expect(recovering).toBeLessThan(winded);
        run(stamina, false, staminaLimits.recoverSeconds);
        expect(stamina.breathlessness).toBeLessThan(recovering);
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

    test('hurt, runs a shorter while, never breathes quite calmly, and heals', () => {
        const stamina = new Stamina();
        stamina.hurt(60);
        expect(stamina.hurting).toBe(1);
        run(stamina, true, hurtLimits.runSeconds + 0.1);
        expect(stamina.winded).toBe(true);
        run(stamina, false, 30);
        expect(stamina.winded).toBe(false);
        expect(stamina.breathlessness).toBeCloseTo(hurtLimits.breath, 1);
        run(stamina, false, 30);
        expect(stamina.hurting).toBe(0);
        run(stamina, true, staminaLimits.runSeconds - 0.5);
        expect(stamina.winded).toBe(false);
    });
});
