import { describe, expect, it } from 'vitest';
import { desertlandConfig, desertlandLift } from '../../design/desertland';
import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import type { ChunkCoordinates } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { worldGroundHeight } from '../terrain';

const seed = 22;
const size = worldConfig.chunkSize;
const layout = new WorldLayout(seed, emptySave(), { zone: 'desert' });

const span = Array.from({ length: 61 }, (_, index) => index - 30);
const chunks = span.flatMap((x) => span.map((z) => ({ x, z })));
const landmarks = chunks
    .map((chunk) => ({ ...chunk, archetype: layout.chunk(chunk).archetype }))
    .filter(({ archetype }) => archetype !== desertlandConfig.ground);

const apart = (a: ChunkCoordinates, b: ChunkCoordinates) => Math.hypot(a.x - b.x, a.z - b.z);

const heightAt = ({ x, z }: ChunkCoordinates, point: Vec2) => {
    const { ground, elevation } = layout.commitInfo({ x, z });
    return worldGroundHeight({ ground, seed, origin: [x * size, z * size], elevation, flatAreas: [] }, point);
};

describe('the desert', () => {
    it('is bare dunes nearly everywhere, with something to come upon now and then', () => {
        expect(landmarks.length / chunks.length).toBeLessThan(0.04);
        expect(landmarks.length / chunks.length).toBeGreaterThan(0.015);
        expect(new Set(landmarks.map(({ archetype }) => archetype)).size).toBeGreaterThan(12);
    });

    it('keeps its landmarks well apart, and two of a kind much further', () => {
        landmarks.forEach((one, index) => {
            for (const other of landmarks.slice(index + 1)) {
                expect(apart(one, other)).toBeGreaterThanOrEqual(desertlandConfig.sites.apart);
                if (one.archetype === other.archetype) expect(apart(one, other), one.archetype).toBeGreaterThan(12);
            }
        });
    });

    it('runs on from chunk to chunk without a step', () => {
        for (let z = 0; z <= size; z += 0.5) {
            const point: Vec2 = [2 * size, z];
            expect(heightAt({ x: 1, z: 0 }, point)).toBeCloseTo(heightAt({ x: 2, z: 0 }, point), 6);
        }
    });

    it('raises dunes taller than a house, none steeper than sand lies, and none on a landmark', () => {
        const points = chunks.map(({ x, z }): Vec2 => [x * 7.3, z * 7.3]);
        expect(Math.max(...points.map((point) => desertlandLift(seed, point)))).toBeGreaterThan(6);
        for (const [x, z] of points) {
            const here = desertlandLift(seed, [x, z]);
            const slope = Math.hypot(
                desertlandLift(seed, [x + 0.5, z]) - here,
                desertlandLift(seed, [x, z + 0.5]) - here,
            );
            expect(slope / 0.5).toBeLessThan(0.8);
        }
        for (const { x, z } of landmarks) expect(desertlandLift(seed, [(x + 0.5) * size, (z + 0.5) * size])).toBe(0);
    });
});
