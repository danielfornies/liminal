import { homecomingMusic } from '../design/music';
import { musicLibrary } from '../design/musicLibrary';
import { swell } from './dread';
import { sourceOf } from './MusicDirector';
import type { Output } from './soundEvents';

/**
 * The stretch of music that breaks in as the player walks through the exit (`homecomingMusic` in
 * `design/music.ts`). It is loaded as they come near, so it sounds the moment they step in; where it cannot
 * play, a low drone swells in its place.
 */
export class HomecomingMusic {
    private readonly element = new Audio();
    private readonly level: GainNode;
    private asked = false;

    constructor(
        private readonly context: AudioContext,
        private readonly output: Output,
    ) {
        this.level = context.createGain();
        this.level.gain.value = 0;
        context.createMediaElementSource(this.element).connect(this.level);
        output(this.level, homecomingMusic.reverb);
    }

    /** Loads the stretch, the first time it is asked to. */
    prepare(): void {
        const track = musicLibrary.find(({ id }) => id === homecomingMusic.track);
        if (this.asked || !track) return;

        this.asked = true;
        const { element } = this;
        element.preload = 'auto';
        element.addEventListener('loadedmetadata', () => {
            element.currentTime = homecomingMusic.from;
        });
        element.src = sourceOf(track);
    }

    play(): void {
        this.prepare();
        this.element.play().then(
            () => this.shape(),
            () => swell(this.context, this.output, homecomingMusic.hold),
        );
    }

    /** Falls silent at once, for a world left behind. */
    silence(): void {
        this.element.pause();
        this.element.removeAttribute('src');
    }

    private shape(): void {
        const { volume, fadeIn, hold, fadeOut } = homecomingMusic;
        const now = this.context.currentTime;
        const fades = now + fadeIn + hold;
        const { gain } = this.level;
        gain.setValueAtTime(0, now);
        gain.linearRampToValueAtTime(volume, now + fadeIn);
        gain.setValueAtTime(volume, fades);
        // Falls away evenly to the ear.
        gain.exponentialRampToValueAtTime(0.001, fades + fadeOut);
        gain.linearRampToValueAtTime(0, fades + fadeOut + 0.1);
        window.setTimeout(() => this.element.pause(), (fadeIn + hold + fadeOut + 0.5) * 1000);
    }
}
