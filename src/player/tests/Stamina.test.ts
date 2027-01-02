import type { Effort } from '../../types/gait';
import { hurtConfig, Stamina, staminaConfig } from '../Stamina';

const { spentIn, jog, tiresBelow, spentSeconds, recoverSeconds } = staminaConfig;
const sprintSeconds = spentIn.sprinting;
const jogSeconds = spentIn.jogging * (1 - jog.until);
const frame = 1 / 60;

const spend = (stamina: Stamina, effort: Effort, seconds: number, slope = 0) => {
    for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += frame) stamina.update(effort, frame, slope);
};

/** Seconds of sprinting, however it is broken up, until the body can go no further. */
const secondsLeft = (stamina: Stamina): number => {
    let seconds = 0;
    while (!stamina.spent && seconds < 120) {
        stamina.update('sprinting', frame);
        seconds += frame;
    }
    return seconds;
};

describe('stamina', () => {
    test('runs at full pace at first, then slower and slower, until it must stop', () => {
        const stamina = new Stamina();
        spend(stamina, 'sprinting', sprintSeconds * (1 - tiresBelow) - 0.1);
        expect(stamina.vigour).toBe(1);
        spend(stamina, 'sprinting', (sprintSeconds * tiresBelow) / 2);
        const tiring = stamina.vigour;
        expect(tiring).toBeLessThan(0.6);
        spend(stamina, 'sprinting', (sprintSeconds * tiresBelow) / 4);
        expect(stamina.vigour).toBeLessThan(tiring);
        expect(stamina.spent).toBe(false);
        spend(stamina, 'sprinting', (sprintSeconds * tiresBelow) / 4 + 0.2);
        expect(stamina.spent).toBe(true);
    });

    test('stands spent for a few seconds, however hard it is asked to run on, and is then still tired', () => {
        const stamina = new Stamina();
        secondsLeft(stamina);
        spend(stamina, 'sprinting', spentSeconds - 0.1);
        expect(stamina.spent).toBe(true);
        spend(stamina, 'sprinting', 0.2);
        expect(stamina.spent).toBe(false);
        expect(stamina.vigour).toBeLessThan(0.5);
        expect(secondsLeft(stamina)).toBeLessThan(sprintSeconds / 4);
    });

    test('sprinting in bursts gives back next to nothing', () => {
        const stamina = new Stamina();
        let ran = 0;
        while (!stamina.spent && ran < 120) {
            spend(stamina, 'sprinting', 2);
            spend(stamina, 'walking', 1);
            ran += 2;
        }
        expect(ran).toBeLessThanOrEqual(sprintSeconds + 2);
    });

    test.each(['walking', 'still'] as const)('comes back fresh in time, %s', (effort) => {
        const stamina = new Stamina();
        secondsLeft(stamina);
        spend(stamina, effort, recoverSeconds[effort] / 2);
        expect(secondsLeft(stamina)).toBeLessThan(sprintSeconds * 0.75);
        spend(stamina, effort, recoverSeconds[effort] + 3);
        expect(secondsLeft(stamina)).toBeCloseTo(sprintSeconds, 0);
    });

    test('comes back sooner standing still than walking', () => {
        const [walked, stood] = (['walking', 'still'] as const).map((effort) => {
            const stamina = new Stamina();
            spend(stamina, 'sprinting', sprintSeconds * 0.8);
            spend(stamina, effort, 10);
            return secondsLeft(stamina);
        });
        expect(stood).toBeGreaterThan(walked * 1.4);
    });

    test('hurt, runs a shorter while, never breathes quite calmly, and heals', () => {
        const stamina = new Stamina();
        stamina.hurt(90);
        expect(stamina.hurting).toBe(1);
        expect(secondsLeft(stamina)).toBeCloseTo(sprintSeconds / hurtConfig.spending, 0);
        spend(stamina, 'still', 55);
        expect(stamina.breathlessness).toBeCloseTo(hurtConfig.breath, 1);
        spend(stamina, 'still', 40);
        expect(stamina.hurting).toBe(0);
        expect(secondsLeft(stamina)).toBeCloseTo(sprintSeconds, 0);
    });

    test('is out of breath as the run tells, gasping when spent, and breathes easier before the legs are fresh', () => {
        const stamina = new Stamina();
        spend(stamina, 'sprinting', sprintSeconds / 2);
        expect(stamina.breathlessness).toBeCloseTo(0.5, 1);
        secondsLeft(stamina);
        expect(stamina.breathlessness).toBeCloseTo(1, 1);
        spend(stamina, 'still', 15);
        expect(stamina.breathlessness).toBeLessThan(0.4);
        expect(secondsLeft(stamina)).toBeLessThan(sprintSeconds * 0.8);
    });

    test('a jog lasts for more than a minute, then eases into a walk and never stops the body', () => {
        const stamina = new Stamina();
        expect(jogSeconds).toBeGreaterThan(60);
        spend(stamina, 'jogging', jogSeconds * 0.6);
        expect(stamina.ease).toBe(1);
        spend(stamina, 'jogging', jogSeconds * 0.3);
        expect(stamina.ease).toBeLessThan(0.6);
        expect(stamina.gaitFor('jogging')).toBe('jogging');
        spend(stamina, 'jogging', jogSeconds * 0.1 + 0.1);
        expect(stamina.gaitFor('jogging')).toBe('walking');
        expect(stamina.spent).toBe(false);
        expect(secondsLeft(stamina)).toBeCloseTo(sprintSeconds * jog.until, 0);
    });

    test('walked off, it can jog again, but not at once', () => {
        const stamina = new Stamina();
        spend(stamina, 'jogging', jogSeconds + 0.1);
        spend(stamina, 'walking', 5);
        expect(stamina.gaitFor('jogging')).toBe('walking');
        spend(stamina, 'walking', recoverSeconds.walking * (jog.again - jog.until));
        expect(stamina.gaitFor('jogging')).toBe('jogging');
        expect(stamina.ease).toBe(1);
    });

    test('a jog breathes deep but never gasps', () => {
        const stamina = new Stamina();
        spend(stamina, 'jogging', jogSeconds);
        expect(stamina.breathlessness).toBeGreaterThan(0.4);
        expect(stamina.breathlessness).toBeLessThan(0.65);
    });

    test('tires sooner uphill, hardly going gently down, and a walk up gives nothing back but takes nothing', () => {
        const leftAfterJog = (slope: number) => {
            const stamina = new Stamina();
            spend(stamina, 'jogging', 30, slope);
            return secondsLeft(stamina);
        };
        expect(leftAfterJog(0.15)).toBeLessThan(leftAfterJog(0) * 0.8);
        expect(leftAfterJog(-0.1)).toBeGreaterThan(sprintSeconds * 0.9);
        const climber = new Stamina();
        spend(climber, 'sprinting', sprintSeconds / 2);
        spend(climber, 'walking', 300, 0.3);
        expect(secondsLeft(climber)).toBeCloseTo(sprintSeconds / 2, 0);
    });
});
