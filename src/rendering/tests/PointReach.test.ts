import { Color, Vector3 } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { createSharedUniforms, lampCount, vectorsOf } from '../../materials/sharedUniforms';
import type { Lamp } from '../FixtureLights';
import { PointReach } from '../PointReach';

/** Lamps in a row, the first two burning, what hands them over, and how often it has drawn their tiles. */
const burning = () => {
    const lamps = Array.from(
        { length: lampCount },
        (_, index): Lamp => ({
            position: new Vector3(index * 4, 2.6, 3),
            color: new Color(1, 0.9, 0.8),
            intensity: index < 2 ? 5 : 0,
            distance: 11,
            spread: 9,
        }),
    );
    const drawn = { times: 0 };
    const renderer = {
        getRenderTarget: () => null,
        setRenderTarget: () => undefined,
        render: () => drawn.times++,
    } as unknown as WebGPURenderer;
    const shared = createSharedUniforms();
    return { lamps, drawn, shared, reach: new PointReach(renderer, shared, lamps) };
};

describe('PointReach', () => {
    test('draws how far the lamps reach once, however they flicker and wherever they hang from', () => {
        const { lamps, drawn, reach } = burning();
        for (const intensity of [5, 3, 0, 4]) {
            lamps[0].intensity = intensity;
            lamps[1].position.y += 0.1;
            reach.update(1);
        }
        expect(drawn.times).toBe(1);
    });

    test('draws them again when a lamp moves, reaches further or is lit, and when the walls change', () => {
        const { lamps, drawn, reach } = burning();
        const changes = [
            () => undefined,
            () => lamps[1].position.setX(9),
            () => Object.assign(lamps[1], { distance: 14 }),
            () => Object.assign(lamps[5], { intensity: 2 }),
        ];
        for (const [index, change] of changes.entries()) {
            change();
            reach.update(1);
            reach.update(1);
            expect(drawn.times).toBe(index + 1);
        }
        reach.update(2);
        expect(drawn.times).toBe(changes.length + 1);
    });

    test('draws a tile again that was drawn while its lamp was out', () => {
        const { lamps, drawn, reach } = burning();
        reach.update(1);
        lamps[0].intensity = 0;
        lamps[1].position.setX(9);
        reach.update(1);
        lamps[0].intensity = 5;
        reach.update(1);
        expect(drawn.times).toBe(3);
    });

    test('hands over the light of every lamp each time', () => {
        const { lamps, shared, reach } = burning();
        reach.update(1);
        lamps[0].intensity = 2;
        reach.update(1);
        expect(vectorsOf(shared.u_lamps)[1]).toMatchObject({ x: 2, y: 1.8, z: 1.6 });
    });

    test('has surfaces go through the lamps as far as the last that burns', () => {
        const { lamps, shared, reach } = burning();
        const litWith = (change: () => void) => {
            change();
            reach.update(1);
            return shared.u_lampsLit.value;
        };
        expect(litWith(() => undefined)).toBe(2);
        expect(litWith(() => Object.assign(lamps[5], { intensity: 2 }))).toBe(6);
        expect(litWith(() => Object.assign(lamps[5], { distance: 0 }))).toBe(2);
        for (const lamp of lamps) lamp.intensity = 0;
        expect(litWith(() => undefined)).toBe(0);
    });
});
