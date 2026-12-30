import type { AnimalSpecies } from '../construction/props/animals';
import type { SmallThing } from '../construction/props/smallThings';
import type { FurnishingId } from '../design/furnishings';
import type { OddityId } from '../design/oddities';
import type { PaintingSubject } from '../materials/textures/paintingTexture';
import type { Vec2 } from './geometry';

export const knockAnswers = ['opened', 'passed'] as const;
/** How the dreamer met a door that knocked: opened it, or walked on and left it knocking. */
export type KnockAnswer = (typeof knockAnswers)[number];

/** A door that knocked, by its edge key, and how the dreamer answered it. */
export type Knock = { door: string; answer: KnockAnswer };

export const wayAnswers = ['strayed', 'kept'] as const;
/** How the dreamer met a dead end: strayed down it, or kept to the way on past its door. */
export type WayAnswer = (typeof wayAnswers)[number];

/** A dead end met, by the edge key of its door, and how the dreamer answered it. */
export type Way = { entrance: string; answer: WayAnswer };

/**
 * What a thing worth looking at stirs: a childhood or a home long gone, warmth, wonder, sorrow, or dread.
 * See `design/dreamer.ts` for what looking at each does to the dream.
 */
export const tones = ['nostalgic', 'tender', 'wondrous', 'sombre', 'dreadful'] as const;
export type Tone = (typeof tones)[number];

/**
 * What a thing worth looking at is, so the dream can bring it back (see `design/returning.ts`): an oddity, a
 * painting of a subject, a piece of furniture, an animal cast in stone or bronze, or a small thing left behind.
 */
export type Motif =
    | { kind: 'oddity'; id: OddityId }
    | { kind: 'painting'; subject: PaintingSubject }
    | { kind: 'furnishing'; id: FurnishingId }
    | { kind: 'animal'; species: AnimalSpecies }
    | { kind: 'thing'; id: SmallThing };

/** A motif held in view, and for how many seconds, fading as the walk goes on. */
export type Stare = { motif: Motif; seconds: number };

/**
 * Something in a room worth looking at, such as a statue or a painting, `radius` across at `position` on the
 * floor plane: a seat may face it, and, where it has a `tone`, holding it in view stirs the dream. Its `motif`
 * is what it is, where the dream can bring it back. `raised` is one that hangs over head height.
 */
export type Sight = { position: Vec2; radius: number; tone?: Tone; motif?: Motif; raised?: true };

/**
 * How the dreamer has slept in the dream (`design/sleeping.ts`): the `beds` they slept or woke in, by where they stand, how
 * many times sleep `carried` them further on, and how they met the knocking that woke them, once it has.
 */
export type Slept = { beds: string[]; carried: number; called?: KnockAnswer };

/**
 * What the dream remembers of how it has been walked, kept in the save. `knocks` are the doors that knocked,
 * in the order they were answered (see `design/knocking.ts`), and `ways` the dead ends met, strayed down or
 * walked past, likewise (see `design/wandering.ts`). `stared` is how long they held the things they looked at
 * longest in view, fading likewise, for the dream to bring them back. `looked` is how long the dreamer has held
 * things of each tone in view, and `rushing` and `lingering` how long they have run, and stood or sat still,
 * all in seconds that fade as the walk goes on (see `design/dreamer.ts`). `beheld` is how long they held
 * things of each tone in view over the whole walk, in seconds that never fade.
 */
export type Dreamer = {
    /** How they have slept in the dream, once they have. */
    slept?: Slept;
    /** Set once they slept through every knock (`design/sleeping.ts`): the dream presses as hard as it can until they open a door that knocks. */
    dreads?: true;
    knocks: Knock[];
    ways: Way[];
    stared: Stare[];
    looked: Partial<Record<Tone, number>>;
    beheld: Partial<Record<Tone, number>>;
    rushing: number;
    lingering: number;
};

/** How the dream was last walked, where it was walked one way more than the other. */
export const paces = ['rushing', 'lingering'] as const;
export type Pace = (typeof paces)[number];

/** What the sea leaves at home: a `shell` by the bed, or `sand` on the mat for someone who fled. */
export const seaKeepsakes = ['shell', 'sand'] as const;
export type SeaKeepsake = (typeof seaKeepsakes)[number];

/**
 * What the dream leaves in the house and the bedroom woken to (see `design/archetypes/house.ts`), and says on
 * the last card: the tones of what held the eye longest over the whole walk, the longest first; how most
 * knocking doors were answered, and most dead ends, where most were answered one way; how the dream was last
 * walked, where it was walked one way more; and the thing held in view longest lately, as `kept`. `estranged` is
 * for someone who ran from the statue of the dreamer all the way (`isEstranged`): it stands outside the house,
 * come apart as they left it: `worn` from 0 to 1, and `split` and `gone` in steps (`DreamerState`), where it is at all.
 * `sea` is what came home from the shores of the great wave with someone who saw it.
 */
export type DreamEcho = {
    tones: Tone[];
    knocks?: KnockAnswer;
    ways?: WayAnswer;
    pace?: Pace;
    kept?: Motif;
    estranged?: true;
    worn?: number;
    split?: number;
    gone?: number;
    sea?: SeaKeepsake;
};
