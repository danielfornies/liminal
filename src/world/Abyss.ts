import {
    type AbyssPatience,
    type AbyssWatch,
    abyssConfig,
    abyssDistance,
    abyssHush,
    abyssPower,
    abyssUnwatched,
    advanceAbyss,
} from '../design/abyss';
import { lerp } from '../shared/math';
import { anyWithin } from '../shared/random';
import type { Vec3 } from '../types/geometry';

/** The sea where the player is, this frame. */
export type AbyssPlace = {
    /** Metres out from the waterline, and where the lip lies; none out of the water. */
    out?: number;
    lip: number;
    /** Metres their feet are under the lip. */
    under: number;
    /** Whether they push on against the water that holds them there. */
    pushes: boolean;
    /** Whether it follows them up the slope, and is heard close behind all the way. */
    follows: boolean;
};

export type AbyssHooks = {
    /** Its voice, `far` off from 0 at the lip to 1. */
    call: (far: number) => void;
    /** Its throat, close by, before it falls silent. */
    click: () => void;
    /** It comes: its roar, cut off after so many seconds. */
    strike: (seconds: number) => void;
    /** It has them: they are carried off, and washed up on the shore. */
    take: () => void;
};

const anyPatience = (): AbyssPatience => ({
    stays: anyWithin(abyssConfig.comes),
    falls: anyWithin(abyssConfig.falls),
});

/** What waits past the lip of the abyss, as it goes for whoever comes down there (`design/abyss.ts`). */
export class Abyss {
    private watch = abyssUnwatched();
    private patience = anyPatience();
    private untilCall = 6;

    constructor(private readonly hooks: AbyssHooks) {}

    /** What goes on at the lip now, for it to be drawn. */
    get now(): Readonly<AbyssWatch> {
        return this.watch;
    }

    /** Whether the water has let go of the player, and they fall. */
    get hasLetGo(): boolean {
        const { state, fell } = this.watch;
        return state === 'falling' || (fell && (state === 'striking' || state === 'taken'));
    }

    /** Whether the player may soon be washed up on the shore, for it to be built meanwhile. */
    get mayTake(): boolean {
        const { state, insisted } = this.watch;
        return (state !== 'away' && state !== 'watched') || insisted > 0 || this.hush > 0;
    }

    /** How well the lamps round them burn, from 0 to 1. */
    get power(): number {
        return abyssPower(this.hush);
    }

    /** How far the dark closes in from the edges of the view, from 0 to 1. */
    get dread(): number {
        const { state, seconds } = this.watch;
        if (state === 'falling') return 0.5 * Math.min(1, seconds / 5);

        return state === 'striking' ? 0.5 : 0.4 * this.hush;
    }

    /** How far its coming shakes the eye, `seconds` into the dream, along x, y and z, in metres. */
    shakes(seconds: number): Vec3 {
        const { state, seconds: since } = this.watch;
        if (state !== 'striking') return [0, 0, 0];

        const hard = 0.035 * (since / abyssConfig.strikes) ** 2;
        return [Math.sin(seconds * 47) * hard, Math.sin(seconds * 61 + 1) * hard, Math.sin(seconds * 53 + 2) * hard];
    }

    private get hush(): number {
        return abyssHush(this.watch, this.patience);
    }

    update(deltaSeconds: number, { out, lip, under, pushes, follows }: AbyssPlace): void {
        const before = this.watch;
        const wasHushed = this.hush > 0;
        const short = out === undefined ? undefined : lip - out;
        this.watch = advanceAbyss(before, { deltaSeconds, short, under, pushes }, this.patience);
        const { state } = this.watch;
        if (state === 'striking' && before.state !== 'striking') this.hooks.strike(abyssConfig.strikes);
        if (state === 'taken' && before.state !== 'taken') this.hooks.take();
        if (this.hush > 0 && !wasHushed && state === 'watched') this.hooks.click();
        this.speak(deltaSeconds, out, lip, follows);
    }

    /** Forgets the player, once it has left them on the shore. */
    letGo(): void {
        this.watch = abyssUnwatched();
        this.patience = anyPatience();
    }

    /** Calls now and then, the more often the nearer they are, and never once it is about to come. */
    private speak(deltaSeconds: number, out: number | undefined, lip: number, follows: boolean): void {
        const { from, every } = abyssConfig.heard;
        const { state } = this.watch;
        if (out === undefined || out < from || this.hush > 0 || (state !== 'away' && state !== 'watched')) return;

        this.untilCall -= deltaSeconds;
        if (this.untilCall > 0) return;

        const far = Math.min(abyssDistance(out, lip), follows ? abyssConfig.follows : 1);
        this.untilCall = lerp(every[1], every[0], far) * anyWithin([0.75, 1.3]);
        this.hooks.call(far);
    }
}
