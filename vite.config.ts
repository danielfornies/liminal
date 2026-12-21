import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const textureWorker = new URL('./src/materials/textures/textureWorker.ts', import.meta.url);
const textureVersionId = 'virtual:texture-version';
const resolvedTextureVersionId = `\0${textureVersionId}`;
const importClause = /\b(?:import|export)\s+(type\s+)?([^'";]*?)\s*from\s*['"](\.{1,2}\/[^'"?]+)/g;
const bareImport = /\bimport\s*\(?\s*['"](\.{1,2}\/[^'"?]+)/g;
const typeNamesOnly = /^\{\s*(?:type\s+[\w$]+(?:\s+as\s+[\w$]+)?\s*,?\s*)+\}$/;

/** The relative modules a source imports for their code, leaving out imports of types alone, which leave no code. */
const importsOf = (text: string): string[] => [
    ...[...text.matchAll(importClause)]
        .filter(([, typeKeyword, names]) => !typeKeyword && !typeNamesOnly.test(names))
        .map(([, , , specifier]) => specifier),
    ...[...text.matchAll(bareImport)].map(([, specifier]) => specifier),
];

/** The texts of the source files a module reaches through its relative imports of code, itself included, by path. */
const reachedFrom = async (entry: URL, read: (path: string) => Promise<string>): Promise<Map<string, string>> => {
    const reached = new Map<string, string>();
    const visit = async (file: URL): Promise<boolean> => {
        const path = decodeURIComponent(file.pathname);
        if (reached.has(path)) return true;

        const text = await read(path).catch(() => undefined);
        if (text === undefined) return false;

        reached.set(path, text);
        for (const specifier of importsOf(text)) {
            for (const candidate of [specifier, `${specifier}.ts`, `${specifier}/index.ts`])
                if (await visit(new URL(candidate, file))) break;
        }
        return true;
    };
    await visit(entry);
    return reached;
};

/**
 * `virtual:texture-version`: a hash of every source file the texture worker reaches, so the textures it keeps
 * between visits are thrown away whenever a recipe or anything it draws on changes. While developing, saving
 * any of those files works it out again.
 */
const textureVersion = (): Plugin => ({
    name: 'texture-version',
    resolveId: (id) => (id === textureVersionId ? resolvedTextureVersionId : undefined),
    async load(id) {
        if (id !== resolvedTextureVersionId) return undefined;

        const sources = await reachedFrom(textureWorker, (path) => this.fs.readFile(path, { encoding: 'utf8' }));
        const root = decodeURIComponent(new URL('.', import.meta.url).pathname);
        const all = [...sources.keys()].sort().map((path) => `${path.slice(root.length)}\n${sources.get(path)}`);
        for (const path of sources.keys()) this.addWatchFile(path);
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(all.join('\n')));
        const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
        return `export const textureVersion = '${hex.slice(0, 16)}';`;
    },
});

/**
 * three.js ships in a chunk of its own, in the page and in each worker, so a release that changes only the game
 * leaves the browser's copy of it in place. The game itself stays whole: a chunk's file name carries the names of
 * the chunks it imports, and nearly every directory imports `design`, so splitting them would rename them all
 * with each change to a room.
 */
const output = { codeSplitting: { groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }] } };

export default defineConfig({
    // Only the texture worker reads the version. A build bundles workers with their own plugins; the dev server
    // serves them with the page's.
    plugins: [textureVersion()],
    worker: {
        format: 'es',
        plugins: () => [textureVersion()],
        rolldownOptions: { output },
    },
    build: {
        target: 'es2022',
        chunkSizeWarningLimit: 1500,
        rolldownOptions: { output },
    },
    test: {
        globals: true,
        environment: 'node',
        passWithNoTests: true,
        // Rooms draw scanned sculptures, which the page fetches before building any; the tests read them from disk.
        setupFiles: ['scripts/tests/loadScans.ts'],
        // Some suites plan or build hundreds of chunks for half a minute at a stretch, longer on a busy machine.
        // The limit is only there to stop a test that hangs.
        testTimeout: 120_000,
        hookTimeout: 120_000,
    },
});
