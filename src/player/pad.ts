import { clamp, lerp } from '../shared/math';
import type { Gait } from '../types/gait';
import type { Vec2 } from '../types/geometry';
import type { SteeredIntent } from './PlayerInput';

/** The buttons the game listens to, by their place in a pad of the usual layout. */
export const padButtons = {
    use: 0,
    crouch: 1,
    useToo: 2,
    map: 3,
    leftShoulder: 4,
    rightShoulder: 5,
    leftTrigger: 6,
    rightTrigger: 7,
    mapToo: 8,
    pause: 9,
    leftStick: 10,
    up: 12,
    down: 13,
    left: 14,
    right: 15,
} as const;

export type PadButton = keyof typeof padButtons;

/** Any of them held has the body sprint. */
export const sprintButtons = ['leftShoulder', 'rightShoulder', 'leftTrigger', 'rightTrigger'] as const;

/** What is printed on the buttons the game names, by whose pad it is. Every maker but Sony prints letters. */
const labels = {
    letters: { use: 'A', crouch: 'B' },
    shapes: { use: '✕', crouch: '○' },
} as const;

/** Sony's number as a maker, and the names its pads go by. */
const shapedPads = /054c|dualshock|dualsense|playstation/i;

let padded = false;
let printed: keyof typeof labels = 'letters';

/** Whether the player's hands were last on a gamepad rather than on keys, a mouse or the screen. */
export const isPadded = (): boolean => padded;

/** Notes where the player's hands are, for {@link isPadded}. The page's root carries it as a class, for the styles. */
export const notePadded = (pad: Pick<Gamepad, 'id'> | undefined): void => {
    padded = pad !== undefined;
    if (pad) printed = shapedPads.test(pad.id) ? 'shapes' : 'letters';
    document.documentElement.classList.toggle('padded', padded);
};

/** What the pad in the player's hands has printed on a button. */
export const padLabel = (button: keyof (typeof labels)[typeof printed]): string => labels[printed][button];

/** How the sticks answer, as shares of the way to their edge. */
export const padSticks = {
    /** A stick let go of never rests quite in the middle. */
    still: 0.18,
    /** From here on a stick is at its edge, which few reach all the way round. */
    edge: 0.95,
    /** The share of the full pace the body sets out at. */
    slowest: 0.3,
    /** Radians a second the view turns by with the stick at its edge, round and up or down. */
    turning: [2.9, 1.9],
    /** Above 1, a stick drawn a little turns the view finely. */
    fineness: 2,
} as const;

/** How far a stick is drawn, from 0 to 1, past where it rests. */
const drawnBy = ([x, y]: Vec2): number =>
    clamp((Math.hypot(x, y) - padSticks.still) / (padSticks.edge - padSticks.still), 0, 1);

/** What the left stick at `[x, y]`, y down, asks of the body. */
export const padWalk = ([x, y]: Vec2, gait: Gait): SteeredIntent => {
    const drawn = drawnBy([x, y]);
    if (!drawn) return { forward: 0, strafe: 0, gait: 'walking' };

    const distance = Math.hypot(x, y);
    const pace = lerp(padSticks.slowest, 1, drawn);
    return { forward: (-y / distance) * pace, strafe: (x / distance) * pace, gait };
};

/** How far the right stick at `[x, y]` turns the view in `seconds`, in radians round and down. */
export const padLook = ([x, y]: Vec2, seconds: number): Vec2 => {
    const drawn = drawnBy([x, y]);
    if (!drawn) return [0, 0];

    const quickness = (drawn ** padSticks.fineness * seconds) / Math.hypot(x, y);
    return [x * quickness * padSticks.turning[0], y * quickness * padSticks.turning[1]];
};
