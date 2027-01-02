import licence from '../../../LICENSE?raw';
import list from '../../../public/THIRD_PARTY_LICENSES.md?raw';
import { author, copyrightYears } from '../../design/authorship';
import { sampleLibrary } from '../../design/sampleLibrary';
import { scans } from '../../design/scans';
import { creditSections, musicTitles, thirdPartyIn } from '../creditsList';

describe('the credits', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', async () => new Response(list));
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    test('open with whose game it is, as its licence says, and whose music', async () => {
        const [maker, music] = await creditSections();
        expect(licence).toContain(`${copyrightYears} ${author}`);
        expect(maker).toMatchObject({ title: 'Created by', name: author });
        expect(music).toMatchObject({ title: 'Music by', name: author, works: musicTitles() });
    });

    test('name each recording of the music once, without its parts and times', () => {
        const titles = musicTitles();
        expect(titles).toEqual(
            expect.arrayContaining(['A New Day', 'Cathedral II', 'Cave of poetry', 'Equilibrium 1.1']),
        );
        for (const title of titles) expect(title).not.toMatch(/\d:\d\d|,/);
    });

    test('read every line of the list of licences', () => {
        const { notices, works } = thirdPartyIn(list);
        expect(works).toHaveLength(list.split('\n').filter((line) => / https:\S+ \|$/.test(line)).length);
        expect(notices).toHaveLength(list.match(/^### /gm)?.length ?? 0);
    });

    test('name everyone who gave something, and carry the licence of each thing that needs it', async () => {
        const sections = await creditSections();
        const said = JSON.stringify(sections);
        for (const { author: maker } of sampleLibrary) expect(said).toContain(JSON.stringify(maker).slice(1, -1));
        for (const { title } of Object.values(scans)) expect(said).toContain(title);
        const notices = sections.flatMap((section) => (section.kind === 'notice' ? [section] : []));
        expect(notices.map(({ title }) => title)).toEqual(['Spectral', 'Ysabeau', 'three.js', 'fflate']);
        for (const { text } of notices) expect(text).toMatch(/copyright/i);
        for (const section of sections)
            if (section.kind === 'works') expect(section.works.length).toBeGreaterThan(0);
            else if (section.kind === 'people') expect(section.names.length).toBeGreaterThan(0);
    });
});
