import { clamp, lerp } from '../shared/math';
import type { PlayerSounds } from './playerSounds';
import type { Output } from './soundEvents';

/**
 * How the player's breathing follows how out of breath they are (`breathlessness` in `Stamina`). Each pair
 * is its value just heard and winded.
 */
const breathingVoice = {
    /** Breathing is heard from this far out of breath; below it the body breathes unheard. */
    heardFrom: 0.3,
    /** From here the deep breaths start giving way to panting, and past `pantingFully` only panting is left. */
    pantingFrom: 0.5,
    pantingFully: 0.85,
    level: [0.05, 0.32],
    /** A breath plays slower and lower when just heard, quicker winded. */
    rate: [0.9, 1.06],
    /** Seconds of stillness after each breath. */
    pause: [0.9, 0.05],
    /** The lowpass, in hertz: through the nose at first, through the open mouth winded. */
    brightness: [2400, 14_000],
    reverb: 0.12,
} as const;

/**
 * The player's own breathing, heard only once running begins to tell: deep breaths at first, quickening into
 * panting as the run goes on and gasping when winded, then slowing and fading as the body gets its breath back.
 */
export class Breathing {
    private nextBreath = 0;

    constructor(
        private readonly context: AudioContext,
        private readonly output: Output,
        private readonly sounds: PlayerSounds,
    ) {}

    /** Follows how out of breath the body is, from 0 to 1, starting the next breath when its time comes. */
    update(breathlessness: number): void {
        const now = this.context.currentTime;
        const { heardFrom, pantingFrom, pantingFully, level, rate, pause, brightness, reverb } = breathingVoice;
        if (breathlessness < heardFrom || now < this.nextBreath) return;

        const strain = clamp((breathlessness - heardFrom) / (1 - heardFrom), 0, 1);
        const panting = Math.random() < clamp((breathlessness - pantingFrom) / (pantingFully - pantingFrom), 0, 1);
        const take = this.sounds.pick(panting ? 'panting' : 'breathing');
        if (!take) return;

        const speed = lerp(rate[0], rate[1], strain) * lerp(0.97, 1.03, Math.random());
        this.sounds.play(take, this.output, {
            rate: speed,
            level: lerp(level[0], level[1], strain) * lerp(0.85, 1.1, Math.random()),
            brightness: lerp(brightness[0], brightness[1], strain),
            pan: 0,
            reverb,
        });
        this.nextBreath =
            now + take.duration / speed + lerp(pause[0], pause[1], strain) * lerp(0.7, 1.3, Math.random());
    }
}
