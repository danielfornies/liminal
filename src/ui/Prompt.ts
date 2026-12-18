import { element } from './dom';

/** A quiet hint under the centre of the view: what pressing E would do to the door in front of you. */
export class Prompt {
    private readonly root = element('div', { className: 'prompt' });
    private shown?: string;

    constructor(parent: HTMLElement) {
        parent.append(this.root);
    }

    /** Shows `action`, such as "open", beside the key, or hides the hint when there is none. */
    show(action: string | undefined): void {
        if (action === this.shown) return;

        this.shown = action;
        this.root.replaceChildren(...(action ? [element('kbd', { text: 'E' }), action] : []));
        this.root.classList.toggle('visible', !!action);
    }
}
