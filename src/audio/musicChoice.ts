import { moodedMusic } from '../design/moods';
import { hintWeights, kindredMoods, musicConfig, trackHints, zoneMusic } from '../design/music';
import { clamp, lerp } from '../shared/math';
import type { Mood, MoodTint } from '../types/moods';
import { type MusicMood, type MusicPassage, type MusicTrack, moodAxes } from '../types/music';
import type { ZoneId } from '../types/world';

/** Where the player is, as far as the music cares. */
export type MusicPlace = { zone: ZoneId; strangeness: number; mood: Mood; tint?: MoodTint };

/** The place, and how long this session has been playing, in `minutes`. */
export type MusicSituation = MusicPlace & { minutes: number };

/** One passage of one track. */
export type PassageRef = { track: MusicTrack; index: number };

export const passageOf = ({ track, index }: PassageRef): MusicPassage => track.passages[index];

/** Passages shorter than this are left for continuing into, never started on. */
const shortestStart = 30;

/** How far above the score that shuts recordings out the last of the `fewestSuited` stands, so it has a chance too. */
const lastChance = 0.1;

/** The music the place calls for: its zone's, shifted by its mood as the dream coloured it, and kept quieter early in a session. */
export const targetMood = ({ zone, mood: placeMood, tint, minutes }: MusicSituation): MusicMood => {
    const mood = moodedMusic(zoneMusic[zone], placeMood, tint);
    const calm = musicConfig.openingCalm * (1 - clamp(minutes / musicConfig.openingMinutes, 0, 1));
    return { ...mood, intensity: Math.max(0, mood.intensity - calm) };
};

/** How far apart two moods are: the root mean square of their differences, from 0 to 1. */
export const moodDistance = (a: MusicMood, b: MusicMood): number =>
    Math.sqrt(moodAxes.reduce((sum, axis) => sum + (a[axis] - b[axis]) ** 2, 0) / moodAxes.length);

/** What a recording carrying `carried` gains in a place of `mood`, or loses where it clashes. */
const moodFit = (carried: readonly Mood[] | undefined, mood: Mood): number => {
    if (!carried?.length) return 0;

    if (carried.includes(mood)) return hintWeights.mood;

    return carried.some((each) => kindredMoods[mood].includes(each)) ? hintWeights.kindred : -hintWeights.clash;
};

/** How well a passage suits the situation: higher is better, around 0 to 1. */
export const suitability = (ref: PassageRef, situation: MusicSituation): number => {
    const hint = trackHints[ref.track.recording];
    const zoneBonus = hint?.zones?.includes(situation.zone) ? hintWeights.zone : 0;
    const dreamBonus = hint?.moods?.includes('dreamy') ? hintWeights.dream * situation.strangeness : 0;
    const distance = moodDistance(passageOf(ref).mood, targetMood(situation));
    return 1 - distance + zoneBonus + moodFit(hint?.moods, situation.mood) + dreamBonus;
};

/** Names one passage in the memory of what was heard. */
export const passageKey = ({ track, index }: PassageRef): string => `${track.id}#${index}`;

export type ChoiceOptions = {
    /** Passages heard, by `passageKey`, most recent first: their recordings are passed over while others suit. */
    heard: readonly string[];
    /** Ids of tracks that cannot be played (their file is missing). */
    unavailable: ReadonlySet<string>;
    random: () => number;
};

type Candidate = { ref: PassageRef; score: number };

/** The half of `items` heard longest ago or never, `heardAt` saying how many pieces ago each was. */
const freshest = <T>(items: readonly T[], heardAt: (item: T) => number): T[] =>
    items
        .map((item) => ({ item, at: heardAt(item) }))
        .sort((a, b) => b.at - a.at)
        .filter(({ at }, index) => at === Number.POSITIVE_INFINITY || index < Math.ceil(items.length / 2))
        .map(({ item }) => item);

/** One of `items` by a `roll` from 0 to 1, the higher its score above `floor` the likelier. A roll of 0 takes the best. */
const drawn = <T extends { score: number }>(items: readonly T[], floor: number, roll: number): T => {
    const sorted = [...items].sort((a, b) => b.score - a.score);
    let left = roll * sorted.reduce((sum, { score }) => sum + score - floor, 0);
    return sorted.find(({ score }) => (left -= score - floor) < 0) ?? sorted[sorted.length - 1];
};

