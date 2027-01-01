import { IcosahedronGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { lampSightConfig, shadowsBegin } from '../lampSight';
import type { WeldedGeometry } from '../weld';

const lamp = new Vector3(8, 2.5, 8);

/** A ball of `material` closed on every side round the lamp, `away` metres from it. */
const ballRoundLamp = (away: number, material: 'metalDark' | 'glass' = 'metalDark'): WeldedGeometry => {
    const { position, normal, uv } = new IcosahedronGeometry(away, 3).translate(...lamp.toArray()).attributes;
    return {
        slot: { material },
        indices: Uint32Array.from({ length: position.count }, (_, corner) => corner),
        corners: {
            positions: new Float32Array(position.array),
            normals: new Float32Array(normal.array),
            uvs: new Float32Array(uv.array),
        },
    };
};

describe('shadowsBegin', () => {
    const [nearest] = lampSightConfig.begins;

    it('begins close to a lamp that hangs bare', () => {
        expect(shadowsBegin(lamp, [])).toBe(nearest);
    });

    it('begins past the shade a lamp hangs in, so the shade never shuts it in', () => {
        const begins = shadowsBegin(lamp, [ballRoundLamp(0.42)]);
        expect(begins).toBeGreaterThan(0.42);
    });

    it('takes nothing as far off as a wall or a table for its shade', () => {
        expect(shadowsBegin(lamp, [ballRoundLamp(1)])).toBe(nearest);
    });

    it('sees through what throws no shadow, such as glass', () => {
        expect(shadowsBegin(lamp, [ballRoundLamp(0.45, 'glass')])).toBe(nearest);
    });
});
