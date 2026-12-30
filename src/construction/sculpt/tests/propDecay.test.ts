import { describe, expect, it } from 'vitest';
import { MeshBatcher } from '../../MeshBatcher';
import { decaySoups, extentOf, type PropDecay, postures, propDecayKinds, type Soup } from '../propDecay';

/** What a small table draws: a top on four legs, in two materials. */
const table = (): Soup[] => {
    const mesh = new MeshBatcher([0, 0]);
    mesh.withFrame({ position: [3, 4], turns: 1 }, () => {
        mesh.box('teak', [-0.6, 0.7, -0.4], [0.6, 0.75, 0.4]);
        for (const [x, z] of [
            [-0.55, -0.35],
            [0.55, -0.35],
            [-0.55, 0.35],
            [0.55, 0.35],
        ])
            mesh.cylinder('metalDark', [x, z], 0.03, [0, 0.7], { segments: 8 });
    });
    return mesh.entries().map(({ positions, normals, uvs }) => ({
        positions: [...positions],
        normals: [...normals],
        uvs: [...uvs],
    }));
};

describe('prop decay', () => {
    for (const kind of propDecayKinds)
        it(`works ${kind} into any prop, keeping whole triangles and finite numbers`, () => {
            const decay: PropDecay = { kind, seed: 7, from: 0.2, to: 0.9, axis: 1, ceiling: 2.6 };
            const decayed = decaySoups(table(), decay);
            expect(decayed).toHaveLength(2);
            for (const soup of decayed) {
                expect(soup.positions.length % 9).toBe(0);
                expect(soup.normals.length).toBe(soup.positions.length);
                expect(soup.uvs.length).toBe((soup.positions.length / 3) * 2);
                expect([...soup.positions, ...soup.normals, ...soup.uvs].every(Number.isFinite)).toBe(true);
            }
            const [, height] = extentOf(decayed);
            expect(height).toBeLessThan(2.7);
        });

    for (const kind of postures)
        it(`leaves a prop ${kind} with no more triangles than it had, under the ceiling`, () => {
            for (const seed of [1, 7, 23]) {
                const triangles = (soups: Soup[]) =>
                    soups.reduce((sum, { positions }) => sum + positions.length / 9, 0);
                const lowest = (soups: Soup[]) =>
                    Math.min(...soups.flatMap(({ positions }) => positions.filter((_, index) => index % 3 === 1)));
                const moved = decaySoups(table(), { kind, seed, from: 0, to: 1, axis: 1, ceiling: 2.6 });
                expect(triangles(moved)).toBeLessThanOrEqual(triangles(table()));
                const highest = Math.max(...moved.flatMap(({ positions }) => positions.filter((_, i) => i % 3 === 1)));
                expect(highest).toBeLessThan(2.6);
                if (kind === 'adrift') expect(lowest(moved)).toBeGreaterThan(0.05);
                else expect(lowest(moved)).toBeLessThan(0);
            }
        });

    it('leans a prop towards the middle of its room', () => {
        const leaning = (inward: [number, number]) => {
            const [top] = decaySoups(table(), { kind: 'leaning', seed: 3, from: 0, to: 1, axis: 1, inward });
            const mean = (axis: number) => {
                const values = top.positions.filter((_, index) => index % 3 === axis);
                return values.reduce((sum, value) => sum + value, 0) / values.length;
            };
            return [mean(0), mean(2)];
        };
        expect(leaning([5, 0])[0]).toBeGreaterThan(leaning([-5, 0])[0]);
        expect(leaning([0, 5])[1]).toBeGreaterThan(leaning([0, -5])[1]);
    });

    it('decays what a batcher draws in its frame, and leaves it whole when refused', () => {
        const draw = (mesh: MeshBatcher) => mesh.box('teak', [-0.5, 0, -0.5], [0.5, 1, 0.5]);
        const whole = new MeshBatcher([0, 0]);
        whole.withFrame({ position: [5, 5], turns: 0 }, () => draw(whole));
        const refused = new MeshBatcher([0, 0]);
        refused.withFrame({ position: [5, 5], turns: 0 }, () =>
            refused.withDecay(
                { kind: 'twisted', seed: 1, from: 0, to: 1, axis: 1 },
                () => draw(refused),
                () => false,
            ),
        );
        expect(refused.entries()[0].positions).toEqual(whole.entries()[0].positions);
        const twisted = new MeshBatcher([0, 0]);
        twisted.withFrame({ position: [5, 5], turns: 0 }, () =>
            twisted.withDecay({ kind: 'twisted', seed: 1, from: 0, to: 1, axis: 1 }, () => draw(twisted)),
        );
        expect(twisted.entries()[0].positions.length).toBeGreaterThan(whole.entries()[0].positions.length);
    });
});
