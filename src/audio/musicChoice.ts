import { moodedMusic } from '../design/moods';
import { hintWeights, kindredMoods, musicConfig, trackHints, zoneMusic } from '../design/music';
import { clamp } from '../shared/math';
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

export type ChoiceOptions = {
    /** Recordings played lately, most recent first: they are passed over while others remain. */
    recent: readonly string[];
    /** Ids of tracks that cannot be played (their file is missing). */
    unavailable: ReadonlySet<string>;
    random: () => number;
};

/** Penalty for a recording heard lately, by how lately. */
const recentPenalty = (recording: string, recent: readonly string[]): number => {
    const at = recent.indexOf(recording);
    return at < 0 ? 0 : 0.35 / (at + 1);
};

/**
 * The passage to play next: one of those suiting the situation within `choiceSpread` of the best, the better
 * suited the likelier, passing over recordings heard lately, so the same place does not always bring the same
 * music. A `random` of 0 takes the best.
 */
export const choosePassage = (
    library: readonly MusicTrack[],
    situation: MusicSituation,
    { recent, unavailable, random }: ChoiceOptions,
): { ref: PassageRef; score: number } | undefined => {
    const candidates: { ref: PassageRef; score: number; ranking: number }[] = [];
    for (const track of library) {
        if (unavailable.has(track.id)) continue;
        track.passages.forEach((passage, index) => {
            if (passage.end - passage.start < shortestStart) return;
            const ref = { track, index };
            const score = suitability(ref, situation);
            candidates.push({ ref, score, ranking: score - recentPenalty(track.recording, recent) });
        });
    }
    candidates.sort((a, b) => b.ranking - a.ranking);
    if (!candidates.length) return undefined;

    const floor = candidates[0].ranking - musicConfig.choiceSpread;
    const near = candidates.filter(({ ranking }) => ranking > floor);
    const weights = near.map(({ ranking }) => ranking - floor);
    let roll = random() * weights.reduce((sum, weight) => sum + weight, 0);
    const chosen = near.find((_, index) => (roll -= weights[index]) < 0) ?? near[near.length - 1];
    return { ref: chosen.ref, score: chosen.score };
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
    low + (high - low) * random();
