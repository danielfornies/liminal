import { type PresetId, presetIds, worldPreset } from '../design/presets';
import { element } from './dom';

export type TitleScreenActions = { enter: () => void; newWorld: (seedText: string, preset: PresetId) => void };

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

/** How many cells the loading bar is drawn with. */
const progressCells = 24;

/** Loading progress as a row of characters, like an old terminal. */
const progressBar = (fraction: number): string => {
    const filled = Math.round(Math.min(1, Math.max(0, fraction)) * progressCells);
    return '▓'.repeat(filled) + '░'.repeat(progressCells - filled);
};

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
 * grain, a light leak, and the camera's date in the corner.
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
 * dream, chosen by stepping through the presets, and the seed.
 */
export class TitleScreen {
    private readonly root: HTMLDivElement;
    private readonly progress = element('div', {
        className: 'progress',
        text: progressBar(0),
        attributes: { 'aria-hidden': 'true' },
    });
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
    private readonly presetBlurb = element('span', { className: 'blurb' });
    private preset: PresetId;

    constructor(parent: HTMLElement, seed: number, preset: PresetId, actions: TitleScreenActions) {
        this.seedInput.value = String(seed);
        this.preset = preset;
        this.showPreset();
        const newWorldButton = element('button', { text: 'New world' });
        this.enterButton.addEventListener('click', actions.enter);
        newWorldButton.addEventListener('click', () => actions.newWorld(this.seedInput.value, this.preset));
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
                element('div', { className: 'setting dream' }, [
                    element('span', { text: 'dream' }),
                    element('div', { className: 'choice' }, [this.presetButton, this.presetBlurb]),
                ]),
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

    /** Steps to the next preset, or back to the one before, for the next new world. */
    private stepPreset(step: number): void {
        const index = presetIds.indexOf(this.preset);
        this.preset = presetIds[(index + step + presetIds.length) % presetIds.length];
        this.showPreset();
    }

    private showPreset(): void {
        const { name, blurb } = worldPreset(this.preset);
        this.presetButton.textContent = `‹ ${name} ›`;
        this.presetButton.setAttribute('aria-label', `Dream of a new world: ${name}. Press to change.`);
        this.presetBlurb.textContent = blurb;
    }

    showProgress(fraction: number, message: string): void {
        this.progress.textContent = progressBar(fraction);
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
