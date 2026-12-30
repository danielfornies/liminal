import { advanceWaveFall, type UnderTheWave, type WaveFall, waveFallConfig, waveHanging } from '../design/waveFall';
import { lerp, smoothstep } from '../shared/math';
import type { Vec3 } from '../types/geometry';

export type WaveFallingHooks = {
    /** It goes over whoever is out of its reach, for so many seconds. */
    pass: (seconds: number) => void;
    /** It breaks over whoever is not, and after that it has them. */
    breaks: () => void;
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

    /** How well the lamps round them burn, from 0 to 1: they fail as it goes over, and come back by fits. */
    get power(): number {
        if (this.fall.state !== 'passes') return 1;

        const through = this.fall.seconds / waveFallConfig.passes;
        const flicker = Math.sin(this.fall.seconds * 31) * Math.sin(this.fall.seconds * 7.3) > 0.2 ? 0.5 : 0;
        return through < 0.72
            ? 0.06 + flicker * 0.3 * through
            : Math.min(1, lerp(0.2, 1, (through - 0.72) / 0.28) + flicker);
    }

    /** How far the dark closes in from the edges of the view, from 0 to 1. */
    get dread(): number {
        const { state, come, seconds } = this.fall;
        if (state === 'comes') return 0.42 * come;
        if (state === 'breaks') return lerp(0.42, 1, seconds / waveFallConfig.breaks);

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
        const hard = waveFallConfig.shakes * (this.fall.state === 'comes' ? this.roar ** 2 * 0.5 : this.roar);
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
        if (now === 'over') (state === 'breaks' ? this.hooks.take : this.hooks.gone)();
    }
}
