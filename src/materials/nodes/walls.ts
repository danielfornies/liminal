import { Break, ceil, clamp, Fn, float, If, length, max, smoothstep } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';
import { namedLoop } from './namedLoop';

/** The most reads of the wall map one call makes. */
const maxReads = 40;

/**
 * How much the walls between `from` and `to`, seen from above, shut out light passing between them: 0 in
 * the open, 1 behind a wall, read top-down from the map of walls around the player (see `occlusionConfig`).
 * The first `margin` metres from `from` and the last 0.3 m to `to` are not read, so lamps against a wall
 * still shine and a wall lit face on is lit. At most `maxSteps` (up to 40) reads, a little over every 0.18 m.
 * Shared by the spots and the point lights (see `PointReach`).
 */
export const wallsBetween = (
    shared: SharedUniforms,
    from: Node<'vec2'>,
    to: Node<'vec2'>,
    margin: Node<'float'> | number,
    maxSteps: number,
): Node<'float'> =>
    Fn(() => {
        const delta = to.sub(from).toVar();
        const range = length(delta).toVar();
        const span = range.sub(margin).sub(0.3).toVar();
        const blocked = float(0).toVar();
        If(span.greaterThan(0), () => {
            const direction = delta.div(range);
            const start = from.add(direction.mul(margin)).toVar();
            const steps = clamp(ceil(span.div(0.18)), 1, Math.min(maxSteps, maxReads)).toVar();
            const stride = direction.mul(span.div(steps)).toVar();
            namedLoop('wallRead', { start: 0, end: maxReads, inclusive: true }, (i) => {
                If(float(i).greaterThan(steps).or(blocked.greaterThan(0.6)), () => {
                    Break();
                });
                const at = start.add(stride.mul(float(i))).div(shared.u_lightFieldSpan.x);
                blocked.assign(max(blocked, shared.u_lightOcclusion.sample(at).level(float(0)).r));
            });
        });
        return smoothstep(0.2, 0.6, blocked);
    })();
