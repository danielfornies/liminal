import type { Vec2 } from '../types/geometry';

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

/** Keyboard movement and pointer-locked mouse look on one element. */
export class PlayerInput {
    private readonly pressed = new Set<string>();
    private lookDelta: Vec2 = [0, 0];
    private readonly abort = new AbortController();
    /** Whether the player has asked to crouch, until they ask to stand. */
    private crouchWanted = false;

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
                if (event.code === crouchKey && !event.repeat && this.locked) this.crouchWanted = !this.crouchWanted;
            },
            { signal },
        );
        window.addEventListener('keyup', (event) => this.pressed.delete(event.code), { signal });
        window.addEventListener('blur', () => this.pressed.clear(), { signal });
        document.addEventListener('mousemove', (event) => this.onMouseMove(event), { signal });
    }

    get locked(): boolean {
        return this.driver !== undefined || document.pointerLockElement === this.element;
    }

    requestLock(): void {
        if (!this.driver) void this.element.requestPointerLock();
    }

    movement(): MovementIntent {
        if (this.driver) return this.driver();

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

    /** Mouse movement since the last call, in pixels. */
    consumeLook(): Vec2 {
        const delta = this.lookDelta;
        this.lookDelta = [0, 0];
        return delta;
    }

    dispose(): void {
        this.abort.abort();
    }

    private onMouseMove(event: MouseEvent): void {
        if (!this.locked) return;

        this.lookDelta[0] += event.movementX;
        this.lookDelta[1] += event.movementY;
    }
}
