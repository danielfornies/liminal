import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import { type Side, sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { standsOverLand } from '../borderOf';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { drawBack } from '../elements/flanks';
import { MeshBatcher } from '../MeshBatcher';
import { drawStandIn } from '../standIn';
import { type EdgeOwner, edgeOpeningHeight, edgeOpeningLevel, edgeWallBottom, edgeWallHeight } from '../walls';

const size = worldConfig.chunkSize;

/** The walls of houses in one dream with other open land behind them. */
const wallsBesideLand = (): { owner: EdgeOwner; side: Side }[] => {
    // The walk of this edition comes by several kinds of open land there.
    const layout = new WorldLayout(3, { ...emptySave(), journey: 44 });
    const found: { owner: EdgeOwner; side: Side }[] = [];
    for (let x = -10; x <= 30; x++)
        for (let z = -42; z <= -14; z++) {
            const info = layout.plannedInfo({ x, z });
            const { enclosure, ceilingHeight } = info.zone;
            const owner = { info, isOutdoor: enclosure === 'outdoor', ceilingHeight, size, groundHeight: () => 0 };
            if (!owner.isOutdoor || !['suburb', 'souk', 'estate'].includes(info.zone.form?.facade ?? '')) continue;

            for (const side of sides) {
                const { neighbor, shape } = info.edges[side];
                if (shape.kind !== 'open' && zones[neighbor.zone].enclosure === 'outdoor') found.push({ owner, side });
            }
        }
    return found;
};

/**
 * The most triangles a chunk may take from afar where several kinds of land and tall houses meet: a little over what
 * `standIn.test.ts` allows within one kind, since few chunks are such a corner.
 * The dearest in eight worlds takes 732.
 */
const mostTriangles = 740;

test('houses beside other land stay light from afar', () => {
    for (const { owner } of wallsBesideLand()) {
        const mesh = new MeshBatcher([0, 0]);
        drawStandIn(owner.info, mesh);
        const triangles = mesh.entries().reduce((sum, { positions }) => sum + positions.length / 9, 0);
        expect(triangles).toBeLessThanOrEqual(mostTriangles);
    }
});

test('a wall over lower land stands on it, and never hangs in the air', () => {
    const below = wallsBesideLand().filter(
        ({ owner, side }) => owner.info.edges[side].rise < -1 && standsOverLand(owner, side),
    );
    expect(below.length).toBeGreaterThan(0);
    for (const { owner, side } of below)
        expect(edgeWallBottom(owner, side)).toBeLessThan(owner.info.edges[side].rise - 1);
});

test('the windows on the other side of houses face the land beyond, under the top of the wall and clear of any way through', () => {
    let drawn = 0;
    for (const { owner, side } of wallsBesideLand()) {
        const mesh = new MeshBatcher([0, 0]);
        drawBack(owner, mesh, side, owner.info.zone.form?.facade);
        const [border, normal] = [wallFacePoint(side, 0, 0, -worldConfig.wallHalfThickness), wallFaceNormal(side)];
        const span = openSpanOf(owner.info.edges[side].shape);
        const head = edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side);
        for (const { positions } of mesh.entries())
            for (let at = 0; at < positions.length; at += 3) {
                const [x, y, z] = [positions[at], positions[at + 1], positions[at + 2]];
                const along = side === 'n' || side === 's' ? x : z;
                drawn++;
                expect((x - border[0]) * normal[0] + (z - border[2]) * normal[2]).toBeLessThan(0);
                expect(y).toBeLessThan(edgeWallHeight(owner, side));
                if (span && along > span[0] && along < span[1]) expect(y).toBeGreaterThanOrEqual(head);
            }
    }
    expect(drawn).toBeGreaterThan(0);
});
