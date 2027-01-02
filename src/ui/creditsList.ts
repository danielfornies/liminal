import { author } from '../design/authorship';
import { musicLibrary } from '../design/musicLibrary';
import { servedUrl } from '../shared/served';

/** A work and whoever made it. */
type Credited = { title: string; by: string };

/** What made the game: what it is, whose it is, where to find more of it, and the licence it was given under. */
export type CreditSection = { title: string; note?: string; page?: { name: string; url: string } } & (
    | { kind: 'author'; name: string; works: readonly string[] }
    | { kind: 'people'; names: readonly string[]; licence: string }
    | { kind: 'works'; works: readonly Credited[]; licence: string }
    /** Software or a typeface. `text` is the words that must go wherever the work goes. */
    | { kind: 'notice'; licence: string; text: string }
);

type Notice = { heading: string; name: string; licence: string; page: string; text: string };
type Work = Credited & { heading: string; licence: string };

const noticeIn = /^### (?<name>.+)\n\n(?<licence>[^,\n]+), (?<page>\S+)\n\n```text\n(?<text>[\s\S]*?)\n```$/gm;
const rowIn = /^\| (?!Title \||--- \|)(?<title>.+?) (?<!\\)\| (?<by>.+?) (?<!\\)\| (?<licence>[^|]+) \| \S+ \|$/gm;

/** What `public/THIRD_PARTY_LICENSES.md` lists, as `scripts/licences/thirdParty.ts` writes it, each under its heading. */
export const thirdPartyIn = (list: string): { notices: Notice[]; works: Work[] } => {
    const parts = list.split(/^## /m).slice(1);
    const under = <T>(pattern: RegExp): T[] =>
        parts.flatMap((part) => {
            const heading = part.slice(0, part.indexOf('\n'));
            return [...part.matchAll(pattern)].map(({ groups }) => {
                const cells = Object.entries(groups ?? {}).map(([key, cell]) => [key, cell.replaceAll('\\|', '|')]);
                return { heading, ...Object.fromEntries(cells) } as T;
            });
        });
    return { notices: under<Notice>(noticeIn), works: under<Work>(rowIn) };
};

/** Each once, as a reader looks for it. */
const inOrder = (names: readonly string[]): string[] =>
    [...new Set(names)].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));

/** The recordings the music was cut from, by name: a clip's title goes on with its part and its times. */
export const musicTitles = (): string[] =>
    inOrder(
        musicLibrary.map(({ title }) => {
            const name = title.replace(/(?:, \w+)? \d+:\d\d–\d+:\d\d$/, '').replaceAll('-', ' ');
            return name[0].toUpperCase() + name.slice(1);
        }),
    );

/** What is said of some software and typefaces, by name. */
const noticeNotes: Readonly<Record<string, string>> = {
    three: 'It draws all of it.',
    fflate: 'It unpacks the sculptures.',
    Spectral: 'For what the dream says.',
    Ysabeau: 'For small print.',
};

export const creditSections = async (): Promise<CreditSection[]> => {
    const response = await fetch(servedUrl('THIRD_PARTY_LICENSES.md'));
    if (!response.ok) throw new Error(`No list of third-party licences: ${response.status}`);

    const { notices, works } = thirdPartyIn(await response.text());
    const listed = (heading: string, isListed = (_licence: string) => true) => {
        const found = works.filter((work) => work.heading === heading && isListed(work.licence));
        return { works: found, licence: inOrder(found.map(({ licence }) => licence)).join(' · ') };
    };
    const people = ({ works: made, licence }: ReturnType<typeof listed>) =>
        ({ kind: 'people', names: inOrder(made.flatMap(({ by }) => by.split(', '))), licence }) as const;
    const noticed = (heading: string): CreditSection[] =>
        notices
            .filter((notice) => notice.heading === heading)
            .map(({ name, page, licence, text }) => ({
                kind: 'notice',
                title: name === 'three' ? 'three.js' : name,
                note: noticeNotes[name],
                page: { name: new URL(page).host, url: page },
                licence,
                text,
            }));
    return [
        { kind: 'author', title: 'Created by', name: author, works: [] },
        { kind: 'author', title: 'Music by', name: author, works: musicTitles() },
        {
            title: 'Sculptures',
            note: 'Scanned in the museums that keep them, and given away by Three D Scans, SMK Open, Thorvaldsens Museum and Poly Haven.',
            page: { name: 'threedscans.com', url: 'https://threedscans.com' },
            kind: 'works',
            ...listed('Sculptures'),
        },
        {
            title: 'Sounds',
            note: 'Recorded by the people of Freesound, and given to everyone.',
            page: { name: 'freesound.org', url: 'https://freesound.org' },
            ...people(listed('Sounds', (licence) => licence === 'CC0')),
        },
        {
            title: 'Old records',
            note: 'So old that they belong to nobody.',
            kind: 'works',
            ...listed('Sounds', (licence) => licence !== 'CC0'),
        },
        {
            title: 'Surfaces',
            note: 'Photographed for Poly Haven, and given to everyone.',
            page: { name: 'polyhaven.com', url: 'https://polyhaven.com' },
            ...people(listed('Surfaces')),
        },
        ...noticed('Typefaces'),
        ...noticed('Software'),
    ];
};
