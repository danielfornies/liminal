import { parseSteps, stepSeparator, stepWords } from '../design/dreamSteps';
import {
    type Dream,
    defaultPreset,
    type PresetId,
    presetDream,
    presetIds,
    stepId,
    worldPreset,
} from '../design/presets';
import { clamp } from '../shared/math';
import { element } from './dom';

export type TitleScreenActions = { enter: () => void; newWorld: (seedText: string, dream: Dream) => void };

/** What the dream dial can be set to: each preset, then a dream of places named one by one. */
type DreamChoice = PresetId | 'custom';
const dreamChoices: readonly DreamChoice[] = [...presetIds, 'custom'];

/** The most completions offered at once for the word being typed. */
const suggestionLimit = 60;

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

/**
 * The title card: loading progress, the way back in after pausing, and what a new world will be: the kind of
 * dream, chosen by stepping through the presets or set to the places of a custom dream, and the seed.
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
    private readonly presetButton = element('button', { className: 'preset' });
    private readonly stepsInput = element('input', {
        attributes: {
            type: 'text',
            spellcheck: 'false',
            autocomplete: 'off',
            list: 'dream-steps',
            placeholder: 'spa, hotel, grandPool, desert',
            'aria-label': 'The places of a custom dream, in order: zones or rooms, separated by commas',
        },
    });
    private readonly stepsList = element('datalist', { attributes: { id: 'dream-steps' } });
    private readonly stepsNote = element('span', { className: 'note', attributes: { 'aria-live': 'polite' } });
    private readonly stepsRow = element('label', { className: 'setting steps' }, [
        element('span', { text: 'places' }),
        element('span', { className: 'field' }, [this.stepsInput, this.stepsNote]),
        this.stepsList,
    ]);
    private choice: DreamChoice;

    constructor(parent: HTMLElement, seed: number, dream: Dream, actions: TitleScreenActions) {
        this.seedInput.value = String(seed);
        this.choice = dream.kind === 'custom' ? 'custom' : dream.kind === 'preset' ? dream.preset : defaultPreset;
        if (dream.kind === 'custom') this.stepsInput.value = dream.steps.map(stepId).join(', ');
        this.showPreset();
        this.showSteps();
        const newWorldButton = element('button', { text: 'New world' });
        this.enterButton.addEventListener('click', actions.enter);
        newWorldButton.addEventListener('click', () => {
            const chosen = this.chosenDream();
            if (chosen) actions.newWorld(this.seedInput.value, chosen);
            else this.stepsInput.focus();
        });
        this.stepsInput.addEventListener('input', () => this.showSteps());
        this.presetButton.addEventListener('click', () => this.stepPreset(1));
        this.presetButton.addEventListener('keydown', (event) => {
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            this.stepPreset(step);
        });
        this.root = dreamOverlay('loading', seed, [
            element('div', { className: 'card' }, [
                element('h1', { text: 'WAKE UP', attributes: { 'data-text': 'WAKE UP' } }),
                this.status,
                this.progress,
                element('div', { className: 'buttons' }, [this.enterButton, newWorldButton]),
                element('div', { className: 'setting dream' }, [element('span', { text: 'dream' }), this.presetButton]),
                this.stepsRow,
                element('label', { className: 'setting seed' }, [element('span', { text: 'seed' }), this.seedInput]),
            ]),
            element(
                'dl',
                { className: 'controls' },
                controls.flatMap(([key, action]) => [element('dt', { text: key }), element('dd', { text: action })]),
            ),
        ]);
        parent.append(this.root);
    }

    /** Steps to the next kind of dream, or back to the one before, for the next new world. */
    private stepPreset(step: number): void {
        const index = dreamChoices.indexOf(this.choice);
        this.choice = dreamChoices[(index + step + dreamChoices.length) % dreamChoices.length];
        this.showPreset();
    }

    /** The dream a new world will be, or undefined while a custom dream names no place yet. */
    private chosenDream(): Dream | undefined {
        if (this.choice !== 'custom') return presetDream(this.choice);

        const { steps } = parseSteps(this.stepsInput.value);
        return steps.length ? { kind: 'custom', steps } : undefined;
    }

    private showPreset(): void {
        const name = this.choice === 'custom' ? 'Custom' : worldPreset(this.choice).name;
        this.presetButton.textContent = `‹ ${name} ›`;
        this.presetButton.setAttribute('aria-label', `Dream of a new world: ${name}. Press to change.`);
        this.stepsRow.hidden = this.choice !== 'custom';
    }

    /**
     * Says how many places the custom dream holds, or which words name none, and offers completions of the
     * word being typed, each as the whole line it would make.
     */
    private showSteps(): void {
        const text = this.stepsInput.value;
        const { steps, unknown } = parseSteps(text);
        const typing = text.split(stepSeparator).at(-1) ?? '';
        const finished = unknown.filter((word) => word !== typing);
        this.stepsNote.textContent = finished.length
            ? `unknown: ${finished.join(', ')}`
            : steps.length
              ? `${steps.length} ${steps.length === 1 ? 'place' : 'places'}`
              : '';
        this.stepsNote.classList.toggle('unknown', finished.length > 0);

        const before = text.slice(0, text.length - typing.length);
        const lower = typing.toLowerCase();
        const offered = stepWords.filter((word) => word.toLowerCase().startsWith(lower)).slice(0, suggestionLimit);
        this.stepsList.replaceChildren(
            ...offered.map((word) => element('option', { attributes: { value: `${before}${word}` } })),
        );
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
        if (visible) this.enterButton.textContent = this.enterButton.hasAttribute('disabled') ? 'Enter' : 'Continue';
    }
}
