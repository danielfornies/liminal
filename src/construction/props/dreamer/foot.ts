import type { Vec3 } from '../../../types/geometry';
import { type Bounds, ellipsoid, roundCone, type Solid, smoothUnion } from '../../sculpt/sdf';
import { cross, minus, plus, times, unit } from '../figures';
import type { DreamerBody } from './poses';
import { dot } from './stone';

/** How high its ankle stands over its sole. */
const ankleHeight = 0.085;

/** Each toe from the big one out: how far across the foot it is, where it starts and ends along it, and how thick it is. */
const toes = [
    { across: 0.027, from: 0.12, tip: 0.172, thick: 0.0165 },
    { across: 0.0025, from: 0.12, tip: 0.176, thick: 0.0112 },
    { across: -0.0155, from: 0.115, tip: 0.167, thick: 0.0104 },
    { across: -0.031, from: 0.108, tip: 0.155, thick: 0.0098 },
    { across: -0.0445, from: 0.098, tip: 0.139, thick: 0.0095 },
] as const;

/** A bare foot with its sole at 0 under the ankle and its toes towards +z, the big one on the side `inner` of it. */
const flatFoot = (inner: -1 | 1): Solid => {
    const arch = smoothUnion(
        0.022,
        roundCone([0, 0.16, -0.008], [0, 0.09, -0.01], 0.034, 0.031),
        // The tendon down to the heel.
        roundCone([0, 0.13, -0.022], [0, 0.045, -0.038], 0.02, 0.026),
        ellipsoid([0, 0.03, -0.036], [0.031, 0.034, 0.034]),
        roundCone([0, 0.078, 0], [inner * 0.01, 0.035, 0.1], 0.033, 0.024),
        roundCone([inner * -0.012, 0.025, -0.03], [inner * -0.022, 0.02, 0.1], 0.025, 0.02),
        roundCone([inner * 0.022, 0.025, 0.115], [inner * -0.028, 0.019, 0.1], 0.025, 0.019),
    );
    const ankles = smoothUnion(
        0.012,
        arch,
        ellipsoid([inner * 0.032, 0.09, -0.006], [0.01, 0.013, 0.012]),
        ellipsoid([inner * -0.032, 0.079, -0.012], [0.01, 0.013, 0.012]),
    );
    const five = toes.map(({ across, from, tip, thick }) => {
        const [x, bend] = [inner * across, tip - 0.018];
        return smoothUnion(
            0.004,
            roundCone([x, 0.021, from], [x, 0.02, bend], thick * 0.92, thick * 0.88),
            roundCone([x, 0.02, bend], [x, thick * 0.95, tip], thick * 0.88, thick),
        );
    });
    return smoothUnion(0.007, ankles, smoothUnion(0.003, ...five));
};

/** One of its bare feet: 0 for the one at -x, 1 for the one at +x. */
export const footSolid = ({ legs }: DreamerBody, index: number): Solid => {
    const {
        bones: { end },
        toes: ahead,
    } = legs[index];
    const across = unit(cross([0, 1, 0], ahead));
    const up = cross(ahead, across);
    const base = plus(end, times(up, -ankleHeight));
    const { field } = flatFoot(index ? -1 : 1);
    const corners = [base, plus(base, times(ahead, 0.15)), plus(end, [0, 0.09, 0])];
    const bounds = [Math.min, Math.max].map((most, far) =>
        [0, 1, 2].map((axis) => most(...corners.map((corner) => corner[axis])) + (far ? 0.075 : -0.075)),
    ) as Bounds;
    return {
        field: (x, y, z) => {
            const offset: Vec3 = minus([x, y, z], base);
            return Math.max(field(dot(offset, across), dot(offset, up), dot(offset, ahead)), -y);
        },
        bounds,
    };
};
