import { assembleChunk } from '../../construction/buildChunk';
import { chunkFingerprint } from '../../construction/tests/fingerprint';
import { plannedEdgesOf, roomsOf } from '../../shared/plans';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunkOfKey, chunksOfEdge, edgeKey, neighborOf } from '../../world/chunkKeys';
import { chunksOf, curatedLayout, frozenPlan, reachedOnFoot } from '../../world/curatedPlan';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave, parseSave, planVersion, savedDream, type WorldSave } from '../../world/worldSave';
import { curatedWorld } from '../curated';
import { worldConfig } from '../worldConfig';

const curatedVersion = planVersion(curatedWorld);

const curatedSave = (save: Partial<WorldSave> = {}): WorldSave => ({
    ...emptySave(),
    curated: curatedVersion,
    ...save,
});

const layoutOf = (save: WorldSave) => new WorldLayout(curatedWorld.seed, save);

const world = chunksOf(curatedWorld);

const planned = roomsOf(curatedWorld);

const pinnedEdges = plannedEdgesOf(curatedWorld);

const rooms = Object.keys(planned).map(chunkOfKey);

/** Standing in the middle of a chunk, on its floor. */
const standingIn = ({ x, z }: ChunkCoordinates): WorldSave['player'] => ({
    position: [(x + 0.5) * worldConfig.chunkSize, 1, (z + 0.5) * worldConfig.chunkSize],
    yaw: 0,
});

describe('the curated world', () => {
    test('has its exit in one of its rooms, and pins only edges between two of them', () => {
        expect(world.has(chunkKey(curatedWorld.exit))).toBe(true);
        for (const key of Object.keys(pinnedEdges))
            expect(chunksOfEdge(key).every((chunk) => world.has(chunkKey(chunk)))).toBe(true);
    });

    test('keeps each act in the file named by its id, where the freeze writes it', () => {
        const files = import.meta.glob<Record<string, unknown>>('../curated/*.ts', { eager: true });
        for (const [id, act] of Object.entries(curatedWorld.acts)) expect(files[`../curated/${id}.ts`]?.[id]).toBe(act);
    });

    test('holds each room and each edge in one act alone', () => {
        const acts = Object.values(curatedWorld.acts);
        const count = (keys: string[][]) => keys.flat().length;
        expect(count(acts.map(({ chunks }) => Object.keys(chunks)))).toBe(rooms.length);
        expect(count(acts.map(({ edges }) => Object.keys(edges)))).toBe(Object.keys(pinnedEdges).length);
    });

    test('stands as its plan pins it', () => {
        const layout = curatedLayout();
        for (const room of rooms) {
            const { archetype, ...pinned } = planned[chunkKey(room)];
            expect(layout.chunk(room)).toMatchObject(pinned);
            if (archetype) expect(layout.chunk(room).archetype).toBe(archetype);
        }
        expect(layout.chunk(curatedWorld.exit).archetype).toBe('exitDoor');
        for (const [key, pinned] of Object.entries(pinnedEdges))
            expect(layout.edge(key).kind).toBe(typeof pinned === 'string' ? pinned : pinned.kind);
    });

    test('is walled off from everything beyond it', () => {
        const layout = curatedLayout();
        for (const room of rooms) {
            for (const side of sides) {
                if (world.has(chunkKey(neighborOf(room, side)))) continue;
                expect(layout.edge(edgeKey(room, side))).toEqual({ kind: 'wall' });
            }
        }
    });

    test('reaches its exit on foot from the bedroom', () => {
        expect(reachedOnFoot(curatedLayout(), curatedWorld).has(chunkKey(curatedWorld.exit))).toBe(true);
    });

    test('is pinned in full, leaving nothing to the rules (`pnpm curated:freeze` pins it)', () => {
        expect(curatedWorld).toEqual(frozenPlan(curatedWorld));
    });

    /**
     * A change to any recipe, oddity or dressing a curated room draws on changes the room. Look at what
     * changed, and accept it with `pnpm vitest run src/design/tests/curated.test.ts -u`.
     */
    test('builds its rooms as they were', () => {
        const layout = curatedLayout();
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
        expect(layout.chunk(second)).toEqual(curatedLayout().chunk(second));
        expect(layout.edge(edgeKey(second, 'w'))).toEqual(curatedLayout().edge(edgeKey(second, 'w')));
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
