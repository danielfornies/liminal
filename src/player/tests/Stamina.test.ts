import { type Effort, hurtConfig, Stamina, staminaConfig } from '../Stamina';

const { runSeconds, tiresBelow, spentSeconds, recoverSeconds } = staminaConfig;
const frame = 1 / 60;

const spend = (stamina: Stamina, effort: Effort, seconds: number) => {
    for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += frame) stamina.update(effort, frame);
};

/** Seconds of running, however it is broken up, until the body can go no further. */
const secondsLeft = (stamina: Stamina): number => {
    let seconds = 0;
    while (!stamina.spent && seconds < 120) {
        stamina.update('running', frame);
        seconds += frame;
    }
    return seconds;
};

describe('stamina', () => {
    test('runs at full pace at first, then slower and slower, until it must stop', () => {
        const stamina = new Stamina();
        spend(stamina, 'running', runSeconds * (1 - tiresBelow) - 0.1);
        expect(stamina.vigour).toBe(1);
        spend(stamina, 'running', (runSeconds * tiresBelow) / 2);
        const tiring = stamina.vigour;
        expect(tiring).toBeLessThan(0.6);
        spend(stamina, 'running', (runSeconds * tiresBelow) / 4);
        expect(stamina.vigour).toBeLessThan(tiring);
        expect(stamina.spent).toBe(false);
        spend(stamina, 'running', (runSeconds * tiresBelow) / 4 + 0.2);
        expect(stamina.spent).toBe(true);
    });

    test('stands spent for a few seconds, however hard it is asked to run on, and is then still tired', () => {
        const stamina = new Stamina();
        secondsLeft(stamina);
        spend(stamina, 'running', spentSeconds - 0.1);
        expect(stamina.spent).toBe(true);
        spend(stamina, 'running', 0.2);
        expect(stamina.spent).toBe(false);
        expect(stamina.vigour).toBeLessThan(0.5);
        expect(secondsLeft(stamina)).toBeLessThan(runSeconds / 4);
    });

    test('running in bursts gives back next to nothing', () => {
        const stamina = new Stamina();
        let ran = 0;
        while (!stamina.spent && ran < 120) {
            spend(stamina, 'running', 2);
            spend(stamina, 'walking', 1);
            ran += 2;
        }
        expect(ran).toBeLessThanOrEqual(runSeconds + 2);
    });

    test.each(['walking', 'still'] as const)('comes back fresh in time, %s', (effort) => {
        const stamina = new Stamina();
        secondsLeft(stamina);
        spend(stamina, effort, recoverSeconds[effort] / 2);
        expect(secondsLeft(stamina)).toBeLessThan(runSeconds * 0.75);
        spend(stamina, effort, recoverSeconds[effort] + 3);
        expect(secondsLeft(stamina)).toBeCloseTo(runSeconds, 0);
    });

    test('comes back sooner standing still than walking', () => {
        const [walked, stood] = (['walking', 'still'] as const).map((effort) => {
            const stamina = new Stamina();
            spend(stamina, 'running', runSeconds * 0.8);
            spend(stamina, effort, 10);
            return secondsLeft(stamina);
        });
        expect(stood).toBeGreaterThan(walked * 1.4);
    });

    test('hurt, runs a shorter while, never breathes quite calmly, and heals', () => {
        const stamina = new Stamina();
        stamina.hurt(90);
        expect(stamina.hurting).toBe(1);
        expect(secondsLeft(stamina)).toBeCloseTo(runSeconds / hurtConfig.spending, 0);
        spend(stamina, 'still', 55);
        expect(stamina.breathlessness).toBeCloseTo(hurtConfig.breath, 1);
        spend(stamina, 'still', 40);
        expect(stamina.hurting).toBe(0);
        expect(secondsLeft(stamina)).toBeCloseTo(runSeconds, 0);
    });

    test('is out of breath as the run tells, gasping when spent, and breathes easier before the legs are fresh', () => {
        const stamina = new Stamina();
        spend(stamina, 'running', runSeconds / 2);
        expect(stamina.breathlessness).toBeCloseTo(0.5, 1);
        secondsLeft(stamina);
        expect(stamina.breathlessness).toBeCloseTo(1, 1);
        spend(stamina, 'still', 15);
        expect(stamina.breathlessness).toBeLessThan(0.4);
        expect(secondsLeft(stamina)).toBeLessThan(runSeconds * 0.8);
    });
});
