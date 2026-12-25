import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';

/** How far off the wall the view stands, and how many metres of it a repeat of its painting covers. */
const view = { depth: 0.012, across: 9 };

/**
 * A wall of glass over a night city, on the room's own side of the edge wall at `side` from `along[0]` to
 * `along[1]`: a haze-lit sky, towers of every height with a few windows lit in them, mullions and transoms
 * between the panes. It casts the glow of the streets into the room. Only on solid wall clear of the edge's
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
    const start = random.next();
    const [u0, u1] = [start, start + (along[1] - along[0]) / view.across];
    mesh.quad(
        'backlitNightCity',
        [
            point(along[0], 0, view.depth),
            point(along[1], 0, view.depth),
            point(along[1], top, view.depth),
            point(along[0], top, view.depth),
        ],
        wallFaceNormal(side),
        [
            [u0, 1],
            [u1, 1],
            [u1, 0],
            [u0, 0],
        ],
    );
    const panes = Math.max(1, Math.round((along[1] - along[0]) / 2.4));
    for (let pane = 0; pane <= panes; pane++) {
        const at = along[0] + ((along[1] - along[0]) * pane) / panes;
        mesh.box('metalDark', point(at - 0.035, 0, 0.02), point(at + 0.035, top, 0.09));
    }
    for (let height = 2.15; height < top - 1; height += 2)
        mesh.box('metalDark', point(along[0], height, 0.02), point(along[1], height + 0.05, 0.09));
    mesh.box('metalDark', point(along[0], 0, 0.02), point(along[1], 0.12, 0.1));
    const lamps = Math.max(1, Math.round((along[1] - along[0]) / 5));
    for (let lamp = 0; lamp < lamps; lamp++) {
        const [x, , z] = point(along[0] + ((lamp + 0.5) / lamps) * (along[1] - along[0]), 1.5, 1.4);
        context.addLight([x, 1.5, z], {
            color: 0xc9a27c,
            candela: 7,
            behavior: steadyLight,
            fill: true,
        });
    }
    return true;
};
