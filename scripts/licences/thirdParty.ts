import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { author } from '../../src/design/authorship.ts';
import { sampleLibrary } from '../../src/design/sampleLibrary.ts';

const root = resolve(import.meta.dirname, '../..');
const publicFolder = join(root, 'public');
const fontsFolder = join(root, 'src/ui/fonts');

/** Where the list is kept: under `public/`, so that the site and the desktop version both carry it. */
export const thirdPartyFile = join(publicFolder, 'THIRD_PARTY_LICENSES.md');

/** What lets anyone use, change and sell a work without asking, whether or not its notice must go with it. */
const freeLicences = [
    'MIT',
    'ISC',
    '0BSD',
    'Zlib',
    'BSD-2-Clause',
    'BSD-3-Clause',
    'Apache-2.0',
    'OFL-1.1',
    'CC0',
    'Public domain',
] as const;

type FreeLicence = (typeof freeLicences)[number];

const isFree = (licence: unknown): licence is FreeLicence => freeLicences.some((free) => free === licence);

const freeOrThrow = (name: string, licence: unknown): FreeLicence => {
    if (isFree(licence)) return licence;

    throw new Error(`${name} is under ${licence ?? 'no licence'}, which is not one of: ${freeLicences.join(', ')}`);
};

/** Software or a typeface, whose licence must go wherever it goes. */
type Noticed = { name: string; page: string; licence: FreeLicence; text: string };

/** A sound, a sculpture or a surface in the game, and the page it is given away on. */
export type Asset = { file: string; title: string; by: string; licence: FreeLicence; page: string };

const filesIn = (folder: string): string[] =>
    readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name));

const importedFrom = /\b(?:from|import)\s*\(?\s*'([^'\s]+)'/g;
const specifiersIn = (file: string): string[] =>
    [...readFileSync(file, 'utf8').matchAll(importedFrom)].map(([, specifier]) => specifier);

/** What the game's own code imports from packages, its tests aside. */
const packageImports = (): string[] => {
    const sources = filesIn(join(root, 'src')).filter((file) => file.endsWith('.ts') && !file.includes('/tests/'));
    const specifiers = sources.flatMap(specifiersIn).filter((specifier) => !/^(?:\.|virtual:)/.test(specifier));
    return [...new Set(specifiers)].sort();
};

const packageName = (specifier: string): string =>
    specifier
        .split('/')
        .slice(0, specifier.startsWith('@') ? 2 : 1)
        .join('/');

/** The folder of a package as `from`, a folder, would import it. */
const packageFolder = (name: string, from: string): string => {
    const entry = createRequire(join(from, 'package.json')).resolve(name);
    const marker = `/node_modules/${name}/`;
    return entry.slice(0, entry.lastIndexOf(marker) + marker.length - 1);
};

const noticeOf = (folder: string): Noticed & { dependencies: string[] } => {
    const {
        name,
        license,
        homepage,
        dependencies = {},
    } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
    const file = readdirSync(folder).find((entry) => /^licen[sc]e(?:\.(?:md|txt))?$/i.test(entry));
    if (!file) throw new Error(`${name} has no licence file in ${folder}`);

    return {
        name,
        page: homepage,
        licence: freeOrThrow(name, license),
        text: readFileSync(join(folder, file), 'utf8'),
        dependencies: Object.keys(dependencies),
    };
};

/** Packages that depend on a library three.js carries a copy of, by the library's file: what has its licence at hand. */
const carriedByThree: Readonly<Record<string, { name: string; neededBy: string }>> = {
    'fflate.module.js': { name: 'fflate', neededBy: '@types/three' },
};

/** The libraries of others inside three.js that the game reaches through the parts of it that it imports. */
const carriedLibraries = (imports: readonly string[]): string[] => {
    const addons = join(packageFolder('three', root), 'examples/jsm');
    const reached = new Set<string>();
    const visit = (file: string): void => {
        if (reached.has(file)) return;

        reached.add(file);
        for (const specifier of specifiersIn(file).filter((name) => name.startsWith('.')))
            visit(resolve(dirname(file), specifier));
    };
    for (const specifier of imports.filter((name) => name.startsWith('three/addons/')))
        visit(join(addons, specifier.slice('three/addons/'.length)));
    return [...reached].filter((file) => relative(addons, file).startsWith('libs/')).map((file) => basename(file));
};

const software = (): Noticed[] => {
    const imports = packageImports();
    const notices = new Map<string, Noticed>();
    const add = (name: string, from: string): void => {
        if (notices.has(name)) return;

        const folder = packageFolder(name, from);
        const { dependencies, ...notice } = noticeOf(folder);
        notices.set(name, notice);
        for (const dependency of dependencies) add(dependency, folder);
    };
    for (const specifier of imports) add(packageName(specifier), root);
    for (const file of carriedLibraries(imports)) {
        const library = carriedByThree[file];
        if (!library) throw new Error(`three.js carries ${file}, which is someone else's: name it in carriedByThree`);

        const neededBy = dirname(createRequire(join(root, 'package.json')).resolve(`${library.neededBy}/package.json`));
        add(library.name, neededBy);
    }
    return [...notices.values()];
};

