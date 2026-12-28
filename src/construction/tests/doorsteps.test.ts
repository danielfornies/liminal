import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { worldGround } from '../terrain';

describe('the ground at the doors it comes to', () => {
    const layout = new WorldLayout(12, emptySave(), { zone: 'meadow', archetype: 'flowerHill' });
    const info = layout.commitInfo({ x: 3, z: -5 });
    if (!info.ground) throw new Error('A meadow lies on open ground');

    const ground = info.ground;
    const { chunkSize } = worldConfig;
    const [ox, oz] = [info.coordinates.x * chunkSize, info.coordinates.z * chunkSize];
    const floor = info.elevation;
    const at = (along: number): Vec2 => [ox + along, oz];
    const lies = (point: Vec2, ...heights: [number, number, number][]): number =>
        worldGround(
            layout.seed,
            [ox, oz],
            { ...ground, anchors: heights.map(([from, to, height]) => ({ from: at(from), to: at(to), height })) },
            point,
        );

    test('is level with each of two doors side by side, however far one stands over the other', () => {
        const doors: [number, number, number][] = [
            [2, 4, floor - 1],
            [6, 8, floor + 2.5],
        ];
        for (const [from, to, height] of doors)
            for (let along = from; along <= to; along += 0.25) expect(lies(at(along), ...doors)).toBeCloseTo(height, 1);
    });

    test('goes from the one to the other without a step', () => {
        const doors: [number, number, number][] = [
            [2, 4, floor - 1],
            [8, 10, floor + 1],
        ];
        let last = lies(at(1), ...doors);
        for (let along = 1.1; along <= 11; along += 0.1) {
            const next = lies(at(along), ...doors);
            expect(Math.abs(next - last)).toBeLessThan(0.15);
            last = next;
        }
    });
});
