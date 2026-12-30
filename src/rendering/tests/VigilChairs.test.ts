import { Mesh, MeshBasicMaterial, Scene, Vector3 } from 'three';
import type { MaterialLibrary } from '../../materials/MaterialLibrary';
import type { Standing } from '../../types/statue';
import { VigilChairs } from '../VigilChairs';

const library = {
    prepare: () => true,
    instantiate: () => ({ material: new MeshBasicMaterial() }),
    roleOf: () => ({}),
} as unknown as MaterialLibrary;

const places: Standing[] = [
    { feet: [10, 3, -4], turn: 0 },
    { feet: [12, 3, -5], turn: Math.PI / 2 },
];

describe('the chairs round a bed', () => {
    const scene = new Scene();
    const vigil = new VigilChairs(scene, library, async () => {});
    const drawn = () => scene.children.filter((child) => child instanceof Mesh);

    test('stand where they are to, turned as they are to', () => {
        vigil.set(places);
        expect(drawn()).toHaveLength(places.length);
        for (const [index, { feet, turn }] of places.entries()) {
            const { matrixWorld } = drawn()[index];
            expect(new Vector3().setFromMatrixPosition(matrixWorld).toArray()).toEqual(feet);
            const front = new Vector3(0, 0, 1).transformDirection(matrixWorld);
            expect(front.x).toBeCloseTo(Math.sin(turn));
            expect(front.z).toBeCloseTo(Math.cos(turn));
        }
    });

    test('are out of a picture that is kept, and back in it after', () => {
        vigil.without(() => expect(drawn().every(({ visible }) => !visible)).toBe(true));
        expect(drawn().every(({ visible }) => visible)).toBe(true);
    });

    test('go again, and tell the sun each time', () => {
        const before = vigil.version;
        vigil.set([]);
        expect(drawn()).toHaveLength(0);
        expect(vigil.stand).toEqual([]);
        expect(vigil.version).toBeGreaterThan(before);
    });
});
