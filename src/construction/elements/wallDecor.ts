import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { fixtureLights } from './lighting';

/**
 * A framed panel on the inner face of the edge wall at `side`, its texture stretched across it once;
 * none where something already hangs on that stretch of wall. Returns whether it went up.
 * @param span Metres along the wall.
 * @param heights Bottom and top, in metres above the floor.
 */
export const addWallPanel = (
    context: ChunkContext,
    side: Side,
    span: Vec2,
    heights: Vec2,
    material: MaterialKey,
    frameMaterial: MaterialKey,
): boolean => {
    const [start, end] = span;
    const [bottom, top] = heights;
    const frame = 0.09;
    if (!context.mountOnWall(side, [start - frame * 2, end + frame * 2], [bottom - frame, top + frame])) return false;
    const point = (along: number, height: number) => wallFacePoint(side, along, height, 0.006);
    context.mesh.quad(
        material,
        [point(start, bottom), point(end, bottom), point(end, top), point(start, top)],
        wallFaceNormal(side),
        [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ],
    );
    // Each piece's back lies on the wall, where nothing sees it.
    const piece = (along: Vec2, vertical: Vec2, depth: number) =>
        context.mesh.box(
            frameMaterial,
            wallFacePoint(side, along[0], vertical[0], 0),
            wallFacePoint(side, along[1], vertical[1], depth),
            [side],
        );
    piece([start - frame, start], [bottom - frame, top + frame], 0.08);
    piece([end, end + frame], [bottom - frame, top + frame], 0.08);
    piece([start, end], [top, top + frame], 0.08);
    // A hair above the foot, so a panel standing on a floor never lays its sill's top in the floor.
    piece([start - frame * 2, end + frame * 2], [bottom - frame, bottom + 0.002], 0.18);
    return true;
};

/** A glowing window with a light inside the room, so it seems to let daylight in. */
export const addWindow = (context: ChunkContext, side: Side, span: Vec2, heights: Vec2): void => {
    if (!addWallPanel(context, side, span, heights, 'window', 'plaster')) return;
    const lightPosition = wallFacePoint(side, (span[0] + span[1]) / 2, (heights[0] + heights[1]) / 2, 1.4);
    context.addLight(lightPosition, { ...fixtureLights.window, behavior: steadyLight });
};

/** Evenly spaced tall windows along a solid edge wall. */
export const addWindowRow = (
    context: ChunkContext,
    side: Side,
    options: { spacing?: number; width?: number; sillHeight?: number } = {},
): void => {
    const spacing = options.spacing ?? 3.2;
    const width = options.width ?? 1.8;
    const sill = options.sillHeight ?? 1.6;
    const count = Math.floor((context.size - 1.2) / spacing);
    const first = (context.size - (count - 1) * spacing) / 2;
    for (let window = 0; window < count; window++) {
        const middle = first + window * spacing;
        addWindow(context, side, [middle - width / 2, middle + width / 2], [sill, context.ceilingHeight - 0.9]);
    }
};
