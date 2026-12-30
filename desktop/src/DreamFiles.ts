import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { Desktop } from '../../src/types/desktop.ts';

type Dreams = Desktop['dreams'];

const extension = '.dream';

/** What a file says on its first line. The world itself is on the second. */
type Heading = { key: string; card: unknown };

const headingOf = async (path: string): Promise<Heading | undefined> => {
    const stream = createReadStream(path, 'utf8');
    try {
        for await (const line of createInterface({ input: stream })) return JSON.parse(line);
    } catch {
        // A file cut short, or no dream of ours.
    } finally {
        stream.destroy();
    }
    return undefined;
};

/**
 * The player's dreams, a file for each in one folder, for a store to copy from one computer to the next. The first line
 * of a file is what the gallery shows of it, so that showing them all reads none of them whole. A file is written beside
 * the old one and then takes its place, so that a computer switched off halfway loses neither.
 */
export class DreamFiles implements Dreams {
    /** What is still being written, one thing after another, so that the last word on a dream is the one kept. */
    private writing: Promise<unknown> = Promise.resolve();

    constructor(private readonly folder: string) {}

    async cards(): Promise<unknown[]> {
        await this.settled();
        const names = await readdir(this.folder).catch(() => []);
        const headings = await Promise.all(
            names.filter((name) => name.endsWith(extension)).map((name) => headingOf(join(this.folder, name))),
        );
        return headings.flatMap((heading) => heading?.card ?? []);
    }

    async save(key: string): Promise<string | undefined> {
        await this.settled();
        const text = await readFile(this.pathOf(key), 'utf8').catch((error: NodeJS.ErrnoException) => {
            if (error.code === 'ENOENT') return undefined;

            throw error;
        });
        return text?.slice(text.indexOf('\n') + 1);
    }

    put(key: string, card: unknown, save: string): Promise<void> {
        return this.inTurn(async () => {
            const path = this.pathOf(key);
            const heading: Heading = { key, card };
            await mkdir(this.folder, { recursive: true });
            await writeFile(`${path}.new`, `${JSON.stringify(heading)}\n${save}`, { flush: true });
            await rename(`${path}.new`, path);
        });
    }

    delete(key: string): Promise<void> {
        return this.inTurn(() => rm(this.pathOf(key), { force: true }));
    }

    /** Resolves once all that was asked to be written is written, or has failed. */
    async settled(): Promise<void> {
        await this.writing.catch(() => undefined);
    }

    private inTurn(work: () => Promise<void>): Promise<void> {
        const done = this.settled().then(work);
        this.writing = done;
        return done;
    }

    /** A key names a seed and up to a whole custom dream, too long for a file's name on some disks. */
    private pathOf(key: string): string {
        return join(this.folder, `${createHash('sha256').update(key).digest('hex').slice(0, 32)}${extension}`);
    }
}
