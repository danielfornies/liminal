/**
 * Loads the game's own modules for a script, through Vite as the tests do, since they name each other without extensions.
 * Close the `server` when done.
 */
import { resolve } from 'node:path';
import { createServer, createServerModuleRunner } from 'vite';

/** The root of the repository. */
export const root = resolve(import.meta.dirname, '..');

export const server = await createServer({
    root,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null },
});

/** Imports modules by their path from the root, such as `/src/design/scans.ts`. */
export const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
