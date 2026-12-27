import type { Moment } from '../../src/world/Playthrough.ts';
import type { Measure } from '../browser.ts';

/** A moment of the walk as its record keeps it, with its photograph's file and measure if one was taken. */
export type Frame = Moment & { photograph?: string; measure?: Measure };

/** How a playthrough ended: home and out of the door, out of time, or with the game no longer answering. */
export type Outcome = 'finished' | 'stopped' | 'hung';

/** `playthrough.json`: the whole walk, as the report is made from. */
export type WalkRecord = {
    /** The query of the URL that opens the same world. */
    world: string;
    server: string;
    /** The commit the game was at. */
    commit: string;
    startedAt: string;
    outcome: Outcome;
    frames: Frame[];
    /** What the page complained of in its console, each once. */
    complaints: string[];
    /** The moments after which the game stopped answering, and was taken up again from its last photograph. */
    hangs: number[];
};

/** What a note is: something broken, something to make better, something to keep, or a word about the walk itself. */
export const noteKinds = ['problem', 'idea', 'good', 'about'] as const;
export type NoteKind = (typeof noteKinds)[number];

/**
 * An observation about one moment, or about the whole walk where it names none. `notes.json` holds the ones whoever
 * looked at the photographs wrote; the rest are found by rule (`findings.ts`).
 */
export type Note = { moment?: number; kind: NoteKind; text: string };
