import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { glowColorOf } from './lighting';

/**
 * How far off the wall each layer of the view stands, in metres, the furthest thing seen nearest the wall. No two may
 * share a depth, or they flicker through one another as the eye moves.
 */
const viewDepths = { roomSetNavy: 0.012, darkWindow: 0.02, litWindow: 0.028 } as const satisfies Partial<
    Record<MaterialKey, number>
>;

/**
 * A wall of glass over a night city, on the room's own side of the edge wall at `side` from `along[0]` to
 * `along[1]`: a haze-lit sky, towers of every height with a few windows lit in them, mullions and a transom
 * between the panes. It casts a thin cold light into the room. Only on solid wall clear of the edge's
 * opening, and nowhere something already hangs. Returns whether it went up.
 */
export const addNightGlass = (context: ChunkContext, side: Side, along: Vec2): boolean => {
    const { mesh, random } = context;
    const top = context.ceilingHeight - 0.05;
    const span = openSpanOf(context.info.edges[side].shape);
    const margin = 0.4;
    if (span && along[1] > span[0] - margin && along[0] < span[1] + margin) return false;
    if (along[0] < 0.6 || along[1] > context.size - 0.6) return false;
    if (!context.mountOnWall(side, along, [0, top])) return false;

    const point = (at: number, height: number, depth: number): Vec3 => wallFacePoint(side, at, height, depth);
    const normal = wallFaceNormal(side);
    const quad = (material: keyof typeof viewDepths, [a, b]: Vec2, [low, high]: Vec2) => {
        const depth = viewDepths[material];
        const corners: [Vec3, Vec3, Vec3, Vec3] = [
            point(a, low, depth),
            point(b, low, depth),
            point(b, high, depth),
            point(a, high, depth),
        ];
        mesh.quad(material, corners, normal);
    };
    quad('roomSetNavy', along, [0, top]);
    for (let at = along[0]; at < along[1] - 0.3; ) {
        const width = Math.min(random.range(0.9, 2.2), along[1] - at);
        const height = random.range(0.7, top - 0.5);
        quad('darkWindow', [at, at + width], [0, height]);
        for (let row = 0.3; row < height - 0.3; row += 0.5)
            for (let column = at + 0.2; column < at + width - 0.35; column += 0.4)
                if (random.chance(0.28)) quad('litWindow', [column, column + 0.14], [row, row + 0.22]);
        at += width + random.range(0, 0.5);
    }
    const panes = Math.max(1, Math.round((along[1] - along[0]) / 2.4));
    for (let pane = 0; pane <= panes; pane++) {
        const at = along[0] + ((along[1] - along[0]) * pane) / panes;
        mesh.box('metalDark', point(at - 0.035, 0, 0.02), point(at + 0.035, top, 0.09));
    }
    mesh.box('metalDark', point(along[0], 2.15, 0.02), point(along[1], 2.2, 0.09));
    mesh.box('metalDark', point(along[0], 0, 0.02), point(along[1], 0.12, 0.1));
    const lamps = Math.max(1, Math.round((along[1] - along[0]) / 5));
    for (let lamp = 0; lamp < lamps; lamp++) {
        const [x, , z] = point(along[0] + ((lamp + 0.5) / lamps) * (along[1] - along[0]), 1.5, 1.4);
        context.addLight([x, 1.5, z], {
            color: glowColorOf('litWindow'),
            candela: 2.5,
            behavior: steadyLight,
            fill: true,
        });
    }
    return true;
};
