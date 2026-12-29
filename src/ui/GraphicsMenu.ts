import type { PictureSettings } from '../rendering/picture';
import { fieldsOfView, qualityLevels, resolutionLevels } from '../rendering/quality';
import { element } from './dom';
import { GalleryFrame } from './GalleryFrame';

export type GraphicsMenuActions = {
    /** How the picture is drawn now. */
    picture: () => PictureSettings;
    /** Draws it another way from now on, which can take the machine a moment. */
    applyPicture: (picture: PictureSettings) => void;
};

/** A line of the menu: what it sets, what can be chosen and how each choice reads, and a word on it. */
type Setting<Value> = { label: string; choices: readonly Value[]; say: (value: Value) => string; note: string };

const settings: { [Key in keyof PictureSettings]: Setting<PictureSettings[Key]> } = {
    quality: {
        label: 'quality',
        choices: qualityLevels,
        say: (level) => level,
        note: 'Low is the lightest on the machine.',
    },
    resolution: {
        label: 'resolution',
        choices: resolutionLevels,
        say: (level) => level,
        note: 'The most the picture is drawn at. It is 1080p again on your next visit.',
    },
    blur: {
        label: 'blur',
        choices: [true, false],
        say: (isOn) => (isOn ? 'on' : 'off'),
        note: 'Whether what you are not looking at, and the edges of your sight, go soft. Off is lighter on the machine.',
    },
    fieldOfView: {
        label: 'field of view',
        choices: fieldsOfView,
        say: (degrees) => `${degrees}°`,
        note: 'From top to bottom: 72° is about 104° across on a wide screen.',
    },
};

/**
 * The graphics menu, laid over the card with the dream showing through. What is chosen in it changes nothing until
 * *Apply* is pressed, since drawing another way can hold the game up for a moment.
 */
export class GraphicsMenu {
    private readonly applyButton = element('button', { className: 'apply', text: 'apply' });
    private readonly frame: GalleryFrame;
    private readonly lines: { element: HTMLElement; show: () => void }[];
    private chosen: PictureSettings;

    /** @param closed Hears when the player shuts the menu. */
    constructor(
        private readonly actions: GraphicsMenuActions,
        closed: () => void,
    ) {
        this.chosen = actions.picture();
        this.frame = new GalleryFrame('Graphics', { after: [this.applyButton] }, closed);
        this.frame.element.classList.add('graphics');
        this.frame.title.textContent = 'Graphics';
        this.applyButton.addEventListener('click', () => this.apply());
        this.lines = [this.line('quality'), this.line('resolution'), this.line('blur'), this.line('fieldOfView')];
    }

    get element(): HTMLDivElement {
        return this.frame.element;
    }

    get isOpen(): boolean {
        return !this.element.hidden;
    }

    open(): void {
        this.chosen = this.actions.picture();
        this.frame.hint.textContent = 'Nothing changes until you press apply.';
        for (const { show } of this.lines) show();
        this.frame.open();
        this.frame.show(this.lines.map((line) => line.element));
        this.element.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
    }

    close(): void {
        this.frame.close();
    }

    private apply(): void {
        const { quality } = this.actions.picture();
        this.actions.applyPicture(this.chosen);
        this.frame.hint.textContent =
            this.chosen.quality === quality
                ? 'Applied.'
                : 'Applied. Shadows, lights and textures follow the next time a dream is opened.';
    }

    private line<Key extends keyof PictureSettings>(key: Key): GraphicsMenu['lines'][number] {
        const { label, choices, say, note }: Setting<PictureSettings[Key]> = settings[key];
        const buttons = choices.map((value) => {
            const button = element('button', { text: say(value) });
            button.addEventListener('click', () => {
                this.chosen = { ...this.chosen, [key]: value };
                show();
            });
            return { button, value };
        });
        const show = () => {
            for (const { button, value } of buttons)
                button.setAttribute('aria-pressed', String(value === this.chosen[key]));
        };
        return {
            element: element('div', { className: 'line', attributes: { role: 'group', 'aria-label': label } }, [
                element('span', { className: 'label', text: label }),
                element(
                    'div',
                    { className: 'choices' },
                    buttons.map(({ button }) => button),
                ),
                element('p', { text: note }),
            ]),
            show,
        };
    }
}
