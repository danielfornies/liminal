import { PerspectiveCamera } from 'three';
import { assembleChunk } from '../../construction/buildChunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import { FallenIn, fallenConfig } from '../../world/FallenIn';
import { hasRoomRound, roughGround } from '../../world/footholds';
import { WorldLayout } from '../../world/WorldLayout';
import { WorldPhysics } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { PlayerController, type WaterCrossing } from '../PlayerController';
import type { MovementIntent, PlayerInput } from '../PlayerInput';

const frame = 1 / 60;

/** A room with a crack in its floor, the middle of the crack, and someone on firm ground beside it, facing it. */
const besideCrack = (seed: number, zone: 'forest' | 'winter' | 'cave' | 'canyon', archetype: string) => {
    const layout = new WorldLayout(seed, emptySave(), { zone, archetype } as never);
    const chunk = assembleChunk(layout.commitInfo({ x: 3, z: -5 })).contents();
    const physics = new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
    const crack = chunk.floorRegions.find(({ surface }) => surface !== undefined);
    if (!crack?.polygon) return undefined;

    const { polygon } = crack;
    const middle = polygon
        .reduce(([sumX, sumZ], [x, z]): Vec2 => [sumX + x, sumZ + z], [0, 0])
        .map((sum) => sum / polygon.length) as Vec2;
    for (let distance = 2; distance < 6; distance += 0.25)
        for (let index = 0; index < 24; index++) {
            const angle = (index / 24) * Math.PI * 2;
            const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
            const [x, z] = [middle[0] + dx * distance, middle[1] + dz * distance];
            const { height, sunk } = physics.floorAt([x, z], chunk.elevation);
            const place: Vec3 = [x, height, z];
            if (sunk || !hasRoomRound(physics, place, 1.75, roughGround)) continue;

            return { physics, crack, place, yaw: Math.atan2(dx, dz) };
        }
    return undefined;
};

describe('a crack in the ground', () => {
    test.each([
        ['forest', 'ravine'],
        ['winter', 'crevasse'],
        ['cave', 'chasm'],
        ['canyon', 'ropeGorge'],
    ] as const)('is fallen into through the air, and come back from: %s, %s', (zone, archetype) => {
        let fallen = 0;
        for (const seed of [3, 41, 977, 12]) {
            const start = besideCrack(seed, zone, archetype);
            if (!start) continue;

            const { physics, crack, place, yaw } = start;
            const intent: MovementIntent = { forward: 1, strafe: 0, gait: 'walking', crouching: false };
            const input = {
                movement: () => intent,
                consumeLook: () => [0, 0],
                standUp: () => {},
            } as unknown as PlayerInput;
            const player = new PlayerController(new PerspectiveCamera(), input, physics, () => 'tile');
            const crossings: WaterCrossing[] = [];
            player.onWaterCrossing = (crossing) => crossings.push(crossing);
            player.teleport(place, yaw);
            const falls = new FallenIn(physics);
            const surface = crack.surface ?? 0;
            let back: Vec3 | undefined;
            let fastest = 0;
            for (let step = 0; step < 60 * 15 && !back; step++) {
                const { y } = player.position;
                player.update(frame);
                if (y > surface) {
                    expect(player.isUnderwater).toBe(false);
                    fastest = Math.max(fastest, (y - player.position.y) / frame);
                }
                const { x, y: feet, z } = player.position;
                back = falls.update(frame, [x, feet, z]);
            }
            // Something in the way of the straight line to it may stop them short of the edge.
            if (!back) continue;

            fallen++;
            // As fast as a fall of that height, and no slower for any water before they reach it.
            expect(fastest).toBeGreaterThan(Math.sqrt(2 * 9.8 * (place[1] - surface)) * 0.85);
            expect(crossings.map(({ entering }) => entering)).toEqual([true]);
            expect(player.isUnderwater).toBe(true);
            const floor = physics.floorAt([back[0], back[2]], back[1]);
            expect(floor.sunk || floor.water).toBeFalsy();
            expect(back[1]).toBeCloseTo(floor.height, 1);
            const [x, z] = [player.position.x, player.position.z];
            expect(Math.hypot(back[0] - x, back[2] - z)).toBeGreaterThan(fallenConfig.back);
        }
        expect(fallen).toBeGreaterThan(1);
    });

    test('left in the middle of the fall, a dream goes on from beside it', () => {
        const start = besideCrack(3, 'canyon', 'ropeGorge') ?? besideCrack(41, 'canyon', 'ropeGorge');
        if (!start?.crack.polygon) throw new Error('A gorge has a crack in it');

        const { physics, crack } = start;
        const [[x0, z0], [x1, z1]] = [start.crack.polygon[3], start.crack.polygon[start.crack.polygon.length - 4]];
        const bed: Vec3 = [(x0 + x1) / 2, crack.height, (z0 + z1) / 2];
        const place = new FallenIn(physics).update(fallenConfig.seconds + 0.1, bed);
        expect(place).toBeDefined();
        const floor = place && physics.floorAt([place[0], place[2]], place[1]);
        expect(floor?.sunk).toBeUndefined();
        expect(place?.[1]).toBeCloseTo(floor?.height ?? Number.NaN, 1);
    });
});
