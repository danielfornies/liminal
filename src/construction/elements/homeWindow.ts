import { type HomeWindow, isOnTheDay, windowsOf } from '../../design/homeWindows';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { addSkyWindow, drawWindowFrame } from './surreal';

/**
 * The windows of a home on a street (`design/homeWindows.ts`) from the inside: on the day the frame, the pane in the hole through
 * the wall, and the light of the street come in by it; at any other hour a painted sky in the same frame.
 */

/** How deep in its wall a pane stands, from the face in the room. */
const paneDepth = worldConfig.wallHalfThickness;

/** The light a square metre of window lets in by day, in candela, how far into the room it is given off, and the most of it. */
const dayThrough = { perMeter: 2.2, within: 1.9, most: 7 } as const;

const setPane = (context: ChunkContext, { side, span, heights, frosted }: HomeWindow): void => {
    const point = (along: number, height: number) => wallFacePoint(side, along, height, -paneDepth + 0.006);
    const corners: [Vec3, Vec3, Vec3, Vec3] = [
        point(span[0], heights[0]),
        point(span[1], heights[0]),
        point(span[1], heights[1]),
        point(span[0], heights[1]),
    ];
    context.mesh.quad(frosted ? 'frostedGlass' : 'homePane', corners, wallFaceNormal(side));
};

/** A light cloth drawn over part of a window, `along` it, in folds, hung from a rail over the head. */
export const hangCurtain = (
    context: ChunkContext,
    { side, heights }: HomeWindow,
    [from, to]: Vec2,
    material: MaterialKey,
): void => {
    const { mesh } = context;
    const folds = Math.max(3, Math.round((to - from) / 0.085));
    const [low, high] = [heights[0] - 0.22, heights[1] + 0.16];
    const at = (fold: number, height: number): Vec3 =>
        wallFacePoint(side, from + ((to - from) * fold) / folds, height, fold % 2 ? 0.14 : 0.225);
    for (let fold = 0; fold < folds; fold++) {
        const [a, b] = [at(fold, low), at(fold + 1, low)];
        // Square to the fold itself, on the side of the room, so that one catches the light and the next does not.
        const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
        const out = wallFaceNormal(side);
        const sign = Math.sign(-dz * out[0] + dx * out[2]) / Math.hypot(dx, dz);
        mesh.quad(material, [a, b, at(fold + 1, high), at(fold, high)], [-dz * sign, 0, dx * sign]);
    }
};

/**
 * Every window of a room of the home, as the hour has it. The painted skies draw from a stream of their own, so that the room
 * is furnished alike whichever hour it is.
 */
export const addHomeWindows = (context: ChunkContext, hour: 'day' | 'night'): void => {
    const { record } = context.info;
    for (const window of windowsOf(record)) {
        const { side, span, heights, panes, rail } = window;
        if (!isOnTheDay(record)) {
            const random = new SeededRandom(hash('home window', side, span[0]));
            context.withRandom(random, () => addSkyWindow(context, side, span, heights, hour, { panes, rail }));
            continue;
        }
        setPane(context, window);
        const point = (along: number, height: number, depth: number) => wallFacePoint(side, along, height, depth);
        drawWindowFrame(context.mesh, point, { span, heights, panes, rail });
        const area = (span[1] - span[0]) * (heights[1] - heights[0]);
        context.addLight(point((span[0] + span[1]) / 2, (heights[0] + heights[1]) / 2, dayThrough.within), {
            color: 0xe6edf6,
            candela: Math.min(dayThrough.most, area * dayThrough.perMeter),
            behavior: steadyLight,
            fill: true,
        });
    }
};
