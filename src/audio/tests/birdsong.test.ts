import { describe, expect, it } from 'vitest';
import { zones } from '../../design/zones';
import { birdSongs } from '../birdsong';

describe('birdsong', () => {
    it('sings short phrases of audible, bird-high notes', () => {
        for (const song of birdSongs) {
            for (let phrase = 0; phrase < 50; phrase++) {
                const notes = song();
                expect(notes.length).toBeGreaterThan(2);
                for (const note of notes) {
                    expect(note.seconds).toBeGreaterThan(0.02);
                    expect(Math.min(note.from, note.to)).toBeGreaterThan(1200);
                    expect(Math.max(note.from, note.to)).toBeLessThan(8000);
                    expect(note.level).toBeGreaterThan(0);
                    expect(note.level).toBeLessThanOrEqual(1);
                }
                const starts = notes.map((note) => note.start);
                expect(starts[0]).toBeGreaterThanOrEqual(0);
                expect(starts).toEqual([...starts].sort((a, b) => a - b));
                const end = Math.max(...notes.map((note) => note.start + note.seconds));
                expect(end).toBeLessThan(2.5);
            }
        }
    });

    it('is heard only at home, for real', () => {
        const singing = Object.entries(zones)
            .filter(([, zone]) => (zone.soundscape.beds.birds ?? 0) > 0)
            .map(([id]) => id);
        expect(singing).toEqual(['realBedroom', 'house']);
    });
});
