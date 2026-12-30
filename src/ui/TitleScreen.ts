import {
    type Dream,
    defaultPreset,
    dreamName,
    type PresetId,
    presetDream,
    presetIds,
    worldPreset,
} from '../design/presets';
import { desktop } from '../shared/desktop';
import { clamp } from '../shared/math';
import { randomSeed, seedFromText } from '../shared/random';
import { Backdrop } from './Backdrop';
import { Credits } from './Credits';
import { CustomDreamEditor } from './CustomDreamEditor';
import { cardTitle } from './cardTitle';
import { element } from './dom';
import { canChangeFullScreen, isFullScreen, toggleFullScreen, watchFullScreen } from './fullScreen';
import { GraphicsMenu, type GraphicsMenuActions } from './GraphicsMenu';
import { askToInstall, installWay, onInstallChange } from './install';
import { KeptDreams, type KeptDreamsActions } from './KeptDreams';
import { fetchPlaces } from './thumbnails';
import { walkedFor } from './words';

/** How the game sounds and looks. */
type SettingsActions = GraphicsMenuActions & {
    musicOn: () => boolean;
    toggleMusic: () => void;
};

export type TitleScreenActions = {
    /** Takes up the world played last, where it was left. */
    continueLast: () => void;
    newWorld: (seed: number, dream: Dream) => void;
    /** Steps into the world loaded behind the card. */
    enter: () => void;
    kept: KeptDreamsActions;
    settings: SettingsActions;
};

/** A world as the card names it: its dream, and how long it was walked, or undefined if it is new. */
export type WorldOnCard = {
    seed: number;
    dream: Dream;
    walkedSeconds?: number;
    /** The view it was left with, if one was taken. */
    left?: { picture?: string };
    /** Set where the great wave has been through it (`design/sunkenDream.ts`). */
    sunken?: true;
};

/**
 * What the card shows: the choice of the world played last or a new one, what a new world will be, the
 * world loading, the way into it once loaded, or, paused in it, the way back in or on to a new world.
 */
type Mode = 'choosing' | 'newWorld' | 'loading' | 'ready' | 'paused';

/** What the dream dial can be set to: each preset, then a dream of places named one by one. */
type DreamChoice = PresetId | 'custom';
const dreamChoices: readonly DreamChoice[] = [...presetIds, 'custom'];
const choiceName = (choice: DreamChoice): string => (choice === 'custom' ? 'Custom' : worldPreset(choice).name);

const controls = [
    ['WASD', 'walk'],
    ['Shift', 'run'],
    ['C', 'crouch'],
    ['E', 'open, sit, lie down'],
    ['M', 'map'],
    ['G', 'graphics'],
    ['N', 'music'],
] as const;

/** The same for thumbs. */
const touchControls = [
    ['left thumb', 'walk, and further out run'],
    ['right thumb', 'look round'],
    ['tap', 'do what the prompt says'],
] as const;

/** The same on a gamepad, whose buttons Sony marks with shapes and everyone else with letters. */
const padControls = [
    ['left stick', 'walk'],
    ['triggers', 'run'],
    ['right stick', 'look round'],
    ['A or ✕', 'do what the prompt says'],
    ['B or ○', 'crouch'],
    ['Y or △', 'map'],
    ['menu', 'pause, and go on'],
] as const;

const controlsList = (className: string, list: readonly (readonly [string, string])[]): HTMLDListElement =>
    element(
        'dl',
        { className },
        list.map(([key, action]) =>
            element('div', {}, [element('dt', { text: key }), element('dd', { text: action })]),
        ),
    );

/**
 * The orange date a film camera burns into the corner of a print: today's month and day, in a year of the
 * nineties that belongs to this world, so every world was photographed in its own year.
 */
export const dateStamp = (seed: number, today = new Date()): string => {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `'${90 + (Math.abs(Math.trunc(seed)) % 10)} ${pad(today.getMonth() + 1)} ${pad(today.getDate())}`;
};

/**
 * What the title and end screens share: whatever is `behind` them, haze, grain, a light leak, and the camera's date,
 * `stamp`, in the corner.
 */
export const dreamOverlay = (
    className: string,
    stamp: HTMLElement,
    behind: Node[],
    children: (Node | string)[],
): HTMLDivElement =>
    element('div', { className: `title-screen ${className}` }, [
        ...behind,
        element('div', { className: 'light-leak' }),
        element('div', { className: 'grain' }),
        ...children,
        stamp,
    ]);

/** The camera's date in the corner of a card, for the world of `seed`. */
export const dateStampElement = (seed: number): HTMLDivElement =>
    element('div', { className: 'date-stamp', text: dateStamp(seed) });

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

