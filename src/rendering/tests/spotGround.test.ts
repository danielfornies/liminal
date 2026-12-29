import { Vector4 } from 'three';
import { describe, expect, test } from 'vitest';
import { spotGround } from '../../materials/sharedUniforms';
import { SeededRandom } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import { isBurning, type PackedSpot, spotKinds, squaresUnder } from '../spotGround';

const corner = [-48, -48] as const;
const lit = new Vector4(1, 1, 1, 0);

const packed = (kind: keyof typeof spotKinds, first: number[], second: number[], fourth: number[] = []): PackedSpot => {
    const vector = ([x = 0, y = 0, z = 0, w = 0]: number[]) => new Vector4(x, y, z, w);
    return {
        first: vector(first),
        second: vector(second),
        light: lit.clone().setW(spotKinds[kind]),
        fourth: vector(fourth),
    };
};

/** Whether the shader's own conditions (`nodes/spots.ts`) let any of the light of `spot` fall at a point. */
const reaches = ({ first, second, light, fourth }: PackedSpot, [x, y, z]: Vec3): boolean => {
    const beam = (apex: Vec3, reach: number, slope: number): boolean => {
        const offset = [x - apex[0], y - apex[1], z - apex[2]];
        const along = offset[0] * second.x + offset[1] * second.y + offset[2] * second.z;
        const range = Math.hypot(...offset);
        return along > 0.05 && range <= reach && Math.sqrt(Math.max(0, range ** 2 - along ** 2)) / along < slope;
    };
    switch (light.w) {
        case spotKinds.shaft: {
            const fall = second.x - y;
            const [throughX, throughZ, blur] = [x - second.z * fall, z - second.w * fall, fall * 0.012 + 0.02];
            const across = throughX > first.x - blur && throughX < first.z + blur;
            return (
                fall >= -0.05 && y >= second.y - 3 && across && throughZ > first.y - blur && throughZ < first.w + blur
            );
        }
        case spotKinds.cone: {
            const down = first.y - y;
            const [out, range] = [Math.hypot(x - first.x, z - first.z), Math.hypot(x - first.x, down, z - first.z)];
            return down >= 0.05 && y >= first.w - 0.3 && range <= second.z && out / down < second.x;
        }
        case spotKinds.pool:
        case spotKinds.lava: {
            const [outX, outZ] = [Math.max(first.x - x, x - first.z, 0), Math.max(first.y - z, z - first.w, 0)];
            return Math.hypot(outX, outZ, second.x - y) <= 14;
        }
        case spotKinds.fan: {
            const { x: ax, y: ay, z: az, w: depth } = second;
            const lamp: Vec3 = [first.x - ax * depth, first.y - ay * depth, first.z - az * depth];
            return beam(lamp, fourth.x + depth, first.w / depth);
        }
        case spotKinds.flood:
            return beam([first.x, first.y, first.z], second.w, fourth.z > 0 ? Number.POSITIVE_INFINITY : fourth.x);
        case spotKinds.lustre:
            return (
                Math.hypot(x - first.x, y - first.y, z - first.z) < first.w &&
                Math.min(x - fourth.x, z - fourth.y, fourth.z - x, fourth.w - z) > -0.12
            );
        default: {
            const out = (x - first.x) * second.x + (z - first.z) * second.y;
            const along = (x - first.x) * second.y - (z - first.z) * second.x - out * second.z;
            return out > 0.3 && out < 15.7 && Math.abs(along) < first.w / 2 + 0.15;
        }
    }
};

const direction = (random: SeededRandom): Vec3 => {
    const [turn, y] = [random.range(0, Math.PI * 2), random.range(-1, 1)];
    const level = Math.sqrt(1 - y * y);
    return [level * Math.cos(turn), y, level * Math.sin(turn)];
};

/** One spot of `kind`, somewhere about the middle of the map. */
const spotOf = (kind: keyof typeof spotKinds, random: SeededRandom): PackedSpot => {
    const [x, y, z] = [random.range(-12, 12), random.range(1, 9), random.range(-12, 12)];
    const rect = [x, z, x + random.range(0.5, 8), z + random.range(0.5, 8)];
    const turn = random.range(0, Math.PI * 2);
    switch (kind) {
        case 'shaft':
            return packed(kind, rect, [y, 0, random.range(-0.8, 0.8), random.range(-0.8, 0.8)]);
        case 'cone':
            return packed(kind, [x, y, z, 0], [random.range(0.2, 1.4), 0.2, random.range(4, 16)]);
        case 'pool':
        case 'lava':
            return packed(kind, rect, [-0.1, -0.6, 1]);
        case 'fan':
            return packed(kind, [x, y, z, random.range(0.4, 1.4)], [...direction(random), random.range(0.5, 2)], [9]);
        case 'flood':
            return packed(
                kind,
                [x, y, z],
                [...direction(random), random.range(8, 34)],
                [random.range(0.2, 1), 0.2, random.chance(0.5) ? 0.05 : 0],
            );
        case 'lustre':
            return packed(
                kind,
                [x, y, z, random.range(6, 18)],
                [random.integer(0, 3), 12],
                [x - random.range(1, 10), z - random.range(1, 10), x + random.range(1, 10), z + random.range(1, 10)],
            );
        case 'window':
            return packed(
                kind,
                [x, 1, z, random.range(1, 7)],
                [Math.cos(turn), Math.sin(turn), random.range(-1, 1), 1],
            );
    }
};

describe('the map of which spots light the ground', () => {
    test.each(Object.keys(spotKinds) as (keyof typeof spotKinds)[])('leaves out no square a %s lights', (kind) => {
        const random = new SeededRandom(spotKinds[kind] + 1);
        const { across, cellMeters } = spotGround;
        let found = 0;
        for (let each = 0; each < 60; each++) {
            const spot = spotOf(kind, random);
            const squares = new Set(squaresUnder(spot, corner));
            expect(squares.size).toBeLessThan(across ** 2);
            for (let point = 0; point < 1500; point++) {
                const at: Vec3 = [random.range(-30, 30), random.range(-4, 12), random.range(-30, 30)];
                if (!reaches(spot, at)) continue;

                found++;
                const [column, row] = [at[0], at[2]].map((place) => Math.floor((place + 48) / cellMeters));
                expect(squares).toContain(row * across + column);
            }
        }
        expect(found).toBeGreaterThan(100);
    });

    test('leaves out what gives no light, but for the pools and fans that do something still', () => {
        const dark = (kind: keyof typeof spotKinds) => {
            const spot = spotOf(kind, new SeededRandom(7));
            spot.light.set(0, 0, 0, spotKinds[kind]);
            return isBurning(spot);
        };
        expect([dark('cone'), dark('window'), dark('pool'), dark('fan')]).toEqual([false, false, true, true]);
    });
});
