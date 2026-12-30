import { tintedTraits } from '../design/moods';
import { type MusicMoment, musicConfig, musicMoments, titleMusic } from '../design/music';
import { musicLibrary } from '../design/musicLibrary';
import { clamp } from '../shared/math';
import { servedUrl } from '../shared/served';
import type { MusicTrack } from '../types/music';
import {
    choosePassage,
    type MusicPlace,
    type MusicSituation,
    type PassageRef,
    passageKey,
    passageOf,
    startWithin,
    stillSuits,
    within,
} from './musicChoice';
import { MusicMoments } from './musicMoments';

/** One of two players, so a piece can still be fading out when music is switched back on. */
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

/** A place as the music tells one from another: a zone in a mood, and the mood the dream coloured it towards. */
const placeKey = ({ zone, mood, tint }: MusicPlace): string => `${zone}/${mood}/${tint?.mood ?? ''}`;

/** Where a clip of the music library is served. */
export const sourceOf = (track: MusicTrack): string => servedUrl(`music/${track.id}.m4a`);

const heardStorageKey = 'liminal.musicHeard';

/** The passages heard in this session and those before it, most recent first, the title card's the last heard. */
const storedHeard = (): string[] => {
    const stored = localStorage.getItem(heardStorageKey)?.split(' ') ?? [];
    const title = `${titleMusic.track}#0`;
    return [title, ...stored.filter((key) => key !== title)];
};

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
 * world keeps its own ambience. Only at a moment that asks for it (`MusicMoments`), and long after the last,
 * a piece fades in, plays one or more passages of a track that suit the place, and fades to silence again,
 * sooner if the player settles somewhere it does not suit. In strange wings the rests are shorter, and
 * pieces lean to the dreamier recordings and run slightly slow. A place's mood leans to the recordings that
 * carry it, and says how readily a piece comes there at all. Whispers and sets left playing nearby come
 * first: no piece begins over them, and a piece that has begun is never broken into by a voice
 * (`sampleConfig.heldUnderMusic`). Anything else close by it sinks under, and ends if that goes on.
 */
