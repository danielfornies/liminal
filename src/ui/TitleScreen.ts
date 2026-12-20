import { type Dream, defaultPreset, type PresetId, presetDream, presetIds, worldPreset } from '../design/presets';
import { clamp } from '../shared/math';
import { CustomDreamEditor } from './CustomDreamEditor';
import { element } from './dom';

export type TitleScreenActions = { enter: () => void; newWorld: (seedText: string, dream: Dream) => void };

/** What the dream dial can be set to: each preset, then a dream of places named one by one. */
type DreamChoice = PresetId | 'custom';
const dreamChoices: readonly DreamChoice[] = [...presetIds, 'custom'];
const choiceName = (choice: DreamChoice): string => (choice === 'custom' ? 'Custom' : worldPreset(choice).name);

const controls = [
    ['WASD', 'walk'],
    ['Shift', 'run'],
    ['C', 'crouch'],
    ['E', 'open / close a door'],
    ['M', 'map'],
    ['G', 'graphics quality'],
    ['R', 'resolution'],
    ['N', 'music on / off'],
    ['Esc', 'pause'],
] as const;

/**
 * The orange date a film camera burns into the corner of a print: today's month and day, in a year of the
 * nineties that belongs to this world, so every world was photographed in its own year.
 */
export const dateStamp = (seed: number, today = new Date()): string => {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `'${90 + (Math.abs(Math.trunc(seed)) % 10)} ${pad(today.getMonth() + 1)} ${pad(today.getDate())}`;
};

/**
 * The dreamer's overlay, shared by the title and end screens: the world behind it faded and out of focus,
 * haze, grain, a light leak, and the camera's date in the corner.
 */
export const dreamOverlay = (className: string, seed: number, children: (Node | string)[]): HTMLDivElement =>
    element('div', { className: `title-screen ${className}` }, [
        element('div', { className: 'light-leak' }),
        element('div', { className: 'grain' }),
        ...children,
        element('div', { className: 'date-stamp', text: dateStamp(seed) }),
    ]);

/** Shows a new line of the dreamer's voice, surfacing slowly. */
export const murmur = (line: HTMLElement, text: string): void => {
    if (line.textContent === text) return;

    line.textContent = text;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    line.animate(
        [
            { opacity: 0, filter: 'blur(4px)' },
            { opacity: 1, filter: 'blur(0)' },
        ],
        { duration: 1400, easing: 'ease-out' },
    );
};

/** How long a world has been walked, in words, as "1 hour 5 minutes"; nothing under a minute. */
const walkedFor = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const counted = (count: number, unit: string) => (count ? [`${count} ${unit}${count === 1 ? '' : 's'}`] : []);
    return [...counted(Math.floor(minutes / 60), 'hour'), ...counted(minutes % 60, 'minute')].join(' ');
};

/** Which world the card opens onto: a new one, or one walked before, taken up where it was left. */
const worldLine = (walkedSeconds: number | undefined): string => {
    if (walkedSeconds === undefined) return 'From the beginning';

    const walked = walkedFor(walkedSeconds);
    return walked ? `Where you left off · ${walked} in` : 'Where you left off';
};

/**
 * The title card: whether the world behind it is new or taken up again, loading progress, and two ways on
 * that never show together. Either the way into this world, or, once *New world* is pressed, what a new
 * world will be: the kind of dream, chosen by stepping through the presets or set to the places of a custom
 * dream, and the seed, with *Back* to return.
 */
export class TitleScreen {
    private readonly root: HTMLDivElement;
    private readonly progress = element('div', { className: 'progress', attributes: { 'aria-hidden': 'true' } });
    private readonly status = element('p', {
        className: 'status',
        text: 'Generating surfaces…',
        attributes: { 'aria-live': 'polite' },
    });
    private readonly seedInput = element('input', {
        attributes: { type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'World seed' },
    });
    private readonly enterButton = element('button', { text: 'Enter', attributes: { disabled: '' } });
    private readonly newWorldButton = element('button', { text: 'New world' });
    private readonly beginButton = element('button', { text: 'Begin' });
    private readonly backButton = element('button', { text: 'Back' });
    /** The way into this world, with the way to a new one beside it. */
    private readonly thisWorld = element('div', { className: 'buttons' }, [this.enterButton, this.newWorldButton]);
    /** What a new world will be, and the way into it or back. */
    private readonly newWorld: HTMLDivElement;
    /** Every choice's name, stacked in one place so the dial is as wide as the longest and never shifts. */
    private readonly choiceNames = dreamChoices.map((choice) =>
        element('span', { text: choiceName(choice), attributes: { 'aria-hidden': 'true' } }),
    );
    private readonly presetButton = element('button', { className: 'preset' }, this.choiceNames);
    private readonly customButton = element('button', {
        className: 'to-custom',
        text: 'Custom',
        attributes: { 'aria-label': 'Dream of places of your own choosing' },
    });
    private readonly custom: CustomDreamEditor;
    private choice: DreamChoice;

