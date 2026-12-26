import { describe, expect, test } from 'vitest';
import { typedEntries, typedKeys } from '../../shared/objects';
import type { Dreamer } from '../../types/dreamer';
import { type ZoneId } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { dreamerConfig, freshDreamer, leaningOf } from '../dreamer';
import { dreamtStretch } from '../dreamtJourney';
import { familyOddsAt, journeyPlan } from '../journey';
import { moodConfig } from '../moods';
import { type FamilyId, regionConfig } from '../worldConfig';
import { fleeing } from './dreamtWalk';

const facing = (): Dreamer => ({
    ...freshDreamer(),
    knocks: [0, 1, 2, 3].map((index) => ({ door: `h:${index}:0`, answer: 'opened' })),
    looked: { tender: 60 },
    lingering: 200,
});

/** How much of a family's places lean dark: the share of its wings' odds that are creepy, eerie or menacing. */
const darkness = (family: FamilyId): number => {
    const zones = typedEntries(regionConfig.families[family].zones);
    const total = zones.reduce((sum, [, weight = 0]) => sum + weight, 0);
    const darkShare = (zone: ZoneId) => {
        const odds = moodConfig.zones[zone];
        const all = Object.values(odds).reduce((sum: number, value) => sum + (value ?? 0), 0);
        return ((odds.creepy ?? 0) + (odds.eerie ?? 0) + (odds.menacing ?? 0)) / all;
    };
    return zones.reduce((sum, [zone, weight = 0]) => sum + weight * darkShare(zone), 0) / total;
};

describe('the way ahead, chosen as the dream is walked', () => {
    test('a dreamer who leans nowhere walks the journey the rules laid', () => {
        const ruled = journeyPlan(90210).stretches.map(({ family }) => family);
        const layout = new WorldLayout(90210, emptySave());
        void layout.exit;
        for (const { x, z } of journeyPlan(90210).spine)
            expect(layout.dreamAhead({ x: Math.floor(x), z: Math.floor(z) })).toBe(false);
        expect(layout.save.stretches?.map(({ family }) => family)).toEqual(ruled.slice(1));
        expect(journeyPlan(90210).stretches.map(({ family }) => family)).toEqual(ruled);
    });

    test('one who flees is led into darker places than one who faces what knocks', () => {
        const darker = (dreamer: Dreamer) => {
            let sum = 0;
            for (let seed = 1; seed <= 40; seed++) {
                new WorldLayout(seed, emptySave());
                const ruled = journeyPlan(seed).stretches[3].family;
                sum += darkness(dreamtStretch(seed, 3, familyOddsAt(seed, 3), ruled, leaningOf(dreamer)).family);
            }
            return sum;
        };
        expect(darker(fleeing())).toBeGreaterThan(darker(facing()) * 1.2);
    });

    test('within a family, the themes that suit the leaning come up more', () => {
        const { themes } = dreamtStretch(5, 3, { depths: 1 }, 'depths', leaningOf(fleeing()));
        const { themes: faced } = dreamtStretch(5, 3, { depths: 1 }, 'depths', leaningOf(facing()));
        expect(themes).toBeDefined();
        expect(faced).toBeDefined();
        expect(themes).not.toEqual(faced);
    });

    test('however hard the dream leans, every theme of every family still comes up', () => {
        const [lowest, highest] = dreamerConfig.choosing.themes;
        for (const dreamer of [fleeing(), facing()]) {
            for (const family of typedKeys(regionConfig.families)) {
                const { themes = {} } = dreamtStretch(5, 3, { [family]: 1 }, family, leaningOf(dreamer));
                for (const [zone, weight = 1] of typedEntries(themes)) {
                    expect(weight, `${family} ${zone}`).toBeGreaterThanOrEqual(lowest);
                    expect(weight, `${family} ${zone}`).toBeLessThanOrEqual(highest);
                }
            }
        }
    });
});
