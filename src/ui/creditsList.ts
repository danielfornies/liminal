// The package lets nothing import its licence by name.
import threeLicence from '../../node_modules/three/LICENSE?raw';
import { sampleLibrary } from '../design/sampleLibrary';
import { scans } from '../design/scans';
import { servedUrl } from '../shared/served';
import spectralLicence from './fonts/OFL-Spectral.txt?raw';
import ysabeauLicence from './fonts/OFL-Ysabeau.txt?raw';

/** What some people gave the game: what it is, where to find more of it, and their names or the works'. */
export type CreditSection = {
    title: string;
    note: string;
    page?: { name: string; url: string };
    names: readonly string[];
    /** The words that must go wherever the work goes. */
    licence?: string;
};

/** The columns of each row of a table of recordings: its file, the recording, who made it and where it is from. */
const tableRow = /^\| `[^|]+` \| [^|]+ \| (?<by>[^|]+) \| http/gm;
/** A line of the list of photographs: its folder, its name, who took it and where it is from. */
const photographLine = /^- `[^`]+`: "[^"]+" by (?<by>.+?), https/gm;

/** Everyone a list of credits under `public/` names. */
export const namesIn = (credits: string): string[] =>
    [tableRow, photographLine].flatMap((line) =>
        [...credits.matchAll(line)].flatMap(({ groups }) => groups?.by.split(', ') ?? []),
    );

/** Each name once, as a reader looks for it. */
const inOrder = (names: readonly string[]): string[] =>
    [...new Set(names.map((name) => name.trim()))].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));

const read = async (folder: string): Promise<string[]> => {
    const response = await fetch(servedUrl(`${folder}/CREDITS.md`));
    if (!response.ok) throw new Error(`No credits in ${folder}: ${response.status}`);

    return namesIn(await response.text());
};

export const creditSections = async (): Promise<CreditSection[]> => {
    const [surfaces, ...recordings] = await Promise.all(
        ['textures', 'sounds/doors', 'sounds/player', 'sounds/thunder'].map(read),
    );
    const given: readonly { licence: string; author: string; title: string }[] = sampleLibrary;
    return [
        {
            title: 'Sculptures',
            note: 'Scanned in the museums that keep them, and given away by Three D Scans, SMK Open, Thorvaldsens Museum and Poly Haven.',
            page: { name: 'threedscans.com', url: 'https://threedscans.com' },
            names: Object.values(scans).map((scan) =>
                'artist' in scan ? `${scan.title}, ${scan.artist}` : scan.title,
            ),
        },
        {
            title: 'Sounds',
            note: 'Recorded by the people of Freesound, and given to everyone.',
            page: { name: 'freesound.org', url: 'https://freesound.org' },
            names: inOrder([
                ...recordings.flat(),
                ...given.filter(({ licence }) => licence === 'CC0').map(({ author }) => author),
            ]),
        },
        {
            title: 'Old records',
            note: 'So old that they belong to nobody.',
            names: given.filter(({ licence }) => licence !== 'CC0').map(({ title, author }) => `${title}, ${author}`),
        },
        {
            title: 'Surfaces',
            note: 'Photographed for Poly Haven, and given to everyone.',
            page: { name: 'polyhaven.com', url: 'https://polyhaven.com' },
            names: inOrder(surfaces),
        },
        { title: 'Spectral', note: 'A typeface, for what the dream says.', names: [], licence: spectralLicence },
        { title: 'Ysabeau', note: 'A typeface, for small print.', names: [], licence: ysabeauLicence },
        {
            title: 'three.js',
            note: 'It draws all of it.',
            page: { name: 'threejs.org', url: 'https://threejs.org' },
            names: [],
            licence: threeLicence,
        },
    ];
};
