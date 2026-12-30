import { vi } from 'vitest';
import { emptySave, lastPlayedWorld, loadSave, parseSave, storedWorlds, storeSave } from '../worldSave';
import { stubStorage } from './fakeStorage';

describe('worldSave', () => {
    test('keeps whether the player has woken, home through the exit', () => {
        for (const awake of [true, false]) {
            const save = { ...emptySave(), escaped: { seconds: 60, places: 4 }, awake };
            expect(parseSave(JSON.parse(JSON.stringify(save))).awake).toBe(awake);
        }
        expect(parseSave({ ...emptySave(), awake: 'yes' }).awake).toBeUndefined();
    });

    test('begins a dream again whose exit was laid in the hallway out of the home, and no other', () => {
        const steps = [{ zone: 'skyway' as const }];
        const shutIn = {
            ...emptySave(),
            steps,
            journey: 15 as const,
            exit: { x: -1, z: -2 },
            player: { position: [-8, 1.7, -24] as [number, number, number], yaw: 0 },
            discovered: ['-1,-2'],
            playSeconds: 90,
        };
        const again = parseSave(JSON.parse(JSON.stringify(shutIn)));
        expect(again).toMatchObject({ chunks: {}, edges: {}, steps, playSeconds: 90 });
        for (const key of ['exit', 'journey', 'player', 'discovered'] as const) expect(again[key]).toBeUndefined();

        for (const kept of [
            { ...shutIn, exit: { x: -14, z: -29 } },
            { ...shutIn, exitFrom: { x: -1, z: -5 } },
            { ...shutIn, journey: 7 as const },
            { ...shutIn, escaped: { seconds: 60, places: 1 } },
        ])
            expect(parseSave(JSON.parse(JSON.stringify(kept))).exit).toEqual(kept.exit);
    });

    test('keeps whether the player has gone out through the front door', () => {
        const save = { ...emptySave(), escaped: { seconds: 60, places: 4 }, awake: true, wentOut: true as const };
        expect(parseSave(JSON.parse(JSON.stringify(save))).wentOut).toBe(true);
        expect(parseSave({ ...emptySave(), wentOut: 'yes' }).wentOut).toBeUndefined();
    });

    test('keeps the preset a world was made with; worlds that drift name none', () => {
        expect(parseSave({ ...emptySave(), preset: 'greyHours' }).preset).toBe('greyHours');
        expect(parseSave({ ...emptySave(), preset: 'drift' }).preset).toBeUndefined();
        expect(parseSave({ ...emptySave(), preset: 'nowhere' }).preset).toBeUndefined();
    });

    test('keeps the mood of each place, and reads one this build does not know as none', () => {
        const chunks = {
            '1,0': { zone: 'office', archetype: 'openOffice', variant: 0, mood: 'eerie' },
            '2,0': { zone: 'office', archetype: 'openOffice', variant: 0, mood: 'giddy' },
        };
        const parsed = parseSave({ ...emptySave(), chunks });
        expect(parsed.chunks['1,0'].mood).toBe('eerie');
        expect(parsed.chunks['2,0']).toBeDefined();
        expect(parsed.chunks['2,0'].mood).toBeUndefined();
    });

    test('keeps that a place leaks into the next, and takes no other word for it', () => {
        const chunk = { zone: 'office', archetype: 'openOffice', variant: 0 };
        const chunks = { '1,0': { ...chunk, mingles: true }, '2,0': { ...chunk, mingles: 'yes' }, '3,0': chunk };
        const parsed = parseSave({ ...emptySave(), chunks });
        expect(parsed.chunks['1,0'].mingles).toBe(true);
        expect(parsed.chunks['2,0'].mingles).toBeUndefined();
        expect(parsed.chunks['3,0'].mingles).toBeUndefined();
    });

    test('keeps that nature ripens in a place, and takes no other word for it', () => {
        const chunk = { zone: 'forest', archetype: 'forestPath', variant: 0 };
        const chunks = { '1,0': { ...chunk, ripens: true }, '2,0': { ...chunk, ripens: 'yes' }, '3,0': chunk };
        const parsed = parseSave({ ...emptySave(), chunks });
        expect(parsed.chunks['1,0'].ripens).toBe(true);
        expect(parsed.chunks['2,0'].ripens).toBeUndefined();
        expect(parsed.chunks['3,0'].ripens).toBeUndefined();
    });

    test('keeps how the dream turned the strangeness of each place and coloured it, less what this build does not know', () => {
        const chunks = {
            '1,0': {
                zone: 'office',
                archetype: 'openOffice',
                variant: 0,
                stranger: 1.4,
                held: 'wondrous',
                tint: { mood: 'eerie', share: 0.3 },
            },
            '2,0': {
                zone: 'office',
                archetype: 'openOffice',
                variant: 0,
                stranger: 'very',
                held: 'giddy',
                tint: { mood: 'giddy', share: 0.3 },
            },
        };
        const parsed = parseSave({ ...emptySave(), chunks });
        expect(parsed.chunks['1,0']).toMatchObject({
            stranger: 1.4,
            held: 'wondrous',
            tint: { mood: 'eerie', share: 0.3 },
        });
        expect(parsed.chunks['2,0']).toEqual({ zone: 'office', archetype: 'openOffice', variant: 0 });
    });

    test('keeps how the statues of a hall stand to the way in, less what it does not know', () => {
        const hall = { zone: 'gallery', archetype: 'sculptureHall', variant: 0 };
        const chunks = {
            '1,0': { ...hall, turned: 'away', wayIn: 'n' },
            '2,0': { ...hall, turned: 'over', wayIn: 'up' },
        };
        const parsed = parseSave({ ...emptySave(), chunks });
        expect(parsed.chunks['1,0']).toMatchObject({ turned: 'away', wayIn: 'n' });
        expect(parsed.chunks['2,0']).toEqual(hall);
    });

    test('keeps the dead ends the dreamer strayed down or kept past, less any it cannot read', () => {
        const ways = [
            { entrance: 'v:1:3', answer: 'strayed' },
            { entrance: 'h:4:2', answer: 'kept' },
            { entrance: 'h:5:2', answer: 'ignored' },
        ];
        const parsed = parseSave({ ...emptySave(), dreamer: { knocks: [], ways } });
        expect(parsed.dreamer?.ways).toEqual(ways.slice(0, 2));
        expect(parseSave({ ...emptySave(), dreamer: { knocks: [] } }).dreamer?.ways).toEqual([]);
    });

    test('keeps what the architect reshaped, less anything but keys', () => {
        const edits = { chunks: ['1,-3', 4], edges: ['v:1:-3'] };
        expect(parseSave({ ...emptySave(), edits }).edits).toEqual({ chunks: ['1,-3'], edges: ['v:1:-3'] });
        expect(parseSave({ ...emptySave(), edits: { chunks: ['1,-3'] } }).edits).toEqual({
            chunks: ['1,-3'],
            edges: [],
        });
        expect(parseSave(emptySave()).edits).toBeUndefined();
    });

    test('keeps how often each uneasy moment has played, less what it does not know', () => {
        const unease = { runner: 1, glimpse: 2, roar: 3, swell: -1 };
        expect(parseSave({ ...emptySave(), unease }).unease).toEqual({ runner: 1, glimpse: 2 });
        expect(parseSave(emptySave()).unease).toBeUndefined();
    });

    test('keeps how each uneasy moment was met, less what it does not know', () => {
        const reactions = { knock: { turned: 1.5, danced: 2 }, breath: { ignored: -1 }, roar: { ran: 1 }, hush: 3 };
        expect(parseSave({ ...emptySave(), reactions }).reactions).toEqual({ knock: { turned: 1.5 } });
        expect(parseSave(emptySave()).reactions).toBeUndefined();
    });

    test('keeps what the statue remembers, less what it does not know', () => {
        const statue = { behind: 2, ahead: -1, nearness: 1, last: 'fled', pose: 'stopping' };
        expect(parseSave({ ...emptySave(), statue }).statue).toEqual({ ...statue, ahead: 0 });
        expect(parseSave({ ...emptySave(), statue: { last: 'danced', pose: 'flying' } }).statue).toEqual({
            behind: 0,
            ahead: 0,
            nearness: 0,
        });
        const counted = { ...statue, ahead: 1, answers: { fled: 2, danced: 4, rested: -1 } };
        expect(parseSave({ ...emptySave(), statue: counted }).statue).toEqual({ ...counted, answers: { fled: 2 } });
        expect(parseSave({ ...emptySave(), statue: { ...statue, ahead: 1, warned: true } }).statue?.warned).toBe(true);
        expect(parseSave({ ...emptySave(), statue: { ...statue, warned: 'yes' } }).statue).not.toHaveProperty('warned');
        const parted = { ...statue, ahead: 1, unburdened: true };
        expect(parseSave({ ...emptySave(), statue: parted }).statue?.unburdened).toBe(true);
        expect(parseSave({ ...emptySave(), statue: { ...parted, mirrored: true } }).statue?.mirrored).toBe(true);
        const occasions = { retraced: true, wentFirst: true, offered: true };
        expect(parseSave({ ...emptySave(), statue: { ...parted, ...occasions } }).statue).toMatchObject(occasions);
        expect(parseSave({ ...emptySave(), statue: { ...parted, unburdened: 1 } }).statue).not.toHaveProperty(
            'unburdened',
        );
        const looked = {
            at: [
                { kind: 'animal', species: 'horse' },
                { kind: 'animal', species: 'yeti' },
            ],
            found: true,
        };
        expect(parseSave({ ...emptySave(), statue: { ...statue, looked } }).statue?.looked).toEqual({
            at: [{ kind: 'animal', species: 'horse' }],
            found: true,
        });
        expect(parseSave({ ...emptySave(), statue }).statue).not.toHaveProperty('looked');
        expect(parseSave(emptySave()).statue).toBeUndefined();
    });

    test('keeps how each knocking door was answered, in order, less what it cannot read', () => {
        const knocks = [
            { door: 'h:4:9', answer: 'passed' },
            { door: 'v:2:7', answer: 'ignored' },
            { door: 3, answer: 'opened' },
            { door: 'v:5:1', answer: 'opened' },
        ];
        expect(parseSave({ ...emptySave(), dreamer: { knocks } }).dreamer).toEqual({
            knocks: [
                { door: 'h:4:9', answer: 'passed' },
                { door: 'v:5:1', answer: 'opened' },
            ],
            ways: [],
            stared: [],
            looked: {},
            beheld: {},
            rushing: 0,
            lingering: 0,
        });
        expect(parseSave(emptySave()).dreamer).toBeUndefined();
    });

    test('keeps where the dreamer slept, how the knock was met and what followed, less what it cannot read', () => {
        const slept = { beds: ['1.0 0.6 2.0', 4, 'floor'], carried: 2, called: 'passed' };
        const read = (dreamer: object) => parseSave(JSON.parse(JSON.stringify({ ...emptySave(), dreamer }))).dreamer;
        expect(read({ slept, dreads: true })).toMatchObject({
            slept: { beds: ['1.0 0.6 2.0', 'floor'], carried: 2, called: 'passed' },
            dreads: true,
        });
        expect(read({ slept: { ...slept, called: 'ignored', carried: 'twice' } })?.slept).toEqual({
            beds: ['1.0 0.6 2.0', 'floor'],
            carried: 0,
        });
        // A save from before anyone slept in the dream reads as it did.
        for (const dreamer of [{}, { slept: 'well', dreads: 'yes' }]) {
            expect(read(dreamer)).not.toHaveProperty('slept');
            expect(read(dreamer)).not.toHaveProperty('dreads');
        }
    });

    test('keeps how long the dreamer ran, lingered and looked at each kind of thing, less what it cannot read', () => {
        const dreamer = {
            knocks: [],
            looked: { tender: 12, eerie: 3, dreadful: -1 },
            beheld: { sombre: 90, wondrous: 'long' },
            rushing: 40,
            lingering: 'long',
        };
        expect(parseSave({ ...emptySave(), dreamer }).dreamer).toEqual({
            knocks: [],
            ways: [],
            stared: [],
            looked: { tender: 12 },
            beheld: { sombre: 90 },
            rushing: 40,
            lingering: 0,
        });
    });

    test('keeps the stretches the dreamer chose, in order, up to the first it cannot read', () => {
        const stretches = [
            { family: 'grand', themes: { hotel: 1.4, palace: 0.6, nowhere: 2 } },
            { family: 'depths' },
            { family: 'nowhere' },
            { family: 'land' },
        ];
        expect(parseSave({ ...emptySave(), stretches }).stretches).toEqual([
            { family: 'grand', themes: { hotel: 1.4, palace: 0.6 } },
            { family: 'depths' },
        ]);
        expect(parseSave({ ...emptySave(), stretches: [{ family: 'toString' }] }).stretches).toBeUndefined();
    });

    test('keeps what the dream left in the house, less what it cannot read', () => {
        const echo = { tones: ['dreadful', 'grey', 'tender'], knocks: 'ignored', pace: 'rushing' };
        expect(parseSave({ ...emptySave(), echo }).echo).toEqual({ tones: ['dreadful', 'tender'], pace: 'rushing' });
        expect(parseSave({ ...emptySave(), echo: { pace: 'rushing' } }).echo).toBeUndefined();
        const estranged = { tones: [], estranged: true };
        expect(parseSave({ ...emptySave(), echo: estranged }).echo).toEqual(estranged);
        expect(parseSave({ ...emptySave(), echo: { ...estranged, estranged: 'yes' } }).echo).toEqual({ tones: [] });
        expect(parseSave({ ...emptySave(), echo: { ...estranged, worn: 1 / 3 } }).echo?.worn).toBe(1 / 3);
        expect(parseSave({ ...emptySave(), echo: { ...estranged, split: 2, gone: 1 } }).echo).toMatchObject({
            split: 2,
            gone: 1,
        });
        expect(parseSave({ ...emptySave(), echo: { ...estranged, worn: 'very' } }).echo).toEqual(estranged);
        expect(parseSave({ ...emptySave(), echo: { tones: [], sea: 'sand' } }).echo).toEqual({
            tones: [],
            sea: 'sand',
        });
        expect(parseSave({ ...emptySave(), echo: { tones: [], sea: 'gull' } }).echo).toEqual({ tones: [] });
        const kept = { kind: 'animal', species: 'horse' };
        expect(parseSave({ ...emptySave(), echo: { tones: [], ways: 'kept', kept } }).echo).toEqual({
            tones: [],
            ways: 'kept',
            kept,
        });
        expect(
            parseSave({
                ...emptySave(),
                echo: { tones: [], ways: 'lost', kept: { kind: 'animal', species: 'gryphon' } },
            }).echo,
        ).toEqual({ tones: [] });
    });

    test('keeps the places of a custom dream, in place of any preset, and drops those the game no longer has', () => {
        const steps = [
            { zone: 'spa', archetype: 'grandPool' },
            { zone: 'nowhere' },
            { zone: 'desert' },
            { zone: 'office', archetype: 'grandPool' },
        ];
        const save = parseSave({ ...emptySave(), preset: 'greyHours', steps });
        expect(save.steps).toEqual([{ zone: 'spa', archetype: 'grandPool' }, { zone: 'desert' }]);
        expect(save.preset).toBeUndefined();
        expect(parseSave({ ...emptySave(), steps: [{ zone: 'nowhere' }] }).steps).toBeUndefined();
    });

    test('keeps where planning the journey moved the floors ahead, less anything but numbers', () => {
        const rises = [
            { along: 88, by: -36 },
            { along: 120, by: 9, aloft: 116 },
        ];
        expect(parseSave(JSON.parse(JSON.stringify({ ...emptySave(), rises }))).rises).toEqual(rises);
        expect(parseSave({ ...emptySave(), rises: [{ along: 'far', by: 9 }] }).rises).toBeUndefined();
    });

    test('keeps the slide out of the sky to each room at its foot, or that none fits, less any it cannot read', () => {
        const slide = { from: [8, 8], top: [10, 45, 8], foot: [60, 0, 8], zone: 'skyway' };
        const slides = {
            '3,0': slide,
            '9,0': null,
            '5,0': { ...slide, zone: 'hell' },
            '7,0': { ...slide, top: [10, 45] },
        };
        expect(parseSave({ ...emptySave(), slides }).slides).toEqual({ '3,0': slide, '9,0': null });
    });

    test('keeps when the player left and the picture of it, less one that is no JPEG', () => {
        const left = { at: 1_700_000_000_000, picture: 'data:image/jpeg;base64,AAAA' };
        expect(parseSave({ ...emptySave(), left }).left).toEqual(left);
        expect(parseSave({ ...emptySave(), left: { ...left, picture: 'https://example.com/a.jpg' } }).left).toEqual({
            at: left.at,
        });
        expect(parseSave({ ...emptySave(), left: { picture: left.picture } }).left).toBeUndefined();
    });

    describe('in the browser', () => {
        afterEach(() => {
            vi.unstubAllGlobals();
        });

        test('storing a world leaves the others, and names it the last played', () => {
            const items = stubStorage();
            items.set('liminal.quality', 'high');
            storeSave(1, { ...emptySave(), playSeconds: 60 });
            storeSave(2, { ...emptySave(), preset: 'greyHours', playSeconds: 5 });
            expect(loadSave(1).playSeconds).toBe(60);
            expect(loadSave(2, { kind: 'preset', preset: 'greyHours' }).playSeconds).toBe(5);
            expect(lastPlayedWorld()).toEqual({ seed: 2, dream: { kind: 'preset', preset: 'greyHours' } });
            expect(storedWorlds().map(({ seed }) => seed)).toEqual([1, 2]);
        });

        test('with no room left, the world being walked takes the place of the others, and of nothing else', () => {
            const items = stubStorage(400);
            items.set('liminal.quality', 'high');
            const discovered = Array.from({ length: 30 }, (_, index) => `${index},0`);
            storeSave(1, { ...emptySave(), discovered });
            storeSave(2, { ...emptySave(), discovered });
            expect(storedWorlds().map(({ seed }) => seed)).toEqual([2]);
            expect(items.get('liminal.quality')).toBe('high');
        });
    });
});
