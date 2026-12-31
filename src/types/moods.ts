/**
 * What a place feels like to walk through, whatever it is built of: a sunlit hall can be hopeful in one wing
 * and lonely in the next. Recordings carry the same words, so the music can follow the place.
 *
 * - `serene`: calm and safe. `dreamy`: soft and unreal. `curious`: something to find round the next corner.
 * - `hopeful`: open, lit, a way on. `solitary`: alone, and at peace with it. `lonely`: alone, and not.
 * - `melancholy`: faded, left behind. `eerie`: wrong, quietly. `creepy`: someone is here. `menacing`:
 *   something could happen.
 */
export const moods = [
    'serene',
    'dreamy',
    'curious',
    'hopeful',
    'solitary',
    'lonely',
    'melancholy',
    'eerie',
    'creepy',
    'menacing',
] as const;
export type Mood = (typeof moods)[number];

/** How much likelier some moods are than others. */
export type MoodOdds = Partial<Record<Mood, number>>;

export const isMood = (value: unknown): value is Mood => moods.some((mood) => mood === value);

/**
 * How far the dream colours a place towards a mood not its own: its lamps, weather, music and unease lie
 * `share` of the way, from 0 to 1, from its own mood's towards `mood`'s (see `tintedTraits` in `design/moods.ts`).
 */
export type MoodTint = { mood: Mood; share: number };
