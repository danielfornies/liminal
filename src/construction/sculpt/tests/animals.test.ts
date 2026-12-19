import { describe, expect, it } from 'vitest';
import { MeshBatcher } from '../../MeshBatcher';
import { type AnimalStyle, animalExtent, animalPoses, animalSpecies, drawAnimal } from '../../props/animals';

const triangles = (mesh: MeshBatcher): number =>
    mesh.entries().reduce((sum, { positions }) => sum + positions.length / 9, 0);

describe('animals', () => {
    for (const species of animalSpecies)
        for (const pose of new Set(animalPoses[species]))
            it(`carves a ${species} ${pose} within a sculpture's weight`, () => {
                const mesh = new MeshBatcher([0, 0]);
                drawAnimal(mesh, species, pose, 'bronze');
                const count = triangles(mesh);
                const { height, half } = animalExtent(species, pose);
                expect(count).toBeGreaterThan(300);
                expect(count).toBeLessThan(60000);
                expect(height).toBeGreaterThan(0.1);
                expect(half[0]).toBeLessThan(3);
            });

    for (const style of ['elongated', 'hollow', 'melting', 'manyLegged', 'twoHeaded', 'eggHead'] as AnimalStyle[])
        it(`dreams animals ${style}`, () => {
            for (const species of animalSpecies) {
                const mesh = new MeshBatcher([0, 0]);
                drawAnimal(mesh, species, animalPoses[species][0], 'bronze', style);
                expect(triangles(mesh)).toBeGreaterThan(200);
            }
        });
});
