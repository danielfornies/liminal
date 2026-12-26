import { Mesh, MeshBasicMaterial, type Object3D, StaticDrawUsage, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import type { MaterialLibrary } from '../../materials/MaterialLibrary';
import type { DoorHandle } from '../../types/doors';
import type { LeafParts } from '../../world/DoorSystem';
import { meshFrom } from '../buildChunk';
import { type DrawnLeaf, hangLeaves, partsOf } from '../hungLeaves';
import { MeshBatcher } from '../MeshBatcher';
import { type DrawnMesh, merged } from '../merge';
import { welded } from '../weld';

const material = new MeshBasicMaterial();
const library = {
    instantiate: () => ({ material }),
    paintFor: () => ({ row: 0 }),
    paintMaterial: () => material,
    roleOf: (key: string) => ({ castShadow: true, reflective: false, air: false, mirror: key === 'mirrorSilver' }),
} as unknown as MaterialLibrary;

const handle: DoorHandle = { pivot: [0.9, 1], turn: 0.7, press: 0 };

/** A leaf hinged at `x`: a pane of glass, a steel rail, and a steel lever that turns. */
const leafAt = (x: number): { drawn: DrawnLeaf; parts: LeafParts } => {
    const drawnIn = (draw: (mesh: MeshBatcher) => void): DrawnMesh[] => {
        const mesh = new MeshBatcher([0, 0], 1);
        draw(mesh);
        return merged(mesh.entries().map(welded)).meshes;
    };
    const drawn: DrawnLeaf = {
        meshes: drawnIn((mesh) => {
            mesh.box('glass', [0.1, 0.2, -0.01], [0.9, 1.9, 0.01]);
            mesh.box('metalDark', [0, 0, -0.02], [1, 0.1, 0.02]);
        }),
        handles: [{ handle, meshes: drawnIn((mesh) => mesh.box('metalDark', [-0.1, 0, 0.02], [0, 0.02, 0.05])) }],
    };
    return { drawn, parts: partsOf(drawn, new Vector3(x, 1, 3)) };
};

const hang = (leaves: ReturnType<typeof leafAt>[]) =>
    hangLeaves(leaves, library, (drawn) => meshFrom(drawn, { library, flickerSeed: 1, bySea: false })).meshes;

/** Where three.js would put the corners of what a leaf is made of, hung on the parts that move it, in order. */
const hungCorners = (leaves: ReturnType<typeof leafAt>[]): string[] =>
    leaves.flatMap(({ drawn, parts }) => {
        parts.turn.updateMatrixWorld(true);
        const cornersOn = (on: Object3D, meshes: DrawnMesh[]) =>
            meshes.flatMap(({ corners: { positions } }) =>
                Array.from({ length: positions.length / 3 }, (_, corner) =>
                    placeOf(new Vector3().fromArray(positions, corner * 3).applyMatrix4(on.matrixWorld)),
                ),
            );
        return [...cornersOn(parts.slide, drawn.meshes), ...cornersOn(parts.handles[0].part, drawn.handles[0].meshes)];
    });

const placeOf = (point: Vector3) =>
    point
        .toArray()
        .map((value) => (Math.round(value * 1000) + 0).toString())
        .join();

const drawnCorners = (meshes: Mesh[]): string[] =>
    meshes.flatMap(({ geometry }) => {
        const positions = geometry.getAttribute('position');
        return Array.from({ length: positions.count }, (_, corner) =>
            placeOf(new Vector3().fromBufferAttribute(positions, corner)),
        );
    });

describe('hangLeaves', () => {
    test('draws every door together, and carries each along as its leaf swings or slides and its handle turns', () => {
        const leaves = [leafAt(2), leafAt(8)];
        const meshes = hang(leaves);
        // One of glass, and one of the steel of both rails and both levers.
        expect(meshes).toHaveLength(2);
        expect(drawnCorners(meshes).sort()).toEqual(hungCorners(leaves).sort());

        leaves[0].parts.turn.rotation.y = 1.2;
        leaves[0].parts.handles[0].part.rotation.z = 0.7;
        leaves[0].parts.follow?.();
        leaves[1].parts.slide.position.set(-0.97, 0, 0);
        leaves[1].parts.follow?.();
        expect(drawnCorners(meshes).sort()).toEqual(hungCorners(leaves).sort());
        for (const { geometry } of meshes)
            for (const x of [2, 8])
                expect(geometry.boundingSphere?.distanceToPoint(new Vector3(x, 1.5, 3))).toBeLessThan(0.5);
        for (const { geometry } of meshes) {
            const positions = geometry.getAttribute('position');
            for (let corner = 0; corner < positions.count; corner++)
                expect(geometry.boundingBox?.containsPoint(new Vector3().fromBufferAttribute(positions, corner))).toBe(
                    true,
                );
        }
    });

    test('sends only the corners of the leaf that moved to the GPU', () => {
        const leaves = [leafAt(2), leafAt(8)];
        const [glass] = hang(leaves);
        leaves[1].parts.follow?.();
        const positions = glass.geometry.getAttribute('position');
        const half = positions.array.length / 2;
        expect('updateRanges' in positions && positions.updateRanges).toEqual([{ start: half, count: half }]);
    });

    test('sends nothing to the GPU while every door hangs still', () => {
        // three.js sends an attribute of any other usage again at every draw.
        for (const { geometry } of hang([leafAt(2)]))
            for (const name of ['position', 'normal'])
                expect(geometry.getAttribute(name)).toMatchObject({ usage: StaticDrawUsage, version: 0 });
    });

    test('leaves a looking-glass on its own leaf', () => {
        const leaf = leafAt(2);
        const mesh = new MeshBatcher([0, 0], 1);
        mesh.box('mirrorSilver', [0.1, 0.2, 0.02], [0.9, 1.9, 0.03]);
        leaf.drawn.meshes.push(...merged(mesh.entries().map(welded)).meshes);
        hang([leaf]);
        expect(leaf.parts.slide.children.filter((child) => child instanceof Mesh)).toHaveLength(1);
    });
});
