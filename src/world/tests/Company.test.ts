import { describe, expect, test } from 'vitest';
import { statueConfig } from '../../design/dreamerStatue';
import { Company, type CompanyState } from '../Company';

const { still, warming, fading } = statueConfig.beside;

const room = () => {
    const company = new Company();
    const run = (seconds: number, state: Partial<CompanyState> = {}) => {
        for (let t = 0; t < seconds; t += 0.05)
            company.update({ deltaSeconds: 0.05, position: [4, 4], beside: true, quiet: true, ...state });
    };
    return { company, run };
};

describe('a room with someone beside the statue', () => {
    test('does nothing at all for a while, then warms', () => {
        const { company, run } = room();
        run(still - 0.5);
        expect(company.warmth).toBe(0);
        expect(company.holds).toBe(true);
        run(warming / 2);
        expect(company.warmth).toBeGreaterThan(0.2);
        expect(company.isWarmed).toBe(false);
        run(warming);
        expect(company.warmth).toBe(1);
        expect(company.isWarmed).toBe(true);
    });

    test('waits for an uneasy moment to be over first', () => {
        const { company, run } = room();
        run(still * 3, { quiet: false });
        expect(company.warmth).toBe(0);
    });

    test('stays warm while they are in it, and lets go once they have left', () => {
        const { company, run } = room();
        run(still + warming + 1);
        run(30, { beside: false, quiet: false, position: [14, 4] });
        expect(company.warmth).toBe(1);
        run(fading + 1, { beside: false, quiet: false, position: [20, 4] });
        expect(company.warmth).toBe(0);
        expect(company.holds).toBe(false);
        expect(company.isWarmed).toBe(false);
    });

    test('cools again round someone who gets up too soon', () => {
        const { company, run } = room();
        run(still + warming / 2);
        run(fading, { beside: false, quiet: false });
        expect(company.warmth).toBe(0);
    });
});
