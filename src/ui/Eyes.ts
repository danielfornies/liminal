import { element } from './dom';

/**
 * The player's eyes, over the view: two lids, shut while they sleep and parting as they wake, and a
 * dazzle of white that floods the view all at once and clears slowly, as stepping through the exit does.
 */
export class Eyes {
    private readonly upper = element('div', { className: 'eyelid upper' });
    private readonly lower = element('div', { className: 'eyelid lower' });
    private readonly lids = element('div', { className: 'eyelids hidden' }, [this.upper, this.lower]);
    private readonly whiteout = element('div', { className: 'whiteout' });

    constructor(parent: HTMLElement) {
        parent.append(this.lids, this.whiteout);
    }

    /** How far open the eyes are, from 0 (shut) to 1 (wide open, the lids out of the way). */
    set openness(value: number) {
        this.lids.classList.toggle('hidden', value >= 1);
        this.lids.classList.toggle('shut', value <= 0);
        const parted = Math.min(1, Math.max(0, value)) * 100;
        this.upper.style.transform = `translateY(${-parted}%)`;
        this.lower.style.transform = `translateY(${parted}%)`;
    }

    dazzle(): void {
        this.whiteout.classList.remove('flash');
        void this.whiteout.offsetWidth;
        this.whiteout.classList.add('flash');
    }
}
