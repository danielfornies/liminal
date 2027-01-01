import { landHeight } from '../../design/elevation';
import { isOnHomeHill } from '../../design/homeHill';
import { homeStreetsAt, journeyPlan, type WorldRules, worldRulesOf } from '../../design/journey';
import type { LandForm } from '../../design/landForm';
import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import type { ChunkCoordinates } from '../../types/world';
import { chunkOfKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave, type WorldSave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import { worldGroundHeight } from '../terrain';

const { chunkSize } = worldConfig;

/** The heights of every face of `positions` over or under a point of its chunk. */
const facesAt = (positions: ArrayLike<number>, [x, z]: Vec2): number[] => {
    const heights: number[] = [];
    for (let at = 0; at < positions.length; at += 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = Array.from({ length: 9 }, (_, value) => positions[at + value]);
        const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < 1e-3) continue;

        const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
        const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
        if (u >= 0 && v >= 0 && u + v <= 1) heights.push(ay + u * (by - ay) + v * (cy - ay));
    }
    return heights;
};

/** The points a few metres apart across a chunk where nothing is drawn near the ground that is walked on. */
const bareOf = (layout: WorldLayout, chunk: ChunkCoordinates): Vec2[] => {
    const info = layout.plannedInfo(chunk);
    const context = assembleChunk(info);
    const surfaces = context.mesh.entries().map(({ positions }) => positions);
    const along = [1.1, 4.7, 8.3, 11.9, 15.1];
    return along
        .flatMap((x) => along.map((z): Vec2 => [x, z]))
        .filter((point) => {
            const ground = worldGroundHeight(context.terrain, [
                chunk.x * chunkSize + point[0],
                chunk.z * chunkSize + point[1],
            ]);
            return !surfaces.some((positions) =>
                facesAt(positions, point).some((height) => Math.abs(info.elevation + height - ground) < 0.35),
            );
        });
};

describe('the ground underfoot', () => {
    const walks = [1, 2].flatMap((seed) => (['leaving', 'returning'] as const).map((streets) => ({ seed, streets })));

    test.each(walks)(
        'is drawn where it is walked on, all over the hill of home $streets it, in world $seed',
        ({ seed, streets }) => {
            const layout = new WorldLayout(seed, emptySave());
            void layout.exit;
            const onHill = [...journeyPlan(seed).places.keys()]
                .map(chunkOfKey)
                .filter((chunk) => homeStreetsAt(seed, chunk) === streets && isOnHomeHill(seed, chunk))
                .filter((chunk) => layout.plannedInfo(chunk).swell)
                .filter((_, index) => index % 4 === 0);
            expect(onHill.length).toBeGreaterThan(10);
            for (const chunk of onHill) expect(bareOf(layout, chunk).length, `${chunk.x},${chunk.z}`).toBeLessThan(3);
        },
    );

    const dreams: [string, Partial<WorldSave>][] = [
        ['begun before the streets joined up', { journey: 46 }],
        ['begun before there were streets of home', { journey: 40 }],
        ['of another kind than a Drift', { preset: 'lastTrain' }],
    ];

    test.each(dreams)('lies the same in a worker, in a dream %s', async (_, save) => {
        const seed = 1;
        const layout = new WorldLayout(seed, { ...emptySave(), ...save });
        const rules: WorldRules = structuredClone(worldRulesOf(seed));
        const chunks = [...journeyPlan(seed).places.keys()].map(chunkOfKey);
        const form: LandForm | undefined = layout.plannedInfo(chunks[0]).landForm;
        expect(form).toBeDefined();

        vi.resetModules();
        const [journey, elevation] = await Promise.all([
            import('../../design/journey'),
            import('../../design/elevation'),
        ]);
        journey.useWorldRules(seed, rules);
        elevation.useLandForm(seed, structuredClone(form));
        for (const { x, z } of chunks) {
            const middle: Vec2 = [(x + 0.5) * chunkSize, (z + 0.5) * chunkSize];
            expect(elevation.landHeight(seed, middle), `${x},${z}`).toBeCloseTo(landHeight(seed, middle), 6);
        }
    });
});
