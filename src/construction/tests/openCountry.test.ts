import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { blocksBodyAt } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import { wallFacePoint } from '../edgeFrame';

const drop = 3;

test.each(sides)('nothing stands across open country %s of a room where the ground dips to a lower floor', (side) => {
    const layout = new WorldLayout(12, emptySave(), { zone: 'winter', archetype: 'deadWood' });
    const info = layout.commitInfo({ x: 3, z: -5 });
    if (!info.ground) throw new Error('A wood in winter stands on open ground');

    const { chunkSize } = worldConfig;
    const { x, z } = info.coordinates;
    const at = (along: number, depth = 0): Vec2 => {
        const [px, , pz] = wallFacePoint(side, along, 0, depth - worldConfig.wallHalfThickness);
        return [x * chunkSize + px, z * chunkSize + pz];
    };
    const anchor = { from: at(2), to: at(9), height: info.elevation - drop };
    const context = assembleChunk({
        ...info,
        ground: { ...info.ground, anchors: [...info.ground.anchors, anchor] },
        edges: { ...info.edges, [side]: { ...info.edges[side], shape: { kind: 'open' }, level: -0.4, rise: 0 } },
    });
    const { colliders, ground } = context.contents();
    // Away from the corners, where crags may stand.
    for (let along = 3; along < 8; along += 0.5) {
        const feet = ground(at(along, 0.1));
        expect(feet).toBeLessThan(info.elevation - drop / 2);

        const [px, pz] = at(along);
        const across = colliders.filter(
            (collider) =>
                collider.shape === 'box' &&
                px > collider.x0 - 0.05 &&
                px < collider.x1 + 0.05 &&
                pz > collider.z0 - 0.05 &&
                pz < collider.z1 + 0.05 &&
                blocksBodyAt(collider, feet),
        );
        expect(across).toEqual([]);
    }
});
