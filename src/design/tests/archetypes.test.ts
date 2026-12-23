import { describe, expect, it } from 'vitest';
import { typedKeys } from '../../shared/objects';
import { archetypes, isArchetypeId } from '../archetypes';
import type { Archetype } from '../archetypes/archetype';

const recipeFiles = import.meta.glob<Record<string, unknown>>(['../archetypes/*.ts', '!../archetypes/index.ts'], {
    eager: true,
});

const isArchetype = (value: unknown): value is Archetype =>
    typeof value === 'object' && value !== null && 'zone' in value && 'build' in value;

/** Every room a recipe file offers, under each id it is offered by. */
const offered = Object.values(recipeFiles)
    .flatMap((file) => Object.values(file))
    .filter((value) => typeof value === 'object' && value !== null)
    .flatMap((record) => Object.entries(record))
    .filter((entry): entry is [string, Archetype] => isArchetype(entry[1]));

describe('the rooms of the world', () => {
    it('finds the rooms the recipe files offer', () => {
        expect(new Set(offered.map(([id]) => id)).size).toBe(typedKeys(archetypes).length);
    });

    it('gives every room an id of its own, so none hides another', () => {
        const rooms = new Map<string, Set<Archetype>>();
        for (const [id, room] of offered) rooms.set(id, (rooms.get(id) ?? new Set()).add(room));
        const shared = [...rooms].filter(([, holders]) => holders.size > 1).map(([id]) => id);
        expect(shared).toEqual([]);
    });

    it('registers every room a recipe file offers', () => {
        expect(offered.map(([id]) => id).filter((id) => !isArchetypeId(id))).toEqual([]);
    });
});
