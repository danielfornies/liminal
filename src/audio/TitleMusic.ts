import { titleMusic } from '../design/music';
import { musicLibrary } from '../design/musicLibrary';
import { clamp } from '../shared/math';
import { sourceOf } from './MusicDirector';

/** Where the passage had got to when the page left for a new world, and when, in milliseconds since 1970. */
type CarriedOver = { seconds: number; leftAt: number };

const carriedOverKey = 'liminal.titleMusic';
/** How long the page may take to come back and still carry the passage on, in milliseconds. */
const carryOverMilliseconds = 30_000;

/** Where the passage the last page left off has got to by now, if it left one moments ago. */
const takeCarriedOver = (): CarriedOver | undefined => {
    const text = sessionStorage.getItem(carriedOverKey);
    sessionStorage.removeItem(carriedOverKey);
    const carried: Partial<CarriedOver> = text ? JSON.parse(text) : {};
    const { seconds, leftAt } = carried;
    if (typeof seconds !== 'number' || typeof leftAt !== 'number') return undefined;

    const away = Date.now() - leftAt;
    return away >= 0 && away < carryOverMilliseconds ? { seconds, leftAt } : undefined;
};

/**
 * The quiet passage under the title card (`titleMusic` in `design/music.ts`), played on a plain audio
 * element, since the game's own sound may only start once the player enters. A browser that will not play
 * sound before the page is touched starts it at the first click or key instead. Begun anew for a new world,
 * it carries on from where the last page left it, as if it had never stopped.
 */
export class TitleMusic {
    private readonly element = new Audio();
    /** The passage that comes round, in seconds into the clip. */
    private readonly passage?: { start: number; end: number };
    /** How far faded in, from 0 to 1, and where it heads. */
    private fade = 0;
    private ended = false;
    private on: boolean;
    private lastMilliseconds?: number;

    constructor(on: boolean) {
        this.on = on;
        const track = musicLibrary.find(({ id }) => id === titleMusic.track);
        if (!track) return;

        const passage = track.passages[0];
        this.passage = passage;
        this.element.src = sourceOf(track);
        const carried = takeCarriedOver();
        if (carried) {
            const length = passage.end - passage.start;
            const by = carried.seconds - passage.start + (Date.now() - carried.leftAt) / 1000;
            this.element.currentTime = passage.start + (((by % length) + length) % length);
            this.fade = 1;
        }
        this.element.preload = 'auto';
        this.element.volume = 0;
        this.element.addEventListener('error', () => this.end());
        const touched = () => {
            window.removeEventListener('pointerdown', touched);
            window.removeEventListener('keydown', touched);
            this.play();
        };
        window.addEventListener('pointerdown', touched);
        window.addEventListener('keydown', touched);
        this.play();
        requestAnimationFrame(this.tick);
    }

    set enabled(on: boolean) {
        this.on = on;
        if (on) this.play();
    }

    /** Leaves word of where the passage is, for the page that opens next to carry it on. */
    carryOver(): void {
        if (this.ended || this.element.paused) return;

        const carried: CarriedOver = { seconds: this.element.currentTime, leftAt: Date.now() };
        sessionStorage.setItem(carriedOverKey, JSON.stringify(carried));
    }

    /** Fades out for good: the player has stepped into the world. */
    end(): void {
        this.ended = true;
    }

    private play(): void {
        if (!this.passage || this.ended || !this.on || !this.element.paused) return;

        this.element.play().catch(() => {});
    }

    private readonly tick = (milliseconds: number): void => {
        const passage = this.passage;
        if (!passage) return;

        const deltaSeconds = Math.min(1, (milliseconds - (this.lastMilliseconds ?? milliseconds)) / 1000);
        this.lastMilliseconds = milliseconds;
        const heard = this.on && !this.ended;
        const step = deltaSeconds / (heard ? titleMusic.fadeIn : titleMusic.fadeOut);
        this.fade = clamp(this.fade + (heard ? step : -step), 0, 1);
        const { element } = this;
        if (element.currentTime < passage.start || element.currentTime >= passage.end)
            element.currentTime = passage.start;
        const intoPassage = element.currentTime - passage.start;
        const seam = clamp(Math.min(intoPassage, passage.end - element.currentTime) / titleMusic.seam, 0, 1);
        element.volume = titleMusic.volume * this.fade * seam;
        if (this.fade > 0 || heard) {
            requestAnimationFrame(this.tick);
            return;
        }
        element.pause();
        if (this.ended) element.removeAttribute('src');
        else requestAnimationFrame(this.tick);
    };
}
