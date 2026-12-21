import { moodedMusic } from '../design/moods';
import { type MusicMoment, musicConfig, musicMoments, zoneMusic } from '../design/music';
import type { ZoneId } from '../types/world';
import { type MusicPlace, moodDistance } from './musicChoice';

/**
 * Watches where the player goes and what they do for the moments that may bring music (`musicMoments`):
 * resting a while, reaching a zone not reached before, a zone turning to a different mood, or wandering
 * one zone a long time without music. A place counts as reached once the player has spent `settle` seconds
 * in it. Times are seconds on any one clock.
 */
export class MusicMoments {
    private readonly reached = new Set<ZoneId>();
    private current?: { place: MusicPlace; since: number; counted: boolean };
    private settled?: MusicPlace;
    private lingeringFrom = 0;
    private restingSince?: number;
    private restCounted = false;

    /** The moment that has just come, if one has, with the player at `place`, `resting` or not, at `now`. */
    observe(place: MusicPlace, resting: boolean, now: number): MusicMoment | undefined {
        const { current } = this;
        if (!current || current.place.zone !== place.zone || current.place.mood !== place.mood)
            this.current = { place, since: now, counted: false };

        return this.arrival(now) ?? this.rest(resting, now) ?? this.lingering(now);
    }

    /** Music has just begun: wandering on counts from here. */
    heard(now: number): void {
        this.lingeringFrom = now;
    }

    private arrival(now: number): MusicMoment | undefined {
        const { current, settled } = this;
        if (!current || current.counted || now - current.since < musicConfig.settle) return undefined;

        current.counted = true;
        this.settled = current.place;
        const { zone, mood, tint } = current.place;
        if (!settled || settled.zone !== zone) this.lingeringFrom = current.since;
        if (!settled) {
            this.reached.add(zone);
            return undefined;
        }
        if (!this.reached.has(zone)) {
            this.reached.add(zone);
            return 'newZone';
        }
        const shift = moodDistance(
            moodedMusic(zoneMusic[zone], settled.mood, settled.tint),
            moodedMusic(zoneMusic[zone], mood, tint),
        );
        return settled.zone === zone && shift >= musicMoments.moodShift.least ? 'moodShift' : undefined;
    }

    private rest(resting: boolean, now: number): MusicMoment | undefined {
        if (!resting) {
            this.restingSince = undefined;
            this.restCounted = false;
            return undefined;
        }
        this.restingSince ??= now;
        if (this.restCounted || now - this.restingSince < musicMoments.resting.after) return undefined;

        this.restCounted = true;
        return 'resting';
    }

    private lingering(now: number): MusicMoment | undefined {
        if (!this.settled || now - this.lingeringFrom < musicMoments.lingering.after) return undefined;

        this.lingeringFrom = now;
        return 'lingering';
    }
}
