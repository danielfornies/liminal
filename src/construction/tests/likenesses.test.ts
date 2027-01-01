import { expect, test } from 'vitest';
import { likenesses } from '../../materials/textures/likenesses';
import { typedKeys } from '../../shared/objects';
import { SeededRandom } from '../../shared/random';
import { MeshBatcher } from '../MeshBatcher';
import { drawLikeness, inPlaceOf } from '../props/drawLikeness';
import { decodeLikeness, encodeLikeness, type LikenessShape, looseLikeness } from '../props/likenessShape';

/** A square a metre across on the floor, in two triangles, its picture laid straight over it. */
const square: LikenessShape = {
    bounds: [
        [0, 0, 0],
        [1, 0, 1],
    ],
    positions: [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1],
    normals: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    uvs: [0, 0, 1, 0, 1, 1, 0, 1],
    fine: [0, 2, 1, 0, 3, 2],
    coarse: [0, 2, 1],
};

test('a shape reads back as it was written', () => {
    const read = decodeLikeness(encodeLikeness(square));
    for (const part of ['positions', 'normals', 'uvs', 'fine', 'coarse'] as const)
        expect(Array.from(read[part])).toEqual(square[part]);
});

test('each level is drawn as loose corners, with where each lies in the picture', () => {
    expect(looseLikeness(square, true).positions.length).toBe(18);
    expect(Array.from(looseLikeness(square, false).uvs)).toEqual([0, 0, 1, 1, 1, 0]);
});

test('every likeness stands on the floor, as tall as its table says', () => {
    for (const id of typedKeys(likenesses)) {
        const { height } = likenesses[id];
        const mesh = new MeshBatcher([0, 0], 1);
        drawLikeness(mesh, id);
        const heights: number[] = [];
        mesh.eachTriangle((positions, start) => heights.push(...[1, 4, 7].map((offset) => positions[start + offset])));
        expect(Math.min(...heights), id).toBeCloseTo(0, 2);
        expect(Math.max(...heights), id).toBeCloseTo(height, 2);
    }
});

test('a likeness weighs in its room what it stands in for does, and leaves the numbers drawn after it alone', () => {
    const plain = (mesh: MeshBatcher, random: SeededRandom) =>
        mesh.sphere('plasticRed', [0, random.range(0, 1), 0], 0.1, 6);
    const [alone, replaced] = [new MeshBatcher([0, 0], 1), new MeshBatcher([0, 0], 1)];
    const [first, second] = [new SeededRandom(5), new SeededRandom(5)];
    plain(alone, first);
    inPlaceOf(
        replaced,
        () => plain(replaced, second),
        () => drawLikeness(replaced, 'redApple'),
    );
    expect(replaced.layoutTriangles).toBe(alone.layoutTriangles);
    expect(second.range(0, 1)).toBe(first.range(0, 1));
    const materials = new Set<string>();
    replaced.eachTriangle((_positions, _start, material) => materials.add(material));
    expect([...materials]).toEqual(['redApple']);
});
