import { PerspectiveCamera } from 'three';
import { fieldOfViewAt, fieldsOfView } from '../../rendering/quality';
import type { ChunkContents } from '../../types/chunk';
import type { Collider, Seat } from '../../types/world';
import { aimedSeat } from '../../world/restingPlaces';
import { WorldPhysics } from '../../world/WorldPhysics';
import { bentTo, lowestOnFoot, neckConfig } from '../neck';
import { lookRadiansPerPixel, PlayerController } from '../PlayerController';
import type { MovementIntent, PlayerInput } from '../PlayerInput';

const degrees = (radians: number) => (radians * 180) / Math.PI;
const upright = fieldOfViewAt(390 / 844);

describe('bentTo', () => {
    test('turns freely, grows heavy near the end, and never passes it', () => {
        expect(bentTo(0, -0.2, [-1, 1])).toBeCloseTo(-0.2);
        const heavy = bentTo(-0.9, -0.1, [-1, 1]);
        expect(heavy).toBeLessThan(-0.9);
        expect(heavy).toBeGreaterThan(-0.95);
        expect(bentTo(0, -50, [-1, 1])).toBeGreaterThanOrEqual(-1);
        expect(bentTo(-0.95, 0.3, [-1, 1])).toBeCloseTo(-0.65);
    });

    test('ends in the same place however the turn is cut into frames', () => {
        let angle = 0;
        for (let step = 0; step < 100; step++) angle = bentTo(angle, -0.012, [-1, 1]);
        expect(angle).toBeCloseTo(bentTo(0, -1.2, [-1, 1]), 6);
    });
});

/** Someone facing -z, whose ground falls `drop` metres from half a metre ahead on. */
const looker = ({ drop = 0, colliders = [], fov = 72 }: { drop?: number; colliders?: Collider[]; fov?: number }) => {
    const chunk = {
        colliders,
        floorRegions: [],
        elevation: 0,
        ground: ([, z]: [number, number]) => (z < -0.5 ? -drop : 0),
    } as unknown as ChunkContents;
    const physics = new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
    const intent: MovementIntent = { forward: 0, strafe: 0, gait: 'walking', crouching: false };
    let pixels = 0;
    const input = {
        movement: () => intent,
        consumeLook: () => [0, pixels],
        standUp: () => {},
    } as unknown as PlayerInput;
    const player = new PlayerController(new PerspectiveCamera(fov), input, physics, () => 'tile');
    player.teleport([0, 0, 0], 0);
    const play = (seconds: number, radiansDown = 0) => {
        const frames = Math.round(seconds * 60);
        pixels = radiansDown / lookRadiansPerPixel / frames;
        for (let frame = 0; frame < frames; frame++) player.update(1 / 60);
        pixels = 0;
        return degrees(-player.pitch);
    };
    return { player, intent, play };
};

describe('looking down', () => {
    test('stops where the feet would come into view, standing or crouching', () => {
        const { intent, play } = looker({});
        expect(play(2, 3)).toBeGreaterThan(50);
        intent.crouching = true;
        expect(play(2, 3)).toBeLessThanOrEqual(54.01);
        expect(looker({ fov: upright }).play(2, 3)).toBeLessThanOrEqual(45.01);
    });

    test('goes on over an open drop while they stand still, and the head comes up again as they walk', () => {
        const { intent, play } = looker({ drop: 20 });
        expect(play(2, 3)).toBeGreaterThan(70);
        intent.strafe = 1;
        expect(play(3)).toBeLessThan(55);
    });

    test('does not go on over a shallow drop, nor one behind a rail', () => {
        const rail = { shape: 'box', x0: -2, x1: 2, z0: -0.45, z1: -0.4, y0: 0, y1: 1 } as unknown as Collider;
        expect(looker({ drop: 1 }).play(2, 3)).toBeLessThan(55);
        expect(looker({ drop: 20, colliders: [rail] }).play(2, 3)).toBeLessThan(55);
    });

    test('still finds every seat from where one stands to sit down', () => {
        const seatOf = (posture: Seat['posture'], height: number): Seat =>
            ({ posture, hips: [0, height, 0], floor: 0, yaw: Math.PI, span: 0.4 }) as Seat;
        for (const fov of [...fieldsOfView, upright])
            for (const seat of [seatOf('upright', 0.42), seatOf('reclined', 0.3), seatOf('lying', 0.25)])
                for (const from of [0.6, 0.9, 1.2, 1.5]) {
                    const pitch = Math.max(-lowestOnFoot(fov) + 0.02, -Math.atan2(1.4, from));
                    const gaze: [number, number, number] = [0, Math.sin(pitch), -Math.cos(pitch)];
                    expect(aimedSeat([0, 1.62, from], gaze, 0, [seat]), `${seat.posture} ${from} ${fov}`).toBeDefined();
                }
    });

    test('bends no less than leaning does over a drop, whatever the view takes in', () => {
        for (const fov of fieldsOfView) expect(lowestOnFoot(fov)).toBeLessThan(neckConfig.overDrop);
    });
});
