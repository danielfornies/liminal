import { describe, expect, it } from 'vitest';
import { beatSpell } from '../../design/nightlifeBeat';
import { technoStyles } from '../../design/technoStyles';
import { zones } from '../../design/zones';
import { typedKeys } from '../../shared/objects';
import { renderTrack } from '../technoSynth';
import { composeTrack, stepsPerBeat, technoStyleOf } from '../technoTrack';

const styles = typedKeys(technoStyles);
const rate = 11025;

describe('the club’s tracks', () => {
    it.each(styles)('plays a %s track that is finite, never clips and is as loud as the rest', (style) => {
        for (const seed of [1, 2, 3]) {
            const track = composeTrack(seed, style);
            const { loops, barSamples } = renderTrack(track, rate);
            const count = barSamples * 8;
            const mix = Array.from({ length: count }, (_, i) =>
                loops.reduce((sum, { samples }) => sum + samples[i % samples.length], 0),
            );
            expect(mix.every(Number.isFinite)).toBe(true);
            expect(mix.every((sample) => Math.abs(sample) <= 1)).toBe(true);
            const average = Math.sqrt(mix.reduce((sum, sample) => sum + sample * sample, 0) / count);
            expect(average, `${style} ${seed}`).toBeGreaterThan(0.1);
            expect(average, `${style} ${seed}`).toBeLessThan(0.25);
        }
    });

    it.each(styles)('keeps every part of a %s track to the same beat, however long its loop', (style) => {
        const track = composeTrack(7, style);
        const { loops, barSamples } = renderTrack(track, rate);
        const stepSamples = barSamples / (stepsPerBeat * 4);
        expect(Number.isInteger(stepSamples)).toBe(true);
        for (const { part, samples } of loops) {
            const { steps, notes } = track.parts[part]?.pattern ?? { steps: 0, notes: [] };
            expect(samples.length).toBe(steps * stepSamples);
            expect(notes.length).toBeGreaterThan(0);
            expect(notes.every(({ step }) => step >= 0 && step < steps)).toBe(true);
        }
    });

    it('comes round without a click in what it holds', () => {
        for (const style of styles) {
            const { loops } = renderTrack(composeTrack(11, style), rate);
            const held = loops.find(({ part }) => part === 'atmosphere')?.samples ?? new Float32Array(2);
            const jumps = held.slice(1).map((sample, index) => Math.abs(sample - held[index]));
            const seam = Math.abs(held[0] - held[held.length - 1]);
            expect(seam, style).toBeLessThanOrEqual(jumps.reduce((most, jump) => Math.max(most, jump), 0) * 1.5);
        }
    });

    it('is the same track from the same seed, and another from another', () => {
        expect(composeTrack(5, 'acid')).toEqual(composeTrack(5, 'acid'));
        const tracks = Array.from({ length: 200 }, (_, index) => {
            const { style, parts } = composeTrack(index, technoStyleOf(3, index));
            return JSON.stringify([style, parts]);
        });
        expect(new Set(tracks).size).toBe(tracks.length);
    });

    it('plays every style before any comes back, and none twice running', () => {
        for (const seed of [1, 9, 77]) {
            const order = Array.from({ length: styles.length * 4 }, (_, index) => technoStyleOf(seed, index));
            expect(new Set(order.slice(0, styles.length)).size).toBe(styles.length);
            expect(order.slice(1).every((style, index) => style !== order[index])).toBe(true);
        }
    });
});

describe('the spells of the beat', () => {
    it('come and go over minutes, never always on', () => {
        const presences = Array.from({ length: 600 }, (_, index) => beatSpell(index * 5, 17).presence);
        expect(Math.max(...presences)).toBe(1);
        expect(Math.min(...presences)).toBe(0);
        const heard = presences.filter((presence) => presence > 0).length / presences.length;
        expect(heard).toBeGreaterThan(0.4);
        expect(heard).toBeLessThan(0.85);
    });

    it('fade in and out, and change track only while the beat is away', () => {
        const spells = Array.from({ length: 30000 }, (_, index) => beatSpell(index, 3));
        spells.slice(1).forEach((spell, index) => {
            expect(Math.abs(spell.presence - spells[index].presence)).toBeLessThan(0.3);
            if (spell.index !== spells[index].index) expect(spell.presence).toBe(0);
        });
        expect(spells.at(-1)?.index).toBeGreaterThan(64);
    });

    it('are heard in the clubs and a little beside them, and nowhere else', () => {
        const heard = Object.entries(zones)
            .filter(([, zone]) => 'techno' in zone.soundscape.beds)
            .map(([id]) => id)
            .sort();
        expect(heard).toEqual(['alley', 'arcade', 'club']);
    });
});
