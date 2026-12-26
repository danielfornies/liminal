import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, test } from 'vitest';
import {
    greatWaveConfig,
    type ShipBound,
    type WaveAshore,
    type WaveWonder,
    waveManners,
    waveStance,
} from '../../design/greatWave';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import { waveShape } from '../../materials/tsunamiMaterial';
import type { Vec2 } from '../../types/geometry';
import { shipConfig } from '../sea/FarShip';
import { Tsunami, tsunamiConfig } from '../sea/Tsunami';

const frame = 0.1;

/** A shore with the sea out along +z, and someone standing on it, `near` as the wave had come before. */
const shore = (near = 0) => {
    const shared = createSharedUniforms();
    shared.u_sea.value.set(0, 1, 0, 1);
    shared.u_seaOutward.value.set(0, 1, 0, 0);
    const wave = new Tsunami(new Scene(), shared, 0, [0, 1], near);
    const camera = new PerspectiveCamera();
    const look = (
        seconds: number,
        way: 'out' | 'inland',
        span: Vec2 = [0, 1],
        manner: WaveAshore['manner'] = 'glassy',
        wonder?: WaveWonder,
        ship: ShipBound = 'out',
    ) => {
        camera.lookAt(0, 0, way === 'out' ? 1 : -1);
        camera.updateMatrixWorld();
        for (let at = 0; at < seconds; at += frame) wave.update(frame, camera, 0, { span, manner, wonder, ship });
    };
    /** Looks away and back so many times. */
    const turn = (times: number, span?: Vec2) => {
        for (let index = 0; index < times; index++) {
            look(tsunamiConfig.unseen + 1, 'inland', span);
            look(1, 'out', span);
        }
    };
    return { wave, look, turn, shared, camera };
};

