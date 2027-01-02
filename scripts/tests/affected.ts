/**
 * Runs the tests a change can reach, so preflight need not build every room on the laptop. Every suite
 * runs on GitHub on every push (.github/workflows/test.yml).
 *
 *   pnpm test:affected                     the working diff, untracked files included
 *   pnpm test:affected origin/main         and the commits since origin/main
 *   pnpm test:affected -- -t sewerTunnel   anything after `--` goes to Vitest
 *
 * Vitest's `--changed` picks the test files that import a changed file. Every recipe reaches the
 * room-by-room suites through the archetype registry, so they would always run whole. This script works
 * out which recipe files a change reaches. If it reaches nothing those suites share, it names those files
 * in ROOM_FILES, and the suites build only their rooms (src/construction/tests/roomsUnderTest.ts).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const registry = 'src/design/archetypes/index.ts';
/** The suites that build every room; what they import, short of a recipe file, every room shares. */
const roomSuites = [
    'src/construction/tests/archetypeChecks.ts',
    'src/construction/tests/roomsUnderTest.ts',
    'src/construction/tests/budgetChecks.ts',
    'src/construction/tests/chunkWorker.test.ts',
    'src/world/tests/FootingIndex.test.ts',
];

const separator = process.argv.indexOf('--');
const ours = separator < 0 ? process.argv.slice(2) : process.argv.slice(2, separator);
const forVitest = separator < 0 ? [] : process.argv.slice(separator + 1);
const base = ours[0];

const git = (...args: string[]): string[] =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);

const changed = [...git('diff', '--name-only', base ?? 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')];

if (changed.length === 0) {
    console.log('Nothing has changed, so no test needs to run.');
    process.exit(0);
}

const sourceFiles = (folder: string): string[] =>
    readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
        const path = `${folder}/${entry.name}`;
        if (entry.isDirectory()) return sourceFiles(path);

        return path.endsWith('.ts') ? [path] : [];
    });

/** An import or export from a relative path: what it names, if anything, and where from. */
const statement = /^\s*(?:import|export)\s+(?:([^'"]*?)\s+from\s+)?'(\.[^'?]+)[^']*'/gm;
const dynamicImport = /\bimport\(\s*'(\.[^'?]+)[^']*'\s*\)/g;

/** Whether an import names only types, which leave nothing behind when it runs. */
const typesOnly = (names: string | undefined): boolean =>
    names !== undefined &&
    (/^type\b/.test(names) ||
        (/^\{[^}]*\}$/s.test(names) &&
            names
                .slice(1, -1)
                .split(',')
                .filter((name) => name.trim())
                .every((name) => /^\s*type\s/.test(name))));

/** The source files each file imports to run, by repository path. */
const importsOf = new Map(
    sourceFiles('src').map((file): [string, string[]] => {
        const text = readFileSync(join(root, file), 'utf8');
        const specifiers = [
            ...[...text.matchAll(statement)].filter(([, names]) => !typesOnly(names)).map(([, , path]) => path),
            ...[...text.matchAll(dynamicImport)].map(([, path]) => path),
        ];
        const imported = specifiers.flatMap((specifier) => {
            const path = relative(root, resolve(root, dirname(file), specifier));
            const found = [path, `${path}.ts`, `${path}/index.ts`].find(
                (candidate) => candidate.endsWith('.ts') && existsSync(join(root, candidate)),
            );
            return found ? [found] : [];
        });
        return [file, imported];
    }),
);

/** Every file reachable from `starts`, not passing through `fence`. */
const reach = (starts: string[], fence = new Set<string>()): Set<string> => {
    const seen = new Set<string>();
    const visit = (file: string) => {
        if (seen.has(file) || fence.has(file)) return;

        seen.add(file);
        for (const next of importsOf.get(file) ?? []) visit(next);
    };
    for (const start of starts) visit(start);
    return seen;
};

/** Recipe files the registry imports only for their records, such as `sewerArchetypes`. */
const recipeFiles = new Set(
    [...readFileSync(join(root, registry), 'utf8').matchAll(/import \{([^}]+)\} from '(\.\/[^']+)'/g)]
        .filter(([, names]) => names.split(',').every((name) => name.trim().endsWith('Archetypes')))
        .map(([, , specifier]) => `src/design/archetypes/${specifier.slice(2)}.ts`),
);

const changedSources = changed.filter((file) => importsOf.has(file));
const shared = reach(roomSuites, recipeFiles);
// A change outside src/, as to package.json or vite.config.ts, may reach every test, so it builds every room. No test
// sees the docs or the photographs of the rooms.
const isUnseen = (file: string): boolean => file.endsWith('.md') || /^thumbnails\/.+\.webp$/.test(file);
const touchesShared =
    changedSources.some((file) => shared.has(file)) ||
    changed.some((file) => !file.startsWith('src/') && !isUnseen(file));
// What reaches the registry from a recipe file does not build that file's rooms out of the others.
const reachedRecipes = [...recipeFiles].filter((recipe) => {
    const reached = reach([recipe], new Set([registry]));
    return changedSources.some((file) => reached.has(file));
});
const someRooms = !touchesShared && reachedRecipes.length > 0;
if (touchesShared) console.log('The change reaches what every room shares, so every room is built.');
else if (someRooms) console.log(`Building only the rooms of ${reachedRecipes.join(', ')}.`);

const vitest = spawnSync(
    join(root, 'node_modules/.bin/vitest'),
    ['run', '--root', root, base ? `--changed=${base}` : '--changed', ...forVitest],
    {
        stdio: 'inherit',
        env: someRooms
            ? { ...process.env, ROOM_FILES: reachedRecipes.map((file) => file.split('/').at(-1)).join(',') }
            : process.env,
    },
);
process.exit(vitest.status ?? 1);
