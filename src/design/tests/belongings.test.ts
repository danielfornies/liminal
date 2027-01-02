import { describe, expect, test } from 'vitest';
import { assembleChunk } from '../../construction/buildChunk';
import { buildWalkGraph, flood, isEntered, openingGroups } from '../../construction/walkGraph';
import { type Mood, moods } from '../../types/moods';
import { type ZoneId, zoneIds } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { fitOf, keepsToPlace, stanceOdds, strayOdds } from '../belongings';
import { type OddityId, oddityIds } from '../oddities';

const seed = 11;
const placeOf = (zone: ZoneId, mood?: Mood, hold = 1) => ({ worldSeed: seed, record: { zone, mood, hold } });

describe('what turns up in a place', () => {
    // Previews are laid by the newest edition.
    void new WorldLayout(seed, emptySave(), { zone: 'airport' });

    test('is something the place could nearly have had', () => {
        expect(keepsToPlace({ worldSeed: seed })).toBe(true);
        expect(fitOf(placeOf('airport'), 'strayChandelier')).toBe(0);
        expect(fitOf(placeOf('metro'), 'easels')).toBe(0);
        expect(fitOf(placeOf('gallery'), 'easels')).toBeGreaterThan(1);
        expect(strayOdds(placeOf('airport'))).not.toHaveProperty('dollhouse');
        expect(strayOdds(placeOf('airport'))).toHaveProperty('suitcases');
    });

    test('leaves every place enough that is strange', () => {
        for (const zone of zoneIds) {
            const likely = oddityIds.filter((id: OddityId) => fitOf(placeOf(zone), id) >= 0.5);
            expect(likely.length, zone).toBeGreaterThan(8);
            expect(Object.keys(strayOdds(placeOf(zone))).length, zone).toBeGreaterThan(7);
        }
    });

    test('stands plainly in a calm mood, and goes into the floor or off it only as an uncanny one takes hold', () => {
        for (const mood of moods) {
            const { sunken, adrift } = stanceOdds(placeOf('office', mood, 0));
            expect(sunken + adrift, mood).toBe(0);
        }
        const dreamy = stanceOdds(placeOf('office', 'dreamy'));
        expect(dreamy.adrift).toBeGreaterThan(dreamy.upright);
        expect(stanceOdds(placeOf('office', 'serene')).adrift).toBe(0);
    });
});

describe('a place nobody looks after', () => {
    const neglected = ['office', 'school', 'hotel', 'spa', 'parking', 'service', 'flats', 'arcade', 'palace'] as const;

    test.each(neglected)('%s comes down round whoever walks in it, and never in their way', (zone) => {
        const layout = new WorldLayout(seed, emptySave(), { zone, mood: 'menacing', hold: 1 });
        const kept = new WorldLayout(seed, emptySave(), { zone, mood: 'hopeful', hold: 0 });
        const litter = (context: ReturnType<typeof assembleChunk>): number =>
            context.mesh
                .entries()
                .filter(({ slot }) => /^(loose|fallen|shattered)/.test(slot.material))
                .reduce((sum, { positions }) => sum + positions.length / 9, 0);
        let fallen = 0;
        for (let x = 1; x < 7; x++) {
            const context = assembleChunk(layout.commitInfo({ x, z: 2 }));
            fallen += litter(context);
            expect(litter(assembleChunk(kept.commitInfo({ x, z: 2 })))).toBe(0);
            const graph = buildWalkGraph(context);
            for (const [first, ...others] of openingGroups(context, graph)) {
                if (!first) continue;

                const reached = flood(graph, first.cells);
                for (const { cells, side } of others)
                    expect(isEntered(graph, reached, cells), `${x}: ${side}`).toBe(true);
            }
        }
        expect(fallen).toBeGreaterThan(100);
    });
});
