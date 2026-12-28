import { clamp, lerp } from '../shared/math';
import type { Vec2 } from '../types/geometry';
import type { MovementIntent } from './PlayerInput';

/** Whether the game is played on a phone or a tablet: what mainly points at its screen is a finger. */
export const isHandheld: boolean = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;

/** Whether it is an iPhone or an iPad, whose browsers are all Safari underneath. An iPad says it is a Mac. */
export const isAppleHandheld: boolean =
    isHandheld && /iPhone|iPad|iPod|Macintosh/.test(globalThis.navigator?.userAgent ?? '');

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
    /** From here on it walks at its full pace, and from `running` it runs. */
    reach: 50,
    running: 76,
    /** The share of the full pace it sets out at. */
    slowest: 0.35,
} as const;

/** What a thumb drawn `[dx, dy]` pixels from where it came down asks of the body. */
export const thumbIntent = ([dx, dy]: Vec2): Omit<MovementIntent, 'crouching'> => {
    const { still, reach, running, slowest } = thumbStick;
    const distance = Math.hypot(dx, dy);
    if (distance < still) return { forward: 0, strafe: 0, running: false };

    const pace = lerp(slowest, 1, clamp((distance - still) / (reach - still), 0, 1));
    return { forward: (-dy / distance) * pace, strafe: (dx / distance) * pace, running: distance >= running };
};
