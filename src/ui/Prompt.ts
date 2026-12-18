import { element } from './dom';

/**
 * A quiet hint under the centre of the view: what pressing E would do to the door in front of you, or that
 * C would let you duck under the low ceiling ahead.
 */
export class Prompt {
    private readonly root = element('div', { className: 'prompt' });
    private shown?: string;

    constructor(parent: HTMLElement) {
        parent.append(this.root);
    }

    /** Shows `action`, such as "open", beside `key`, or hides the hint when there is none. */
    show(action: string | undefined, key = 'E'): void {
        const label = action && `${key} ${action}`;
        if (label === this.shown) return;

        this.shown = label;
        this.root.replaceChildren(...(action ? [element('kbd', { text: key }), action] : []));
        this.root.classList.toggle('visible', !!action);
    }
}