/** Which world the card is about: its dream, and whether it is new or taken up where it was left. */
const worldLine = ({ dream, walkedSeconds, sunken }: WorldOnCard): string => {
    const name = sunken ? 'You have been here' : dreamName(dream);
    if (walkedSeconds === undefined) return sunken ? `${name} · so has the sea` : `${name} · a new world`;

    const walked = walkedFor(walkedSeconds);
    return `${name} · where you left off${walked ? ` · ${walked} in` : ''}`;
};

/**
 * The title card, one for the page, over whichever world is loaded behind it. It opens on a choice: take
 * up the world played last, go back to another kept (`KeptDreams`), or make a new one. *New world* shows what that will be: the kind of dream,
 * stepped through the presets or set to the places of a custom dream, and the seed. Only once the choice
 * is made does a world load, its progress shown, and then *Enter* steps into it. Paused, the card offers
 * the way back in, or on to another world, kept or new, and says which keys do what.
 *
 * Until the player steps in, a `Backdrop` stands behind it: the view where the world played last was left, or places of
 * the dream for a new one. From then on it is the world itself.
 */
export class TitleScreen {
    private readonly root: HTMLDivElement;
    private readonly stamp = dateStampElement(0);
    private readonly backdrop = new Backdrop();
    private readonly worldText = element('p', { className: 'world' });
    private readonly progress = element('div', { className: 'progress', attributes: { 'aria-hidden': 'true' } });
    /** What the hands can do, whatever they hold: only on the paused card. */
    private readonly controls = element('div', { className: 'controls' }, [
        controlsList('by-key', controls),
        controlsList('by-touch', touchControls),
        controlsList('by-pad', padControls),
    ]);
    private readonly status = element('p', { className: 'status', attributes: { 'aria-live': 'polite' } });
    private readonly seedInput = element('input', {
        attributes: { type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'World seed' },
    });
    private readonly continueButton = element('button', { text: 'Continue' });
    private readonly newWorldButton = element('button', { text: 'New world' });
    private readonly keptButton = element('button', { text: 'Your dreams' });
    /** The opening choice: the world played last, another kept, or a new one. */
    private readonly opening = element('div', { className: 'buttons' }, [
        this.continueButton,
        this.keptButton,
        this.newWorldButton,
    ]);
    private readonly enterButton = element('button', { text: 'Enter' });
    private readonly otherButton = element('button', { text: 'Your dreams' });
    private readonly leaveButton = element('button', { text: 'New world' });
    /** The way into the world loaded, and, paused in it, the way on to another. */
    private readonly inWorld = element('div', { className: 'buttons' }, [
        this.enterButton,
        this.otherButton,
        this.leaveButton,
    ]);
    /** For thumbs and pads only, paused: a keyboard has a key for it (`styles.css`). */
    private readonly musicButton = element('button', { className: 'by-touch by-pad' });
    private readonly graphicsButton = element('button', { text: 'graphics' });
    private readonly fullScreenButton = element('button');
    private readonly creditsButton = element('button', { text: 'credits' });
    private readonly installButton = element('button');
    /** For the desktop version, whose window may cover everything else there is to click. */
    private readonly quitButton = element('button', { text: 'quit' });
    /** How the game is shown, under whatever else the card offers. */
    private readonly settings = element('div', { className: 'settings' }, [
        this.musicButton,
        this.graphicsButton,
        this.fullScreenButton,
        this.installButton,
        this.creditsButton,
        ...(desktop ? [this.quitButton] : []),
    ]);
    private readonly noteText = element('p', { className: 'note' });
    private readonly beginButton = element('button', { text: 'Begin' });
    private readonly backButton = element('button', { text: 'Back', attributes: { 'data-goes-back': '' } });
    /** For someone with no dream kept in this browser, who may bring one from another. */
    private readonly loadButton = element('button', { text: 'Load a copy' });
    /** What a new world will be, and the way into it or back. */
    private readonly newWorld: HTMLDivElement;
    /** Every choice's name, stacked in one place so the dial is as wide as the longest and never shifts. */
    private readonly choiceNames = dreamChoices.map((choice) =>
        element('span', { text: choiceName(choice), attributes: { 'aria-hidden': 'true' } }),
    );
    private readonly presetButton = element('button', { className: 'preset' }, this.choiceNames);
    private readonly customButton = element('button', {
        className: 'to-custom',
        text: 'or choose its places',
    });
    private readonly custom: CustomDreamEditor;
    private readonly kept: KeptDreams;
    private readonly graphics: GraphicsMenu;
    private readonly credits = new Credits(() => this.creditsButton.focus());
    /** Whether the graphics menu was opened in the middle of a walk, which goes on once it is shut. */
    private walksOn = false;
    private choice: DreamChoice = defaultPreset;
    /** The view the world played last was left with. */
    private lastPicture?: string;
    private mode: Mode = 'choosing';
    /** Where *Back* returns from the new world's settings, or undefined where there is nowhere to go back to. */
    private backTo?: Mode;

