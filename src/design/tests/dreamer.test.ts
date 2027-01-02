import { describe, expect, test } from 'vitest';
import { typedEntries } from '../../shared/objects';
import { type ChunkCoordinates, sides, zoneIds } from '../../types/world';
import { chunkOfKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { archetypeWeights } from '../archetypes';
import { dreamerConfig, echoOf, fade, freshDreamer, hasteOf, leaningOf, strangeningOf, tintOf } from '../dreamer';
import { homeStreetsAt, journeyPlan } from '../journey';
import { dreamtWingMood, leanedRoomOdds, moodConfig, tintedTraits, wingMood } from '../moods';

/** A dreamer who has walked past four knocking doors in a row and stared at dreadful things. */
const fleeing = () => ({
    ...freshDreamer(),
    knocks: ['passed', 'passed', 'passed', 'passed'].map((answer, index) => ({
        door: `h:${index}:0`,
        answer: answer as 'passed',
    })),
    looked: { dreadful: 60 },
});

describe('the dreamer', () => {
    test('a dream not yet walked leans nowhere, and one walked hard leans as far as it goes', () => {
        expect(leaningOf(freshDreamer()).strength).toBe(0);
        const leaning = leaningOf(fleeing());
        expect(leaning.strength).toBeCloseTo(dreamerConfig.most);
        expect(leaning.moods.creepy ?? 0).toBeGreaterThan(leaning.moods.serene ?? 0);
    });

    test('the latest knock counts most, and time spent fades', () => {
        const opened = { door: 'a', answer: 'opened' as const };
        const passed = { door: 'b', answer: 'passed' as const };
        const lately = leaningOf({ ...freshDreamer(), knocks: [passed, opened] });
        expect(lately.moods.hopeful ?? 0).toBeGreaterThan(lately.moods.eerie ?? 0);

        const dreamer = { ...freshDreamer(), rushing: 100, looked: { tender: 30 } };
        fade(dreamer, dreamerConfig.fadeSeconds);
        expect(dreamer.rushing).toBeCloseTo(100 / Math.E);
        expect(dreamer.looked.tender).toBeCloseTo(30 / Math.E);
    });

    test('takes a sprint for flight anywhere, and a jog only where the place is dark', () => {
        expect(hasteOf('jogging', 'serene')).toBe(0);
        expect(hasteOf('jogging', 'creepy')).toBeGreaterThan(0);
        expect(hasteOf('sprinting', 'serene')).toBeGreaterThan(hasteOf('jogging', 'creepy'));
        expect(hasteOf('walking', 'menacing')).toBe(0);
    });

    test('leaves in the house the tones held longest over the whole walk, and how it was mostly walked', () => {
        expect(echoOf(freshDreamer())).toEqual({ tones: [] });
        const dreamer = {
            ...fleeing(),
            beheld: { tender: 30, dreadful: 200, wondrous: 5, sombre: 80 },
            rushing: dreamerConfig.perSign.rushing * 2,
        };
        expect(echoOf(dreamer)).toEqual({ tones: ['dreadful', 'sombre', 'tender'], knocks: 'passed', pace: 'rushing' });
        const opened = { door: 'a', answer: 'opened' as const };
        const still = { ...freshDreamer(), knocks: [opened, opened], lingering: dreamerConfig.perSign.lingering * 2 };
        expect(echoOf(still)).toEqual({ tones: [], knocks: 'opened', pace: 'lingering' });
        const strayed = { entrance: 'b', answer: 'strayed' as const };
        const doll = { kind: 'thing', id: 'doll' } as const;
        const wandered = { ...freshDreamer(), ways: [strayed, strayed], stared: [{ motif: doll, seconds: 30 }] };
        expect(echoOf(wandered)).toEqual({ tones: [], ways: 'strayed', kept: doll });
        const glanced = { ...freshDreamer(), stared: [{ motif: doll, seconds: dreamerConfig.echo.kept - 1 }] };
        expect(echoOf(glanced)).toEqual({ tones: [] });
    });

    test('grows stranger for a dreamer who flees and stares at dread, plainer for one who opens and holds tender things', () => {
        const [fewest, most] = dreamerConfig.strangening.odds;
        expect(strangeningOf(freshDreamer())).toEqual({ odds: 1 });
        const fled = strangeningOf(fleeing());
        expect(fled.odds).toBeGreaterThan(1);
        expect(fled.odds).toBeLessThanOrEqual(most);
        expect(fled.held).toBe('dreadful');

        const opened = { door: 'a', answer: 'opened' as const };
        const facing = strangeningOf({ ...freshDreamer(), knocks: [opened, opened, opened], looked: { tender: 200 } });
        expect(facing.odds).toBeLessThan(1);
        expect(facing.odds).toBeGreaterThanOrEqual(fewest);
        expect(facing.held).toBe('tender');
        expect(strangeningOf({ ...freshDreamer(), looked: { wondrous: 5 } }).held).toBeUndefined();
    });

    test('colours every place ahead towards the mood it leans to most, at most part of the way', () => {
        expect(tintOf(leaningOf(freshDreamer()))).toBeUndefined();
        const tint = tintOf(leaningOf(fleeing()));
        expect(tint).toEqual({ mood: 'creepy', share: dreamerConfig.tint });

        const { serene, creepy } = moodConfig.traits;
        expect(tintedTraits('serene')).toBe(serene);
        expect(tintedTraits('creepy', tint)).toBe(creepy);
        const tinted = tintedTraits('serene', tint);
        expect(tinted.lamps).toBeCloseTo((serene.lamps + creepy.lamps) / 2);
        expect(tinted.unease).toBeCloseTo((serene.unease + creepy.unease) / 2);
        expect(tinted.strangeness).toBe(serene.strangeness);
        expect(tinted.weather.clear).toBeCloseTo(((serene.weather.clear ?? 1) + (creepy.weather.clear ?? 1)) / 2);
    });

    test('a wing keeps its own mood where the dream leans nowhere, and never takes one its zone cannot have', () => {
        const leaning = leaningOf(fleeing());
        let turned = 0;
        for (let x = 0; x < 60; x++) {
            const at = { x: x * 3, z: 7 };
            expect(dreamtWingMood(5, at, 'office', false, leaningOf(freshDreamer()))).toBe(
                wingMood(5, at, 'office', false),
            );
            const dreamt = dreamtWingMood(5, at, 'field', false, leaning);
            expect(['creepy', 'eerie', 'menacing', wingMood(5, at, 'field', false)]).toContain(dreamt);
            if (dreamt !== wingMood(5, at, 'field', false)) turned++;
        }
        expect(turned).toBeGreaterThan(5);
    });

    test('leans each zone towards the rooms that suit the dream, but never so far that one is all but lost', () => {
        const [lowest, highest] = dreamerConfig.choosing.rooms;
        let leaned = 0;
        for (const zone of zoneIds) {
            const odds = archetypeWeights(zone);
            expect(leanedRoomOdds(odds, leaningOf(freshDreamer()))).toEqual(odds);
            const turned = leanedRoomOdds(odds, leaningOf(fleeing()));
            for (const [id, weight = 0] of typedEntries(odds)) {
                if (!weight) continue;

                const ratio = (turned[id] ?? 0) / weight;
                expect(ratio, `${zone}: ${id}`).toBeGreaterThanOrEqual(lowest - 1e-9);
                expect(ratio, `${zone}: ${id}`).toBeLessThanOrEqual(highest + 1e-9);
                if (ratio !== 1) leaned++;
            }
        }
        expect(leaned).toBeGreaterThan(20);
        expect(leanedRoomOdds({ crawlDucts: 1, openOffice: 1 }, leaningOf(fleeing())).crawlDucts).toBeGreaterThan(1);
    });

    test.each([4242, 17, 90210, 3])(
        'however world %i is walked, every room meets its neighbours as planned',
        (seed) => {
            const plain = new WorldLayout(seed, emptySave());
            const dreamt = new WorldLayout(seed, emptySave());
            dreamt.save.dreamer = fleeing();
            const band = [...journeyPlan(seed).places.entries()]
                .filter(([, place]) => place.along > 8 && place.along < 70)
                .map(([key]) => chunkOfKey(key));
            const meeting = (layout: WorldLayout, chunk: ChunkCoordinates) =>
                sides.map((side) => {
                    const { key, shape, level, rise } = layout.edgesOf(chunk)[side];
                    return { key, shape, level, rise };
                });
            let turned = 0;
            let redrawn = 0;
            for (const chunk of band) {
                expect(meeting(dreamt, chunk)).toEqual(meeting(plain, chunk));
                expect(dreamt.chunk(chunk).elevation).toBe(plain.chunk(chunk).elevation);
                if (dreamt.chunk(chunk).mood !== plain.chunk(chunk).mood) turned++;
                if (dreamt.chunk(chunk).archetype !== plain.chunk(chunk).archetype) redrawn++;
                // Nothing turns the streets of home on the way out.
                if (homeStreetsAt(seed, chunk) === 'leaving') {
                    expect(dreamt.chunk(chunk)).toEqual(plain.chunk(chunk));
                    continue;
                }
                expect(dreamt.chunk(chunk)).toMatchObject({
                    stranger: strangeningOf(fleeing()).odds,
                    held: 'dreadful',
                });
                expect(plain.chunk(chunk).stranger).toBeUndefined();
                expect(dreamt.chunk(chunk).tint).toEqual(tintOf(leaningOf(fleeing())));
                expect(plain.chunk(chunk).tint).toBeUndefined();
            }
            expect(turned).toBeGreaterThan(0);
            expect(redrawn).toBeGreaterThan(0);
        },
        300_000,
    );
});
