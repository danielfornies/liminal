import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findingsOf } from './findings.ts';
import { type Note, noteKinds, type WalkRecord } from './record.ts';

const page = new URL('./report.html', import.meta.url);

/** Text a page can hold inside a script, whatever is in it. */
const inScript = (value: unknown): string => JSON.stringify(value).replaceAll('<', '\\u003c');

/** The notes someone wrote beside the walk, checked, since they are written by hand. */
const writtenNotes = (folder: string, frames: number): Note[] => {
    const file = join(folder, 'notes.json');
    if (!existsSync(file)) return [];

    const notes: unknown = JSON.parse(readFileSync(file, 'utf8'));
    if (!Array.isArray(notes)) throw new Error('notes.json must hold a list of notes');
    return notes.map((note: Partial<Note>, index) => {
        const { moment, kind, text } = note;
        const isKnown = noteKinds.some((each) => each === kind);
        if (!isKnown || !text || (moment !== undefined && !(moment >= 0 && moment < frames)))
            throw new Error(
                `notes.json, note ${index}: needs a kind (${noteKinds.join(', ')}), a text and a moment there is`,
            );
        return note as Note;
    });
};

const pageOf = (folder: string, record: WalkRecord): string => {
    const written = writtenNotes(folder, record.frames.length).map((note) => ({ ...note, by: 'looking' }));
    const found = findingsOf(record).map((note) => ({ ...note, by: 'rule' }));
    const walk = inScript({ ...record, notes: [...written, ...found] });
    return readFileSync(page, 'utf8').replace('/* walk */', () => walk);
};

/** Writes a walk into its folder: `playthrough.json`, and `index.html`, which opens from the disk or any host. */
export const writeReport = (folder: string, record: WalkRecord): void => {
    writeFileSync(join(folder, 'playthrough.json'), JSON.stringify(record, null, 1));
    writeFileSync(join(folder, 'index.html'), pageOf(folder, record));
};

/** Writes the report as `share.html`, one file with every photograph in it, to send to someone. */
export const writeSharedReport = (folder: string, record: WalkRecord): void => {
    const inPage = (photograph: string) =>
        `data:image/webp;base64,${readFileSync(join(folder, photograph)).toString('base64')}`;
    const frames = record.frames.map((frame) =>
        frame.photograph ? { ...frame, photograph: inPage(frame.photograph) } : frame,
    );
    writeFileSync(join(folder, 'share.html'), pageOf(folder, { ...record, frames }));
};
