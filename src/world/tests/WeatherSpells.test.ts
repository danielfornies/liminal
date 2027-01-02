import { type WeatherPlace, weatherConfig } from '../../design/weather';
import { SeededRandom } from '../../shared/random';
import type { Mood } from '../../types/moods';
import type { WeatherState } from '../../types/weather';
import { WeatherSpells } from '../WeatherSpells';

const desert: WeatherPlace = { zone: 'desert', archetype: 'dunes', mood: 'hopeful' };
const megablock: WeatherPlace = { zone: 'megablock', archetype: 'neonCanyon', mood: 'hopeful' };
const office: WeatherPlace = { zone: 'office', archetype: 'openPlan', mood: 'hopeful' };
const field = (mood: Mood): WeatherPlace => ({ zone: 'field', archetype: 'emptyLot', mood });

/** The weather each second for `seconds`, standing in `place`. */
const walk = (spells: WeatherSpells, place: WeatherPlace, seconds: number) =>
    Array.from({ length: seconds }, () => spells.update(1, place));

const canHave = (place: WeatherPlace, state: WeatherState) => (weatherConfig.zones[place.zone]?.[state] ?? 0) > 0;

describe('weather spells', () => {
    test('the first open place already has a weather of its own, settled', () => {
        for (let seed = 0; seed < 20; seed++) {
            const now = new WeatherSpells(new SeededRandom(seed)).update(0.1, megablock);
            expect(canHave(megablock, now.state)).toBe(true);
            const { hazeFloor, groundMist, ...rest } = weatherConfig.states[now.state];
            expect(now.traits).toMatchObject(rest);
        }
    });

    test('a spell holds for a while, then turns slowly rather than at once', () => {
        const spells = new WeatherSpells(new SeededRandom(7));
        const first = spells.update(1, field('hopeful')).state;
        const early = walk(spells, field('hopeful'), weatherConfig.spellSeconds[0] - 5);
        expect(early.every((now) => now.state === first)).toBe(true);
        const later = walk(spells, field('hopeful'), 3600);
        const changed = later.findIndex((now) => now.state !== first);
        expect(changed).toBeGreaterThan(-1);
        // Halfway through a turn, the sky is neither the one weather nor the other.
        const turning = later.slice(Math.max(0, changed - 3), changed + 3).map((now) => now.traits.fill);
        expect(new Set(turning).size).toBeGreaterThan(2);
    });

    test('the fog of one spell lies thicker than that of another, within bounds', () => {
        const usual = weatherConfig.states.fog.hazeFloor;
        const thickness = Array.from({ length: 60 }, (_, seed) =>
            new WeatherSpells(new SeededRandom(seed)).update(0.1, field('eerie')),
        )
            .filter(({ state }) => state === 'fog')
            .map(({ traits }) => traits.hazeFloor / usual);
        expect(thickness.length).toBeGreaterThan(4);
        const [thinnest, thickest] = weatherConfig.thickness;
        expect(Math.min(...thickness)).toBeGreaterThanOrEqual(thinnest);
        expect(Math.max(...thickness)).toBeLessThanOrEqual(thickest);
        expect(Math.max(...thickness) - Math.min(...thickness)).toBeGreaterThan((thickest - thinnest) / 3);
    });

    test('a weather the place cannot have gives way soon after the player walks into it', () => {
        let seed = 0;
        let spells = new WeatherSpells(new SeededRandom(seed));
        while (canHave(desert, spells.update(0.1, megablock).state))
            spells = new WeatherSpells(new SeededRandom(++seed));
        const soon = weatherConfig.outOfPlaceSeconds + weatherConfig.turnSeconds + 2;
        expect(canHave(desert, walk(spells, desert, soon).at(-1)?.state ?? 'rain')).toBe(true);
    });

    test('under a roof the weather goes on as the last open place had it', () => {
        const spells = new WeatherSpells(new SeededRandom(3));
        expect(spells.update(1, office).state).toBe('clear');
        spells.update(1, megablock);
        for (const now of walk(spells, office, 3600)) expect(canHave(megablock, now.state)).toBe(true);
    });

    test('the sea takes the weather brought out to it, and only later turns to its own', () => {
        const sea: WeatherPlace = { zone: 'sea', archetype: 'seaBeach', mood: 'hopeful' };
        for (let seed = 0; seed < 20; seed++) {
            const spells = new WeatherSpells(new SeededRandom(seed));
            const brought = walk(spells, megablock, 400).at(-1)?.traits;
            const out = walk(spells, sea, 3600);
            const settled = spells.update(0, sea);
            expect(out[0].traits.rain).toBeCloseTo(brought?.rain ?? 0, 1);
            expect(canHave(sea, settled.state)).toBe(true);
        }
        const spells = new WeatherSpells(new SeededRandom(2), undefined);
        const first = spells.update(1, desert).state;
        const held = walk(spells, sea, weatherConfig.follows.seconds - 5);
        expect(held.every(({ state }) => state === first)).toBe(true);
    });

    test('a weather foreseen from under a roof is the one the player steps out into', () => {
        for (let seed = 0; seed < 20; seed++) {
            const spells = new WeatherSpells(new SeededRandom(seed));
            spells.foresee(office);
            expect(spells.isUndecided).toBe(true);
            spells.foresee(megablock);
            const seen = spells.update(0.1, office);
            expect(canHave(megablock, seen.state)).toBe(true);
            expect(spells.update(0.1, megablock).traits).toEqual(seen.traits);
        }
    });

    test('mist lies thin over the ways above the clouds, and thickens again on the way down', () => {
        const spells = new WeatherSpells(new SeededRandom(1), 'mist');
        const { hazeFloor } = weatherConfig.states.mist;
        const { keeps, seconds } = weatherConfig.ownHaze;
        const skyway: WeatherPlace = { zone: 'skyway', archetype: 'cloudWalk', mood: 'eerie' };
        const meadow: WeatherPlace = { zone: 'meadow', archetype: 'rollingDowns', mood: 'eerie' };
        expect(spells.update(1, meadow).traits.hazeFloor).toBeCloseTo(hazeFloor);
        expect(spells.update(1, skyway).traits.hazeFloor).toBeGreaterThan(hazeFloor * 0.8);
        expect(walk(spells, skyway, seconds).at(-1)?.traits.hazeFloor).toBeCloseTo(hazeFloor * keeps.skyway);
        expect(walk(spells, meadow, seconds + 1).at(-1)?.traits.hazeFloor).toBeCloseTo(hazeFloor);
    });

    test('a restless mood turns the weather more often than a calm one', () => {
        const turns = (mood: Mood) => {
            const states = walk(new WeatherSpells(new SeededRandom(11)), field(mood), 4 * 3600).map((now) => now.state);
            return states.filter((state, index) => index > 0 && state !== states[index - 1]).length;
        };
        expect(turns('menacing')).toBeGreaterThan(turns('serene'));
    });

    test('a menacing place brings storms more often than a hopeful one', () => {
        const stormy = (mood: Mood) =>
            walk(new WeatherSpells(new SeededRandom(5)), field(mood), 6 * 3600).filter((now) =>
                ['storm', 'distantStorm'].includes(now.state),
            ).length;
        expect(stormy('menacing')).toBeGreaterThan(stormy('hopeful'));
    });

    test('a forced weather holds everywhere, always', () => {
        const spells = new WeatherSpells(new SeededRandom(1), 'storm');
        for (const now of [...walk(spells, office, 60), ...walk(spells, desert, 3600)]) expect(now.state).toBe('storm');
    });

    test('the same seed walked the same way brings the same weather', () => {
        const run = () => walk(new WeatherSpells(new SeededRandom(42)), field('lonely'), 3600).map((now) => now.state);
        expect(run()).toEqual(run());
    });
});

