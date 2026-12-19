import type { NoiseBank } from './soundBeds';
import { noiseBurst, type Output } from './soundEvents';

const randomBetween = (low: number, high: number) => low + Math.random() * (high - low);

/** A breathy "hah": a low buzz of the throat through the open mouth, faint under the rush of air. */
const voiced = (
    context: AudioContext,
    output: Output,
    sound: { pitch: number; seconds: number; level: number; delay: number },
): void => {
    const start = context.currentTime + sound.delay;
    const throat = context.createOscillator();
    throat.type = 'sawtooth';
    throat.frequency.setValueAtTime(sound.pitch, start);
    throat.frequency.linearRampToValueAtTime(sound.pitch * 0.8, start + sound.seconds);
    const mouth = context.createBiquadFilter();
    mouth.type = 'bandpass';
    mouth.frequency.value = randomBetween(750, 950);
    mouth.Q.value = 3;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(sound.level, start + sound.seconds * 0.2);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + sound.seconds);
    throat.connect(mouth).connect(envelope);
    output(envelope, 0.12, 0);
    throat.start(start);
    throat.stop(start + sound.seconds + 0.02);
};

/**
 * The player's own gasping after running too long: quick, ragged breaths in and out of the mouth that
 * slow and quieten over about `seconds` as the body gets its breath back.
 */
export const gasping = (context: AudioContext, output: Output, noise: NoiseBank, seconds: number): void => {
    let delay = 0;
    while (delay < seconds) {
        const spent = delay / seconds;
        const strength = 1 - 0.55 * spent;
        const inhale = randomBetween(0.22, 0.32) * (1 + 0.6 * spent);
        noiseBurst(context, output, noise, {
            frequency: randomBetween(1800, 2400),
            q: 1.1,
            seconds: inhale,
            attack: inhale * 0.55,
            level: 0.11 * strength,
            reverb: 0.12,
            pan: 0,
            delay,
        });
        const exhale = randomBetween(0.3, 0.42) * (1 + 0.8 * spent);
        const out = delay + inhale + randomBetween(0.02, 0.06);
        noiseBurst(context, output, noise, {
            frequency: randomBetween(800, 1100),
            q: 0.9,
            seconds: exhale,
            attack: exhale * 0.15,
            level: 0.13 * strength,
            reverb: 0.12,
            pan: 0,
            delay: out,
        });
        if (Math.random() < 0.7 - 0.5 * spent)
            voiced(context, output, {
                pitch: randomBetween(130, 170),
                seconds: exhale * 0.8,
                level: 0.025 * strength,
                delay: out,
            });
        delay = out + exhale + randomBetween(0.05, 0.15) + 0.6 * spent;
    }
};
