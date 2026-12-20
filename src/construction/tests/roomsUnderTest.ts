/**
 * The archetypes the room-by-room suites build. That is every archetype, unless `pnpm test:affected` names
 * recipe files in `ROOM_FILES` (scripts/tests/affected.ts). It does so when a change reaches nothing the
 * suites share, and the suites then build only the rooms those files define.
 */
import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { typedKeys } from '../../shared/objects';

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
