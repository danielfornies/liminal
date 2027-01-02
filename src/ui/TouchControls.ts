import type { PlayerInput } from '../player/PlayerInput';
import { isTouched, thumbIntent, thumbStick } from '../player/touch';
import { distanceBetween } from '../shared/geometry';
import { clamp } from '../shared/math';
import type { Gait } from '../types/gait';
import type { Vec2 } from '../types/geometry';
import { element } from './dom';

export type TouchControlsActions = {
    /** Does what the prompt says. */
    use: () => void;
    toggleMap: () => void;
    /** The game is out of sight, behind another app or a locked screen. */
    putAway: () => void;
};

/** The share of the screen's width, from the left, where a thumb walks; anywhere else it looks. */
const walkingShare = 0.42;
/** How many pixels of the mouse a finger's pixel turns the view by. */
const lookGain = 2.4;
/** A finger that leaves the view this soon, in seconds, and this near where it came down, in pixels, has tapped it. */
const tap = { seconds: 0.28, pixels: 10 } as const;

/**
 * One finger on the view: where it came down, and when by the event's own clock, which a slow frame does not hold up, and
 * where it is now.
 */
type Finger = { id: number; from: Vec2; at: Vec2; since: number };

const icons = {
    pause: 'M9 6v12M15 6v12',
    map: 'M4 7l5-2 6 2 5-2v12l-5 2-6-2-5 2zM9 5v12M15 7v12',
    crouch: 'M6 9l6 6 6-6',
} as const;

const iconButton = (icon: keyof typeof icons, label: string, pressed: () => void): HTMLButtonElement => {
    const button = element('button', { className: icon, attributes: { type: 'button', 'aria-label': label } });
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[icon]}"/></svg>`;
    button.addEventListener('pointerdown', (event) => {
        event.stopPropagation();
        pressed();
    });
    return button;
};

/**
 * What a phone or a tablet has in place of keys and a mouse, over the view while the game is held by touch. A thumb on
 * the left walks from wherever it comes down, and jogs, then sprints, when drawn further; one on the right looks round, and
 * taps to do what the prompt says. Pause, the map and crouching are buttons.
 */
export class TouchControls {
    private readonly knob = element('div', { className: 'knob' });
    private readonly stick = element('div', { className: 'stick' }, [this.knob]);
    private readonly walkHint = element('p', {
        className: 'walk-hint',
        text: 'drag to walk, further to jog, all the way to sprint',
    });
    private readonly lookHint = element('p', { className: 'look-hint', text: 'drag to look, tap to open or sit' });
    private readonly crouchButton: HTMLButtonElement;
    private readonly root: HTMLDivElement;
    private free = false;
    private walker?: Finger;
    private gait: Gait = 'walking';
    private looker?: Finger;
    private wakeLock?: WakeLockSentinel;

    constructor(
        parent: HTMLElement,
        private readonly input: PlayerInput,
        private readonly actions: TouchControlsActions,
        signal: AbortSignal,
    ) {
        this.crouchButton = iconButton('crouch', 'Crouch or stand', () => input.toggleCrouch());
        this.root = element('div', { className: 'touch-controls' }, [
            this.walkHint,
            this.lookHint,
            this.stick,
            iconButton('map', 'Map', actions.toggleMap),
            iconButton('pause', 'Pause', () => input.releaseLock()),
            this.crouchButton,
        ]);
        this.root.style.setProperty('--reach', `${thumbStick.sprinting}px`);
        this.root.style.setProperty('--jogs-from', `${thumbStick.jogging}px`);
        this.root.addEventListener('pointerdown', (event) => this.land(event));
        this.root.addEventListener('pointermove', (event) => this.move(event));
        this.root.addEventListener('pointerup', (event) => this.lift(event, true));
        this.root.addEventListener('pointercancel', (event) => this.lift(event, false));
        this.root.addEventListener('contextmenu', (event) => event.preventDefault());
        // Or a thumb by the edge of the screen turns the browser back a page, and a second tap zooms in.
        this.root.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
        document.addEventListener(
            'visibilitychange',
            () => {
                if (document.hidden && isTouched()) actions.putAway();
            },
            { signal },
        );
        signal.addEventListener('abort', () => void this.wakeLock?.release());
        parent.append(this.root);
    }