    constructor(
        parent: HTMLElement,
        private readonly actions: TitleScreenActions,
    ) {
        this.custom = new CustomDreamEditor();
        this.kept = new KeptDreams({
            ...actions.kept,
            closed: () => {
                actions.kept.closed();
                if (this.mode === 'paused') this.otherButton.focus();
            },
        });
        this.graphics = new GraphicsMenu(actions.settings, () => {
            (this.walksOn ? this.enterButton : this.graphicsButton).focus();
            if (this.walksOn) actions.enter();
        });
        this.newWorld = this.newWorldPanel(actions);
        this.continueButton.addEventListener('click', actions.continueLast);
        this.newWorldButton.addEventListener('click', () => this.chooseNewWorld('choosing'));
        this.leaveButton.addEventListener('click', () => this.chooseNewWorld('paused'));
        this.enterButton.addEventListener('click', actions.enter);
        for (const button of [this.keptButton, this.otherButton])
            button.addEventListener('click', () => void this.kept.open());
        this.loadButton.addEventListener('click', () => void this.kept.loadCopy());
        this.bindSettings(actions.settings);
        this.root = dreamOverlay(
            '',
            this.stamp,
            [this.backdrop.element],
            [
                element('div', { className: 'card' }, [
                    cardTitle('Wake up', 'asleep'),
                    this.worldText,
                    this.noteText,
                    this.status,
                    this.progress,
                    this.opening,
                    this.inWorld,
                    this.newWorld,
                    this.controls,
                ]),
                this.settings,
                this.custom.gallery.element,
                this.kept.element,
                this.graphics.element,
                this.credits.element,
            ],
        );
        // Not before the card has faded, or the world behind it would show in place of the picture for a moment.
        this.root.addEventListener('transitionend', ({ target }) => {
            if (target === this.root && !this.isShown) this.backdrop.clear();
        });
        // Out of sight until it knows which worlds there are to choose from, or which one loads.
        this.root.hidden = true;
        parent.append(this.root);
    }

    /**
     * Opens on the choice between the world played last and a new one, or straight on what a new world will
     * be where none was played. The new world's dream starts as the last one's. `trouble` is said in place of
     * what the last world is, if something went wrong.
     */
    choose(last: WorldOnCard | undefined, dream: Dream, trouble?: string): void {
        this.setDream(dream);
        this.showStamp(last?.seed ?? randomSeed());
        this.lastPicture = last?.left?.picture;
        if (!last) {
            this.chooseNewWorld(undefined);
            return;
        }
        murmur(this.worldText, trouble ?? worldLine(last));
        this.show('choosing');
        this.visible = true;
        this.continueButton.focus();
    }

    /** Shows the world now loading, new or taken up again, and its progress from nothing. */
    load(world: WorldOnCard): void {
        this.setDream(world.dream);
        this.showStamp(world.seed);
        this.lookBack(world.left?.picture);
        murmur(this.worldText, worldLine(world));
        this.showProgress(0, 'Falling asleep…');
        this.enterButton.textContent = 'Enter';
        this.show('loading');
        this.visible = true;
    }

    showProgress(fraction: number, message: string): void {
        this.root.style.setProperty('--progress', String(clamp(fraction, 0, 1)));
        murmur(this.status, message);
    }

    /**
     * Offers the way into the world once loaded, saying nothing under the title unless the dream has ended:
     * `home` when the player came home through the exit and has yet to sleep; `awake` once they have woken.
     */
    showReady(ending?: 'home' | 'awake'): void {
        const message =
            ending === 'home' ? 'You are home. Get some sleep.' : ending === 'awake' ? 'You are awake, at home.' : '';
        this.showProgress(1, message);
        this.show('ready');
    }

    /** Opens the graphics menu, or shuts it. Opened `fromWalk`, the walk goes on as it is shut. */
    toggleGraphics(fromWalk: boolean): void {
        if (this.graphics.isOpen) {
            this.graphics.close();
            return;
        }
        const covers = [this.kept.element, this.custom.gallery.element, this.credits.element];
        const isCovered = covers.some(({ hidden }) => !hidden);
        if (this.mode === 'loading' || isCovered) return;

        this.walksOn = fromWalk;
        // Seen at once, or the menu could not take the focus: the browser lets go of the pointer only later.
        this.visible = true;
        this.graphics.open();
    }

    /** Says under the world's name what became of the last dream, until the page is left. */
    note(text: string): void {
        this.noteText.textContent = text;
    }

