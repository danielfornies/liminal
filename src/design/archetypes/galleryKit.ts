import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addGalleryBench, addWallLabel } from '../../construction/props/galleryProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PaintingSubject } from '../../materials/textures/paintingTexture';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { hangPainting } from '../artworks';
import { footprintOf, turnsToward } from './recipes';

/** A gallery bench `depth` off the edge wall at `side`, `along` it, facing the wall; returns whether the floor was free. */
export const benchBeforeWall = (
    context: ChunkContext,
    side: Side,
    along: number,
    depth: number,
    length = 2,
): boolean => {
    const [x, , z] = wallFacePoint(side, along, 0, depth);
    const [nx, , nz] = wallFaceNormal(side);
    const placement = { position: [x, z] as Vec2, turns: turnsToward([-nx, -nz]) };
    if (!context.placement.claim(footprintOf(placement, [length, 0.8]))) return false;

    addGalleryBench(context, placement, length);
    return true;
};

/** A painting and a label beside it on the edge wall at `side`; returns whether it went up. */
export const hangLabelled = (
    context: ChunkContext,
    side: Side,
    along: number,
    options: { subject: PaintingSubject; width: number; frame: MaterialKey; centre: number },
): boolean => {
    if (!hangPainting(context, side, along, options)) return false;

    addWallLabel(context, side, along + options.width / 2 + 0.4);
    return true;
};
