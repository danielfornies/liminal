import { describe, expect, test } from 'vitest';
import { sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { causewayRoom } from '../causeways';
import { endlessDepth, endlessOdds, isEndlessRoom } from '../endlessRooms';
import { zoneUnderSky } from '../openYards';
import { weatherOdds } from '../weather';
import { zones } from '../zones';

const reach = 9;

/** The rooms of the megastructure round the start of a dream of nothing else. */
const megastructureOf = (seed: number) => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: [{ zone: 'megastructure' }] });
    const span = Array.from({ length: reach * 2 }, (_, index) => index - reach);
    const rooms = span.flatMap((x) => span.map((z) => ({ x, z })));
    return { layout, rooms: rooms.filter((room) => layout.zoneOf(room) === 'megastructure') };
};

test.each([211, 422, 633])('world %i of the megastructure opens onto the endless structure every few rooms', (seed) => {
    const { layout, rooms } = megastructureOf(seed);
    // The causeways are laid by themselves (`causeways.ts`), and take up room of their own.
    const dealt = rooms.filter((room) => layout.chunk(room).archetype !== causewayRoom);
    const endless = dealt.filter((room) => isEndlessRoom(layout.chunk(room).archetype));
    expect(endless.length / dealt.length).toBeGreaterThan(0.08);
    expect(endless.length / dealt.length).toBeLessThan(0.2);

    // The first is come upon some way in, and the widest only in the heart of the place.
    for (const room of endless) {
        const from = layout.chunk(room).archetype === 'brink' ? endlessDepth.brink : endlessDepth.endlessCrossing;
        expect(layout.depthInZone(room, 9)).toBeGreaterThanOrEqual(from);
    }

    const shapes = endless.flatMap((room) => {
        const { edges } = layout.commitInfo(room);
        return sides.map((side) => edges[side].shape.kind);
    });
    expect(shapes).not.toContain('open');
    expect(shapes.filter((kind) => kind === 'wall').length / shapes.length).toBeGreaterThan(0.25);
});

test('no other place has any such room, and the megastructure has a brink before it has a crossing', () => {
    expect(endlessOdds({ openPlan: 2 })).toBeUndefined();
    const odds = { voidCrossing: 1, brink: 1, endlessCrossing: 1 };
    expect(endlessOdds(odds)).toEqual({ brink: 1, endlessCrossing: 1 });
    expect(endlessOdds(odds, endlessDepth.brink)).toEqual({ brink: 1 });
    expect(endlessOdds(odds, 1)).toBeUndefined();
});

describe('the weather inside the megastructure', () => {
    const inside = (archetype: 'brink' | 'endlessCrossing' | 'voidCrossing') => ({
        zone: 'megastructure' as const,
        archetype,
        mood: 'hopeful' as const,
    });

    test('comes only where a room looks out', () => {
        expect(weatherOdds(inside('voidCrossing'))).toBeUndefined();
        for (const room of ['brink', 'endlessCrossing'] as const) {
            const odds = weatherOdds(inside(room)) ?? {};
            for (const state of ['clear', 'fog', 'rain', 'storm'] as const) expect(odds[state]).toBeGreaterThan(0);
        }
    });

    test('a room that looks out is open to the hours and the rain, and a hall to neither', () => {
        const { atmosphere } = zoneUnderSky(zones.megastructure, 'brink');
        expect(atmosphere).toMatchObject({ openAir: 1, hours: 'overhead' });
        expect(atmosphere.particles.rain).toBeGreaterThan(0);
        expect(zoneUnderSky(zones.megastructure, 'voidCrossing')).toBe(zones.megastructure);
        expect(zoneUnderSky(zones.megastructure, 'brink')).toBe(zoneUnderSky(zones.megastructure, 'endlessCrossing'));
    });
});
