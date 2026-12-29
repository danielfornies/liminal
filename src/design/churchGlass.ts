import type { WindowPalette } from '../shared/windowDesign';
import type { ChunkInfo } from '../types/chunk';
import type { Mood } from '../types/moods';
import type { Side } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { type ChurchKind, churchKindOf } from './churchWings';
import { wingRandom } from './moods';

/** The glass of a church by the side of the room it is in. */
type ChurchGlass = Record<Side, WindowPalette>;

const oneGlass = (palette: WindowPalette): ChurchGlass => ({ n: palette, e: palette, s: palette, w: palette });

/**
 * How a stretch of a church is glazed: in one glass throughout, so its whole floor is one colour, or in `sunrise`, after the
 * Sagrada Família: cool blues and greens on the walls the sun comes up behind, and burning ones where it goes down, so two
 * lights meet in the middle of the floor.
 */
const glazings = {
    gold: oneGlass('ember'),
    jewelled: oneGlass('jewel'),
    crimson: oneGlass('sunset'),
    sea: oneGlass('tide'),
    grisaille: oneGlass('pearl'),
    starry: oneGlass('night'),
    leafy: oneGlass('verdant'),
    sunrise: { n: 'jewel', e: 'tide', s: 'ember', w: 'sunset' },
} as const satisfies Record<string, ChurchGlass>;

type Glazing = keyof typeof glazings;

const glazingOdds = (mood: Mood | undefined): Partial<Record<Glazing, number>> => {
    switch (mood) {
        case 'menacing':
        case 'creepy':
            return { crimson: 3, starry: 1.5, gold: 0.5 };
        case 'eerie':
        case 'melancholy':
        case 'lonely':
            return { grisaille: 2, starry: 2, sea: 2, leafy: 1 };
        default:
            return { sunrise: 2.5, gold: 1, jewelled: 1, leafy: 1.4, grisaille: 1, sea: 0.7 };
    }
};

/** The rooms of the church whose own story decides their glass, whatever the rest of the stretch is glazed in. */
const roomGlazings: Partial<Record<ArchetypeId, Glazing>> = {
    chapels: 'starry',
    drownedNave: 'sea',
    nativityHall: 'leafy',
    ruinedNave: 'grisaille',
};

/** The rooms of a church with no window at all, lit by what burns in them or by an open roof. */
const windowless: ReadonlySet<ArchetypeId> = new Set([
    'crypt',
    'burntChapel',
    'fallenCrypt',
    'rooflessChoir',
    'frescoGallery',
    'passionHall',
    'terraceGarden',
    'lightSeam',
]);

export const isWindowless = (info: ChunkInfo): boolean => windowless.has(info.record.archetype);

/** How a wing of each kind that is no Gothic church is glazed, whatever its mood. */
const wingGlazings: Partial<Record<ChurchKind, Partial<Record<Glazing, number>>>> = {
    ruined: { grisaille: 4, starry: 1, crimson: 0.6 },
    basilica: { gold: 1, grisaille: 2.5 },
};

/** The glass of a room's church windows: its own, or the one its stretch is filled with, as its mood has it. */
export const churchGlassOf = (info: ChunkInfo): ChurchGlass => {
    const { archetype, finish, mood } = info.record;
    const odds = wingGlazings[churchKindOf(finish)] ?? glazingOdds(mood);
    return glazings[roomGlazings[archetype] ?? wingRandom(info, 'churchGlass').weighted(odds)];
};
