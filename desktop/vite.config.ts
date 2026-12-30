import { defineConfig } from 'vite';

/**
 * Builds the window's side of the desktop version, and with `--mode preload` the page's, whose sandbox takes only one
 * file, and that as CommonJS.
 */
export default defineConfig(({ mode }) => ({
    publicDir: false,
    build: {
        outDir: 'build',
        emptyOutDir: mode !== 'preload',
        ssr: mode === 'preload' ? 'src/preload.ts' : 'src/main.ts',
        target: 'node24',
        rolldownOptions: {
            external: ['electron'],
            output:
                mode === 'preload'
                    ? { format: 'cjs', entryFileNames: 'preload.cjs' }
                    : { format: 'es', entryFileNames: 'main.js' },
        },
    },
}));