    get isShown(): boolean {
        return !this.root.classList.contains('hidden');
    }

    /** Shown while the player is out of the world loaded behind it, paused once they have stepped in. */
    set visible(visible: boolean) {
        if (visible) this.root.hidden = false;
        this.root.classList.toggle('hidden', !visible);
        if (!visible && (this.mode === 'ready' || this.mode === 'newWorld')) this.show('paused');
        if (visible && this.mode === 'paused') this.backdrop.clear();
    }

    /** Has `picture` behind the card, the view a dream was left with, or places of the dream where there is none. */
    private lookBack(picture: string | undefined): void {
        if (picture) this.backdrop.remember(picture);
        else this.backdrop.wander();
    }

    /** What a new world will be: the dream dial, a custom dream's places and the seed, then Begin or Back. */
    private newWorldPanel(actions: TitleScreenActions): HTMLDivElement {
        this.backButton.addEventListener('click', () => {
            if (!this.backTo) return;

            this.show(this.backTo);
            (this.backTo === 'choosing' ? this.newWorldButton : this.leaveButton).focus();
        });
        this.beginButton.addEventListener('click', () => {
            const chosen = this.chosenDream();
            if (chosen) actions.newWorld(seedFromText(this.seedInput.value), chosen);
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
        return element('div', { className: 'new-world' }, [
            element('div', { className: 'setting dream' }, [
                element('span', { text: 'dream' }),
                element('span', { className: 'dial' }, dial),
                this.customButton,
            ]),
            this.custom.element,
            element('label', { className: 'setting seed' }, [element('span', { text: 'seed' }), this.seedInput]),
            element('div', { className: 'buttons' }, [this.beginButton, this.backButton, this.loadButton]),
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

    /** Shows what a new world will be, with a fresh seed, and *Back* to `from` where there is one. */
    private chooseNewWorld(from: Mode | undefined): void {
        this.backTo = from;
        this.seedInput.value = String(randomSeed());
        this.backButton.hidden = !from;
        this.loadButton.hidden = !!from;
        murmur(this.worldText, 'A new world');
        this.show('newWorld');
        fetchPlaces();
        this.visible = true;
        this.presetButton.focus();
    }

    private show(mode: Mode): void {
        this.mode = mode;
        this.root.dataset.mode = mode;
        if (mode === 'choosing') this.lookBack(this.lastPicture);
        if (mode === 'newWorld' && this.backTo !== 'paused') this.backdrop.wander();
        this.controls.hidden = mode !== 'paused';
        this.opening.hidden = mode !== 'choosing';
        this.newWorld.hidden = mode !== 'newWorld';
        this.inWorld.hidden = mode !== 'ready' && mode !== 'paused';
        this.otherButton.hidden = mode !== 'paused';
        this.leaveButton.hidden = mode !== 'paused';
        this.settings.hidden = mode === 'loading';
        this.showSettings();
        if (mode === 'paused') this.enterButton.textContent = 'Continue';
        if (mode === 'choosing' || mode === 'newWorld') this.status.textContent = '';
    }

    private bindSettings({ toggleMusic }: SettingsActions): void {
        this.musicButton.addEventListener('click', () => {
            toggleMusic();
            this.showSettings();
        });
        this.graphicsButton.addEventListener('click', () => this.toggleGraphics(false));
        this.fullScreenButton.addEventListener('click', () => void toggleFullScreen());
        this.installButton.addEventListener('click', () => {
            if (installWay() === 'asked') void askToInstall();
            else murmur(this.installButton, 'Share, then Add to Home Screen');
        });
        this.creditsButton.addEventListener('click', () => this.credits.open());
        this.quitButton.addEventListener('click', () => desktop?.quit());
        watchFullScreen(() => this.showSettings());
        onInstallChange(() => this.showSettings());
    }

    private showSettings(): void {
        const { musicOn } = this.actions.settings;
        this.musicButton.hidden = this.mode !== 'paused';
        this.musicButton.textContent = `music ${musicOn() ? 'on' : 'off'}`;
        this.fullScreenButton.hidden = !canChangeFullScreen();
        this.fullScreenButton.textContent = isFullScreen() ? 'leave full screen' : 'full screen';
        this.installButton.hidden = !installWay();
        this.installButton.textContent = 'install as an app';
    }

    private showStamp(seed: number): void {
        this.stamp.textContent = dateStamp(seed);
    }

    /** Sets the dial and a custom dream's places to `dream`, for the next new world. */
    private setDream(dream: Dream): void {
        this.choice = dream.kind === 'custom' ? 'custom' : dream.kind === 'preset' ? dream.preset : defaultPreset;
        if (dream.kind === 'custom') this.custom.setSteps(dream.steps);
        this.showPreset();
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
}
