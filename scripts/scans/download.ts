/** Fetches the models that `import.ts` here and `scripts/likenesses/import.ts` read, each only once. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/** Fetches `url` into `file`, unless an earlier run left it there. */
export const downloaded = (url: string, file: string): void => {
    if (existsSync(file)) return;

    console.log(`Downloading ${url}`);
    mkdirSync(dirname(file), { recursive: true });
    execFileSync('curl', ['-sSfL', '-A', 'Mozilla/5.0', '-o', file, url]);
};

/** A glTF model and the buffers it names beside it, downloaded into `folder`. */
export const gltfFileOf = (url: string, folder: string): string => {
    mkdirSync(folder, { recursive: true });
    const file = join(folder, basename(url));
    downloaded(url, file);
    const { buffers } = JSON.parse(readFileSync(file, 'utf8')) as { buffers: { uri: string }[] };
    for (const { uri } of buffers) downloaded(new URL(uri, url).href, join(folder, basename(uri)));
    return file;
};
