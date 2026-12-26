import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, test } from 'vitest';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import { shipConfig } from '../sea/FarShip';
import { Tsunami, tsunamiConfig } from '../sea/Tsunami';

const frame = 0.1;

/** A shore with the sea out along +z, and someone standing on it. */
const shore = () => {
    const shared = createSharedUniforms();
    shared.u_sea.value.set(0, 1, 0, 1);
    shared.u_seaOutward.value.set(0, 1, 0, 0);
    const wave = new Tsunami(new Scene(), shared, 0, [0, 1]);
    const camera = new PerspectiveCamera();
    const look = (seconds: number, way: 'out' | 'inland', isDue = true) => {
        camera.lookAt(0, 0, way === 'out' ? 1 : -1);
        camera.updateMatrixWorld();
        for (let at = 0; at < seconds; at += frame) wave.update(frame, camera, 0, isDue);
    };
    return { wave, look, shared, camera };
};

describe('the wave that never comes', () => {
    test('is never seen to rise: it is there on turning back', () => {
        const { wave, look } = shore();
        look(tsunamiConfig.after * 3, 'out');
        expect(wave.dread).toBe(0);
        look(tsunamiConfig.unseen + 1, 'inland');
        look(1, 'out');
        expect(wave.mesh.visible).toBe(true);
    });

    test('stands taller each time after, up to its tallest, and as far off as ever', () => {
        const { wave, look } = shore();
        look(tsunamiConfig.after + 1, 'inland');
        let before = wave.dread;
        expect(before).toBeGreaterThan(0);
        for (let turn = 0; turn < 4; turn++) {
            look(2, 'out');
            look(tsunamiConfig.unseen + 1, 'inland');
            expect(wave.dread).toBeGreaterThan(before);
            before = wave.dread;
        }
        look(3600, 'out');
        expect(wave.dread).toBeLessThanOrEqual(1);
    });

    test('holds its place whichever way the shore bends, so only the player turning loses sight of it', () => {
        const { wave, look, shared } = shore();
        look(tsunamiConfig.after + 1, 'inland');
        look(1, 'out');
        const before = wave.dread;
        // The beach underfoot now faces the other way, as round the end of a spit.
        shared.u_seaOutward.value.set(0, -1, 0, 0);
        look(tsunamiConfig.unseen + 1, 'out');
        expect(wave.dread).toBeCloseTo(before, 2);
        look(tsunamiConfig.unseen + 1, 'inland');
        expect(wave.dread).toBeGreaterThan(before + 0.05);
    });

    test('has its water climb all the way, ever faster', () => {
        const { geometry } = shore().wave.mesh;
        const [profile, position] = [geometry.getAttribute('profile'), geometry.getAttribute('position')];
        const climbs = Array.from({ length: profile.count }, (_, index) => index)
            .filter((index) => position.getX(index) === -1)
            .map((index) => ({ rise: profile.getY(index), travelled: profile.getZ(index) }));
        const top = climbs.findIndex(({ rise }) => rise === 1);
        const paces = climbs.slice(1, top + 1).map(({ rise, travelled }, index) => {
            expect(rise).toBeGreaterThan(climbs[index].rise);
            return (rise - climbs[index].rise) / (travelled - climbs[index].travelled);
        });
        expect(paces).toEqual([...paces].sort((a, b) => a - b));
    });

    test('has a ship lie before it, in the water, that nobody can come up to', () => {
        const { wave, look, camera } = shore();
        const [, ship] = wave.meshes;
        look(1, 'out');
        expect(ship.visible).toBe(false);
        look(tsunamiConfig.after + 1, 'inland');
        look(1, 'out');
        expect(ship.visible).toBe(true);
        expect(ship.position.z).toBeCloseTo(shipConfig.out);
        expect(Math.abs(ship.position.y)).toBeLessThanOrEqual(shipConfig.heaves);
        camera.position.z = shipConfig.out;
        look(1, 'out');
        expect(ship.position.z - camera.position.z).toBeCloseTo(shipConfig.nearest);
    });

    test('stands off no other shore, and is not seen from under the sea', () => {
        const { wave, look, shared } = shore();
        look(tsunamiConfig.after * 2, 'inland', false);
        expect(wave.dread).toBe(0);
        look(tsunamiConfig.after * 2, 'inland');
        expect(wave.mesh.visible).toBe(true);
        shared.u_sea.value.z = 1;
        look(1, 'out');
        expect(wave.mesh.visible).toBe(false);
    });
});
