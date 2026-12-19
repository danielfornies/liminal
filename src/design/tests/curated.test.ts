import { assembleChunk } from '../../construction/buildChunk';
import { chunkFingerprint } from '../../construction/tests/fingerprint';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunksOfEdge, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave, parseSave, savedDream, type WorldSave } from '../../world/worldSave';
import { curatedVersion, curatedWorld } from '../curated';
import { fixedChunks, worldConfig } from '../worldConfig';

const curatedSave = (save: Partial<WorldSave> = {}): WorldSave => ({
    ...emptySave(),
    curated: curatedVersion,
    ...save,
});

const layoutOf = (save = curatedSave()) => new WorldLayout(curatedWorld.seed, save);

const coordinatesOf = (key: string): ChunkCoordinates => {
    const [x, z] = key.split(',').map(Number);
    return { x, z };
};

/** Every chunk of the curated world: the bedroom, and the plan's. */
const world = new Set([...Object.keys(fixedChunks), ...Object.keys(curatedWorld.chunks)]);

const rooms = Object.keys(curatedWorld.chunks).map(coordinatesOf);

/** Standing in the middle of a chunk, on its floor. */
const standingIn = ({ x, z }: ChunkCoordinates): WorldSave['player'] => ({
    position: [(x + 0.5) * worldConfig.chunkSize, 1, (z + 0.5) * worldConfig.chunkSize],
    yaw: 0,
});

describe('the curated world', () => {
    test('has its exit in one of its rooms, and pins only edges between two of them', () => {
        expect(world.has(chunkKey(curatedWorld.exit))).toBe(true);
        for (const key of Object.keys(curatedWorld.edges))
            expect(chunksOfEdge(key).every((chunk) => world.has(chunkKey(chunk)))).toBe(true);
    });

    test('stands as its plan pins it', () => {
        const layout = layoutOf();
        for (const room of rooms) {
            const { archetype, ...pinned } = curatedWorld.chunks[chunkKey(room)];
            expect(layout.chunk(room)).toMatchObject(pinned);
            if (archetype) expect(layout.chunk(room).archetype).toBe(archetype);
        }
        expect(layout.chunk(curatedWorld.exit).archetype).toBe('exitDoor');
        for (const [key, pinned] of Object.entries(curatedWorld.edges))
            expect(layout.edge(key).kind).toBe(typeof pinned === 'string' ? pinned : pinned.kind);
    });

    test('is walled off from everything beyond it', () => {
        const layout = layoutOf();
        for (const room of rooms) {
            for (const side of sides) {
                if (world.has(chunkKey(neighborOf(room, side)))) continue;
                expect(layout.edge(edgeKey(room, side))).toEqual({ kind: 'wall' });
            }
        }
    });

    test('reaches its exit on foot from the bedroom', () => {
        const layout = layoutOf();
        const reached = new Set([chunkKey({ x: 0, z: 0 })]);
        const queue: ChunkCoordinates[] = [{ x: 0, z: 0 }];
        while (queue.length) {
            const chunk = queue.pop() as ChunkCoordinates;
            for (const side of sides) {
                const neighbor = neighborOf(chunk, side);
                if (reached.has(chunkKey(neighbor)) || layout.edge(edgeKey(chunk, side)).kind === 'wall') continue;
                reached.add(chunkKey(neighbor));
                queue.push(neighbor);
            }
        }
        expect(reached.has(chunkKey(curatedWorld.exit))).toBe(true);
        expect([...reached].every((key) => world.has(key))).toBe(true);
    });

    /**
     * A change to any recipe, oddity or dressing a curated room draws on changes the room. Look at what
     * changed, and accept it with `pnpm vitest run src/design/tests/curated.test.ts -u`.
     */
    test('builds its rooms as they were', () => {
        const layout = layoutOf();
        const built = Object.fromEntries(
            rooms.map((room) => {
                const context = assembleChunk(layout.commitInfo(room));
                const { zone, archetype, variant } = context.info.record;
                const triangles = context.mesh.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);
                const lights = context.contents().fixtures.length;
                return [
                    chunkKey(room),
                    { zone, archetype, variant, triangles, lights, fingerprint: chunkFingerprint(context, 1e-4) },
                ];
            }),
        );
        expect(built).toMatchSnapshot();
    });
});

describe('a save of the curated world', () => {
    test('names the curated world, as stored and read back', () => {
        const save = parseSave(JSON.parse(JSON.stringify(curatedSave())));
        expect(save.curated).toBe(curatedVersion);
        expect(savedDream(save)).toEqual({ kind: 'curated' });
        expect(savedDream(emptySave()).kind).toBe('preset');
    });

    test('laid by an older plan, takes the plan again and keeps the progress made', () => {
        const [first, second] = rooms;
        const progress = {
            playSeconds: 300,
            discovered: [chunkKey(first), chunkKey(second)],
            doors: { [edgeKey(first, 'n')]: 1 },
        };
        const stale = curatedSave({
            ...progress,
            curated: curatedVersion + 1,
            chunks: { [chunkKey(second)]: { zone: 'office', archetype: 'openOffice', variant: 3, elevation: 0 } },
            edges: { [edgeKey(second, 'w')]: { kind: 'open' } },
            player: standingIn(rooms[rooms.length - 1]),
        });
        const layout = layoutOf(stale);
        expect(layout.save.curated).toBe(curatedVersion);
        expect(layout.chunk(second)).toEqual(layoutOf().chunk(second));
        expect(layout.edge(edgeKey(second, 'w'))).toEqual(layoutOf().edge(edgeKey(second, 'w')));
        expect(layout.save).toMatchObject(progress);
        expect(layout.save.player).toEqual(standingIn(rooms[rooms.length - 1]));
        expect(layout.dirty).toBe(true);
    });

    test('wakes the player in the bedroom where the plan changed the room they stand in', () => {
        const room = rooms[1];
        const stale = curatedSave({
            curated: curatedVersion + 1,
            chunks: { [chunkKey(room)]: { zone: 'office', archetype: 'openOffice', variant: 3, elevation: 0 } },
            player: standingIn(room),
        });
        expect(layoutOf(stale).save.player).toBeUndefined();
    });

    test('laid by the plan as it stands, is left as it is', () => {
        const save = curatedSave({ player: standingIn(rooms[1]) });
        const layout = layoutOf(save);
        expect(layout.save.player).toEqual(standingIn(rooms[1]));
        expect(layout.dirty).toBe(false);
    });
});
