/**
 * The archetypes the room-by-room suites build. That is every archetype, unless `pnpm test:affected` names
 * recipe files in `ROOM_FILES` (scripts/tests/affected.ts). It does so when a change reaches nothing the
 * suites share, and the suites then build only the rooms those files define.
 */
import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { typedKeys } from '../../shared/objects';
import type { ChunkInfo } from '../../types/chunk';
import type { Mood } from '../../types/moods';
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

/** The moods that bend a room furthest (`design/moodBends.ts`), and one that hardly does. */
const holding: readonly Mood[] = ['dreamy', 'eerie', 'menacing', 'creepy', 'lonely'];

/** Every other room of a run, the `index`th of it, as a mood has it that has all the hold there is, each mood in turn. */
export const heldByTurns = (info: ChunkInfo, index: number): ChunkInfo =>
    index % 2 ? { ...info, record: { ...info.record, mood: holding[(index >> 1) % holding.length], hold: 1 } } : info;
