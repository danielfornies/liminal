import { element } from './dom';

/** Two lids over the view: shut while the player sleeps, parting as they wake, gone once awake. */
export class Eyelids {
    private readonly upper = element('div', { className: 'eyelid upper' });
    private readonly lower = element('div', { className: 'eyelid lower' });
    private readonly root = element('div', { className: 'eyelids hidden' }, [this.upper, this.lower]);

    constructor(parent: HTMLElement) {
        parent.append(this.root);
    }

    /** From 0 (shut) to 1 (wide open, and out of the way). */
    set openness(value: number) {
        this.root.classList.toggle('hidden', value >= 1);
        this.root.classList.toggle('shut', value <= 0);
        const parted = Math.min(1, Math.max(0, value)) * 100;
        this.upper.style.transform = `translateY(${-parted}%)`;
        this.lower.style.transform = `translateY(${parted}%)`;
    }
}
