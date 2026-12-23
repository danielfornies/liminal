import { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { type ChunkCoordinates, type Side, sides, type Turning } from '../../types/world';
import { chunkKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { dreamerPresets, freshDreamer } from '../dreamer';
import { turnedConfig, turningAt } from '../turnedAway';

const chunks = Array.from({ length: 4000 }, (_, index) => ({ x: index % 80, z: Math.floor(index / 80) }));

const found = (turning: Turning, dreamer = freshDreamer()): number =>
    chunks.filter((chunk) => turningAt(7, chunk, 'stoneHall', dreamer) === turning).length / chunks.length;

describe('statues turned away', () => {
    test('finds a few halls turned away, and fewer turned towards', () => {
        expect(Math.abs(found('away') - turnedConfig.odds.away)).toBeLessThan(0.015);
        expect(Math.abs(found('towards') - turnedConfig.odds.towards)).toBeLessThan(0.008);
    });

    test('comes more often to someone fleeing', () => {
        expect(found('away', dreamerPresets.fleeing())).toBeGreaterThan(found('away') * 1.5);
    });

    test('leaves every other room alone', () => {
        expect(chunks.some((chunk) => turningAt(7, chunk, 'rotunda', freshDreamer()))).toBe(false);
    });

    const preview = { zone: 'gallery', archetype: 'stoneHall', turned: 'away' } as const;
    const at: ChunkCoordinates = { x: 3, z: 2 };

    test('keeps the way in with the room, so it is found the same again', () => {
        const save = emptySave();
        const first = new WorldLayout(7, save, preview).commitInfo(at).record;
        expect(first.turned).toBe('away');
        expect(sides).toContain(first.wayIn);
        expect(new WorldLayout(7, save).commitInfo(at).record).toEqual(first);
    });

    test('never turns a room already planned', () => {
        const save = emptySave();
        new WorldLayout(7, save, { zone: 'gallery', archetype: 'stoneHall' }).commitInfo(at);
        const before = structuredClone(save.chunks[chunkKey(at)]);
        expect(new WorldLayout(7, save, preview).commitInfo(at).record).toEqual(before);
    });

    test.each(['away', 'towards'] as const)('turns a figure %s the way in', (turned) => {
        const layout = new WorldLayout(7, emptySave(), { ...preview, turned });
        const info = layout.commitInfo(at);
        const side = info.record.wayIn as Side;
        const shape = info.edges[side].shape;
        const context = new ChunkContext(info);
        const stands = [8, 8] as const;
        const along = 'start' in shape ? (shape.start + shape.end) / 2 : context.size / 2;
        const [doorX, , doorZ] = wallFacePoint(side, along, 0);
        const towardsDoor = Math.atan2(doorX - stands[0], doorZ - stands[1]);
        let facing = Number.NaN;
        // Whichever way the plinth is set down, the figure faces the same way.
        context.withFrame({ position: [...stands], turns: 1 }, () =>
            context.turnToWayIn(() => {
                const [x0, , z0] = context.mesh.toChunk([0, 0, 0]);
                const [x1, , z1] = context.mesh.toChunk([0, 0, 1]);
                facing = Math.atan2(x1 - x0, z1 - z0);
            }),
        );
        expect(Math.cos(facing - towardsDoor)).toBeCloseTo(turned === 'towards' ? 1 : -1, 5);
    });
});
