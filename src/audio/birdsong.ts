import { clamp } from '../shared/math';
import { anyBetween } from '../shared/random';
import { filter, gain } from './soundBeds';
import type { Output, Placement } from './soundEvents';

/** One whistled note: a sine gliding from `from` to `to` hertz, `seconds` long, `start` seconds from now. */
type Note = { start: number; seconds: number; from: number; to: number; level: number };

/** A sparrow's chirps: short bright notes falling in pitch, a few times over. */
const chirps = (): Note[] => {
    const pitch = anyBetween(3600, 5200);
    let start = 0;
    return Array.from({ length: 3 + Math.floor(Math.random() * 5) }, (_, index) => {
        if (index > 0) start += anyBetween(0.11, 0.17);
        return {
            start,
            seconds: anyBetween(0.04, 0.08),
            from: pitch * anyBetween(1.05, 1.2),
            to: pitch * anyBetween(0.6, 0.75),
            level: anyBetween(0.6, 1),
        };
    });
};

/** A wren's or a finch's trill: one note repeated fast, rising or falling as it runs out. */
const trill = (): Note[] => {
    const [pitch, drift] = [anyBetween(3200, 4800), anyBetween(-0.3, 0.25)];
    const count = 10 + Math.floor(Math.random() * 14);
    return Array.from({ length: count }, (_, index) => {
        const at = pitch * (1 + (drift * index) / count);
        return {
            start: index * 0.055,
            seconds: 0.04,
            from: at * 1.15,
            to: at * 0.85,
            level: 0.5 + 0.5 * Math.sin((index / count) * Math.PI),
        };
    });
};

/** A blackbird's or a thrush's song: a few slow fluting notes that slide and turn. */
const fluting = (): Note[] => {
    let start = 0;
    return Array.from({ length: 3 + Math.floor(Math.random() * 4) }, () => {
        const seconds = anyBetween(0.12, 0.32);
        const note = {
            start,
            seconds,
            from: anyBetween(1700, 2900),
            to: anyBetween(1600, 3200),
            level: anyBetween(0.5, 1),
        };
        start += seconds + anyBetween(0.03, 0.12);
        return note;
    });
};

/** A tit calling: a high and a low note, over and over. */
const twoNote = (): Note[] => {
    const [high, low] = [anyBetween(4800, 6200), anyBetween(3000, 3800)];
    return Array.from({ length: 4 + 2 * Math.floor(Math.random() * 3) }, (_, index) => ({
        start: Math.floor(index / 2) * 0.32 + (index % 2) * 0.13,
        seconds: 0.09,
        from: index % 2 ? low : high,
        to: (index % 2 ? low : high) * 0.97,
        level: index % 2 ? 0.8 : 1,
    }));
};

/** The kinds of song, each making a fresh phrase every time it is called. */
export const birdSongs = [chirps, trill, fluting, twoNote];

/**
 * One bird singing a phrase outside a window at `at`: one of a few kinds of song, a little nearer or
 * further each time, dulled by the glass. The reverb barely touches it: it is out in the open air.
 */
export const birdsong = (context: AudioContext, output: Output, at: Placement): void => {
    const now = context.currentTime;
    const distance = anyBetween(0.35, 1);
    const glass = filter(context, 'lowpass', 5200);
    const out = gain(context, 0.035 * distance * at.level);
    glass.connect(out);
    for (const note of birdSongs[Math.floor(Math.random() * birdSongs.length)]()) {
        const [start, end] = [now + note.start, now + note.start + note.seconds];
        const oscillator = context.createOscillator();
        oscillator.frequency.setValueAtTime(note.from, start);
        oscillator.frequency.exponentialRampToValueAtTime(note.to, end);
        const envelope = context.createGain();
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(note.level, start + Math.min(0.012, note.seconds / 4));
        envelope.gain.exponentialRampToValueAtTime(0.0001, end);
        oscillator.connect(envelope).connect(glass);
        oscillator.start(start);
        oscillator.stop(end + 0.02);
    }
    output(out, 0.25, clamp(at.pan + anyBetween(-0.2, 0.2), -1, 1));
};
