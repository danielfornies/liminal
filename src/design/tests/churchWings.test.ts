import { describe, expect, it } from 'vitest';
import type { ChunkCoordinates } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { basilicaArchetypes } from '../archetypes/basilica';
import { cathedralFallenArchetypes } from '../archetypes/cathedralFallen';
import { churchConfig, churchFinishFor, churchKindOf, churchKinds, wingChurch } from '../churchWings';
import { isInConvent } from '../convent';
import { finishedZone, finishOf } from '../finishes';
import { sameWing, wingMood } from '../moods';
import { distantSoundsOf, sampleConfig } from '../samples';
import { zones } from '../zones';

const around: ChunkCoordinates[] = Array.from({ length: 900 }, (_, index) => ({
    x: (index % 30) - 15,
    z: Math.floor(index / 30) - 15,
}));

const basilicaRooms = Object.keys(basilicaArchetypes);
const fallenRooms = Object.keys(cathedralFallenArchetypes);

describe('the wings of the church', () => {
    it("deals every finish of the cathedral to one kind, but the convent's and the one that rooms visited long ago wear", () => {
        const dealt = churchKinds.flatMap((kind) => [...churchConfig.finishes[kind]]).sort((a, b) => a - b);
        const all = Array.from({ length: (zones.cathedral.finishes?.length ?? 0) + 1 }, (_, index) => index);
        expect(dealt).toEqual(all.filter((finish) => finish !== 2 && finish !== churchConfig.convent));
        for (const kind of churchKinds)
            for (const finish of churchConfig.finishes[kind]) expect(churchKindOf(finish)).toBe(kind);
        expect(churchKindOf(2)).toBe('gothic');
    });

    it('does a wing out as one kind all through', () => {
        for (const chunk of around) {
            const kind = wingChurch(11, chunk);
            if (isInConvent(11, chunk, 'cathedral')) {
                expect(finishOf(11, chunk, 'cathedral')).toBe(churchConfig.convent);
                continue;
            }
            expect(churchKindOf(finishOf(11, chunk, 'cathedral'))).toBe(kind);
            const beside = { x: chunk.x + 1, z: chunk.z };
            if (sameWing(11, chunk, beside)) expect(wingChurch(11, beside)).toBe(kind);
        }
    });

    it('has each kind in good measure', () => {
        const counts = new Map(churchKinds.map((kind) => [kind, 0]));
        const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
        for (const seed of seeds)
            for (const chunk of around) {
                const kind = wingChurch(seed, chunk);
                counts.set(kind, (counts.get(kind) ?? 0) + 1);
            }
        for (const kind of churchKinds)
            expect((counts.get(kind) ?? 0) / (seeds.length * around.length), kind).toBeGreaterThan(0.2);
    });

    it('is never serene in ruins, nor creepy in a basilica', () => {
        for (const seed of [1, 2, 3])
            for (const chunk of around) {
                const [kind, mood] = [wingChurch(seed, chunk), wingMood(seed, chunk, 'cathedral', false)];
                if (kind === 'ruined') expect(['serene', 'hopeful']).not.toContain(mood);
                if (kind === 'basilica') expect(['creepy', 'menacing']).not.toContain(mood);
            }
    });

    it('keeps the rooms of each kind to its own wings, whatever finish they are asked for in', () => {
        const seen = new Set<string>();
        for (const seed of [1, 2, 3, 4]) {
            const layout = new WorldLayout(seed, emptySave(), { zone: 'cathedral' });
            for (const chunk of around.filter((_, index) => index % 3 === 0)) {
                const { archetype, finish } = layout.commitInfo(chunk).record;
                const kind = churchKindOf(finish);
                seen.add(archetype);
                if (basilicaRooms.includes(archetype)) expect(kind, archetype).toBe('basilica');
                if (fallenRooms.includes(archetype)) expect(kind, archetype).toBe('ruined');
                if (archetype === 'nave') expect(kind, archetype).not.toBe('basilica');
            }
        }
        for (const room of [...basilicaRooms, ...fallenRooms]) expect(seen).toContain(room);
        expect(churchKindOf(churchFinishFor(1, { x: 0, z: 0 }, 'domedCrossing', 0))).toBe('basilica');
        expect(churchKindOf(churchFinishFor(1, { x: 0, z: 0 }, 'fallenCrypt', 4))).toBe('ruined');
        expect(churchFinishFor(1, { x: 0, z: 0 }, 'nave', 1)).toBe(1);
    });

    it('is heard as well as seen to have fallen in', () => {
        const [ruined] = churchConfig.finishes.ruined;
        const [gothic] = churchConfig.finishes.gothic;
        expect(distantSoundsOf('cathedral', ruined).calls).toHaveProperty('drag');
        expect(distantSoundsOf('cathedral', gothic)).toBe(sampleConfig.distant.zones.cathedral);
        expect(distantSoundsOf('street', ruined)).toBe(sampleConfig.distant.zones.street);
        expect(finishedZone(zones.cathedral, ruined).soundscape).not.toEqual(zones.cathedral.soundscape);
    });
});
