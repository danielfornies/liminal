import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from 'three';
import { archetypes } from '../design/archetypes';
import type { AnimatedMaterial, MaterialLibrary } from '../materials/MaterialLibrary';
import { hash } from '../shared/random';
import type { ChunkContents, ChunkInfo } from '../types/chunk';
import { ChunkContext } from './ChunkContext';
import { buildShell } from './shell';

/** A chunk ready for the scene. Flickering lights and flickering panels share `flickerSeed`. */
export type BuiltChunk = ChunkContents & {
    group: Group;
    animatedMaterials: AnimatedMaterial[];
    flickerSeed: number;
};

/** Mesh layer of reflective surfaces: the main camera sees them, the reflection camera does not. */
export const reflectiveLayer = 1;

/** Runs the chunk's archetype, wraps it in its shell and turns the batches into meshes. */
export const buildChunk = (info: ChunkInfo, library: MaterialLibrary, detail = 1): BuiltChunk => {
    const context = new ChunkContext(info, detail);
    try {
        archetypes[info.record.archetype].build(context);
    } catch (error) {
        console.error(
            `Archetype ${info.record.archetype} failed at ${info.coordinates.x},${info.coordinates.z}`,
            error,
        );
    }
    buildShell(context);

    const flickerSeed = hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'flicker');
    const group = new Group();
    group.position.set(context.origin[0], 0, context.origin[1]);
    const animatedMaterials: AnimatedMaterial[] = [];
    for (const batch of context.mesh.entries()) {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new Float32BufferAttribute(batch.positions, 3));
        geometry.setAttribute('normal', new Float32BufferAttribute(batch.normals, 3));
        geometry.setAttribute('uv', new Float32BufferAttribute(batch.uvs, 2));
        geometry.computeBoundingSphere();
        const { material, animated } = library.instantiate(batch.slot, flickerSeed);
        if (animated) animatedMaterials.push(animated);
        const role = library.roleOf(batch.slot.material);
        const mesh = new Mesh(geometry, material);
        mesh.castShadow = role.castShadow;
        mesh.receiveShadow = true;
        if (role.reflective) mesh.layers.set(reflectiveLayer);
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
    }
    group.updateMatrixWorld(true);
    return { group, animatedMaterials, flickerSeed, ...context.contents() };
};

export const disposeChunk = (chunk: BuiltChunk): void => {
    chunk.group.traverse((object) => {
        if (object instanceof Mesh) object.geometry.dispose();
    });
    for (const { material } of chunk.animatedMaterials) material.dispose();
};
