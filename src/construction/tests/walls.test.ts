import { parseSteps } from '../../design/dreamSteps';
import { isLand } from '../../design/elevation';
import { worldConfig } from '../../design/worldConfig';
import { sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { WorldPhysics } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import { openSpanOf, wallFacePoint } from '../edgeFrame';
import { wallSegments } from '../walls';

describe('wallSegments', () => {
    test('a solid wall is one full-height segment', () => {
        expect(wallSegments([0, 16], [], 3)).toEqual([{ start: 0, end: 16, bottom: 0, isHeader: false }]);
    });

    test('a door leaves a header above it', () => {
        expect(wallSegments([0, 16], [{ start: 6, end: 8, height: 2.2 }], 3)).toEqual([
            { start: 0, end: 6, bottom: 0, isHeader: false },
            { start: 6, end: 8, bottom: 2.2, isHeader: true },
            { start: 8, end: 16, bottom: 0, isHeader: false },
        ]);
    });

    test('an opening as tall as the wall needs no header', () => {
        const segments = wallSegments([0, 16], [{ start: 0, end: 16, height: 3 }], 3);
        expect(segments).toEqual([]);
    });
});

describe('an opening between two stretches of open ground', () => {
    test('is walked through on the ground, with no step down into it', () => {
        const layout = new WorldLayout(7, { ...emptySave(), steps: parseSteps('field').steps });
        const steps: string[] = [];
        let openings = 0;
        for (let index = 0; index < 5 * 5; index++) {
            const info = layout.commitInfo({ x: (index % 5) - 2, z: Math.floor(index / 5) - 2 });
            if (!info.ground) continue;

            const context = assembleChunk(info);
            const contents = context.contents();
            const physics = new WorldPhysics({ around: () => [contents], chunkAt: () => contents });
            for (const side of sides) {
                const { shape, neighbor } = info.edges[side];
                const span = openSpanOf(shape);
                if (!span || !isLand(neighbor.zone)) continue;

                openings++;
                for (let along = span[0] + 0.25; along < span[1]; along += 0.5) {
                    const [x, , z] = wallFacePoint(side, along, 0, -worldConfig.wallHalfThickness / 2);
                    const point: [number, number] = [x + context.origin[0], z + context.origin[1]];
                    const ground = contents.ground(point);
                    const floor = physics.floorAt(point, ground).height;
                    if (floor < ground - 0.02) steps.push(`${side} of ${info.coordinates.x},${info.coordinates.z}`);
                }
            }
        }
        expect(openings).toBeGreaterThan(10);
        expect([...new Set(steps)]).toEqual([]);
    });
});
