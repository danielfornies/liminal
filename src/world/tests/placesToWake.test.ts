import { drawVigil } from '../../construction/buildChunk';
import { vigilChairSize } from '../../construction/props/vigilChair';
import { placeOf } from '../../design/journey';
import { sleepingConfig } from '../../design/sleeping';
import { worldConfig } from '../../design/worldConfig';
import { distanceBetween } from '../../shared/geometry';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkCoordinates } from '../../types/world';
import { chunkAt, chunkKey, neighborOf } from '../chunkKeys';
import { bedToWakeIn, chairsRound, floorToWakeOn, roomsAhead } from '../placesToWake';
import { aimedSeat, sittingOn } from '../restingPlaces';
import { builtDream } from './builtDream';

const dream = builtDream(21, 'guestRooms,throughFlat,dormitory,stateBedroom');
const { layout, physics, rooms, enter, wayFrom } = dream;
const leadsOut = (feet: Vec3) => wayFrom(feet) !== undefined;
const roomOf = ([x, , z]: Vec3) => chunkKey(chunkAt(x, z, worldConfig.chunkSize));

describe('the rooms sleep carries someone on to', () => {
    const { journey } = layout;
    if (!journey) throw new Error('The dream has no journey');
    const alongOf = (room: ChunkCoordinates) => placeOf(journey, room)?.along ?? Number.NaN;
    const furthest = Math.max(...rooms.map(alongOf));

    test('lie well ahead on the way itself, and well short of its end', () => {
        const [least, most] = sleepingConfig.carries.ahead;
        for (const from of rooms.filter((_, index) => index % 4 === 0))
            for (const room of roomsAhead(journey, from, 5)) {
                expect(alongOf(room) - alongOf(from)).toBeGreaterThanOrEqual(least);
                expect(alongOf(room) - alongOf(from)).toBeLessThanOrEqual(most);
                expect(alongOf(room)).toBeLessThanOrEqual(furthest * 0.9);
                expect(placeOf(journey, room)?.deadEnd).toBeUndefined();
            }
        expect(roomsAhead(journey, rooms[2], 5).length).toBeGreaterThan(0);
        expect(roomsAhead(journey, rooms[rooms.length - 1], 5)).toEqual([]);
    });

    test('are the same each time the same world is slept in', () => {
        expect(roomsAhead(journey, rooms[3], 9)).toEqual(roomsAhead(journey, rooms[3], 9));
    });
});

describe('waking there', () => {
    const woken = rooms
        .filter((_, index) => index > 3 && index % 4 === 0)
        .map((room) => {
            const { seats, elevation } = enter(room);
            const bed = bedToWakeIn(seats, physics, leadsOut);
            return { room, bed, floor: floorToWakeOn(room, elevation, physics, leadsOut) };
        });

    test('is in a bed in many a room, and somewhere in nearly all', () => {
        expect(woken.filter(({ bed }) => bed).length).toBeGreaterThan(2);
        expect(woken.filter(({ bed, floor }) => bed || floor).length).toBeGreaterThan(woken.length * 0.7);
    });

    test('leaves them free to walk on, on a floor and clear of everything', () => {
        for (const { room, bed, floor } of woken)
            for (const place of [bed, floor]) {
                if (!place) continue;

                const feet = place.kind === 'bed' ? place.standing : place.feet;
                const [x, z] = physics.resolveCircle([feet[0], feet[2]], 0.3, feet[1]);
                expect(distanceBetween([x, z], [feet[0], feet[2]])).toBeLessThan(0.03);
                expect(physics.floorAt([feet[0], feet[2]], feet[1]).height).toBeCloseTo(feet[1], 0);
                const side = layout.wayOn(chunkAt(feet[0], feet[2], worldConfig.chunkSize));
                const way = wayFrom(feet);
                expect(way && side && roomOf(way.places[way.places.length - 1])).toBe(
                    side && chunkKey(neighborOf(chunkAt(feet[0], feet[2], worldConfig.chunkSize), side)),
                );
                expect(floor === undefined || roomOf(feet) === chunkKey(room) || place === bed).toBe(true);
            }
    });

    test('has them lie with their head on the pillow, and get up beside the bed', () => {
        for (const { bed } of woken) {
            if (bed?.kind !== 'bed') continue;

            const { seat, standing } = bed;
            const rest = sittingOn({ seat, along: 0 }, [standing[0], standing[2]]);
            expect(rest.kind).toBe('lie');
            expect(rest.eye[1] - seat.floor).toBeGreaterThan(0.6);
            expect(rest.eye[1] - seat.floor).toBeLessThan(1.1);
            const off = distanceBetween([standing[0], standing[2]], [seat.hips[0], seat.hips[2]]);
            expect(off).toBeGreaterThan(seat.span + 0.3);
            // From where they get up, the same bed can be lain down in again.
            const eye: Vec3 = [standing[0], standing[1] + worldConfig.eyeHeight, standing[2]];
            const [dx, dy, dz] = seat.hips.map((metres, axis) => metres - eye[axis]);
            const length = Math.hypot(dx, dy, dz);
            const aimed = aimedSeat(eye, [dx / length, dy / length, dz / length], standing[1], [seat]);
            expect(aimed?.seat).toBe(seat);
        }
    });

    test('finds chairs stood round the bed, turned to it, and never in the way out', () => {
        const stood: number[] = [];
        for (const { bed } of woken) {
            if (bed?.kind !== 'bed') continue;

            const { seat, standing } = bed;
            const way = wayFrom(standing);
            if (!way) continue;

            const chairs = chairsRound(seat, 5, way.places, physics);
            stood.push(chairs.length);
            expect(chairsRound(seat, 1, way.places, physics)).toEqual(chairs.slice(0, 1));
            for (const [index, { feet, turn }] of chairs.entries()) {
                const at: Vec2 = [feet[0], feet[2]];
                const toBed = distanceBetween(at, [seat.hips[0], seat.hips[2]]);
                expect(toBed).toBeLessThan(3.5);
                expect(physics.isAnyBlocked([at], feet[1], vigilChairSize.height, vigilChairSize.radius)).toBe(false);
                const ahead: Vec2 = [at[0] + Math.sin(turn) * 0.5, at[1] + Math.cos(turn) * 0.5];
                expect(distanceBetween(ahead, [seat.hips[0], seat.hips[2]])).toBeLessThan(toBed);
                // Room for a body between any chair and the way.
                for (const [x, , z] of way.places)
                    expect(distanceBetween(at, [x, z])).toBeGreaterThan(vigilChairSize.radius + 0.32);
                for (const other of chairs.slice(index + 1))
                    expect(distanceBetween(at, [other.feet[0], other.feet[2]])).toBeGreaterThan(
                        sleepingConfig.chairs.apart - 0.01,
                    );
            }
        }
        expect(stood.length).toBeGreaterThan(2);
        // A tight room has room for one, and most for more.
        expect(Math.min(...stood)).toBeGreaterThan(0);
        expect(stood.filter((chairs) => chairs > 2).length).toBeGreaterThan(stood.length / 2);
    });
});

test('a chair of the vigil is as big as a chair, stands on the floor, and costs next to nothing', () => {
    const { corners, indices } = drawVigil();
    const heights = corners.positions.filter((_, index) => index % 3 === 1);
    expect(Math.min(...heights)).toBeGreaterThan(-0.02);
    expect(Math.min(...heights)).toBeLessThan(0.02);
    expect(Math.max(...heights)).toBeCloseTo(vigilChairSize.height, 1);
    expect(indices.length / 3).toBeLessThan(900);
});
