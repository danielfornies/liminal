import { clamp, lerp } from '../shared/math';
import type { Gait } from '../types/gait';
import type { Vec2 } from '../types/geometry';
import type { SteeredIntent } from './PlayerInput';

/** Whether the game is played on a phone or a tablet: what mainly points at its screen is a finger. */
export const isHandheld: boolean = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;

let touched = isHandheld;

/**
 * Whether the page was last pointed at with a finger or a pen rather than a mouse. A tablet with a mouse and a laptop
 * with a touch screen go from one to the other, and the page's root carries it as a class, for the styles.
 */
export const isTouched = (): boolean => touched;

/** Keeps {@link isTouched} true to whatever points at the page, for as long as the page is open. */
export const watchTouch = (): void => {
    const note = (isFinger: boolean) => {
        touched = isFinger;
        document.documentElement.classList.toggle('touched', touched);
    };
    note(isHandheld);
    window.addEventListener('pointerdown', ({ pointerType }) => note(pointerType !== 'mouse'), { capture: true });
};

/** How the thumb walks, in CSS pixels from where it came down. */
export const thumbStick = {
    /** Nearer than this the body stands. */
    still: 8,
    /** From here on it walks at its full pace, from `jogging` it jogs, and from `sprinting` it sprints. */
    reach: 40,
    jogging: 56,
    sprinting: 96,
    /** A thumb resting on the border keeps the gait it has, until it is drawn back this far past it. */
    sticks: 7,
    /** The share of the full pace it sets out at. */
    slowest: 0.35,
} as const;

/** The gait a thumb drawn so far asks for, where it asked for `before`. */
const thumbGait = (distance: number, before: Gait): Gait => {
    const { jogging, sprinting, sticks } = thumbStick;
    if (distance >= sprinting - (before === 'sprinting' ? sticks : 0)) return 'sprinting';

    return distance >= jogging - (before === 'walking' ? 0 : sticks) ? 'jogging' : 'walking';
};

/** What a thumb drawn `[dx, dy]` pixels from where it came down asks of the body, where it asked for the gait `before`. */
export const thumbIntent = ([dx, dy]: Vec2, before: Gait = 'walking'): SteeredIntent => {
    const { still, reach, slowest } = thumbStick;
    const distance = Math.hypot(dx, dy);
    if (distance < still) return { forward: 0, strafe: 0, gait: 'walking' };

    const pace = lerp(slowest, 1, clamp((distance - still) / (reach - still), 0, 1));
    return { forward: (-dy / distance) * pace, strafe: (dx / distance) * pace, gait: thumbGait(distance, before) };
};
