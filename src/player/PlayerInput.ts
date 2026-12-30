import type { Vec2 } from '../types/geometry';
import { isPadded } from './pad';
import { isTouched } from './touch';

/** What the player is asking for this frame; axes run from -1 to 1. */
export type MovementIntent = { forward: number; strafe: number; running: boolean; crouching: boolean };

const movementKeys = {
    forward: ['KeyW', 'ArrowUp'],
    back: ['KeyS', 'ArrowDown'],
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    run: ['ShiftLeft', 'ShiftRight'],
} as const;

/** Pressed once to crouch, and again to stand. */
const crouchKey = 'KeyC';

const stillThumb = { forward: 0, strafe: 0, running: false } as const satisfies Omit<MovementIntent, 'crouching'>;

/**
 * The player's hands on the game: keys and a pointer-locked mouse on one element, thumbs on its touch controls
 * (`ui/TouchControls.ts`), or a gamepad (`ui/PadControls.ts`). The last two hold the game without a pointer to lock.
 */
export class PlayerInput {
    private readonly pressed = new Set<string>();
    private lookDelta: Vec2 = [0, 0];
    private readonly abort = new AbortController();
    /** Whether the player has asked to crouch, until they ask to stand. */
    private crouchWanted = false;
    /** What holds the game, if no locked pointer does. */
    private heldBy?: 'thumbs' | 'pad';
    private thumb: Omit<MovementIntent, 'crouching'> = stillThumb;
    /** Hears the player take hold of the game or let go of it. */
    onLockChange?: () => void;

    /** @param driver Walks in the player's place, with no hand on the keys or the mouse and no pointer to lock. */
    constructor(
        private readonly element: HTMLElement,
        private readonly driver?: () => MovementIntent,
    ) {
        const { signal } = this.abort;
        window.addEventListener(
            'keydown',
            (event) => {
                this.pressed.add(event.code);
                if (event.code === crouchKey && !event.repeat && this.locked) this.toggleCrouch();
                // The browser lets go of a locked pointer by itself, except in full screen (`ui/fullScreen.ts`).
                if (event.code === 'Escape') this.releaseLock();
            },
            { signal },
        );
        window.addEventListener('keyup', (event) => this.pressed.delete(event.code), { signal });
        window.addEventListener('blur', () => this.pressed.clear(), { signal });
        document.addEventListener('mousemove', (event) => this.onMouseMove(event), { signal });
        document.addEventListener(
            'pointerlockchange',
            () => {
                // A mouse has taken over from a pad.
                if (document.pointerLockElement === this.element) this.heldBy = undefined;
                this.onLockChange?.();
            },
            { signal },
        );
    }

    /** Whether the player holds the game, and it goes on; let go of, it is paused. */
    get locked(): boolean {
        return this.driver !== undefined || this.heldBy !== undefined || document.pointerLockElement === this.element;
    }

    /** Whether the player holds the game by its touch controls. */
    get heldByTouch(): boolean {
        return this.heldBy === 'thumbs';
    }

    /** Whether the player holds the game by a gamepad alone, with no pointer locked. */
    get heldByPad(): boolean {
        return this.heldBy === 'pad';
    }

    /** Takes hold of the game, by touch where a finger asked for it or the browser has no pointer to lock, or by a pad. */
    requestLock(): void {
        const byPad = isPadded();
        if (this.driver || (this.locked && (byPad || !this.heldByPad))) return;

        if (!byPad && !isTouched() && 'requestPointerLock' in this.element) {
            void this.element.requestPointerLock();
            return;
        }
        this.heldBy = byPad ? 'pad' : 'thumbs';
        this.onLockChange?.();
    }

    /** Lets go of the game, which pauses it. */
    releaseLock(): void {
        if (!this.heldBy) {
            document.exitPointerLock?.();
            return;
        }
        this.heldBy = undefined;
        this.thumb = stillThumb;
        this.onLockChange?.();
    }

    /** Has a thumb or a stick walk the body, until told otherwise; nothing asks it to stand. */
    steer(thumb: Omit<MovementIntent, 'crouching'> = stillThumb): void {
        this.thumb = thumb;
    }

    /** Turns the view as the mouse does moving `[dx, dy]` pixels. */
    turn([dx, dy]: Vec2): void {
        this.lookDelta[0] += dx;
        this.lookDelta[1] += dy;
    }

    toggleCrouch(): void {
        this.crouchWanted = !this.crouchWanted;
    }

    movement(): MovementIntent {
        if (this.driver) return this.driver();
        if (this.thumb.forward || this.thumb.strafe) return { ...this.thumb, crouching: this.crouchWanted };

        const held = (codes: readonly string[]) => (codes.some((code) => this.pressed.has(code)) ? 1 : 0);
        return {
            forward: held(movementKeys.forward) - held(movementKeys.back),
            strafe: held(movementKeys.right) - held(movementKeys.left),
            running: held(movementKeys.run) === 1,
            crouching: this.crouchWanted,
        };
    }

    /** Lets go of the wish to crouch, as breaking into a run does. */
    standUp(): void {
        this.crouchWanted = false;
    }

    /** How far the mouse or a finger has turned the view since the last call, in pixels of the mouse. */
    consumeLook(): Vec2 {
        const delta = this.lookDelta;
        this.lookDelta = [0, 0];
        return delta;
    }

    dispose(): void {
        this.abort.abort();
    }

    private onMouseMove(event: MouseEvent): void {
        if (this.locked && !this.heldBy) this.turn([event.movementX, event.movementY]);
    }
}
