import { leadingLightConfig } from '../../design/leadingLight';
import type { Vec2 } from '../../types/geometry';
import { LeadingLight, type LeadingState } from '../LeadingLight';

const { lostAfter, brighter, comes, swells } = leadingLightConfig;
const lamp: Vec2 = [4, 4];

/** Walks on for `seconds`, and tells the most and the least light the lamp at `at` gives in the last swell. */
const walk = (light: LeadingLight, seconds: number, state: Partial<LeadingState> = {}, at = lamp) => {
    const seen: number[] = [];
    for (let passed = 0; passed < seconds; passed += 0.1) {
        light.update({ deltaSeconds: 0.1, walking: true, room: '0,0', along: 5, lamp: () => lamp, ...state });
        if (passed > seconds - swells) seen.push(light.liftAt([at[0], 2, at[1]]));
    }
    return { most: Math.max(...seen), least: Math.min(...seen) };
};

describe('the light over the way on', () => {
    test('burns as ever for someone who gets on', () => {
        const light = new LeadingLight();
        for (let along = 0; along < 20; along++) expect(walk(light, 12, { along }).most).toBe(1);
    });

    test('burns brighter, and never dimmer, once someone has walked long and got no further', () => {
        const light = new LeadingLight();
        expect(walk(light, lostAfter - 1).most).toBe(1);
        const { most, least } = walk(light, comes + 2 * swells);
        expect(most).toBeGreaterThan(1 + brighter * 0.9);
        expect(least).toBeGreaterThan(1);
        expect(light.liftAt([9, 2, 9])).toBe(1);
    });

    test('says nothing to someone who stands and looks', () => {
        expect(walk(new LeadingLight(), lostAfter * 3, { walking: false }).most).toBe(1);
    });

    test('comes at once for someone who keeps still and asks for it, and goes when they no longer do', () => {
        const light = new LeadingLight();
        const still = { walking: false, asked: true };
        expect(walk(light, comes + 2 * swells, still).most).toBeGreaterThan(1 + brighter * 0.9);
        expect(walk(light, comes + swells + 1, { asked: false }).most).toBe(1);
    });

    test('goes back to itself once they are further along', () => {
        const light = new LeadingLight();
        walk(light, lostAfter + 20);
        expect(walk(light, comes + swells + 1, { along: 6 }).most).toBe(1);
    });

    test('moves to the next room with them', () => {
        const light = new LeadingLight();
        walk(light, lostAfter + 20);
        const next: Vec2 = [20, 4];
        walk(light, 3 * comes + swells, { room: '1,0', lamp: () => next });
        expect(light.liftAt([lamp[0], 2, lamp[1]])).toBe(1);
        expect(light.liftAt([next[0], 2, next[1]])).toBeGreaterThan(1);
    });

    test('waits for the way on foot to be found, and then shows it', () => {
        const light = new LeadingLight();
        expect(walk(light, lostAfter + 20, { lamp: () => 'looking' }).most).toBe(1);
        expect(walk(light, comes + 2 * swells).most).toBeGreaterThan(1);
    });
});
