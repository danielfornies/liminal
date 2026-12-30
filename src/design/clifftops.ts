import type { MaterialKey } from '../materials/materialCatalog';
import type { ShoreStyle } from './shores';

/** What stops anyone at the brink: two ropes through posts of old wood, an iron railing, or a low wall of concrete. */
export type BrinkGuard = 'ropes' | 'railing' | 'parapet';

/**
 * A cliff: the ground on its `top`, that of the shore where there is none of its own, the `rock` of its face, and its guard.
 * What the path down it is laid with, where one winds down it, is its `way`: the convent's paving where none is named.
 * Where the sea is only glimpsed, a `wall` hides it, or a bank of the ground itself where there is none.
 */
export type Clifftop = {
    top?: MaterialKey;
    rock: MaterialKey;
    guard: BrinkGuard;
    wall?: MaterialKey;
    way?: MaterialKey;
};

/** The cliffs the sea is looked down at from, on each kind of shore. */
export const clifftops = {
    strand: { top: 'grass', rock: 'cragPale', guard: 'ropes' },
    dunes: { rock: 'canyonRock', guard: 'ropes' },
    wood: { top: 'forestFloor', rock: 'cragDark', guard: 'ropes' },
    ice: { top: 'winterSnow', rock: 'frostRockBlack', guard: 'ropes', way: 'winterSnow' },
    city: { top: 'coastAsphalt', rock: 'seaConcrete', guard: 'railing', wall: 'seaConcrete', way: 'coastAsphalt' },
    seawall: {
        top: 'seaConcrete',
        rock: 'seaConcrete',
        guard: 'parapet',
        wall: 'seaConcrete',
        way: 'coastAsphalt',
    },
    resort: { top: 'grass', rock: 'cragPale', guard: 'railing' },
    pier: { top: 'parkGround', rock: 'cragPale', guard: 'railing', wall: 'fairBoards' },
    graves: { top: 'grass', rock: 'seaRock', guard: 'railing' },
    black: { rock: 'hellBasalt', guard: 'ropes', way: 'gravel' },
    riviera: { top: 'grass', rock: 'cliffRock', guard: 'railing', way: 'carvedStone' },
    mudflat: { top: 'forestFloor', rock: 'cragDark', guard: 'ropes' },
} as const satisfies Record<ShoreStyle, Clifftop>;

/** What a spur of rock across a shore is of: its cliffs' own rock, or the sea's where they are a wall somebody built. */
export const spurRock = (style: ShoreStyle): MaterialKey => {
    const { rock }: Clifftop = clifftops[style];
    return rock === 'seaConcrete' ? 'seaRock' : rock;
};

/** Whether the ground itself is banked up on a shore where the sea is only glimpsed, and no wall is built. */
export const isBanked = (style: ShoreStyle): boolean => !('wall' in clifftops[style]);

/** What the ledges of garden down a cliff are walled with. */
export const gardenWall: MaterialKey = 'fieldStone';

/** What the shore under the convent's cliff is of. */
export const conventShingle: MaterialKey = 'seaShingle';
