import { zones } from '../../design/zones';
import { zoneIds } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { MeshBatcher } from '../MeshBatcher';
import { drawStandIn } from '../standIn';

/** About 140 stand-ins fill the ring at full quality, so each must stay a few hundred triangles. */
const mostTriangles = 600;
const chunks = Array.from({ length: 12 }, (_, index) => ({ x: index * 3 - 18, z: (index * 7) % 11 }));

const drawn = (layout: WorldLayout, coordinates: { x: number; z: number }): MeshBatcher => {
    const mesh = new MeshBatcher([coordinates.x * 16, coordinates.z * 16]);
    drawStandIn(layout.plannedInfo(coordinates), mesh);
    return mesh;
};

const trianglesOf = (mesh: MeshBatcher): number =>
    mesh.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);

describe('stand-ins', () => {
    test.each([...zoneIds])('a stand-in in %s stays a few hundred triangles', (zone) => {
        const layout = new WorldLayout(5, emptySave(), { zone });
        for (const coordinates of chunks) {
            const triangles = trianglesOf(drawn(layout, coordinates));
            // A chunk in the air may have nothing under it in reach: its land has fallen far out of sight.
            if (!zones[zone].aloft) expect(triangles).toBeGreaterThan(0);
            expect(triangles).toBeLessThanOrEqual(mostTriangles);
        }
    });

    test('a place seen from afar is not decided by being seen', () => {
        const layout = new WorldLayout(9, emptySave());
        // Planning the journey, the first time the world is played, saves what it opens and levels.
        void layout.exit;
        const planned = JSON.stringify(layout.save);
        for (const coordinates of chunks) drawn(layout, coordinates);
        expect(JSON.stringify(layout.save)).toBe(planned);
    });
});