export class MusicDirector {
    private readonly bus: GainNode;
    /** Sinks the music under the recorded sounds heard close by. */
    private readonly yielding: GainNode;
    private readonly decks: Deck[];
    /** The passages heard, most recent first (`passageKey`). */
    private heard = storedHeard();
    private readonly unavailable = new Set<string>();
    private readonly moments = new MusicMoments();
    private piece?: Piece;
    /** No moment brings a piece before this time: the session's opening silence, or the way out found. */
    private quietUntil: number;
    /** When the last piece fell silent, and until when the rest after it lasts. */
    private restFrom = Number.NEGATIVE_INFINITY;
    private restUntil = 0;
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
        this.quietUntil = context.currentTime + musicConfig.firstPiece;
    }

    get enabled(): boolean {
        return this.on;
    }

    /** Whether a piece is playing, fading out included: voices close by wait until it is over. */
    get playing(): boolean {
        return this.piece !== undefined || this.decks.some((deck) => !deck.free);
    }

    set enabled(on: boolean) {
        this.on = on;
        const now = this.context.currentTime;
        this.bus.gain.setTargetAtTime(on ? musicConfig.volume : 0, now, 0.6);
        if (!on && this.piece) this.fadeOut(this.piece, 1.5);
        if (on && !this.piece) {
            this.quietUntil = Math.min(this.quietUntil, now);
            this.restUntil = Math.min(this.restUntil, now);
        }
    }

    /**
     * Starts, continues or ends pieces as time passes and the player moves, rests or gets up. `presence`,
     * from 0 to 1, is how much the recorded sounds heard close by ask the music to give way.
     */
    update(place: MusicPlace, presence: number, resting: boolean): void {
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
        const moment = this.moments.observe(place, resting, now);
        const { piece } = this;
        if (!piece) {
            if (!moment || !this.on || !this.rested(moment, now)) return;

            const chance = musicMoments[moment].chance * tintedTraits(place.mood, place.tint).music;
            if (crowdedFor === undefined && Math.random() < chance) this.begin(situation);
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

    /** Whether the silence since the last piece is long enough for `moment` to bring another. */
    private rested(moment: MusicMoment, now: number): boolean {
        const odds = musicMoments[moment];
        if (now < this.quietUntil) return false;
        return now >= this.restUntil || ('rest' in odds && now >= this.restFrom + odds.rest);
    }

    /** Fades out for good: the way out has been found. */
    stop(): void {
        this.quietUntil = Number.POSITIVE_INFINITY;
        if (this.piece) this.fadeOut(this.piece, 3);
    }

    /** Falls silent at once, for a world left behind. */
    silence(): void {
        for (const { element } of this.decks) {
            element.pause();
            element.removeAttribute('src');
        }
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
                this.remember(next);
            } else {
                this.fadeOut(piece, musicConfig.fadeOut, situation.strangeness);
            }
            return;
        }
        const key = placeKey(situation);
        if (now - this.placeSince < musicConfig.settle || piece.weighedIn === key) return;

        piece.weighedIn = key;
        if (tintedTraits(situation.mood, situation.tint).music <= 0 || !this.stillSuits(piece.ref, situation))
            this.fadeOut(piece, musicConfig.fadeOut, situation.strangeness);
    }

    private stillSuits(ref: PassageRef, situation: MusicSituation): boolean {
        return stillSuits(musicLibrary, ref, situation, this.unavailable);
    }

    private choose(situation: MusicSituation) {
        return choosePassage(musicLibrary, situation, {
            heard: this.heard,
            unavailable: this.unavailable,
            random: Math.random,
        });
    }

    private begin(situation: MusicSituation): void {
        const ref = this.choose(situation)?.ref;
        const deck = this.decks.find((candidate) => candidate.free);
        if (!ref || !deck) return;

        this.moments.heard(this.context.currentTime);
        const pieceSeconds = within(musicConfig.piece, Math.random);
        const from = startWithin(passageOf(ref), pieceSeconds, Math.random);
        const piece: Piece = { deck, ref, ends: from + pieceSeconds, loading: true, fading: false };
        piece.weighedIn = placeKey(situation);
        deck.free = false;
        this.piece = piece;
        const rate = 1 - musicConfig.strangeSlowdown * situation.strangeness ** 2;
        this.cue(deck, ref.track, from, rate)
            .then(() => {
                piece.loading = false;
                this.remember(ref);
                if (piece.fading) deck.element.pause();
                else this.rampTo(deck, this.levelOf(ref), musicConfig.fadeIn);
            })
            .catch(() => this.missing(piece, situation));
    }

    /** Keeps a passage in mind as the last heard, for this session and the next. */
    private remember(ref: PassageRef): void {
        const key = passageKey(ref);
        this.heard = [key, ...this.heard.filter((each) => each !== key)].slice(0, musicConfig.remembered);
        localStorage.setItem(heardStorageKey, this.heard.join(' '));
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

    /** A track whose file will not play is passed over from now on, and another is tried in its place. */
    private missing(piece: Piece, situation: MusicSituation): void {
        this.unavailable.add(piece.ref.track.id);
        piece.deck.free = true;
        if (this.piece === piece) this.piece = undefined;
        if (this.unavailable.size === musicLibrary.length) {
            console.info('No music files found in public/music: run `node scripts/music/import.ts` to make them.');
            this.quietUntil = Number.POSITIVE_INFINITY;
        } else if (this.on) {
            this.begin(situation);
        }
    }

    /** Fades `piece` out over `seconds`, frees its deck, and rests before any moment can bring the next. */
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
        this.restFrom = this.context.currentTime + seconds;
        this.restUntil = Math.max(this.restUntil, this.restFrom + rest);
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
