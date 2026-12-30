import { isPadded, padLabel } from '../player/pad';
import { isTouched } from '../player/touch';
import { element } from './dom';

/** What the player presses for each thing the prompt may offer. */
const keys = { use: 'E', crouch: 'C' } as const;

/**
 * A quiet hint under the centre of the view: what pressing E would do to the door in front of you, or that
 * C would let you duck under the low ceiling ahead. Under a finger it says to tap, and can be pressed itself; with a
 * gamepad it names the button.
 */
export class Prompt {
    private readonly root = element('div', { className: 'prompt' });
    private shown?: string;

    /** @param pressed Does what the hint says. */
    constructor(parent: HTMLElement, pressed: () => void) {
        // Not a click, which a browser gives only the first of two fingers: the other thumb may be walking.
        this.root.addEventListener('pointerdown', pressed);
        parent.append(this.root);
    }

    /** Shows `action`, such as "open", beside what to press for it, or hides the hint when there is none. */
    show(action: string | undefined, pressed: keyof typeof keys = 'use'): void {
        const key = isPadded() ? padLabel(pressed) : isTouched() ? 'tap' : keys[pressed];
        const label = action && `${key} ${action}`;
        if (label === this.shown) return;

        this.shown = label;
        this.root.replaceChildren(...(action ? [element('kbd', { text: key }), action] : []));
        this.root.classList.toggle('visible', !!action);
    }
}
