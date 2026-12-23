import { type Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { expect, test } from 'vitest';
import type { DrawnMesh } from '../../construction/merge';
import { dreamerStoneAt } from '../../construction/props/dreamer/statue';
import type { MaterialLibrary } from '../../materials/MaterialLibrary';
import type { Standing } from '../../types/statue';
import { StatueFigure } from '../StatueFigure';

const spot: Standing = { feet: [0, 0, -4], turn: 0 };

/** One triangle in place of the statue, which takes half a second to carve. */
const triangle = (): DrawnMesh => ({
    indices: new Uint32Array([0, 1, 2]),
    corners: { positions: new Float32Array(9), normals: new Float32Array(9), uvs: new Float32Array(6) },
    parts: [{ slot: { material: dreamerStoneAt() }, from: 0, to: 3 }],
});

/** A figure whose stones have no textures until `baked`, and what it asked for. */
const figure = () => {
    const asked = { baked: false, stones: new Set<string>(), warmed: [] as Mesh[] };
    const library = {
        instantiate: () => ({ material: new MeshBasicMaterial() }),
        roleOf: () => ({}),
        prepare: (keys: string[]) => {
            for (const key of keys) asked.stones.add(key);
            return asked.baked;
        },
    } as unknown as MaterialLibrary;
    const scene = new Scene();
    const statue = new StatueFigure(
        scene,
        library,
        async () => triangle(),
        async (mesh) => {
            asked.warmed.push(mesh as Mesh);
        },
    );
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    return { statue, asked, scene, settle };
};

test('compiles its shaders only once its own stone has its textures, and only once', async () => {
    const { statue, asked, settle } = figure();
    const worn = { wear: 1 };
    statue.prepare(['waiting'], () => worn);
    await settle();
    statue.prepare(['waiting'], () => worn);
    expect(asked.warmed).toHaveLength(0);
    expect(statue.isReady('waiting', worn)).toBe(false);
    asked.baked = true;
    statue.prepare(['waiting'], () => worn);
    statue.prepare(['waiting'], () => worn);
    await settle();
    expect(asked.warmed).toHaveLength(1);
    expect([...asked.stones]).toEqual([dreamerStoneAt(worn)]);
    expect(statue.isReady('waiting', worn)).toBe(true);
    expect(statue.isReady('waiting')).toBe(false);
});

test('keeps the one that stands while another state of it is carved, and lets go of it after', async () => {
    const { statue, asked, scene, settle } = figure();
    asked.baked = true;
    statue.prepare(['waiting']);
    await settle();
    statue.prepare(['waiting']);
    await settle();
    statue.show('waiting', spot);
    const [standing] = scene.children;
    statue.prepare(['waiting', 'stopping'], () => ({ wear: 1 / 3 }));
    expect(scene.children).toEqual([standing]);
    expect(statue.isReady('waiting')).toBe(true);
    expect(statue.nearView(new PerspectiveCamera(), spot)).toBe(true);
    statue.hide();
    statue.prepare(['waiting', 'stopping'], () => ({ wear: 1 / 3 }));
    expect(scene.children).toEqual([]);
    expect(statue.isReady('waiting')).toBe(false);
});
