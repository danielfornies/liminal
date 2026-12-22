import { type BatchedGeometry, MeshBatcher } from '../MeshBatcher';
import { welded } from '../weld';

/** The loose triangles `indices` stand for, corner by corner. */
const loosened = (values: Float32Array, indices: Uint32Array, stride: number): Float32Array =>
    Float32Array.from([...indices].flatMap((corner) => [...values.subarray(corner * stride, (corner + 1) * stride)]));

const drawn = (): BatchedGeometry[] => {
    const mesh = new MeshBatcher([0, 0]);
    mesh.box('teak', [0, 0, 0], [1, 1, 1]);
    mesh.hanging({ pivot: [2, 3, 2], length: 1 }, () => mesh.box('metalDark', [2, 1, 2], [2.2, 2, 2.2]));
    return mesh.entries();
};

describe('welded', () => {
    test('tells the same triangles in the same order', () => {
        for (const loose of drawn()) {
            const { indices, corners } = welded(loose);
            const { positions, normals, uvs, hangs } = corners;
            expect(loosened(positions, indices, 3)).toEqual(loose.positions);
            expect(loosened(normals, indices, 3)).toEqual(loose.normals);
            expect(loosened(uvs, indices, 2)).toEqual(loose.uvs);
            expect(hangs && loosened(hangs, indices, 4)).toEqual(loose.hangs);
        }
    });

    test('tells a corner two triangles share once', () => {
        const [box] = drawn();
        expect(box.positions.length / 3).toBe(36);
        expect(welded(box).corners.positions.length / 3).toBe(24);
    });
});
