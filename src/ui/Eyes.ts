import { element } from './dom';

/**
 * The player's eyes, over the view: two lids, shut while they sleep and parting as they wake, the view
 * between them coming into focus as they open; a dazzle of overexposed light that floods the view all at
 * once and clears slowly, as stepping through the exit does; and the morning, rising to fill the view
 * for good, as going out through the front door does.
 */
export class Eyes {
    private readonly upper = element('div', { className: 'eyelid upper' });
    private readonly lower = element('div', { className: 'eyelid lower' });
    private readonly lids = element('div', { className: 'eyelids hidden' }, [
        this.upper,
        this.lower,
        element('div', { className: 'grain' }),
    ]);
    private readonly whiteout = element('div', { className: 'whiteout' }, [element('div', { className: 'grain' })]);

    constructor(parent: HTMLElement) {
        parent.append(this.lids, this.whiteout);
        this.whiteout.addEventListener('animationend', (event) => {
            if (event.animationName === 'wake-flash') this.whiteout.classList.remove('flash');
        });
    }

    /** How far open the eyes are, from 0 (shut) to 1 (wide open, the lids out of the way). */
    set openness(value: number) {
        this.lids.classList.toggle('hidden', value >= 1);
        this.lids.classList.toggle('shut', value <= 0);
        const open = Math.min(1, Math.max(0, value));
        this.lids.style.setProperty('--openness', String(open));
        const parted = open * 100;
        this.upper.style.transform = `translateY(${-parted}%)`;
        this.lower.style.transform = `translateY(${parted}%)`;
    }

    dazzle(): void {
        this.whiteout.classList.remove('flash');
        void this.whiteout.offsetWidth;
        this.whiteout.classList.add('flash');
    }

    /** Lets the daylight rise until it fills the view, and keeps it there. */
    fillWithDay(): void {
        this.whiteout.classList.remove('flash');
        this.whiteout.classList.add('day');
    }
}
