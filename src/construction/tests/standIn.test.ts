import { parseSteps } from '../../design/dreamSteps';
import { zones } from '../../design/zones';
import { type ZoneId, zoneIds } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { MeshBatcher } from '../MeshBatcher';
import { drawStandIn } from '../standIn';

/**
 * About 140 stand-ins fill the ring at full quality, so each must stay a few hundred triangles. A yard is heaped with plant
 * along as many as four sides, and few are.
 */
const mostTriangles = (zone: ZoneId): number => (zone === 'gasworks' ? 1200 : 600);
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
            expect(triangles).toBeLessThanOrEqual(mostTriangles(zone));
        }
    });

    test('no land climbs through the clouds to the hallway a dream over them is walked into from', () => {
        const layout = new WorldLayout(8, { ...emptySave(), steps: parseSteps('skyway').steps });
        void layout.exit;
        const hallway = { x: -2, z: -2 };
        expect(layout.chunk(hallway).archetype).toBe('homeHallway');
        for (const beside of [
            { x: -2, z: -3 },
            { x: -3, z: -2 },
        ]) {
            const info = layout.plannedInfo(beside);
            expect(info.zone.aloft).toBeDefined();
            const land = drawn(layout, beside)
                .entries()
                .filter(({ slot }) => slot.material === info.zone.aloft?.land);
            for (const { positions } of land)
                for (let at = 1; at < positions.length; at += 3) expect(positions[at]).toBeLessThan(-20);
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
