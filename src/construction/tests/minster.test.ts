import { frontOn } from '../../design/fronts';
import { worldConfig } from '../../design/worldConfig';
import { sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { drawMinster } from '../elements/minster';
import { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeOpeningHeight, edgeOpeningLevel } from '../walls';

const size = worldConfig.chunkSize;
/** Anything that stands out further than this from the wall is over the head of whoever walks by. */
const underfoot = { deep: 0.2, high: 3.2 };

/** The graveyards of a dream of cathedrals that stand against one, each as the owner of its walls. */
const besideCathedrals = (): { owner: EdgeOwner; side: (typeof sides)[number] }[] => {
    // The cathedral stands there in the walk of this edition.
    const layout = new WorldLayout(3, { ...emptySave(), journey: 45 });
    const found: { owner: EdgeOwner; side: (typeof sides)[number] }[] = [];
    for (let x = 22; x <= 34; x++)
        for (let z = -40; z <= -28; z++) {
            const info = layout.plannedInfo({ x, z });
            const { enclosure, ceilingHeight } = info.zone;
            const owner = { info, isOutdoor: enclosure === 'outdoor', ceilingHeight, size, groundHeight: () => 0 };
            for (const side of sides) {
                const { neighbor, shape } = info.edges[side];
                if (shape.kind !== 'open' && frontOn(info.record.zone, neighbor.zone)?.style === 'minster')
                    found.push({ owner, side });
            }
        }
    return found;
};

test('nothing of a cathedral stands in the way of whoever walks along it or into it', () => {
    const walls = besideCathedrals();
    expect(walls.length).toBeGreaterThan(4);
    for (const { owner, side } of walls) {
        const mesh = new MeshBatcher([0, 0]);
        drawMinster(owner, mesh, side, 'minster');
        const [face, normal] = [wallFacePoint(side, 0, 0), wallFaceNormal(side)];
        const span = openSpanOf(owner.info.edges[side].shape);
        const head = edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side);
        for (const { positions } of mesh.entries())
            for (let at = 0; at < positions.length; at += 3) {
                const [x, y, z] = [positions[at], positions[at + 1], positions[at + 2]];
                const out = (x - face[0]) * normal[0] + (z - face[2]) * normal[2];
                const along = side === 'n' || side === 's' ? x : z;
                if (out > underfoot.deep) expect(y).toBeGreaterThanOrEqual(underfoot.high);
                if (span && along > span[0] && along < span[1]) expect(y).toBeGreaterThanOrEqual(head);
            }
    }
});
