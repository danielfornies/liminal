import { vec2 } from 'three/tsl';
import type { Node } from 'three/webgpu';

const goldenAngle = Math.PI * (3 - Math.sqrt(5));

/**
 * Points spread evenly over a disc, on a spiral that turns by the golden angle at each step. `turn` is the cosine and
 * sine of how far the whole disc is turned, times its radius, so a pixel works out one angle for all its points.
 */
export const turnedDisc = (turn: Node<'vec2'>, points: number): Node<'vec2'>[] =>
    Array.from({ length: points }, (_, point) => {
        const distance = Math.sqrt((point + 0.5) / points);
        const [x, y] = [Math.cos(point * goldenAngle) * distance, Math.sin(point * goldenAngle) * distance];
        return vec2(turn.x.mul(x).sub(turn.y.mul(y)), turn.y.mul(x).add(turn.x.mul(y)));
    });
