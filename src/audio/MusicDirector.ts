import { moodConfig } from '../design/moods';
import { musicConfig } from '../design/music';
import { musicLibrary } from '../design/musicLibrary';
import { clamp } from '../shared/math';
import type { MusicTrack } from '../types/music';
import {
    choosePassage,
    type MusicPlace,
    type MusicSituation,
    type PassageRef,
    passageOf,
    startWithin,
    suitability,
    within,
} from './musicChoice';

/** One of two players, so one piece can fade out while the next fades in. */
type Deck = { element: HTMLAudioElement; level: GainNode; free: boolean };

/** What is playing: a passage on a deck, until `ends` seconds into the track at the latest. */
type Piece = {
    deck: Deck;
    ref: PassageRef;
    ends: number;
    /** Until the deck has found its place in the file, its clock means nothing. */
    loading: boolean;
    fading: boolean;
    /** The place it last weighed itself against, so it reconsiders once per place. */
    weighedIn?: string;
};

/** A place as the music tells one from another: a zone in a mood. */
const placeKey = ({ zone, mood }: MusicPlace): string => `${zone}/${mood}`;

const sourceOf = (track: MusicTrack): string => `${import.meta.env.BASE_URL}music/${track.id}.m4a`;

/** Waits for `element` to fire `event`, failing on an error. */
const once = (element: HTMLAudioElement, event: 'loadedmetadata'): Promise<void> =>
    new Promise((resolve, reject) => {
        const done = () => {
            element.removeEventListener('error', failed);
            resolve();
        };
        const failed = () => {
            element.removeEventListener(event, done);
            reject(new Error(`Cannot play ${element.src}`));
        };
        element.addEventListener(event, done, { once: true });
        element.addEventListener('error', failed, { once: true });
    });

/**
 * Plays stretches of the clips in `musicLibrary`, chosen for where the player is. Most of the time the
 * world keeps its own ambience; now and then a piece fades in, plays one or more passages of a track that suit
 * the place, and fades out again. Settling somewhere the piece does not suit crossfades to one that does.
 * In strange wings pieces come more often, lean to the dreamier recordings and run slightly slow. A place's
 * mood leans to the recordings that carry it, and says how readily a piece comes there at all. Whispers and
 * sets left playing nearby come first: the music sinks under them, and waits or ends while they go on.
 */
export class MusicDirector {
    private readonly bus: GainNode;
    /** Sinks the music under the recorded sounds heard close by. */
    private readonly yielding: GainNode;
    private readonly decks: Deck[];
    private readonly recent: string[] = [];
    private readonly unavailable = new Set<string>();
    private piece?: Piece;
    private nextEntry: number;
    private place?: string;
    private placeSince = 0;
    private lastCheck = 0;
    /** Since when something close by has had the music give way, if it has. */
    private crowdedSince?: number;
    private on: boolean;

    constructor(
        private readonly context: AudioContext,
        destination: AudioNode,
        enabled: boolean,
    ) {
        this.on = enabled;
        this.bus = context.createGain();
        this.bus.gain.value = enabled ? musicConfig.volume : 0;
        this.bus.connect(destination);
        this.yielding = context.createGain();
        this.yielding.connect(this.bus);
        this.decks = [this.makeDeck(), this.makeDeck()];
        this.nextEntry = context.currentTime + within(musicConfig.firstEntry, Math.random);
    }

    get enabled(): boolean {
        return this.on;
    }

    set enabled(on: boolean) {
        this.on = on;
        const now = this.context.currentTime;
        this.bus.gain.setTargetAtTime(on ? musicConfig.volume : 0, now, 0.6);
        if (!on && this.piece) this.fadeOut(this.piece, 1.5);
        if (on && !this.piece) this.nextEntry = Math.min(this.nextEntry, now + 2);
    }

    /**
     * Starts, continues, changes or ends pieces as time passes and the player moves. `presence`, from 0 to 1,
     * is how much the recorded sounds heard close by ask the music to give way.
     */
    update(place: MusicPlace, presence: number): void {
        const now = this.context.currentTime;
        const key = placeKey(place);
        if (key !== this.place) {
            this.place = key;
            this.placeSince = now;
        }
        if (now - this.lastCheck < 0.25) return;
        this.lastCheck = now;

        const crowdedFor = this.giveWay(presence, now);
        const situation: MusicSituation = { ...place, minutes: now / 60 };
        const { piece } = this;
        if (!piece) {
            if (!this.on || now < this.nextEntry) return;

            // Something close by, or the mood, may let no piece come now: it is asked again a while later.
            if (crowdedFor !== undefined) this.nextEntry = now + musicConfig.giveWay.wait;
            else if (Math.random() < moodConfig.traits[place.mood].music) this.begin(situation, musicConfig.fadeIn);
            else this.nextEntry = now + musicConfig.hesitation;
        } else if (!piece.loading && !piece.fading) {
            if (crowdedFor !== undefined && crowdedFor >= musicConfig.giveWay.patience)
                this.fadeOut(piece, musicConfig.fadeOut, situation.strangeness);
            else this.follow(piece, situation, now);
        }
    }

    /**
     * Sinks the music as far as `presence` asks, and says for how many seconds something close by has had it
     * give way, if anything has.
     */
    private giveWay(presence: number, now: number): number | undefined {
        const { floor, seconds, threshold } = musicConfig.giveWay;
        this.yielding.gain.setTargetAtTime(1 - (1 - floor) * clamp(presence, 0, 1), now, seconds / 3);
        if (presence < threshold) this.crowdedSince = undefined;
        else this.crowdedSince ??= now;
        return this.crowdedSince === undefined ? undefined : now - this.crowdedSince;
    }

