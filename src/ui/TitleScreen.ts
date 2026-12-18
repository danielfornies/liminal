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
                element('h1', { text: 'LIMINAL' }),
                element('p', { className: 'subtitle', text: 'Somewhere in the halls there is a way out. Find it.' }),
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

    showReady(resumed: boolean, escaped = false): void {
        const message = escaped
            ? 'You found the way out of this world once. It is still there.'
            : resumed
              ? 'Your world remembers where you were.'
              : 'Ready.';
        this.showProgress(1, message);
        this.enterButton.removeAttribute('disabled');
    }

    set visible(visible: boolean) {
        this.root.classList.toggle('hidden', !visible);
        if (visible) this.enterButton.textContent = this.enterButton.hasAttribute('disabled') ? 'Enter' : 'Continue';
    }
}
