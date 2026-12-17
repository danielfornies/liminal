import { element } from './dom';

/** Short messages that fade after a few seconds. */
export class Toast {
    private readonly root = element('div', { className: 'toast' });
    private timeout?: number;

    constructor(parent: HTMLElement) {
        parent.append(this.root);
    }

    show(message: string, seconds = 2.5): void {
        this.root.textContent = message;
        this.root.classList.add('visible');
        window.clearTimeout(this.timeout);
        this.timeout = window.setTimeout(() => this.root.classList.remove('visible'), seconds * 1000);
    }
}