    /** Fades out for good: the way out has been found. */
    stop(): void {
        this.nextEntry = Number.POSITIVE_INFINITY;
        if (this.piece) this.fadeOut(this.piece, 3);
    }

    private follow(piece: Piece, situation: MusicSituation, now: number): void {
        const time = piece.deck.element.currentTime;
        const passage = passageOf(piece.ref);
        const fadeAt = Math.min(passage.end, piece.ends) - musicConfig.fadeOut;
        if (time >= fadeAt || piece.deck.element.ended) {
            const next = { track: piece.ref.track, index: piece.ref.index + 1 };
            const budgetLeft = piece.ends - passage.end > musicConfig.fadeOut;
            if (budgetLeft && next.index < next.track.passages.length && this.stillSuits(next, situation)) {
                piece.ref = next;
            } else {
                this.fadeOut(piece, musicConfig.fadeOut, situation.strangeness);
            }
            return;
        }
        const key = placeKey(situation);
        if (now - this.placeSince < musicConfig.settle || piece.weighedIn === key) return;

        piece.weighedIn = key;
        if (moodConfig.traits[situation.mood].music <= 0) {
            this.fadeOut(piece, musicConfig.fadeOut, situation.strangeness);
            return;
        }
        const best = this.choose(situation);
        const current = suitability(piece.ref, situation);
        const other = this.decks.find((deck) => deck !== piece.deck);
        if (
            best &&
            other?.free &&
            best.ref.track.recording !== piece.ref.track.recording &&
            best.score - current > musicConfig.changeMargin
        ) {
            this.fadeOut(piece, musicConfig.crossfade);
            this.begin(situation, musicConfig.crossfade, best.ref);
        }
    }

    /** Whether a passage still suits the place about as well as anything else would. */
    private stillSuits(ref: PassageRef, situation: MusicSituation): boolean {
        const best = this.choose(situation);
        return !best || suitability(ref, situation) >= best.score - musicConfig.changeMargin;
    }

    private choose(situation: MusicSituation) {
        return choosePassage(musicLibrary, situation, {
            recent: this.recent,
            unavailable: this.unavailable,
            random: Math.random,
        });
    }

    private begin(situation: MusicSituation, fadeSeconds: number, chosen?: PassageRef): void {
        const ref = chosen ?? this.choose(situation)?.ref;
        const deck = this.decks.find((candidate) => candidate.free);
        if (!ref || !deck) {
            this.nextEntry = this.context.currentTime + (ref ? 5 : 60);
            return;
        }
        const pieceSeconds = within(musicConfig.piece, Math.random);
        const from = startWithin(passageOf(ref), pieceSeconds, Math.random);
        const piece: Piece = { deck, ref, ends: from + pieceSeconds, loading: true, fading: false };
        piece.weighedIn = placeKey(situation);
        deck.free = false;
        this.piece = piece;
        this.recent.unshift(ref.track.recording);
        this.recent.length = Math.min(this.recent.length, 6);
        const rate = 1 - musicConfig.strangeSlowdown * situation.strangeness ** 2;
        this.cue(deck, ref.track, from, rate)
            .then(() => {
                piece.loading = false;
                if (piece.fading) deck.element.pause();
                else this.rampTo(deck, this.levelOf(ref), fadeSeconds);
            })
            .catch(() => this.missing(piece));
    }

    private async cue(deck: Deck, track: MusicTrack, from: number, rate: number): Promise<void> {
        const { element } = deck;
        const source = sourceOf(track);
        if (!element.src.endsWith(source)) {
            element.src = source;
            await once(element, 'loadedmetadata');
        }
        element.currentTime = from;
        element.preservesPitch = false;
        element.playbackRate = rate;
        await element.play();
    }

    /** A track whose file will not play is passed over from now on. */
    private missing(piece: Piece): void {
        this.unavailable.add(piece.ref.track.id);
        piece.deck.free = true;
        if (this.piece === piece) this.piece = undefined;
        if (this.unavailable.size === musicLibrary.length) {
            console.info('No music files found in public/music: run `node scripts/music/import.ts` to make them.');
            this.nextEntry = Number.POSITIVE_INFINITY;
        } else {
            this.nextEntry = this.context.currentTime + 1;
        }
    }

    /** Fades `piece` out over `seconds`, frees its deck, and, if nothing replaced it, rests before the next. */
    private fadeOut(piece: Piece, seconds: number, strangeness = 0): void {
        piece.fading = true;
        this.rampTo(piece.deck, 0, seconds);
        window.setTimeout(
            () => {
                if (!piece.fading) return;
                piece.deck.element.pause();
                piece.deck.free = true;
            },
            (seconds + 0.3) * 1000,
        );
        if (this.piece !== piece) return;
        this.piece = undefined;
        const rest = within(musicConfig.rest, Math.random) * (1 - musicConfig.strangeRest * strangeness);
        this.nextEntry = Math.max(this.nextEntry, this.context.currentTime + seconds + rest);
    }

    private rampTo(deck: Deck, target: number, seconds: number): void {
        const now = this.context.currentTime;
        const { gain } = deck.level;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(gain.value, now);
        gain.linearRampToValueAtTime(target, now + Math.max(0.05, seconds));
    }

    /** The gain that brings a passage part of the way to the library's common level. */
    private levelOf(ref: PassageRef): number {
        const decibels = (musicConfig.targetLoudness - passageOf(ref).loudness) * musicConfig.levelling;
        return 10 ** (clamp(decibels, -10, 10) / 20);
    }

    private makeDeck(): Deck {
        const element = new Audio();
        element.preload = 'auto';
        const level = this.context.createGain();
        level.gain.value = 0;
        this.context.createMediaElementSource(element).connect(level).connect(this.yielding);
        return { element, level, free: true };
    }
}
