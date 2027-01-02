/**
 * Asks the pages the game's sounds and scans come from what licence each is under, and fails if one is not free to use:
 *
 *   node scripts/licences/sources.ts
 *
 * Freesound, Wikimedia Commons and SMK Open give each work a licence of its own, so each is asked for. All that Poly Haven and
 * Three D Scans give away is free alike, and the one scan from MyMiniFactory was looked at by hand. GitHub runs this
 * when what is credited changes (.github/workflows/licences.yml).
 */
import { setTimeout as pause } from 'node:timers/promises';
import { type Asset, assets } from './thirdParty.ts';

/** Seconds between two requests, so that no archive is hurried. */
const betweenRequests = 1;
const headers = { 'User-Agent': 'wake-up-licence-check/1.0 (https://github.com/danielfornies/liminal)' };

/**
 * Sounds their author has deleted from Freesound, so that nothing there says what they were given under. Each was credited as
 * CC0 when it was imported, which cannot be taken back. A sound deleted since fails the check until it is looked at.
 */
const knownDeleted: ReadonlySet<string> = new Set(
    [813055, 813080, 814881, 814976].map((id) => `https://freesound.org/people/AudioPapkin/sounds/${id}/`),
);

const answerOf = async (url: string): Promise<string> => {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);

    return response.text();
};

type Archive = { licenceOf: (page: URL) => Promise<string>; free: RegExp };

const archives: Readonly<Record<string, Archive>> = {
    'freesound.org': {
        licenceOf: async ({ href }) => {
            const page = await answerOf(href);
            if (page.includes('This sound has been deleted')) throw new Error('deleted by its author');

            const links = page.matchAll(/creativecommons\.org\/([a-z]+\/[a-z0-9+-]+)/gi);
            return [...new Set([...links].map(([, licence]) => licence))].join(', ');
        },
        free: /^publicdomain\/zero$/,
    },
    'commons.wikimedia.org': {
        licenceOf: async ({ pathname }) => {
            const title = pathname.slice('/wiki/'.length);
            const query = 'action=query&format=json&prop=imageinfo&iiprop=extmetadata';
            const answer = JSON.parse(
                await answerOf(`https://commons.wikimedia.org/w/api.php?${query}&titles=${title}`),
            );
            const [file] = Object.values<{ imageinfo?: { extmetadata: Record<string, { value: string }> }[] }>(
                answer.query.pages,
            );
            return file.imageinfo?.[0].extmetadata.LicenseShortName?.value ?? '';
        },
        free: /^(?:public domain|CC0|PD\b)/i,
    },
    'open.smk.dk': {
        licenceOf: async ({ pathname }) => {
            const number = pathname.split('/').at(-1);
            const answer = JSON.parse(await answerOf(`https://api.smk.dk/api/v1/art?object_number=${number}`));
            return answer.items?.[0]?.public_domain ? 'public domain' : 'not marked as public domain';
        },
        free: /^public domain$/,
    },
};

const byPage = new Map<string, Asset>(assets().map((asset) => [asset.page, asset]));
const notFree: string[] = [];
const unread: string[] = [];
const deleted: string[] = [];
let free = 0;
for (const [page, { title, by }] of byPage) {
    const url = new URL(page);
    const archive = archives[url.hostname];
    if (!archive) continue;

    try {
        const licence = await archive.licenceOf(url);
        if (archive.free.test(licence)) free++;
        else notFree.push(`- ${title}, by ${by}: ${licence || 'no licence found'}, ${page}`);
    } catch (error) {
        const list = knownDeleted.has(page) ? deleted : unread;
        list.push(`- ${title}, by ${by}: ${error instanceof Error ? error.message : error}, ${page}`);
    }
    await pause(betweenRequests * 1000);
}

console.log(`${free} works are free to use, as their own pages say.`);
if (deleted.length)
    console.log(`\n${deleted.length} were CC0 when imported, and are known to be deleted:\n\n${deleted.join('\n')}`);
if (unread.length) console.log(`\n${unread.length} pages could not be read:\n\n${unread.join('\n')}`);
if (notFree.length) console.log(`\n${notFree.length} works are not free to use:\n\n${notFree.join('\n')}`);
if (notFree.length || unread.length) process.exitCode = 1;