describe('fronts', () => {
    /** Every second of a long walk over the desert, whose dust storms come on behind a front. */
    const seconds = () => walk(new WeatherSpells(new SeededRandom(4)), desert, 6 * 3600);
    const fronts = () => seconds().filter(({ front }) => front && !front.isShelf);

    test('a wall of dust stands over clear air before it is here, the wind running ahead of it', () => {
        const coming = fronts();
        expect(coming.length).toBeGreaterThan(60);
        const { dustStorm } = weatherConfig.states;
        for (const { front, traits } of coming)
            if (front && front.comes < 0.85) expect(traits.hazeFloor).toBeLessThan(dustStorm.hazeFloor / 4);
        const near = coming.filter(({ front }) => front && front.comes > 0.8 && front.comes < 0.9);
        for (const { traits } of near) expect(traits.wind).toBeGreaterThan(1);
    });

    test('it comes nearer all the while, and is gone once the storm is here', () => {
        const walked = seconds();
        for (const [index, { front, state }] of walked.entries()) {
            const next = walked[index + 1];
            if (!front || front.isShelf || !next) continue;

            if (next.front) expect(next.front.comes).toBeGreaterThanOrEqual(front.comes);
            else {
                expect(state).toBe('dustStorm');
                expect(front.shows).toBeLessThan(0.1);
            }
        }
    });

    test('a storm slides over behind a shelf of cloud, and it pours only once that is overhead', () => {
        const stormy: WeatherPlace = { zone: 'field', archetype: 'emptyLot', mood: 'menacing' };
        const shelves = walk(new WeatherSpells(new SeededRandom(9)), stormy, 8 * 3600).filter(({ front }) => front);
        expect(shelves.length).toBeGreaterThan(60);
        for (const { front } of shelves) expect(front?.isShelf).toBe(true);
        const last = shelves.filter(({ front }) => front?.comes === 1).at(-1);
        expect(last?.traits.rain).toBeGreaterThan(0.9);
    });

    test('everything hushes under the shelf, and then the first gust strikes before it pours', () => {
        const stormy: WeatherPlace = { zone: 'field', archetype: 'emptyLot', mood: 'menacing' };
        const walked = walk(new WeatherSpells(new SeededRandom(9)), stormy, 8 * 3600);
        const start = walked.findIndex(({ front }) => front);
        const storm = walked.slice(start);
        const { length } = storm.slice(
            0,
            storm.findIndex(({ front }) => !front),
        );
        const coming = storm.slice(0, length);
        const hushed = coming.findIndex(({ traits, birdsong }) => traits.wind < 0.4 && birdsong < 0.05);
        const strikes = coming.findIndex(({ traits }, second) => second > hushed && traits.wind > 1.5);
        expect(hushed).toBeGreaterThan(0);
        expect(strikes).toBeGreaterThan(hushed + 5);
        expect(coming[strikes]?.traits.rain).toBeLessThan(0.3);
        // The storm mutters far off in the hush, and comes nearer.
        expect(coming[hushed]?.traits.strikesPerMinute).toBeGreaterThan(0.5);
        expect(coming[hushed]?.traits.strikeMeters[0]).toBeGreaterThan(2000);
        expect(coming.at(-1)?.traits.strikeMeters[0]).toBeLessThan(600);
        // No gust comes at a stroke.
        for (const [second, { traits }] of coming.entries()) {
            const next = coming[second + 1]?.traits.wind ?? traits.wind;
            expect(Math.abs(next - traits.wind)).toBeLessThan(0.8);
        }
    });
});