    /** Shows the controls while the game is held by touch, and keeps the screen from going dark under a still player. */
    set held(held: boolean) {
        this.root.classList.toggle('held', held);
        this.walker = undefined;
        this.looker = undefined;
        this.gait = 'walking';
        this.stick.classList.remove('visible', 'jogging', 'sprinting');
        if (held) void this.stayAwake();
        else void this.wakeLock?.release();
    }

    /** Shows how the player is: `free` to walk and look, rather than in bed, and `crouching`. */
    show({ free, crouching }: { free: boolean; crouching: boolean }): void {
        this.free = free;
        this.root.classList.toggle('free', free);
        this.crouchButton.classList.toggle('down', crouching);
    }

    private async stayAwake(): Promise<void> {
        const wakeLock = await navigator.wakeLock?.request('screen').catch(() => undefined);
        if (this.input.heldByTouch) this.wakeLock = wakeLock;
        else void wakeLock?.release();
    }

    private land({ pointerId, clientX, clientY, timeStamp }: PointerEvent): void {
        const finger: Finger = {
            id: pointerId,
            from: [clientX, clientY],
            at: [clientX, clientY],
            since: timeStamp,
        };
        if (clientX < window.innerWidth * walkingShare) {
            if (this.walker) return;

            this.walker = finger;
            this.stick.style.translate = `${clientX}px ${clientY}px`;
            this.knob.style.translate = '0px 0px';
            this.stick.classList.add('visible');
        } else if (this.looker) return;
        else this.looker = finger;
        this.root.setPointerCapture(pointerId);
    }

    private move({ pointerId, clientX, clientY, timeStamp }: PointerEvent): void {
        if (pointerId === this.walker?.id) {
            const { from } = this.walker;
            this.walk([clientX - from[0], clientY - from[1]]);
        }
        if (pointerId === this.looker?.id) {
            const { at } = this.looker;
            this.input.turn([(clientX - at[0]) * lookGain, (clientY - at[1]) * lookGain]);
            this.looker.at = [clientX, clientY];
            if (this.free && !this.isTap(this.looker, timeStamp)) this.lookHint.classList.add('learnt');
        }
    }

    private walk([dx, dy]: Vec2): void {
        const intent = thumbIntent([dx, dy], this.gait);
        this.gait = intent.gait;
        this.input.steer(intent);
        const drawn = clamp(thumbStick.sprinting / Math.max(1, Math.hypot(dx, dy)), 0, 1);
        this.knob.style.translate = `${dx * drawn}px ${dy * drawn}px`;
        this.stick.classList.toggle('jogging', intent.gait === 'jogging');
        this.stick.classList.toggle('sprinting', intent.gait === 'sprinting');
        if (this.free && (intent.forward || intent.strafe)) this.walkHint.classList.add('learnt');
    }

    private lift({ pointerId, timeStamp }: PointerEvent, isDone: boolean): void {
        if (pointerId === this.walker?.id) {
            this.walker = undefined;
            this.gait = 'walking';
            this.input.steer();
            this.stick.classList.remove('visible', 'jogging', 'sprinting');
        }
        if (pointerId !== this.looker?.id) return;

        const isTap = isDone && this.isTap(this.looker, timeStamp);
        this.looker = undefined;
        if (isTap) this.actions.use();
    }

    private isTap({ from, at, since }: Finger, now: number): boolean {
        const isNear = distanceBetween(from, at) < tap.pixels;
        return isNear && now - since < tap.seconds * 1000;
    }
}