/** How many pieces ago any passage of `recording` was heard, or infinity if none is remembered. */
const lastHeard = (library: readonly MusicTrack[], recording: string, heard: readonly string[]): number => {
    const ids = new Set(library.filter((track) => track.recording === recording).map(({ id }) => id));
    const at = heard.findIndex((key) => ids.has(key.slice(0, key.lastIndexOf('#'))));
    return at < 0 ? Number.POSITIVE_INFINITY : at;
};

/** Every passage that can start a piece, with how well it suits the situation. */
const candidatesFor = (
    library: readonly MusicTrack[],
    situation: MusicSituation,
    unavailable: ReadonlySet<string>,
): Candidate[] =>
    library
        .filter((track) => !unavailable.has(track.id))
        .flatMap((track) => track.passages.map((_, index) => ({ track, index })))
        .filter((ref) => passageOf(ref).end - passageOf(ref).start >= shortestStart)
        .map((ref) => ({ ref, score: suitability(ref, situation) }));

/** A recording that suits the place, with its passages that do and the score of the best of them. */
type Suited = { recording: string; passages: Candidate[]; score: number };

/**
 * What suits the situation: the recordings within `choiceSpread` of the best, and the next best until there are
 * `fewestSuited`, leaving out any whose moods clash with the place's while others remain. `floor` is the score
 * a passage must pass to be among them.
 */
const suitedTo = (candidates: readonly Candidate[], mood: Mood): { recordings: Suited[]; floor: number } => {
    const inMood = candidates.filter(({ ref }) => moodFit(trackHints[ref.track.recording]?.moods, mood) >= 0);
    const byRecording = new Map<string, Suited>();
    for (const candidate of [...(inMood.length ? inMood : candidates)].sort((a, b) => b.score - a.score)) {
        const { recording } = candidate.ref.track;
        const suited = byRecording.get(recording);
        if (suited) suited.passages.push(candidate);
        else byRecording.set(recording, { recording, passages: [candidate], score: candidate.score });
    }
    const ranked = [...byRecording.values()];
    if (!ranked.length) return { recordings: [], floor: 0 };

    const last = ranked[Math.min(musicConfig.fewestSuited, ranked.length) - 1];
    const floor = Math.min(ranked[0].score - musicConfig.choiceSpread, last.score - lastChance);
    return {
        recordings: ranked
            .filter(({ score }) => score > floor)
            .map((each) => ({ ...each, passages: each.passages.filter(({ score }) => score > floor) })),
        floor,
    };
};

/** Whether a passage is still among those that suit the situation. */
export const stillSuits = (
    library: readonly MusicTrack[],
    ref: PassageRef,
    situation: MusicSituation,
    unavailable: ReadonlySet<string>,
): boolean => {
    const { recordings, floor } = suitedTo(candidatesFor(library, situation, unavailable), situation.mood);
    const among = recordings.some(({ recording }) => recording === ref.track.recording);
    return among && suitability(ref, situation) > floor;
};

/**
 * The passage to play next. Of the recordings that suit the situation (`suitedTo`), the half heard most lately
 * are passed over, and one of the rest is drawn, the better suited the likelier. A recording counts once
 * however many passages it has, and gives one of those it has not played lately. A `random` of 0 takes the
 * best of what is left.
 */
export const choosePassage = (
    library: readonly MusicTrack[],
    situation: MusicSituation,
    { heard, unavailable, random }: ChoiceOptions,
): Candidate | undefined => {
    const { recordings, floor } = suitedTo(candidatesFor(library, situation, unavailable), situation.mood);
    if (!recordings.length) return undefined;

    const { passages } = drawn(
        freshest(recordings, ({ recording }) => lastHeard(library, recording, heard)),
        floor,
        random(),
    );
    const heardAt = ({ ref }: Candidate): number => {
        const at = heard.indexOf(passageKey(ref));
        return at < 0 ? Number.POSITIVE_INFINITY : at;
    };
    return drawn(freshest(passages, heardAt), floor, random());
};

/**
 * Where to start in a passage, in seconds into the track: at its beginning, or, in a passage longer than
 * the piece, sometimes somewhere inside it.
 */
export const startWithin = (passage: MusicPassage, pieceSeconds: number, random: () => number): number => {
    const spare = passage.end - passage.start - pieceSeconds;
    if (spare <= 0 || random() < 0.3) return passage.start;
    return Math.floor(passage.start + random() * spare);
};

/** A value between `range`'s ends, at `random`. */
export const within = ([low, high]: readonly [number, number], random: () => number): number =>
    lerp(low, high, random());
