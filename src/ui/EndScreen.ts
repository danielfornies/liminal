import type { DreamEcho, Motif } from '../types/dreamer';
import { Credits } from './Credits';
import { cardTitle } from './cardTitle';
import { element } from './dom';
import { dreamOverlay } from './TitleScreen';

export type EndScreenActions = { newWorld: () => void };

/** `m:ss`, or `h:mm:ss` past an hour. */
const formatDuration = (seconds: number): string => {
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
 * The last card, shown once the player has gone out into the morning: how long the dream took, what it made of how it was
 * walked (`answersOf`), the credits again, and a new world, the only thing that follows.
 */
export class EndScreen {
    private readonly root: HTMLDivElement;
    private readonly summary = element('p', { className: 'status' });
    private readonly answer = element('p', { className: 'answer' });
    private readonly credits: Credits;

    constructor(parent: HTMLElement, actions: EndScreenActions) {
        const newWorldButton = element('button', { text: 'New world' });
        newWorldButton.addEventListener('click', actions.newWorld);
        const creditsButton = element('button', { text: 'Credits' });
        this.credits = new Credits(() => newWorldButton.focus(), true);
        creditsButton.addEventListener('click', () => this.credits.open());
        this.root = dreamOverlay(
            'end-screen hidden',
            [],
            [
                element('div', { className: 'card' }, [
                    cardTitle('Awake', 'awake'),
                    this.summary,
                    this.answer,
                    element('p', { className: 'status', text: 'Out into the morning' }),
                    element('div', { className: 'buttons' }, [newWorldButton, creditsButton]),
                ]),
                this.credits.element,
            ],
        );
        parent.append(this.root);
    }

    /** Shows the card, or first the credits if the dream has only now ended (`isNew`), which make way for it. */
    show(stats: { seconds: number; places: number }, echo: DreamEcho | undefined, isNew: boolean): void {
        const places = `${stats.places} ${stats.places === 1 ? 'place' : 'places'}`;
        this.summary.textContent = `${formatDuration(stats.seconds)} · ${places} dreamed through`;
        this.answer.textContent = answersOf(echo).join(' ');
        this.root.classList.remove('hidden');
        if (isNew) this.credits.open();
    }

    get visible(): boolean {
        return !this.root.classList.contains('hidden');
    }
}
