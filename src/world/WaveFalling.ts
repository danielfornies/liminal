import {
    advanceWaveFall,
    heartbeatsUnder,
    type UnderTheWave,
    type WaveFall,
    waveFallConfig,
    waveHanging,
} from '../design/waveFall';
import { lerp, smoothstep } from '../shared/math';
import type { Vec3 } from '../types/geometry';

export type WaveFallingHooks = {
    /** It goes over whoever is out of its reach, for so many seconds. */
    pass: (seconds: number) => void;
    /** Its crest comes down over whoever is not, strikes them, and once they have been under it long enough it has them. */
    breaks: () => void;
    strikes: () => void;
    take: () => void;
    /** It is gone, and never hangs over a shore of this dream again. */
    gone: () => void;
};

/** The great wave, as it comes in over the last shore of a creepy dream (`design/waveFall.ts`). */
export class WaveFalling {
    private fall: WaveFall;

    constructor(
        isOver: boolean,
        private readonly hooks: WaveFallingHooks,
    ) {
        this.fall = isOver ? { ...waveHanging(), state: 'over', come: 1 } : waveHanging();
    }

    /** How far it has come, from 0 to 1. */
    get come(): number {
        return this.fall.come;
    }

    get isOver(): boolean {
        return this.fall.state === 'over' || this.fall.state === 'passes';
    }

    /** Whether it is on its way in, or over them already. */
    get isComing(): boolean {
        return this.fall.state !== 'hangs' && this.fall.state !== 'over';
    }

    /** How far its crest has come down over them, from 0 where it hangs out over the beach to 1, shut. */
    get closes(): number {
        const { state, come } = this.fall;
        const { from, closed } = waveFallConfig.begins;
        if (state === 'under') return 1;
        if (state === 'comes') return closed * smoothstep(from, 1, come);

        return state === 'breaks' ? lerp(closed, 1, this.broken) : 0;
    }

    /** How far through its breaking it is, from 0 to 1. */
    private get broken(): number {
        return Math.min(1, this.fall.seconds / waveFallConfig.breaks);
    }

    /** Whether it is about to strike: all of it is quiet then. */
    get isQuiet(): boolean {
        const { breaks, quiet } = waveFallConfig;
        return this.fall.state === 'breaks' && this.fall.seconds > breaks - quiet;
    }

    /** How long they have been under it, in seconds; none before. */
    get underFor(): number | undefined {
        return this.fall.state === 'under' ? this.fall.seconds : undefined;
    }

    /** How hard their heart beats this moment while they are under it, from 0 to 1. */
    get pulse(): number {
        const now = this.underFor ?? 0;
        const since = now - (heartbeatsUnder.findLast((beat) => beat <= now) ?? Number.NEGATIVE_INFINITY);
        return Math.exp(-since * 5);
    }

    /** What is left to see by, from 1 down to nearly nothing. */
    get light(): number {
        const [over, shut] = waveFallConfig.gloom;
        const { state, come } = this.fall;
        if (state !== 'comes' && state !== 'breaks') return 1;

        return state === 'comes' ? lerp(1, over, smoothstep(0.25, 0.85, come)) : lerp(over, shut, this.broken ** 1.5);
    }

    /** How well the lamps round them burn, from 0 to 1: they fail as it goes over, and come back by fits. */
    get power(): number {
        if (this.fall.state === 'breaks') return Math.sin(this.fall.seconds * 23) > this.broken * 2.4 - 1 ? 1 : 0;
        if (this.fall.state !== 'passes') return 1;

        const through = this.fall.seconds / waveFallConfig.passes;
        const flicker = Math.sin(this.fall.seconds * 31) * Math.sin(this.fall.seconds * 7.3) > 0.2 ? 0.5 : 0;
        return through < 0.72
            ? 0.06 + flicker * 0.3 * through
            : Math.min(1, lerp(0.2, 1, (through - 0.72) / 0.28) + flicker);
    }

    /** How far the dark closes in from the edges of the view, from 0 to 1. */
    get dread(): number {
        const { state, come } = this.fall;
        if (state === 'comes') return 0.42 * come;
        if (state === 'breaks') return lerp(0.42, 1, this.broken);

        return state === 'passes' ? 0.45 * this.weight : 0;
    }

    /** How near it is heard to be, from 0 to 1. */
    get roar(): number {
        const { state, come } = this.fall;
        if (state === 'comes' || state === 'breaks') return come;

        return state === 'passes' ? this.weight : 0;
    }

    /** How hard it lies on whatever they are in, as it goes over: it comes on at once and is long in going. */
    private get weight(): number {
        const through = this.fall.seconds / waveFallConfig.passes;
        return smoothstep(0, 0.12, through) * (1 - smoothstep(0.45, 1, through));
    }

    /** How far its weight shakes the eye, `seconds` into the dream, along x, y and z, in metres. */
    shakes(seconds: number): Vec3 {
        const [coming, breaking] = waveFallConfig.shakes;
        const hard = this.fall.state === 'breaks' ? lerp(coming, breaking, this.broken) : coming * this.roar ** 2;
        if (hard < 1e-5) return [0, 0, 0];

        return [Math.sin(seconds * 33) * hard, Math.sin(seconds * 47 + 1) * hard, Math.sin(seconds * 39 + 2) * hard];
    }

    update(under: UnderTheWave): void {
        const { state } = this.fall;
        this.fall = advanceWaveFall(this.fall, under);
        const now = this.fall.state;
        if (now === state) return;

        if (now === 'breaks') this.hooks.breaks();
        if (now === 'passes') this.hooks.pass(waveFallConfig.passes);
        if (now === 'under') this.hooks.strikes();
        if (now === 'over') (state === 'under' ? this.hooks.take : this.hooks.gone)();
    }
}
