import { element } from './dom';

export type TitleScreenActions = { enter: () => void; newWorld: (seedText: string) => void };

const controls = [
    ['WASD', 'walk'],
    ['Shift', 'run'],
    ['E', 'open / close a door'],
    ['M', 'map'],
    ['Tab', 'architect mode'],
    ['G', 'graphics quality'],
    ['N', 'music on / off'],
    ['Esc', 'pause'],
] as const;

/** The title card: loading progress, the world seed, and the way back in after pausing. */
export class TitleScreen {
    private readonly root: HTMLDivElement;
    private readonly progress = element('div', { className: 'progress-fill' });
    private readonly status = element('p', { className: 'status', text: 'Generating surfaces…' });
    private readonly seedInput = element('input', { attributes: { type: 'text', spellcheck: 'false' } });
    private readonly enterButton = element('button', { text: 'Enter', attributes: { disabled: '' } });

    constructor(parent: HTMLElement, seed: number, actions: TitleScreenActions) {
        this.seedInput.value = String(seed);
        const newWorldButton = element('button', { className: 'secondary', text: 'New world' });
        this.enterButton.addEventListener('click', actions.enter);
        newWorldButton.addEventListener('click', () => actions.newWorld(this.seedInput.value));
        this.root = element('div', { className: 'title-screen' }, [
            element('div', { className: 'card' }, [
                element('h1', { text: 'WAKE UP' }),
                element('div', { className: 'progress' }, [this.progress]),
                this.status,
                element('label', { className: 'seed' }, ['World seed', this.seedInput]),
                element('div', { className: 'buttons' }, [this.enterButton, newWorldButton]),
                element(
                    'dl',
                    { className: 'controls' },
                    controls.flatMap(([key, action]) => [
                        element('dt', { text: key }),
                        element('dd', { text: action }),
                    ]),
                ),
            ]),
        ]);
        parent.append(this.root);
    }

    showProgress(fraction: number, message: string): void {
        this.progress.style.width = `${Math.round(fraction * 100)}%`;
        this.status.textContent = message;
    }

    /** `home` when the player came home through the exit and has yet to sleep; `awake` once they have woken. */
    showReady(resumed: boolean, ending?: 'home' | 'awake'): void {
        const message =
            ending === 'home'
                ? 'You are home. Get some sleep.'
                : ending === 'awake'
                  ? 'You woke from this dream once. The way out is still there.'
                  : resumed
                    ? 'The dream remembers where you were.'
                    : 'Ready.';
        this.showProgress(1, message);
        this.enterButton.removeAttribute('disabled');
    }

    set visible(visible: boolean) {
        this.root.classList.toggle('hidden', !visible);
        if (visible) this.enterButton.textContent = this.enterButton.hasAttribute('disabled') ? 'Enter' : 'Continue';
    }
}
