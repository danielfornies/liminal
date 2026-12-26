import { describe, expect, test } from 'vitest';
import { statueConfig } from '../../design/dreamerStatue';
import type { Vec3 } from '../../types/geometry';
import { type StoodPlace } from '../../types/statue';
import type { LightFixture, Seat } from '../../types/world';
import { StoodPlaces } from '../StoodPlaces';
import type { StatueWorld } from '../statuePlaces';
import { placeWhereStood } from '../statuePlaces';

const { least, kept } = statueConfig.stood;

const walker = () => {
    const stood = new StoodPlaces();
    const stay = (seconds: number, staying?: StoodPlace) => {
        for (let t = 0; t < seconds; t += 0.05) stood.update(0.05, staying);
    };
    return { stood, stay };
};

/** An empty floor of one room, with a wall before anything nearer than `wall` to its far side, and `seats` on it. */
const floor = (wall = 100, seats: Seat[] = [], fixtures: LightFixture[] = []): StatueWorld => ({
    physics: {
        floorAt: () => ({ height: 0 }) as ReturnType<StatueWorld['physics']['floorAt']>,
        isAnyBlocked: (points, _feet, _height, radius = 0) => points.some(([, z]) => z + radius > wall),
    },
    around: () => [{ doors: [], seats, fixtures }],
    builtZone: () => 'gallery',
    wayOn: () => undefined,
    inSight: () => true,
    couldBeSeen: () => false,
});

describe('the places someone lingered in', () => {
    test('are kept once they have stayed a while and left, turned as they were longest', () => {
        const { stood, stay } = walker();
        stay(least - 1, { feet: [5, 0, 5], yaw: 0 });
        stay(0.1);
        expect(stood.places).toEqual([]);
        stay(2, { feet: [5, 0, 5], yaw: 0 });
        stay(6, { feet: [5.1, 0, 5], yaw: 2 });
        stay(2, { feet: [5.1, 0, 5], yaw: -2 });
        expect(stood.places).toEqual([]);
        stay(0.1);
        expect(stood.places).toEqual([{ feet: [5, 0, 5], yaw: 2 }]);
    });

    test('are the last few, the latest first, and each only once', () => {
        const { stood, stay } = walker();
        const at = (x: number): Vec3 => [x, 0, 5];
        for (let x = 0; x < kept + 2; x++) stay(least + 0.5, { feet: at(x * 3), yaw: 0 });
        stay(0.1);
        stay(least + 0.5, { feet: at(9), yaw: 1 });
        stay(0.1);
        expect(stood.places).toHaveLength(kept);
        expect(stood.places[0]).toEqual({ feet: at(9), yaw: 1 });
        expect(stood.places.filter(({ feet }) => feet[0] === 9)).toHaveLength(1);
    });
});

describe('the statue where they stood', () => {
    test('stands on the spot, facing the way they faced, and steps back where a wall is too near', () => {
        const place = { feet: [8, 0, 8] as Vec3, yaw: Math.PI };
        const found = placeWhereStood(floor(), [place], [8, 0, 1]);
        expect(found).toMatchObject({ pose: 'waiting', standing: { feet: place.feet } });
        // Yaw pi looks along +z, which is the way the statue faces when it is not turned.
        expect(Math.cos(found?.standing.turn ?? 0)).toBeCloseTo(1);
        expect(placeWhereStood(floor(8.8), [place], [8, 0, 1])?.standing.feet[2]).toBeCloseTo(7.4);
        expect(placeWhereStood(floor(), [place], [8, 0, 7])).toBeUndefined();
    });

    test('steps back from a low lamp, which would shine out of its stone, and not from one high over it', () => {
        const place = { feet: [8, 0, 8] as Vec3, yaw: Math.PI };
        const lampAt = (height: number): LightFixture => ({
            position: [8, height, 8.5],
            color: 0xffffff,
            candela: 1,
            behavior: { kind: 'steady' },
        });
        const stands = (height: number) =>
            placeWhereStood(floor(100, [], [lampAt(height)]), [place], [8, 0, 1])?.standing.feet[2];
        expect(stands(1.2)).toBeCloseTo(7.4);
        expect(stands(6)).toBeCloseTo(8);
    });

    test('sits where they sat, on the seat they sat on', () => {
        const seat: Seat = { hips: [8, 0.45, 8], yaw: 0, span: 0.9, posture: 'upright', backless: true, floor: 0 };
        const place = { feet: [8.4, 0, 8.75] as Vec3, yaw: Math.PI, hips: [8.4, 8] as [number, number] };
        const found = placeWhereStood(floor(100, [seat]), [place], [8, 0, 1]);
        expect(found).toMatchObject({ pose: 'sitting', standing: { feet: [8.4, 0, 8], seat: { takes: [seat] } } });
        expect(Math.cos(found?.standing.turn ?? 0)).toBeCloseTo(1);
        expect(placeWhereStood(floor(), [place], [8, 0, 1])).toBeUndefined();
    });
});
