/**
 * The archetypes the room-by-room suites build. That is every archetype, unless `pnpm test:affected` names
 * recipe files in `ROOM_FILES` (scripts/tests/affected.ts). It does so when a change reaches nothing the
 * suites share, and the suites then build only the rooms those files define.
 */
import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { typedKeys } from '../../shared/objects';
import type { ChunkCoordinates } from '../../types/world';

const recipeFiles = import.meta.glob<Record<string, unknown>>('../../design/archetypes/*.ts', { eager: true });

const isArchetypeId = (key: string): key is ArchetypeId => Object.hasOwn(archetypes, key);

/** The archetypes a recipe file defines: the keys of the records it exports. */
const definedIn = (exports: Record<string, unknown>): ArchetypeId[] =>
    Object.values(exports).flatMap((value) =>
        value && typeof value === 'object' ? Object.keys(value).filter(isArchetypeId) : [],
    );

const named: string[] | undefined = import.meta.env.ROOM_FILES?.split(',').filter(Boolean);

/** Whether only some rooms are built, so checks that span every room or zone are left to the full run. */
export const someRoomsOnly = named !== undefined;

export const roomsUnderTest: ArchetypeId[] = named
    ? Object.entries(recipeFiles)
          .filter(([path]) => named.some((file) => path.endsWith(`/${file}`)))
          .flatMap(([, exports]) => definedIn(exports))
    : typedKeys(archetypes);

/**
 * Where a room of `id` is built to be tested, in place of `at` in its preview: a room with its front on the sea only has
 * one in the row along the coast.
 */
export const testedAt = (id: ArchetypeId, at: ChunkCoordinates): ChunkCoordinates =>
    archetypes[id].seafront ? { x: at.x + at.z * 40, z: 0 } : at;
