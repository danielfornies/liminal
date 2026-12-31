import { clamp } from '../shared/math';
import { element } from './dom';

/**
 * The player's eyes, over the view: two lids, shut while they sleep and parting as they wake, the view
 * between them coming into focus as they open; a dazzle of overexposed light that floods the view all at
 * once and clears slowly, as stepping out of the light does; and the morning, rising to fill the view
 * for good, as going out through the front door does.
 */
export class Eyes {
    private readonly lids = element('div', { className: 'eyelids hidden' }, [
        element('div', { className: 'eyelid' }),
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
        this.lids.style.setProperty('--openness', String(clamp(value, 0, 1)));
    }

    /** How far open the eyes are after a blow: shut they are black, with none of the light that wakes a sleeper. */
    set opennessAfterBlow(value: number) {
        this.lids.classList.toggle('struck', value < 1);
        this.openness = value;
    }

    dazzle(): void {
        this.whiteout.classList.remove('flash');
        void this.whiteout.offsetWidth;
        this.whiteout.classList.add('flash');
    }

    /** Lets the daylight rise until it fills the view, over `seconds`, and keeps it there. */
    fillWithDay(seconds: number): void {
        this.whiteout.classList.remove('flash');
        this.whiteout.style.setProperty('--rises', `${seconds}s`);
        this.whiteout.classList.add('day');
    }
}
