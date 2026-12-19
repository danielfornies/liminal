/**
 * Tools for the curated world (src/design/AGENTS.md § The curated world):
 *
 *   node scripts/curated/curated.ts map      prints the world as a map, and every room in it
 *   node scripts/curated/curated.ts freeze   pins all its plan leaves to the rules, writing each act's file
 *   node scripts/curated/curated.ts patch <file>
 *                                            lays a plan patch exported in architect mode into the plan, then
 *                                            freezes it
 *
 * They load the game's own modules through Vite, as the tests do. The work is done in src/world/curatedMap.ts
 * and src/world/curatedPlan.ts.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer, createServerModuleRunner } from 'vite';

const root = resolve(import.meta.dirname, '../..');
const actsFolder = join(root, 'src/design/curated');
const [command, file] = process.argv.slice(2);

const server = await createServer({
    root,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null },
});
const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
const { curatedWorld } = await runner.import('/src/design/curated/index.ts');
const plans = await runner.import('/src/world/curatedPlan.ts');

/** Writes each act of a plan to its file, in Biome's format. */
const writeActs = (plan: { acts: Record<string, unknown> }) => {
    const files = Object.entries(plan.acts).map(([id, act]) => {
        const actFile = join(actsFolder, `${id}.ts`);
        writeFileSync(actFile, plans.actSource(id, act));
        return actFile;
    });
    execFileSync('pnpm', ['exec', 'biome', 'format', '--write', ...files], { cwd: root, stdio: 'ignore' });
};

/** Lays the plan patch in a file into the plan, and pins all the plan then leaves to the rules. */
const patch = async (path: string) => {
    const read = plans.parsePlanPatch(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), path), 'utf8'));
    if (!read) {
        console.error(`${path} is not a plan patch`);
        process.exitCode = 1;
        return;
    }
    const { planVersion } = await runner.import('/src/world/worldSave.ts');
    if (read.plan !== planVersion(curatedWorld)) {
        console.warn('The patch was made on another edition of the plan: check the map for rooms it puts back.');
    }
    const { roomsOf } = await runner.import('/src/shared/plans.ts');
    const patched = plans.patchedPlan(curatedWorld, read);
    const known = roomsOf(curatedWorld);
    const added = Object.keys(roomsOf(patched)).filter((key) => !(key in known)).length;
    writeActs(plans.frozenPlan(patched));
    console.log(
        `Laid ${Object.keys(read.chunks).length} rooms, ${added} of them new, and ${Object.keys(read.edges).length} edges into src/design/curated/.`,
    );
};

try {
    if (command === 'map') {
        const { curatedMap } = await runner.import('/src/world/curatedMap.ts');
        console.log(curatedMap());
    } else if (command === 'freeze') {
        const { rooms, edges } = plans.ruledParts(curatedWorld);
        writeActs(plans.frozenPlan(curatedWorld));
        console.log(`Pinned ${Object.keys(rooms).length} rooms and ${edges.length} edges, in src/design/curated/.`);
    } else if (command === 'patch' && file) {
        await patch(file);
    } else {
        console.error('Usage: node scripts/curated/curated.ts map|freeze|patch <file>');
        process.exitCode = 1;
    }
} finally {
    await runner.close();
    await server.close();
}
