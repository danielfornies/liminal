import { lookRadiansPerPixel } from '../player/PlayerController';
import type { PlayerInput } from '../player/PlayerInput';
import {
    isPadded,
    notePadded,
    type PadButton,
    padButtons,
    padLook,
    padSticks,
    padWalk,
    sprintButtons,
} from '../player/pad';
import { typedKeys } from '../shared/objects';
import type { Vec2 } from '../types/geometry';
import { type Heading, nextIn } from './focusTravel';

/** What a pad can do in the world being walked. */
export type PadHands = {
    input: PlayerInput;
    /** Does what the prompt says. */
    use: () => void;
    toggleMap: () => void;
};

/** How long a stick or an arrow is held, in milliseconds, before the choice moves on by itself, and then how often. */
const repeating = { after: 420, every: 130 } as const;
/** How far a stick is drawn before it moves the choice on a card. */
const choosingReach = 0.55;
/** Pixels a second the right stick scrolls a gallery by. */
const scrollSpeed = 1100;
/** A frame longer than this, in seconds, turns the view no further. */
const longestFrame = 0.1;
/** How far a mouse on the desk may drift, in pixels, before the hands count as back on it. */
const mouseDrift = 4;

const canBeChosen = 'button:not([disabled]):not([tabindex="-1"]), input:not([disabled])';

/** The card in front, or the gallery or the question laid over it. */
const frontmost = (): Element | undefined => {
    const [card] = [...document.querySelectorAll('.title-screen:not(.hidden):not([hidden])')].reverse();
    return card?.querySelector('.gallery:not([hidden])') ?? card;
};

const choicesIn = (front: Element): HTMLElement[] =>
    [...front.querySelectorAll<HTMLElement>(canBeChosen)].filter((choice) => choice.offsetParent !== null);

const choose = (choice: HTMLElement | undefined): void => {
    // A browser rings only what a keyboard chose, unless told.
    choice?.focus({ focusVisible: true } as FocusOptions);
    choice?.scrollIntoView({ block: 'nearest' });
};

/**
 * A gamepad in place of keys and a mouse, everywhere in the game: its sticks walk and look, and on the cards they move
 * the choice. It is read once a frame, from when the first one is plugged in or pressed.
 */
export class PadControls {
    private readonly down = new Set<PadButton>();
    /** Whether a press of the left stick has set the body jogging, until it stands, crouches or is told again. */
    private jogs = false;
    private lastFrame = 0;
    private isListening = false;
    private travel?: { heading: Heading; next: number };
    private wakeLock?: Promise<WakeLockSentinel | undefined>;

    /** @param hands What the pad can do in the world being walked, if there is one. */
    constructor(private readonly hands: () => PadHands | undefined) {
        const listen = () => {
            if (this.isListening) return;

            this.isListening = true;
            requestAnimationFrame(this.frame);
        };
        addEventListener('gamepadconnected', listen);
        const letGo = () => isPadded() && notePadded(undefined);
        addEventListener('keydown', ({ isTrusted }) => isTrusted && letGo(), { capture: true });
        addEventListener('pointerdown', letGo, { capture: true });
        addEventListener('mousemove', ({ movementX, movementY }) => {
            if (Math.abs(movementX) + Math.abs(movementY) > mouseDrift) letGo();
        });
        addEventListener('blur', () => {
            const input = this.hands()?.input;
            if (input?.heldByPad) input.releaseLock();
        });
    }

    private readonly frame = (now: number): void => {
        const pads = navigator.getGamepads().filter((pad) => pad?.connected && pad.mapping === 'standard');
        if (!pads.length) {
            this.isListening = false;
            this.hands()?.input.steer();
            return;
        }
        requestAnimationFrame(this.frame);
        const seconds = Math.min(longestFrame, (now - this.lastFrame) / 1000);
        this.lastFrame = now;
        if (!document.hasFocus()) return;

        const pad = pads.find((pad) => pad && isInUse(pad));
        if (pad && !isPadded()) notePadded(pad);
        if (!isPadded()) return;

        this.read(pad ?? pads[0], now, seconds);
        this.stayAwake(!!this.hands()?.input.locked);
    };

    private read(pad: Gamepad | null, now: number, seconds: number): void {
        if (!pad) return;

        const pressed = typedKeys(padButtons).filter((button) => {
            const isDown = pad.buttons[padButtons[button]]?.pressed ?? false;
            const isNew = isDown && !this.down.has(button);
            if (isDown) this.down.add(button);
            else this.down.delete(button);
            return isNew;
        });
        const [leftX = 0, leftY = 0, rightX = 0, rightY = 0] = pad.axes;
        const hands = this.hands();
        if (hands?.input.locked) this.walk(hands, pressed, [leftX, leftY], [rightX, rightY], seconds);
        else this.choose(pressed, [leftX, leftY], rightY, now, seconds);
    }

