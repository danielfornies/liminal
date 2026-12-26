import {
    type AbyssMeeting,
    type AbyssWatch,
    abyssConfig,
    abyssDistance,
    abyssHush,
    abyssPower,
    abyssUnwatched,
    advanceAbyss,
} from '../abyss';

const patience = { stays: 80, falls: 9 };
const { lip, insists, strikes, hushed } = abyssConfig;
const atTheLip = { short: lip.from - 5, under: 0, pushes: false };

/** Plays the same meeting for so many seconds. */
const after = (
    seconds: number,
    before: AbyssWatch,
    meeting: Partial<AbyssMeeting>,
    deltaSeconds = 1 / 10,
): AbyssWatch => {
    let watch = before;
    for (let left = seconds; left > 1e-6; left -= deltaSeconds)
        watch = advanceAbyss(watch, { ...atTheLip, ...meeting, deltaSeconds }, patience);
    return watch;
};

describe('the lip of the abyss', () => {
    test('nothing watches anyone short of it, however long they stay', () => {
        for (const short of [undefined, lip.from + 1, 200])
            expect(after(600, abyssUnwatched(), { short })).toMatchObject({ state: 'away', stayed: 0 });
    });

    test('whoever stays too long is come for, and taken', () => {
        const watched = after(patience.stays - 1, abyssUnwatched(), {});
        expect(watched.state).toBe('watched');
        const struck = after(2, watched, {});
        expect(struck).toMatchObject({ state: 'striking', fell: false });
        expect(after(strikes, struck, {}).state).toBe('taken');
    });

    test('whoever turns back in time is forgotten, but not at once', () => {
        const back = after(5, after(60, abyssUnwatched(), {}), { short: lip.until + 5 });
        expect(back.state).toBe('away');
        expect(back.stayed).toBeGreaterThan(50);
        expect(after(200, back, { short: lip.until + 5 }).stayed).toBe(0);
    });

    test('whoever insists is let go, falls, and is taken on the way down', () => {
        const held = after(insists - 0.5, abyssUnwatched(), { pushes: true });
        expect(held.state).toBe('watched');
        const falling = after(1, held, { pushes: true });
        expect(falling).toMatchObject({ state: 'falling', fell: true });
        // Not even swimming back would save them.
        const struck = after(patience.falls, falling, { short: 90 });
        expect(struck).toMatchObject({ state: 'striking', fell: true });
    });

    test('a step taken against the water now and then lets nobody go', () => {
        let watch = abyssUnwatched();
        for (let step = 0; step < 20; step++)
            watch = after(1.5, after(1.5, watch, { pushes: true }), { pushes: false });
        expect(watch.state).toBe('watched');
    });

    test('whoever is already down there falls', () => {
        const meeting = { short: -4, under: abyssConfig.under + 1 };
        expect(after(0.1, abyssUnwatched(), meeting)).toMatchObject({ state: 'falling', fell: true });
    });
});

describe('what tells that it is near', () => {
    test('it falls silent and the lamps fail only just before it comes', () => {
        const at = (stayed: number) => abyssHush({ ...abyssUnwatched(), state: 'watched', stayed }, patience);
        expect(at(patience.stays - hushed)).toBe(0);
        expect(at(patience.stays)).toBe(1);
        expect(abyssPower(0)).toBe(1);
        expect(abyssPower(1)).toBe(0);
    });

    test('its voice comes nearer all the way down, and is close only at the lip', () => {
        for (const edge of [95, 271]) {
            const heard = Array.from({ length: 40 }, (_, step) =>
                abyssDistance(abyssConfig.heard.from + ((edge - lip.from - abyssConfig.heard.from) * step) / 39, edge),
            );
            expect(heard[0]).toBe(1);
            expect(heard[39]).toBeCloseTo(0);
            for (const [step, far] of heard.entries()) if (step) expect(far).toBeLessThanOrEqual(heard[step - 1]);
            expect(abyssDistance(edge - lip.from - 12, edge)).toBeGreaterThan(0.4);
        }
    });
});
