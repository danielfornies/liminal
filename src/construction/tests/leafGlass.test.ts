import { Group, type Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import type { MaterialLibrary } from '../../materials/MaterialLibrary';
import type { LeafParts } from '../../world/DoorSystem';
import { hungGlass, isPane } from '../leafGlass';
import { MeshBatcher } from '../MeshBatcher';
import { merged } from '../merge';
import { welded } from '../weld';

const library = { get: () => new MeshBasicMaterial() } as unknown as MaterialLibrary;

/** A leaf hinged at `x` with a pane of glass and a steel rail, and its glass as drawn in its own frame. */
const leafAt = (x: number) => {
    const mesh = new MeshBatcher([0, 0], 1);
    mesh.box('glass', [0.1, 0.2, -0.01], [0.9, 1.9, 0.01]);
    mesh.box('metalDark', [0, 0, -0.02], [1, 0.1, 0.02]);
    const { meshes } = merged(mesh.entries().map(welded));
    const parts: LeafParts = { turn: new Group(), slide: new Group() };
    parts.turn.position.set(x, 1, 3);
    parts.turn.add(parts.slide);
    return { drawn: meshes.filter(isPane)[0], parts, meshes };
};

/** Where three.js would put the corners of a pane hung on its leaf's own parts. */
const hungCorners = ({ drawn, parts }: ReturnType<typeof leafAt>): number[] => {
    parts.turn.updateMatrixWorld(true);
    const { positions } = drawn.corners;
    return Array.from({ length: positions.length / 3 }, (_, corner) =>
        new Vector3()
            .fromArray(positions, corner * 3)
            .applyMatrix4(parts.slide.matrixWorld)
            .toArray(),
    ).flat();
};

const expectWhereHung = (glass: Mesh, leaves: ReturnType<typeof leafAt>[]) => {
    const expected = leaves.flatMap(hungCorners);
    const drawn = Array.from(glass.geometry.getAttribute('position').array);
    expect(drawn).toHaveLength(expected.length);
    for (const [index, value] of drawn.entries()) expect(value).toBeCloseTo(expected[index], 5);
};

describe('hungGlass', () => {
    test('takes only the glass of a leaf', () => {
        expect(leafAt(0).meshes.filter(isPane)).toHaveLength(1);
        expect(leafAt(0).meshes).toHaveLength(2);
    });

    test('draws every pane in one mesh, and carries each along as its leaf swings or slides', () => {
        const leaves = [leafAt(2), leafAt(8)];
        const meshes = hungGlass(leaves, library);
        expect(meshes).toHaveLength(1);
        const [glass] = meshes;
        expectWhereHung(glass, leaves);

        leaves[0].parts.turn.rotation.y = 1.2;
        leaves[0].parts.follow?.();
        leaves[1].parts.slide.position.set(-0.97, 0, 0);
        leaves[1].parts.follow?.();
        expectWhereHung(glass, leaves);
        const { boundingSphere } = glass.geometry;
        for (const at of [2, 8]) expect(boundingSphere?.containsPoint(new Vector3(at, 2, 3))).toBe(true);
    });
});
