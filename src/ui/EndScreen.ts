import type { DreamEcho, Motif } from '../types/dreamer';
import { element } from './dom';
import { dateStampElement, dreamOverlay } from './TitleScreen';

export type EndScreenActions = { newWorld: () => void; keepWandering: () => void };

/** `m:ss`, or `h:mm:ss` past an hour. */
export const formatDuration = (seconds: number): string => {
    const whole = Math.max(0, Math.round(seconds));
    const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor((whole % 3600) / 60), whole % 60];
    const pad = (value: number) => String(value).padStart(2, '0');
    return hours ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
};

/** `id`, a name in camel case, in words: "musicBox" as "music box". */
const words = (id: string): string => id.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);

/** What a thing held in view was, as the card names it; none for an oddity, which has no name to give. */
const nameOf = (motif: Motif): string | undefined => {
    switch (motif.kind) {
        case 'painting':
            return `the painting of the ${words(motif.subject)}`;
        case 'animal':
            return `the ${motif.species}`;
        case 'furnishing':
        case 'thing':
            return `the ${words(motif.id)}`;
        case 'oddity':
            return undefined;
    }
};

/**
 * What the dream makes of how it was walked, a line for each thing it remembers: what held the eye, how the
 * knocking doors were answered, the blind ways, and the pace. None for a dream that left nothing.
 */
export const answersOf = (echo: DreamEcho | undefined): string[] => {
    if (!echo) return [];

    const kept = echo.kept && nameOf(echo.kept);
    return [
        ...(kept ? [`You could not stop looking at ${kept}.`] : []),
        ...(echo.knocks === 'opened' ? ['You opened the doors that knocked.'] : []),
        ...(echo.knocks === 'passed' ? ['You left them knocking.'] : []),
        ...(echo.ways === 'strayed' ? ['You wandered down every blind way.'] : []),
        ...(echo.ways === 'kept' ? ['You kept to the way.'] : []),
        ...(echo.pace === 'lingering' ? ['You took your time.'] : []),
        ...(echo.pace === 'rushing' ? ['You ran.'] : []),
    ];
};

/**
 * The card shown on waking up for real, home through the exit: how long it took, what the dream made of how
 * it was walked (`answersOf`), and what next. `awake`
 * lets the player keep wandering, about the house; `out`, once they have gone out through its front
 * door, is the end, and only a new world follows.
 */
export class EndScreen {
    private readonly root: HTMLDivElement;
    private readonly summary = element('p', { className: 'status' });
    private readonly farewell = element('p', { className: 'status' });
    private readonly answer = element('p', { className: 'answer' });
    private readonly wanderButton = element('button', { text: 'Keep wandering' });

    constructor(parent: HTMLElement, seed: number, actions: EndScreenActions) {
        const newWorldButton = element('button', { text: 'New world' });
        newWorldButton.addEventListener('click', actions.newWorld);
        this.wanderButton.addEventListener('click', actions.keepWandering);
        this.root = dreamOverlay('end-screen hidden', dateStampElement(seed), [
            element('div', { className: 'card' }, [
                element('h1', { text: 'AWAKE', attributes: { 'data-text': 'AWAKE' } }),
                this.summary,
                this.answer,
                this.farewell,
                element('div', { className: 'buttons' }, [newWorldButton, this.wanderButton]),
            ]),
        ]);
        parent.append(this.root);
    }

    show(stats: { seconds: number; places: number }, ending: 'awake' | 'out' = 'awake', echo?: DreamEcho): void {
        const places = `${stats.places} ${stats.places === 1 ? 'place' : 'places'}`;
        this.summary.textContent = `${formatDuration(stats.seconds)} · ${places} dreamed through`;
        this.answer.textContent = answersOf(echo).join(' ');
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
