import { BufferAttribute, InstancedBufferAttribute, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../../shared/random';
import { farPlane } from '../farPlane';
import { PlantInstances } from '../PlantInstances';

const most = 400;

const standing = (): { plant: PlantInstances; laid: Matrix4[] } => {
    const random = new SeededRandom(7);
    const plant = new PlantInstances(new MeshBasicNodeMaterial(), most);
    plant.geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, -0.5, 0.5, 1, 0.5]), 3));
    plant.geometry.setAttribute('a_presence', new InstancedBufferAttribute(new Float32Array(most), 1));
    plant.geometry.computeBoundingBox();
    const laid = Array.from({ length: most }, () =>
        new Matrix4()
            .makeRotationY(random.range(0, Math.PI * 2))
            .scale(new Vector3(random.range(1, 12), random.range(5, 160), random.range(1, 12)))
            .setPosition(random.range(-300, 300), random.range(-40, 10), random.range(-300, 300)),
    );
    // How far each has come out of the haze tells them apart.
    plant.lay((put) => {
        for (const [index, matrix] of laid.entries()) put(matrix, index + 1);
    });
    plant.position.set(3, -2, 5);
    plant.updateMatrixWorld();
    return { plant, laid };
};

const cameraFacing = (yaw: number, pitch: number): PerspectiveCamera => {
    const camera = new PerspectiveCamera(72, 16 / 9, 0.05, farPlane);
    camera.position.set(4, 1.6, 7);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
    return camera;
};

const drawnBy = (plant: PlantInstances): number[] => {
    const presences = plant.geometry.getAttribute('a_presence');
    return Array.from({ length: plant.count }, (_, index) => presences.getX(index) - 1);
};

/** Whether any point of a fine grid through what stands at `matrix` lies on the screen, however far off. */
const shows = (matrix: Matrix4, plant: PlantInstances, camera: PerspectiveCamera): boolean => {
    const toView = new Matrix4()
        .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        .multiply(plant.matrixWorld)
        .multiply(matrix).elements;
    const steps = Array.from({ length: 13 }, (_, step) => step / 12);
    return steps.some((x) =>
        steps.some((y) =>
            steps.some((z) => {
                const at = [x - 0.5, y, z - 0.5, 1];
                const [across, up, deep] = [0, 1, 3].map((row) =>
                    at.reduce((sum, value, column) => sum + value * toView[column * 4 + row], 0),
                );
                return deep > 0 && Math.abs(across) <= deep && Math.abs(up) <= deep;
            }),
        ),
    );
};

describe('PlantInstances', () => {
    it.each([
        [0, 0],
        [1.3, 0.4],
        [2.9, -0.5],
        [-1.9, 1.2],
    ])('hands over all that shows, looking %f round and %f up, in the order it was laid', (yaw, pitch) => {
        const { plant, laid } = standing();
        const camera = cameraFacing(yaw, pitch);
        plant.onBeforeRender(undefined, undefined, camera);
        const drawn = drawnBy(plant);
        const missing = laid.flatMap((matrix, index) =>
            drawn.includes(index) || !shows(matrix, plant, camera) ? [] : [index],
        );
        expect(missing).toEqual([]);
        expect(drawn).toEqual([...drawn].sort((a, b) => a - b));
        expect(drawn.length).toBeLessThan(most * 0.6);
        const matrix = new Matrix4();
        for (const [place, index] of drawn.entries()) {
            plant.getMatrixAt(place, matrix);
            for (const [at, value] of laid[index].elements.entries()) expect(matrix.elements[at]).toBeCloseTo(value, 3);
        }
    });

    it('chooses again once the eye turns, or they are laid out anew', () => {
        const { plant, laid } = standing();
        plant.onBeforeRender(undefined, undefined, cameraFacing(0, 0));
        const before = drawnBy(plant);
        plant.onBeforeRender(undefined, undefined, cameraFacing(Math.PI, 0));
        expect(drawnBy(plant)).not.toEqual(before);
        plant.lay((put) => put(laid[before[0]], 1));
        plant.onBeforeRender(undefined, undefined, cameraFacing(0, 0));
        expect(plant.count).toBe(1);
    });

    it('leaves out what is gone while it is, and has it back after', () => {
        const { plant, laid } = standing();
        const look = (): number[] => {
            plant.onBeforeRender(undefined, undefined, cameraFacing(0.6, 0));
            return drawnBy(plant);
        };
        const before = look();
        const isGone = (x: number): boolean => x > 0;
        plant.leaveOut(isGone);
        expect(look()).toEqual(before.filter((index) => laid[index].elements[12] <= 0));
        plant.leaveOut(undefined);
        expect(look()).toEqual(before);
    });
});
