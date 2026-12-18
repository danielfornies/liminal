import { rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';

/** How high a deck's boards stand over the floor plane: just proud of the coping, clear of the water. */
export const deckTop = 0.06;

/**
 * A low deck of timber laid on the floor and out over the water, its boards `deckTop` above the plane and
 * its sides dropping a hand's breadth under the surface. Walked on, and kept clear of furniture.
 */
export const addDeck = (context: ChunkContext, rect: Rect): void => {
    context.mesh.box('amberWood', [rect.x0, -0.3, rect.z0], [rect.x1, deckTop, rect.z1], ['bottom']);
    context.addFloorRegion(rect, deckTop);
    context.placement.reserve(rect);
};

/**
 * A tall thin slit of gold light let into the wall at `side`, `along` it and from `bottom` to `top`, set in
 * a bronze frame, with a lamp standing off it to spill the light into the room. Nothing happens where
 * something else already hangs on the wall.
 */
export const addLightSlit = (
    context: ChunkContext,
    side: Side,
    along: number,
    [bottom, top]: Vec2,
    width = 0.3,
): void => {
    const half = width / 2;
    if (!context.mountOnWall(side, [along - half - 0.1, along + half + 0.1], [bottom, top])) return;

    const { mesh } = context;
    const frame = wallFacePoint(side, along - half - 0.1, bottom - 0.1, 0);
    mesh.box('amberBronze', frame, wallFacePoint(side, along + half + 0.1, top + 0.1, 0.04), ['top', 'bottom']);
    mesh.box(
        'amberGlowDim',
        wallFacePoint(side, along - half, bottom, 0),
        wallFacePoint(side, along + half, top, 0.07),
    );
    const lamp = wallFacePoint(side, along, (bottom + top) / 2, 0.8);
    context.addLight(lamp, { color: 0xffa83c, candela: 7, behavior: steadyLight });
};

/**
 * The rectangle in the roof, `half` either side of its middle, through which a shaft of sun lands on
 * `target` on the floor: the beam slants down and away from the sun, so the slot stands up-sun of its
 * patch. It keeps inside the chunk, landing nearer the middle than asked where the room is too small.
 */
export const slotAbove = (context: ChunkContext, target: Vec2, half: Vec2, sunward: Vec2 = [0.306, 0.435]): Rect => {
    const { ceilingHeight, size } = context;
    const margin = 0.5;
    const at = (value: number, reach: number, extent: number) =>
        Math.min(size - margin - extent, Math.max(margin + extent, value + reach * ceilingHeight));
    const centre: Vec2 = [at(target[0], sunward[0], half[0]), at(target[1], sunward[1], half[1])];
    return rectAround(centre, half[0], half[1]);
};

/** A block of stone to sit on, `length` along its front, with seats in it. Faces +z in its frame. */
export const addStoneBench = (context: ChunkContext, placement: PropPlacement, length = 2.4): void =>
    context.withFrame(placement, () => {
        const half = length / 2;
        context.mesh.box('amberStone', [-half, 0, -0.3], [half, 0.46, 0.3]);
        context.mesh.box('amberBronze', [-half - 0.02, 0.46, -0.32], [half + 0.02, 0.5, 0.32], ['bottom']);
        context.addBoxCollider({ x0: -half, z0: -0.3, x1: half, z1: 0.3 });
        context.addSeat([-half / 2, 0.5, 0], { span: half / 2 - 0.3, backless: true });
        context.addSeat([half / 2, 0.5, 0], { span: half / 2 - 0.3, backless: true });
    });

/**
 * A stepped plinth of stone with a bronze edge, `half` across at its foot and `height` tall, on which a
 * single piece is shown. Returns the height of its top.
 */
export const addGreatPlinth = (context: ChunkContext, [x, z]: Vec2, half: number, height: number): number => {
    const { mesh } = context;
    mesh.box('amberStone', [x - half, 0, z - half], [x + half, height * 0.35, z + half]);
    const upper = half * 0.72;
    mesh.box('amberStone', [x - upper, height * 0.35, z - upper], [x + upper, height - 0.08, z + upper], ['bottom']);
    mesh.box(
        'amberBronze',
        [x - upper - 0.06, height - 0.08, z - upper - 0.06],
        [x + upper + 0.06, height, z + upper + 0.06],
        ['bottom'],
    );
    context.addBoxCollider({ x0: x - half, z0: z - half, x1: x + half, z1: z + half });
    context.placement.reserve(rectAround([x, z], half + 0.5));
    return height;
};