    private walk(hands: PadHands, pressed: PadButton[], left: Vec2, right: Vec2, seconds: number): void {
        const { input } = hands;
        if (pressed.includes('leftStick')) {
            this.jogs = !this.jogs;
            if (this.jogs) input.standUp();
        }
        if (pressed.includes('crouch')) this.jogs = false;
        const sprints = sprintButtons.some((button) => this.down.has(button));
        const intent = padWalk(left, sprints ? 'sprinting' : this.jogs ? 'jogging' : 'walking');
        if (!intent.forward && !intent.strafe) this.jogs = false;
        input.steer(intent);
        const [round, down] = padLook(right, seconds);
        if (round || down) input.turn([round / lookRadiansPerPixel, down / lookRadiansPerPixel]);

        if (pressed.includes('use') || pressed.includes('useToo')) hands.use();
        if (pressed.includes('crouch')) input.toggleCrouch();
        if (pressed.includes('map') || pressed.includes('mapToo')) hands.toggleMap();
        if (pressed.includes('pause')) {
            input.steer();
            input.releaseLock();
        }
    }

    private choose(pressed: PadButton[], left: Vec2, scroll: number, now: number, seconds: number): void {
        const front = frontmost();
        if (!front) return;

        if (Math.abs(scroll) > padSticks.still)
            front.querySelector('.grid')?.scrollBy(0, scroll * scrollSpeed * seconds);
        this.travelOn(front, this.headingOf(left), now);
        const chosen = document.activeElement;
        if (pressed.includes('use') || pressed.includes('useToo')) {
            if (chosen instanceof HTMLElement && front.contains(chosen)) chosen.click();
            else choose(choicesIn(front)[0]);
        }
        if (pressed.includes('crouch')) this.goBack(front);
        // The way in, from wherever on the card the choice stands.
        if (pressed.includes('pause') && !front.matches('.gallery'))
            choicesIn(front)
                .find((choice) => choice.closest('.buttons'))
                ?.click();
    }

    private goBack(front: Element): void {
        if (front.matches('.gallery')) {
            const back = front.querySelector<HTMLElement>('header .back:not([hidden])');
            if (back) back.click();
            else front.querySelector<HTMLElement>('header .close')?.click();
            return;
        }
        choicesIn(front)
            .find(({ dataset }) => dataset.goesBack !== undefined)
            ?.click();
    }

    private headingOf([x, y]: Vec2): Heading | undefined {
        const held = (['up', 'down', 'left', 'right'] as const).find((heading) => this.down.has(heading));
        if (held) return held;
        if (Math.hypot(x, y) < choosingReach) return undefined;
        if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left';
        return y > 0 ? 'down' : 'up';
    }

    /** Moves the choice on, at once and then again and again while the stick or the arrow is held. */
    private travelOn(front: Element, heading: Heading | undefined, now: number): void {
        if (!heading) {
            this.travel = undefined;
            return;
        }
        const isHeld = this.travel?.heading === heading;
        if (this.travel && isHeld && now < this.travel.next) return;

        this.travel = { heading, next: now + (isHeld ? repeating.every : repeating.after) };
        const choices = choicesIn(front);
        const { activeElement } = document;
        if (!(activeElement instanceof HTMLElement) || !choices.includes(activeElement)) {
            choose(choices[0]);
            return;
        }
        // A dial turns under the arrows that lie along it.
        if (activeElement.matches('.preset') && (heading === 'left' || heading === 'right')) {
            const key = heading === 'left' ? 'ArrowLeft' : 'ArrowRight';
            activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
            return;
        }
        const next = nextIn(
            heading,
            activeElement.getBoundingClientRect(),
            choices.map((choice) => choice.getBoundingClientRect()),
        );
        if (next !== undefined) choose(choices[next]);
    }

    /** Keeps the screen lit while a pad walks: to the computer, nobody is at its keys. */
    private stayAwake(isWalking: boolean): void {
        if (isWalking === !!this.wakeLock) return;

        const { wakeLock } = this;
        this.wakeLock = isWalking ? navigator.wakeLock?.request('screen').catch(() => undefined) : undefined;
        void wakeLock?.then((lock) => lock?.release());
    }
}

/** Whether anything of a pad is held or drawn. */
const isInUse = ({ buttons, axes }: Gamepad): boolean =>
    buttons.some(({ pressed }) => pressed) || axes.slice(0, 4).some((axis) => Math.abs(axis) > choosingReach / 2);