const typefaces = (): Noticed[] => {
    const files = readdirSync(fontsFolder);
    const licensed = files.flatMap((file) => /^OFL-(.+)\.txt$/.exec(file)?.[1] ?? []);
    for (const file of files.filter((name) => name.endsWith('.woff2')))
        if (!licensed.some((name) => file.startsWith(name.toLowerCase())))
            throw new Error(`${file} has no licence beside it in src/ui/fonts/`);
    return licensed.map((name) => {
        const text = readFileSync(join(fontsFolder, `OFL-${name}.txt`), 'utf8');
        if (!/SIL Open Font License, Version 1\.1/i.test(text)) throw new Error(`${name} is not under the OFL 1.1`);

        return { name, page: /\((https:[^)]+)\)/.exec(text)?.[1] ?? '', licence: 'OFL-1.1', text };
    });
};

/** What each archive says of all it gives away, where its pages are. */
const archiveLicences: Readonly<Record<string, FreeLicence>> = {
    'freesound.org': 'CC0',
    'polyhaven.com': 'CC0',
    'www.myminifactory.com': 'CC0',
    'threedscans.com': 'Public domain',
    'open.smk.dk': 'Public domain',
};

const row = /^\| `(?<file>[^`]+)` \| (?<title>[^|]+) \| (?<by>[^|]+) \|(?: [^|]+ \|)? (?<page>https?:[^ ]+) \|$/gm;
const line = /^- `(?<file>[^`]+)`: "(?<title>[^"]+)" by (?<by>.+?), (?<page>https?:[^\s,]+)/gm;

/** What a `CREDITS.md` under `public/` lists, each with its file's path from `public/`. */
const creditedIn = (credits: string): Asset[] => {
    const folder = relative(publicFolder, dirname(credits));
    const text = readFileSync(credits, 'utf8');
    return [row, line].flatMap((pattern) =>
        [...text.matchAll(pattern)].map(({ groups }) => {
            const { file, title, by, page } = groups as Record<'file' | 'title' | 'by' | 'page', string>;
            const licence = freeOrThrow(page, archiveLicences[new URL(page).hostname]);
            return { file: join(folder, file), title, by, licence, page };
        }),
    );
};

/** Every sound, sculpture and surface in the game that someone else made. */
export const assets = (): Asset[] => [
    ...sampleLibrary.map(({ id, title, author, licence, source }) => ({
        file: `sounds/${id}.m4a`,
        title,
        by: author,
        licence: freeOrThrow(source, licence),
        page: source,
    })),
    ...filesIn(publicFolder)
        .filter((file) => basename(file) === 'CREDITS.md')
        .sort()
        .flatMap(creditedIn),
];

/** The files in the folders of what others made that nobody is credited for. */
export const uncredited = (credited: readonly Asset[]): string[] =>
    ['sounds', 'scans', 'textures']
        .flatMap((folder) => filesIn(join(publicFolder, folder)))
        .map((file) => relative(publicFolder, file))
        .filter((file) => basename(file) !== 'CREDITS.md')
        .filter((file) => !credited.some((asset) => file.startsWith(asset.file)));

const noticeSection = ({ name, page, licence, text }: Noticed): string[] => [
    `### ${name}`,
    '',
    `${licence}, ${page}`,
    '',
    '```text',
    text.replaceAll('\r\n', '\n').trim(),
    '```',
    '',
];

const assetTable = (heading: string, listed: readonly Asset[]): string[] => [
    `## ${heading}`,
    '',
    '| Title | By | Licence | Source |',
    '| --- | --- | --- | --- |',
    ...new Set(
        listed.map(({ title, by, licence, page }) =>
            [title, by, licence, page].reduce((cells, cell) => `${cells} ${cell.replaceAll('|', '\\|')} |`, '|'),
        ),
    ),
    '',
];

/**
 * The whole list, which the game's credits read too (`src/ui/creditsList.ts`). It throws if anything in the game is under a licence that is not free, or is credited to nobody.
 */
export const thirdPartyLicences = (): string => {
    const credited = assets();
    const missing = uncredited(credited);
    if (missing.length) throw new Error(`Nobody is credited for ${missing.join(', ')}`);

    const under = (folder: string): Asset[] => credited.filter(({ file }) => file.startsWith(`${folder}/`));
    return [
        '# Third-party licences',
        '',
        '<!-- Written by `pnpm licences`. Run it again rather than editing this. -->',
        '',
        'What others made that is in Wake Up, each free to use in a game that is sold. The rest of the game, its music',
        `included, is by ${author} and under its own licence, \`LICENSE\` in its repository. The desktop version also runs on`,
        'Electron (MIT, https://www.electronjs.org), which carries Chromium and its own notices.',
        '',
        '- **CC0** gives a work to the public domain: https://creativecommons.org/publicdomain/zero/1.0/',
        '- **Public domain**, for the scans, is said by the archive that gives them away. For the old records it is so in the',
        '  United States, where they were made. Elsewhere a song may outlast its record.',
        '',
        '## Software',
        '',
        ...software().flatMap(noticeSection),
        '## Typefaces',
        '',
        ...typefaces().flatMap(noticeSection),
        ...assetTable('Sounds', under('sounds')),
        ...assetTable('Sculptures', under('scans')),
        ...assetTable('Surfaces', under('textures')),
    ]
        .join('\n')
        .trimEnd()
        .concat('\n');
};
