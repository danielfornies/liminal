import { element } from './dom';
import { dreamOverlay } from './TitleScreen';

export type EndScreenActions = { newWorld: () => void; keepWandering: () => void };

/** `m:ss`, or `h:mm:ss` past an hour. */
export const formatDuration = (seconds: number): string => {
    const whole = Math.max(0, Math.round(seconds));
    const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor((whole % 3600) / 60), whole % 60];
    const pad = (value: number) => String(value).padStart(2, '0');
    return hours ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
};

/**
 * The card shown on waking up for real, home through the exit: how long it took, and what next. `awake`
 * lets the player keep wandering, about the house; `out`, once they have gone out through its front
 * door, is the end, and only a new world follows.
 */
export class EndScreen {
    private readonly root: HTMLDivElement;
    private readonly summary = element('p', { className: 'status' });
    private readonly farewell = element('p', { className: 'status' });
    private readonly wanderButton = element('button', { text: 'Keep wandering' });

    constructor(parent: HTMLElement, seed: number, actions: EndScreenActions) {
        const newWorldButton = element('button', { text: 'New world' });
        newWorldButton.addEventListener('click', actions.newWorld);
        this.wanderButton.addEventListener('click', actions.keepWandering);
        this.root = dreamOverlay('end-screen hidden', seed, [
            element('div', { className: 'card' }, [
                element('h1', { text: 'AWAKE', attributes: { 'data-text': 'AWAKE' } }),
                this.summary,
                this.farewell,
                element('div', { className: 'buttons' }, [newWorldButton, this.wanderButton]),
            ]),
        ]);
        parent.append(this.root);
    }

    show(stats: { seconds: number; places: number }, ending: 'awake' | 'out' = 'awake'): void {
        const places = `${stats.places} ${stats.places === 1 ? 'place' : 'places'}`;
        this.summary.textContent = `${formatDuration(stats.seconds)} · ${places} dreamed through`;
        this.farewell.textContent = ending === 'out' ? 'Out into the morning' : '';
        this.wanderButton.hidden = ending === 'out';
        this.root.classList.toggle('out', ending === 'out');
        this.root.classList.remove('hidden');
    }

    hide(): void {
        this.root.classList.add('hidden');
    }

    get visible(): boolean {
        return !this.root.classList.contains('hidden');
    }
}
