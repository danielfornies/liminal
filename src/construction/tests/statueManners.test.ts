import { describe, expect, test } from 'vitest';
import { type StatueLook, statueLooks } from '../../design/statueLooks';
import { typedKeys } from '../../shared/objects';
import { MeshBatcher } from '../MeshBatcher';
import { type FigurePose, figureHeight, outfitFor } from '../props/figures';
import { drawMannered, type StatueManner, statueManners, suitsManner } from '../props/statueManners';

/** Every manner a place carves in, with every pose it may carve in it. */
const carved = new Map<string, { manner: StatueManner; pose: FigurePose; settled: boolean }>();
for (const look of Object.values<StatueLook>(statueLooks))
    for (const manner of statueManners.filter((known) => look.manners[known]))
        for (const pose of look.poses) {
            const key = `${manner} ${pose}`;
            carved.set(key, { manner, pose, settled: Boolean(look.settled) || (carved.get(key)?.settled ?? false) });
        }

/** What a scan costs, which a mannered figure may stand in for: see `design/scans.ts`. */
const mostTriangles = 17_000;

describe('the statues of each place', () => {
    test.each([...carved])(
        '%s stands about as tall as a plain figure, and costs little more than a scan',
        (_, figure) => {
            const { manner, pose, settled } = figure;
            expect(suitsManner(manner, pose)).toBe(true);

            const mesh = new MeshBatcher([0, 0], 1, 0);
            drawMannered(mesh, pose, 'marbleStatuary', manner, { settled: settled ? 'moss' : undefined });
            const heights = mesh
                .entries()
                .flatMap(({ positions }) => [...positions].filter((_value, at) => at % 3 === 1));
            const top = heights.reduce((most, height) => Math.max(most, height), 0);
            expect(top).toBeGreaterThan(figureHeight[pose] * 0.85);
            expect(top).toBeLessThan(figureHeight[pose] + 0.14);
            expect(mesh.triangleCount).toBeLessThan(mostTriangles);
        },
    );

    test.each(typedKeys(statueLooks))('%s dresses its people in something they can wear', (zone) => {
        const { outfits, poses }: StatueLook = statueLooks[zone];
        for (const outfit of outfits ?? []) {
            if (!outfit.held) continue;

            expect(poses.some((pose) => outfitFor(pose, outfit).held)).toBe(true);
        }
    });
});
