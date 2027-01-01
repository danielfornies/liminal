import { previewedShoreAt, type ShoreStyle } from '../../design/shores';
import { worldConfig } from '../../design/worldConfig';
import type { ChunkInfo } from '../../types/chunk';
import { chunkAt } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { build, checkRooms } from './archetypeChecks';

const styles = ['strand', 'city', 'resort', 'pier', 'graves', 'seawall'] as const satisfies readonly ShoreStyle[];

/** The rooms of a stretch of beach by a shore, as the great wave has left them. */
const struck = (style: ShoreStyle, seed: number, count: number): ChunkInfo[] => {
    const layout = new WorldLayout(seed, { ...emptySave(), struck: true }, { zone: 'sea' });
    const beach = layout.beachNear({ x: previewedShoreAt(style), z: 0 });
    if (!beach) throw new Error(`No beach by the ${style}`);

    const { x, z } = chunkAt(...beach.position, worldConfig.chunkSize);
    return [0, 1, -1, 2, -2]
        .flatMap((aside) => [-1, 0, 1].map((off) => ({ x: x + aside, z: z + off })))
        .filter((coordinates) => layout.isStruck(coordinates))
        .slice(0, count)
        .map((coordinates) => layout.commitInfo(coordinates));
};

const triangles = ({ mesh }: ReturnType<typeof build>): number =>
    mesh
        .entries()
        .filter(({ slot }) => slot.seen?.kind !== 'beyond')
        .reduce((sum, { positions }) => sum + positions.length / 9, 0);

for (const style of styles)
    describe(`the beach by the ${style}, once the wave has been`, () => {
        checkRooms(`struck ${style}`, () =>
            [4, 23].flatMap((seed) => struck(style, seed, 4)).map((info) => ({ info, context: build(info) })),
        );
    });

test('what it leaves is laid over a beach that is otherwise the same, and is no more than can be drawn', () => {
    for (const style of styles)
        for (const info of struck(style, 7, 4)) {
            expect(info.isStruck).toBe(true);
            const [plain, strewn] = [build({ ...info, isStruck: undefined }), build(info)];
            expect(triangles(strewn)).toBeGreaterThan(triangles(plain));
            expect(triangles(strewn)).toBeLessThan(150_000);
            const { colliders } = strewn.contents();
            for (const collider of plain.contents().colliders) expect(colliders).toContainEqual(collider);
        }
});
