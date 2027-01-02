import { isHandheld } from '../player/touch';
import { type Engine, engines, type PictureSettings } from '../rendering/picture';
import {
    edgeLevels,
    fieldsOfView,
    lampShadowLevels,
    qualityLevels,
    type ResolutionLevel,
    resolutionLevels,
} from '../rendering/quality';
import { typedKeys } from '../shared/objects';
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

/** What each resolution is called on a phone or a tablet, whose screen has no name for its size. */
const handheldResolutions = {
    '1080p': 'usual',
    '1440p': 'sharp',
    full: 'sharpest',
} as const satisfies Record<ResolutionLevel, string>;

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
        say: (level) => (isHandheld ? handheldResolutions[level] : level),
        note: isHandheld
            ? 'The most the picture is drawn at. Sharper is heavier, and warms the phone.'
            : 'The most the picture is drawn at. It is 1080p again on your next visit.',
    },
    edges: {
        label: 'smooth edges',
        choices: edgeLevels,
        say: (level) => level,
        note: 'How the steps along edges are smoothed. Fine is the heaviest, and the best for branches and wires. Auto goes by the quality.',
    },
    lampShadows: {
        label: 'lamp shadows',
        choices: lampShadowLevels,
        say: (level) => level,
        note: isHandheld
            ? 'Whether the strongest lamp throws soft shadows across the room. Auto is off on a phone, for now. On may warm it.'
            : 'Whether the strongest lamps throw soft shadows across the room. Auto goes by the quality, and low has none.',
    },
    engine: {
        label: 'engine',
        choices: typedKeys(engines).filter((engine) => engine !== 'fast' || 'gpu' in navigator),
        say: (engine: Engine) => engine,
        note: 'Light holds the least, and sees to quality and resolution itself. Steady takes more memory, and fast the most, but draws in about half the time. If the phone lets go of a dream, the next is lighter.',
    },
    blur: {
        label: 'blur',
        choices: [true, false],
        say: (isOn) => (isOn ? 'on' : 'off'),
        note: 'Whether what you are not looking at, and the edges of your sight, go soft. Off is lighter on the machine.',
    },
    lens: {
        label: 'dream lens',
        choices: [true, false],
        say: (isOn) => (isOn ? 'on' : 'off'),
        note: 'Whether the middle of your sight is a little nearer than it should be, and the sides curve away. Off if it makes you queasy.',
    },
    fieldOfView: {
        label: 'field of view',
        choices: fieldsOfView,
        say: (degrees) => `${degrees}°`,
        note: 'From top to bottom: 72° is about 104° across on a wide screen.',
    },
};

/** The lines of the menu. Only a phone or a tablet has engines to choose from. */
const shown = [
    ...(isHandheld ? (['engine'] as const) : []),
    'quality',
    'resolution',
    'edges',
    'lampShadows',
    'blur',
    'lens',
    'fieldOfView',
] as const satisfies readonly (keyof PictureSettings)[];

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
        this.lines = [...shown].map((key) => this.line(key));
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
        const { quality, edges, engine, lampShadows } = this.actions.picture();
        this.actions.applyPicture(this.chosen);
        this.frame.hint.textContent =
            this.chosen.quality !== quality
                ? 'Applied. Shadows, lights and textures follow the next time a dream is opened.'
                : this.chosen.edges !== edges ||
                    this.chosen.engine !== engine ||
                    this.chosen.lampShadows !== lampShadows
                  ? 'Applied. Fine edges, lamp shadows and the engine follow the next time a dream is opened.'
                  : 'Applied.';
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