describe('the wave that never arrives', () => {
    test('is never seen to rise: it is there on turning back', () => {
        const { wave, look, turn } = shore();
        look(tsunamiConfig.after * 3, 'out');
        expect(wave.near).toBe(0);
        turn(Math.ceil(greatWaveConfig.stances[0].at / greatWaveConfig.comes) - 1);
        expect(wave.mesh.visible).toBe(false);
        turn(1);
        expect(wave.mesh.visible).toBe(true);
    });

    test('comes into view with the sea from nothing, and leaves the sky to others once put away', () => {
        const { wave, look, shared } = shore(0.6);
        const shown = (sea: number): number => {
            shared.u_sea.value.y = sea;
            look(frame, 'out');
            return shared.u_greatWave.value.z;
        };
        expect(shown(0.4)).toBe(0);
        expect(shown(0.51)).toBeLessThan(0.01);
        expect(shown(1)).toBe(1);
        wave.hide();
        expect(shared.u_greatWave.value.z).toBe(0);
    });

    test('comes nearer each time after, and hardly at all while it is watched', () => {
        const { wave, look, turn } = shore(0.4);
        look(tsunamiConfig.after + 1, 'out');
        for (let index = 0; index < 4; index++) {
            const before = wave.near;
            turn(1);
            expect(wave.near).toBeGreaterThan(before + greatWaveConfig.comes * 0.9);
        }
        const before = wave.near;
        look(10, 'out');
        expect(wave.near - before).toBeLessThan(0.005);
        expect(wave.near).toBeGreaterThan(before);
    });

    test('comes no nearer than its bay lets it, however long one stays, and never draws back', () => {
        const { wave, look, turn } = shore();
        look(tsunamiConfig.after + 1, 'out', [0.2, 0.4]);
        turn(30, [0.2, 0.4]);
        look(3600, 'out', [0.2, 0.4]);
        expect(wave.near).toBeCloseTo(0.4);
        turn(3, [0, 0.2]);
        expect(wave.near).toBeCloseTo(0.4);
    });

    test('has come on by the next bay, but not before the eyes of someone looking at it', () => {
        const { wave, look } = shore(0.3);
        look(1, 'out', [0.2, 0.4]);
        look(5, 'out', [0.6, 0.8]);
        expect(wave.near).toBeLessThan(0.31);
        look(0.2, 'inland', [0.6, 0.8]);
        expect(wave.near).toBeCloseTo(0.6);
    });

    test('has come on for someone let out straight onto another shore', () => {
        const { wave, look } = shore(0.3);
        look(1, 'out', [0.2, 0.4]);
        wave.hide();
        look(0.1, 'out', [0.6, 0.8]);
        expect(wave.near).toBeCloseTo(0.6);
    });

    test('takes after the next bay only once nobody is looking at it', () => {
        const { wave, look } = shore(0.6);
        look(1, 'out', [0.4, 0.6], 'glassy');
        expect(wave.manner).toBe(waveManners.glassy);
        look(5, 'out', [0.4, 0.6], 'black');
        expect(wave.manner).toBe(waveManners.glassy);
        look(0.2, 'inland', [0.4, 0.6], 'black');
        expect(wave.manner).toBe(waveManners.black);
    });

    test('stands still under a stare where it does that, and climbs again once they look away', () => {
        const { wave, look } = shore(0.8);
        const { after, slows, resumes } = tsunamiConfig.stops;
        look(after - 1, 'out', [0.8, 1], 'silent', 'stops');
        expect(wave.moves).toBe(1);
        look(slows + 2, 'out', [0.8, 1], 'silent', 'stops');
        expect(wave.moves).toBe(0);
        const { near } = wave;
        look(30, 'out', [0.8, 1], 'silent', 'stops');
        expect(wave.moves).toBe(0);
        expect(wave.near).toBe(near);
        look(resumes + 0.2, 'inland', [0.8, 1], 'silent', 'stops');
        expect(wave.moves).toBe(1);
    });

    test('never stands still off any other shore, nor while it is still far', () => {
        const near = shore(0.8);
        near.look(60, 'out', [0.8, 1], 'silent');
        expect(near.wave.moves).toBe(1);
        const far = shore(0.3);
        far.look(60, 'out', [0.2, 0.4], 'silent', 'stops');
        expect(far.wave.moves).toBe(1);
    });

    test('is where it was left as a world is opened again', () => {
        const { wave, look } = shore(0.7);
        look(0.1, 'out', [0.6, 0.8]);
        expect(wave.mesh.visible).toBe(true);
        expect(wave.near).toBeCloseTo(0.7);
    });

    test('holds its place whichever way the shore bends, so only the player turning loses sight of it', () => {
        const { wave, look, turn, shared } = shore(0.4);
        look(tsunamiConfig.after + 1, 'out');
        const before = wave.near;
        // The beach underfoot now faces the other way, as round the end of a spit.
        shared.u_seaOutward.value.set(0, -1, 0, 0);
        look(tsunamiConfig.unseen + 1, 'out');
        expect(wave.near).toBeCloseTo(before, 2);
        turn(1);
        expect(wave.near).toBeGreaterThan(before + greatWaveConfig.comes * 0.9);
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
        const { wave, look, camera } = shore(0.5);
        const [, ship] = wave.meshes;
        look(1, 'out');
        const [least, most] = shipConfig.out;
        expect(ship.visible).toBe(true);
        expect(ship.position.z).toBeGreaterThan(least);
        expect(ship.position.z).toBeLessThan(most);
        expect(Math.abs(ship.position.y)).toBeLessThanOrEqual(shipConfig.heaves);
        camera.position.z = most;
        look(1, 'out');
        expect(ship.position.z - camera.position.z).toBeCloseTo(shipConfig.nearest);
    });

    test('has its foot beyond the ship, however near it comes', () => {
        const { height, away, apron } = waveStance(1) ?? expect.fail('no wave');
        expect(away - height * apron * waveShape.runsOut).toBeGreaterThan(shipConfig.out[1]);
    });

    test('has the ship lose its lights and stand on towards it as it comes, never before anyone’s eyes', () => {
        const { wave, look, turn } = shore(greatWaveConfig.stances[0].at);
        const [, ship] = wave.meshes;
        look(tsunamiConfig.after + 1, 'out');
        expect(wave.ship.lights).toBeCloseTo(1);
        const before = { lights: wave.ship.lights, out: ship.position.z };
        look(60, 'out');
        expect(wave.ship.lights).toBe(before.lights);
        expect(ship.position.z).toBe(before.out);
        turn(4);
        expect(wave.ship.lights).toBeLessThan(before.lights);
        expect(ship.position.z).toBeGreaterThan(before.out);
        turn(30);
        expect(wave.near).toBe(1);
        expect(wave.ship.lights).toBeCloseTo(0);
        expect(ship.position.z).toBeCloseTo(shipConfig.out[1]);
    });

    test('has the ship turn for home, all lit, or gone, off a last shore that answers', () => {
        for (const bound of ['home', 'gone'] as const) {
            const { wave, look } = shore(0.9);
            const [, ship] = wave.meshes;
            look(1, 'out', [0.8, 1]);
            const { y } = ship.rotation;
            look(1, 'out', [0.8, 1], 'glassy', undefined, bound);
            expect(ship.visible).toBe(true);
            expect(ship.rotation.y).toBe(y);
            look(0.2, 'inland', [0.8, 1], 'glassy', undefined, bound);
            look(1, 'out', [0.8, 1], 'glassy', undefined, bound);
            expect(ship.visible).toBe(bound === 'home');
            if (bound === 'gone') continue;

            expect(ship.rotation.y).not.toBe(y);
            expect(wave.ship.lights).toBe(1);
        }
    });

    test('has one light burn on the ship when all its others are out', () => {
        const { geometry } = shore().wave.meshes[1];
        const [lasts, paint] = [geometry.getAttribute('lasts'), geometry.getAttribute('paint')];
        const lit = Array.from({ length: lasts.count }, (_, index) => index).filter((index) => paint.getW(index) > 0);
        const orders = new Set(lit.map((index) => lasts.getX(index)));
        expect(orders.size).toBeGreaterThan(20);
        expect(Math.min(...orders)).toBe(0);
        expect(Math.max(...orders)).toBe(1);
        // A lamp is a box with no floor: ten triangles.
        expect(lit.filter((index) => lasts.getX(index) === 0).length).toBe(30);
    });

    test('is not seen from under the sea', () => {
        const { wave, look, shared } = shore(0.5);
        look(1, 'out');
        expect(wave.mesh.visible).toBe(true);
        shared.u_sea.value.z = 1;
        look(1, 'out');
        expect(wave.mesh.visible).toBe(false);
    });
});
