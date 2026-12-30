import { freshDreamer } from '../../design/dreamer';
import { leadingLightConfig } from '../../design/leadingLight';
import { type SignKind, sensingConfig, signKinds } from '../../design/sensing';
import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import { distanceBetween } from '../../shared/geometry';
import type { Door } from '../../types/doors';
import type { Vec2 } from '../../types/geometry';
import { moods } from '../../types/moods';
import { chunkAt, chunkKey, neighborOf } from '../chunkKeys';
import { Sensing } from '../Sensing';
import { doorAlong, lampOverWay, signsRound } from '../signsRound';
import { placeAlong } from '../WayThrough';
import { builtDream } from './builtDream';

const step = 0.1;

/** Everyone who sits down, or crouches where there is no seat, in one room in so many of a dream, and the mood each is in, in turn. */
const sittings = (seed: number, words: string, every: number) => {
    const dream = builtDream(seed, words);
    const { rooms, enter, placesToRest, wayFrom } = dream;
    return rooms
        .filter((_, index) => index > 2 && index % every === 0)
        .flatMap((room, index) => {
            enter(room);
            for (const from of placesToRest(room)) {
                const way = wayFrom(from);
                if (way) return [{ room, from, way, mood: moods[index % moods.length], dream }];
            }
            return [];
        });
};

type Sitting = ReturnType<typeof sittings>[number];

/** Keeps still there until something shows the way: what suits the mood, or `only` one sign, and what came of it. */
const keepStill = ({ room, from, way, mood, dream: { layout, doors, around } }: Sitting, only?: SignKind) => {
    const heard: { knocks: Door[]; calls: Vec2[]; shut: Door[] } = { knocks: [], calls: [], shut: [] };
    const signs = signsRound({
        around,
        doors: {
            openness: (door) => doors.openness(door),
            isLocked: (door) => doors.isLocked(door),
            isOpening: (door) => doors.isOpening(door),
            knockOn: (door, by) => doors.knockOn(door, by),
            toggle: (door) => heard.shut.push(door),
        },
        hasWind: () => zones[layout.chunk(room).zone].enclosure === 'outdoor',
        isRefuge: () => false,
        hearKnock: (door) => heard.knocks.push(door),
    });
    const sensing = new Sensing({ ...signs, call: (_, at) => heard.calls.push(at) }, only);
    for (let passed = 0; passed < sensingConfig.settles + 5; passed += step)
        sensing.update({
            deltaSeconds: step,
            still: true,
            position: [from[0], from[2]],
            mood,
            dreamer: freshDreamer(),
            way: () => way,
        });
    return { sensing, heard };
};

describe('sitting down in the rooms of a dream', () => {
    const all = [
        ...sittings(11, 'hotel,office,school', 4),
        ...sittings(12, 'field,street,forest', 5),
        ...sittings(13, 'flats,cathedral,metro', 4),
    ].map((sitting) => ({ ...sitting, ...keepStill(sitting) }));
    /** The same rooms, asked for this sign alone. */
    const each = (only: SignKind) => all.map((sitting) => ({ ...sitting, ...keepStill(sitting, only) }));

    test('is possible in plenty of them, and always shows the way on', () => {
        expect(all.length).toBeGreaterThan(18);
        for (const { room, sensing, mood } of all)
            expect(sensing.signs.length, `${mood} at ${chunkKey(room)}`).toBeGreaterThan(0);
    });

    test('shows a way that can be walked, out by the side the layout leaves the room by', () => {
        for (const { room, from, way, dream } of all) {
            const side = dream.layout.wayOn(room);
            expect(side).toBeDefined();
            if (!side) continue;

            const [x, , z] = way.places[way.places.length - 1];
            expect(chunkKey(chunkAt(x, z, worldConfig.chunkSize))).toBe(chunkKey(neighborOf(room, side)));
            expect(Math.hypot(way.places[0][0] - from[0], way.places[0][2] - from[2])).toBeLessThan(0.5);
        }
    });

    test('calls from where the way leaves the room, and from nowhere else', () => {
        for (const { heard, way } of each('call')) expect(heard.calls).toEqual([way.leaves]);
    });

    test('knocks only at a shut door they are to go through', () => {
        const knocks = each('knock').flatMap(({ heard, way, dream }) =>
            heard.knocks.map((door) => ({ door, way, dream })),
        );
        expect(knocks.length).toBeGreaterThan(0);
        for (const { door, way, dream } of knocks) {
            expect(doorAlong(way, [door])).toBe(door);
            expect(dream.doors.openness(door)).toBe(0);
            expect(dream.doors.isLocked(door)).toBe(false);
        }
    });

    test('never shuts a door on the way on', () => {
        const shut = each('shutBehind').flatMap(({ heard, way }) => heard.shut.map((door) => ({ door, way })));
        expect(shut.length).toBeGreaterThan(0);
        for (const { door, way } of shut) expect(doorAlong(way, [door])).toBeUndefined();
    });

    test('brightens no lamp but one over the way out', () => {
        const led = each('lamp').filter(({ sensing }) => sensing.asksForLamp);
        expect(led.length).toBeGreaterThan(0);
        for (const { way, dream, from } of led) {
            const lamps = dream.around([from[0], from[2]]).flatMap(({ fixtures }) => fixtures);
            const lamp = lampOverWay(way, lamps);
            expect(lamp && distanceBetween(lamp, way.leaves)).toBeLessThan(leadingLightConfig.within);
        }
    });

    test('has the wind blow along the way they are to walk', () => {
        const blown = each('wind').filter(({ sensing }) => sensing.wind);
        expect(blown.length).toBeGreaterThan(3);
        for (const { sensing, way, from } of blown) {
            const [dx, dz] = sensing.wind ?? [0, 0];
            const [x, z] = placeAlong(way, sensingConfig.shows);
            const metres = distanceBetween([x, z], [from[0], from[2]]);
            expect([from[0] + dx * metres, from[2] + dz * metres]).toEqual([expect.closeTo(x), expect.closeTo(z)]);
        }
    });

    test('comes to a good many of the signs', () => {
        const kinds = new Set(all.flatMap(({ sensing }) => sensing.signs));
        expect(signKinds.filter((kind) => kinds.has(kind)).length).toBeGreaterThanOrEqual(4);
    });
});
