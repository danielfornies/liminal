import { sampleLibrary } from '../../design/sampleLibrary';
import { creditSections, namesIn } from '../creditsList';

const files = import.meta.glob<string>('/public/**/CREDITS.md', { query: '?raw', import: 'default', eager: true });
const creditsUnder = (folder: string): string => files[`/public/${folder}/CREDITS.md`];

describe('the credits', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    test.each(['textures', 'sounds/doors', 'sounds/player', 'sounds/thunder'])('read everyone %s names', (folder) => {
        const text = creditsUnder(folder);
        const lines = text.split('\n').filter((line) => /^(\| `|- `)/.test(line));
        expect(lines.length).toBeGreaterThan(0);
        expect(namesIn(text).length).toBeGreaterThanOrEqual(lines.length);
    });

    test('name everyone whose recording is in the game, each once', async () => {
        vi.stubGlobal(
            'fetch',
            async (url: string) => new Response(creditsUnder(url.replace(/^\/|\/CREDITS\.md$/g, ''))),
        );
        const sections = await creditSections();
        const names = sections.flatMap((section) => section.names).join(' · ');
        for (const { author } of sampleLibrary) expect(names).toContain(author);
        for (const section of sections) expect(new Set(section.names).size).toBe(section.names.length);
        for (const { licence } of sections.slice(-3)) expect(licence).toMatch(/licen[sc]e/i);
    });
});
