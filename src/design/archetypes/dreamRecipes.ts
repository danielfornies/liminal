import type { ChunkContext } from '../../construction/ChunkContext';
import type { PoolFinish } from '../../construction/elements/pool';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';

/** Pale tile under water clearer than water, in the tile of whichever dream this wing is: white, butter or mint. */
export const dreamFinishOf = (context: ChunkContext): Partial<PoolFinish> => {
    const floor = context.info.zone.materials.floor;
    const tile =
        floor === 'dreamButterFloor'
            ? 'dreamButterPool'
            : floor === 'dreamMintFloor'
              ? 'dreamMintPool'
              : 'dreamPoolTile';
    return { tile, water: 'dreamWater', coping: floor };
};

/** A square of soft light set flush in the ceiling, as bright as an overcast sky; dark where daylight already fills the room. */
export const addLightPanel = (context: ChunkContext, [x, z]: Vec2, half: number): void => {
    const top = context.ceilingHeight - 0.006;
    context.mesh.level('troffer', rectAround([x, z], half), top, 'down');
    if (context.lampsOffAt([x, z])) return;

    context.addLight([x, top - 0.5, z], { color: 0xfff6ea, candela: half * half * 14, behavior: steadyLight });
};

/**
 * A square tiled pillar from `bottom` up to `top`, its edges rounded as the zone's are, stopping anyone
 * between those heights.
 */
export const addPillar = (context: ChunkContext, [x, z]: Vec2, half: number, [bottom, top]: Vec2): void => {
    const footprint = rectAround([x, z], half);
    context.mesh.roundedPillar(context.info.zone.materials.wallLower, footprint, [bottom, top], context.edgeRadius);
    context.addBoxCollider(footprint, { bottom, top });
};
