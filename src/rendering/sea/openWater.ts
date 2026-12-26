import { Fn, float, getViewPosition, If, select, smoothstep, uniform, vec4 } from 'three/tsl';
import type { Node, PerspectiveCamera } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';

/** Over how much water, in metres, a point of the view goes over from the bed it shows to the sea itself. */
const shallows = { from: 0.1, to: 1.2 } as const;

/** What stands this far out in metres, in water so deep, is as the sea it stands in: the ship before the great wave. */
const offshore = { metres: 70, deep: { from: 2, to: 4 } } as const;

/**
 * How much of what the view shows `at` a point of it is the sea, from 0 to 1, where all that is solid there lies `metres`
 * off. Water writes no depth, so whatever goes by the depth finds the bed under it, or the sky past the last of the bed.
 * What stands far out in it counts as the sea.
 */
export const openWaterIn = (shared: SharedUniforms, camera: PerspectiveCamera) => {
    const projectionInverse = uniform(camera.projectionMatrixInverse);
    const cameraWorld = uniform(camera.matrixWorld);
    return (at: Node<'vec2'>, metres: Node<'float'>): Node<'float'> =>
        Fn(() => {
            const { u_sea, u_seaTide, u_seaChart, u_seaWindow } = shared;
            const share = float(0).toVar();
            If(u_sea.y.greaterThan(0.01).and(u_sea.z.lessThan(0.5)), () => {
                const view = getViewPosition(at, float(0.5), projectionInverse);
                const eye = cameraWorld.mul(vec4(0, 0, 0, 1)).xyz.toVar();
                // As far as one metre along the way the camera looks, as the depth counts it.
                const ray = cameraWorld.mul(vec4(view.div(view.z.negate()), 0)).xyz.toVar();
                const off = u_sea.x.sub(eye.y).div(ray.y.min(-1e-4)).toVar();
                const isWater = ray.y.lessThan(0).and(off.greaterThan(0)).and(off.lessThan(metres)).toVar();
                If(isWater.or(metres.greaterThan(offshore.metres)), () => {
                    const there = eye.xz.add(ray.xz.mul(select(isWater, off, metres)));
                    const chart = u_seaChart.sample(there.sub(u_seaWindow.xy).mul(u_seaWindow.z)).level(float(0));
                    const from = select(isWater, shallows.from, offshore.deep.from);
                    const to = select(isWater, shallows.to, offshore.deep.to);
                    share.assign(smoothstep(from, to, chart.x.sub(u_seaTide.x)).mul(u_sea.y));
                });
            });
            return share;
        })();
};