    /** @param walkedSeconds How long the world was walked before, or undefined for a new world. */
    constructor(parent: HTMLElement, seed: number, dream: Dream, actions: TitleScreenActions, walkedSeconds?: number) {
        this.seedInput.value = String(seed);
        if (walkedSeconds !== undefined) this.enterButton.textContent = 'Continue';
        this.choice = dream.kind === 'custom' ? 'custom' : dream.kind === 'preset' ? dream.preset : defaultPreset;
        this.custom = new CustomDreamEditor(dream.kind === 'custom' ? dream.steps : []);
        this.showPreset();
        this.newWorld = this.newWorldPanel(actions);
        this.enterButton.addEventListener('click', actions.enter);
        this.newWorldButton.addEventListener('click', () => {
            this.choosingNewWorld(true);
            this.presetButton.focus();
        });
        this.root = dreamOverlay('loading', seed, [
            element('div', { className: 'card' }, [
                element('h1', { text: 'WAKE UP', attributes: { 'data-text': 'WAKE UP' } }),
                element('p', { className: 'world', text: worldLine(walkedSeconds) }),
                this.status,
                this.progress,
                this.thisWorld,
                this.newWorld,
            ]),
            element(
                'dl',
                { className: 'controls' },
                controls.flatMap(([key, action]) => [element('dt', { text: key }), element('dd', { text: action })]),
            ),
            this.custom.gallery.element,
        ]);
        parent.append(this.root);
    }

    /** What a new world will be: the dream dial, a custom dream's places and the seed, then Begin or Back. */
    private newWorldPanel(actions: TitleScreenActions): HTMLDivElement {
        this.backButton.addEventListener('click', () => {
            this.choosingNewWorld(false);
            this.newWorldButton.focus();
        });
        this.beginButton.addEventListener('click', () => {
            const chosen = this.chosenDream();
            if (chosen) actions.newWorld(this.seedInput.value, chosen);
            else this.custom.openGallery();
        });
        this.presetButton.addEventListener('click', () => this.stepPreset(1));
        this.presetButton.addEventListener('keydown', (event) => {
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            this.stepPreset(step);
        });
        this.customButton.addEventListener('click', () => {
            this.choice = 'custom';
            this.showPreset();
            if (!this.custom.dream) this.custom.openGallery();
        });
        const dial = [
            this.arrowButton('‹', 'Previous dream', -1),
            this.presetButton,
            this.arrowButton('›', 'Next dream', 1),
        ];
        return element('div', { className: 'new-world', attributes: { hidden: '' } }, [
            element('div', { className: 'setting dream' }, [
                element('span', { text: 'dream' }),
                element('span', { className: 'dial' }, dial),
                this.customButton,
            ]),
            this.custom.element,
            element('label', { className: 'setting seed' }, [element('span', { text: 'seed' }), this.seedInput]),
            element('div', { className: 'buttons' }, [this.beginButton, this.backButton]),
        ]);
    }

    /** One of the dial's arrows, for the pointer: the keyboard steps the dial with the arrow keys instead. */
    private arrowButton(text: string, label: string, step: number): HTMLButtonElement {
        const button = element('button', {
            className: 'arrow',
            text,
            attributes: { tabindex: '-1', 'aria-label': label },
        });
        button.addEventListener('click', () => this.stepPreset(step));
        return button;
    }

    /** Shows what a new world will be in place of the way into this one, or the way into this one again. */
    private choosingNewWorld(choosing: boolean): void {
        this.newWorld.hidden = !choosing;
        this.thisWorld.hidden = choosing;
    }

    /** Steps to the next kind of dream, or back to the one before, for the next new world. */
    private stepPreset(step: number): void {
        const index = dreamChoices.indexOf(this.choice);
        this.choice = dreamChoices[(index + step + dreamChoices.length) % dreamChoices.length];
        this.showPreset();
    }

    /** The dream a new world will be, or undefined while a custom dream names no place yet. */
    private chosenDream(): Dream | undefined {
        return this.choice === 'custom' ? this.custom.dream : presetDream(this.choice);
    }

    private showPreset(): void {
        const chosen = dreamChoices.indexOf(this.choice);
        this.choiceNames.forEach((name, index) => name.classList.toggle('chosen', index === chosen));
        this.presetButton.setAttribute(
            'aria-label',
            `Dream of a new world: ${choiceName(this.choice)}. Press, or use the arrow keys, to change.`,
        );
        this.custom.element.hidden = this.choice !== 'custom';
        this.customButton.hidden = this.choice === 'custom';
    }

    showProgress(fraction: number, message: string): void {
        this.progress.style.setProperty('--progress', String(clamp(fraction, 0, 1)));
        murmur(this.status, message);
    }

    /**
     * Says nothing under the title once loaded, unless the dream has ended: `home` when the player came home
     * through the exit and has yet to sleep; `awake` once they have woken.
     */
    showReady(ending?: 'home' | 'awake'): void {
        const message =
            ending === 'home' ? 'You are home. Get some sleep.' : ending === 'awake' ? 'You are awake, at home.' : '';
        this.showProgress(1, message);
        this.root.classList.remove('loading');
        this.enterButton.removeAttribute('disabled');
    }

    set visible(visible: boolean) {
        this.root.classList.toggle('hidden', !visible);
        if (!visible) this.choosingNewWorld(false);
        if (visible) this.enterButton.textContent = this.enterButton.hasAttribute('disabled') ? 'Enter' : 'Continue';
    }
}
