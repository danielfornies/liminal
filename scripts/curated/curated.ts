/**
 * Tools for the curated world (src/design/AGENTS.md § The curated world):
 *
 *   node scripts/curated/curated.ts map      prints the world as a map, and every room in it
 *   node scripts/curated/curated.ts freeze   pins all its plan leaves to the rules, writing src/design/curated.ts
 *
 * They load the game's own modules through Vite, as the tests do. The work is done in src/world/curatedMap.ts
 * and src/world/curatedPlan.ts.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer, createServerModuleRunner } from 'vite';

const root = resolve(import.meta.dirname, '../..');
const planFile = join(root, 'src/design/curated.ts');
const [command] = process.argv.slice(2);

const server = await createServer({
    root,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null },
});
const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
try {
    if (command === 'map') {
        const { curatedMap } = await runner.import('/src/world/curatedMap.ts');
        console.log(curatedMap());
    } else if (command === 'freeze') {
        const { curatedWorld } = await runner.import('/src/design/curated.ts');
        const { frozenPlan, planSource, ruledParts } = await runner.import('/src/world/curatedPlan.ts');
        const { rooms, edges } = ruledParts(curatedWorld);
        writeFileSync(planFile, planSource(frozenPlan(curatedWorld)));
        execFileSync('pnpm', ['exec', 'biome', 'format', '--write', planFile], { cwd: root, stdio: 'ignore' });
        console.log(`Pinned ${Object.keys(rooms).length} rooms and ${edges.length} edges in src/design/curated.ts.`);
    } else {
        console.error('Usage: node scripts/curated/curated.ts map|freeze');
        process.exitCode = 1;
    }
} finally {
    await runner.close();
    await server.close();
}
