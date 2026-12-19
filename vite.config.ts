import { defineConfig } from 'vitest/config';

export default defineConfig({
    build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
    test: {
        globals: true,
        environment: 'node',
        passWithNoTests: true,
        // Some suites plan or build hundreds of chunks for half a minute at a stretch, longer on a busy machine.
        // The limit is only there to stop a test that hangs.
        testTimeout: 120_000,
        hookTimeout: 120_000,
    },
});
