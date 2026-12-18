import { element } from './dom';

export type EndScreenActions = { newWorld: () => void; keepWandering: () => void };

/** `m:ss`, or `h:mm:ss` past an hour. */
export const formatDuration = (seconds: number): string => {
    const whole = Math.max(0, Math.round(seconds));
    const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor((whole % 3600) / 60), whole % 60];
    const pad = (value: number) => String(value).padStart(2, '0');
    return hours ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
};

/** The card shown on reaching the exit and waking up: how long it took, and what next. */
export class EndScreen {
    private readonly root: HTMLDivElement;
    private readonly summary = element('p', { className: 'status' });

    constructor(parent: HTMLElement, actions: EndScreenActions) {
        const newWorldButton = element('button', { text: 'New world' });
        const wanderButton = element('button', { className: 'secondary', text: 'Keep wandering' });
        newWorldButton.addEventListener('click', actions.newWorld);
        wanderButton.addEventListener('click', actions.keepWandering);
        this.root = element('div', { className: 'title-screen end-screen hidden' }, [
            element('div', { className: 'card' }, [
                element('h1', { text: 'AWAKE' }),
                element('p', { className: 'subtitle', text: 'You found the way out, and woke up.' }),
                this.summary,
                element('div', { className: 'buttons' }, [newWorldButton, wanderButton]),
            ]),
        ]);
        parent.append(this.root);
    }

    show(stats: { seconds: number; places: number }): void {
        const places = `${stats.places} ${stats.places === 1 ? 'place' : 'places'}`;
        this.summary.textContent = `${formatDuration(stats.seconds)} · ${places} dreamed through`;
        this.root.classList.remove('hidden', 'waking');
        void this.root.offsetWidth;
        this.root.classList.add('waking');
    }

    hide(): void {
        this.root.classList.add('hidden');
    }

    get visible(): boolean {
        return !this.root.classList.contains('hidden');
    }
}
