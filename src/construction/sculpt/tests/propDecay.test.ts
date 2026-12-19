import { describe, expect, it } from 'vitest';
import { MeshBatcher } from '../../MeshBatcher';
import { decaySoups, extentOf, type PropDecay, propDecayKinds, type Soup } from '../propDecay';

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
