import { dreamName } from '../design/presets';
import { zones } from '../design/zones';
import type { KeptWorld } from '../world/WorldShelf';
import { parseExport, savedDream, type WorldExport, worldKey } from '../world/worldSave';
import { thumbnail } from './DreamGallery';
import { download, element, pickTextFile } from './dom';
import { blankPicture, GalleryFrame, printOf } from './GalleryFrame';
import { walkedFor, whenIn } from './words';

export type KeptDreamsActions = {
    /** The dreams kept, the one left last first. */
    list: () => Promise<KeptWorld[]>;
    /** The key of the world loaded behind the card, if any: it can be gone back to, but not forgotten. */
    walking: () => string | undefined;
    open: (world: KeptWorld) => void;
    /** Opens a world read from a file, in place of any kept of the same seed and dream. */
    openCopy: (world: WorldExport) => void;
    /** A world written out for a file. */
    copyOf: (world: KeptWorld) => Promise<string | undefined>;
    forget: (world: KeptWorld) => Promise<void>;
    /** Hears when the player shuts the gallery without choosing a dream. */
    closed: () => void;
};

const endings = {
    home: 'home, and yet to sleep',
    awake: 'awake, at home',
    out: 'gone out into the morning',
} satisfies Record<NonNullable<KeptWorld['ending']>, string>;

/** The view the player had as they left, or where none was taken, a photograph of a room like the one they were in. */
const pictureOf = ({ left, room }: KeptWorld): HTMLImageElement => {
    if (!left?.picture && room) return thumbnail(room.archetype);
    return element('img', { attributes: { src: left?.picture ?? blankPicture, alt: '' } });
};

/** Where a dream was left, how long it was walked, and when. */
const notesOf = ({ left, room, ending, walkedSeconds }: KeptWorld): string[] => {
    const place = ending ? endings[ending] : room && zones[room.zone].label;
    const walked = walkedFor(walkedSeconds);
    return [[place, walked && `${walked} in`].filter(Boolean).join(' · '), left ? whenIn(left.at) : ''].filter(Boolean);
};

/** How long a dream was walked, as part of a sentence, if it was for a minute or more. */
const walkOf = ({ walkedSeconds }: KeptWorld): string => {
    const walked = walkedFor(walkedSeconds);
    return walked && `, walked for ${walked}`;
};

/** When a dream was left, as part of a sentence, if that is known. */
const leavingOf = ({ left }: KeptWorld): string => (left ? `, left ${whenIn(left.at)}` : '');

/**
 * Every dream the player has walked, each a print of the view they had as they left it. Choosing one goes back
 * to it. Each can be written to a file, to keep or to take to another computer, and read back from one.
 */
export class KeptDreams {
    private readonly loadButton = element('button', { className: 'load', text: 'load a copy' });
    private readonly question = element('div', { className: 'question' });
    private readonly frame: GalleryFrame;
    private worlds: KeptWorld[] = [];

    constructor(private readonly actions: KeptDreamsActions) {
        this.frame = new GalleryFrame('Your dreams', { after: [this.loadButton] }, actions.closed);
        this.frame.title.textContent = 'Your dreams';
        this.frame.hint.after(this.question);
        this.loadButton.addEventListener('click', () => void this.loadCopy());
    }

    get element(): HTMLDivElement {
        return this.frame.element;
    }

    async open(): Promise<void> {
        this.frame.open();
        await this.refresh();
    }

    /** Asks for a file and opens the world in it, once the player agrees if it takes the place of one kept. */
    async loadCopy(): Promise<void> {
        const text = await pickTextFile('application/json');
        if (text === undefined) return;

        const world = parseExport(text);
        await this.open();
        if (!world) {
            this.frame.hint.textContent = 'There is no dream in that file.';
            return;
        }
        const take = () => {
            this.frame.hide();
            this.actions.openCopy(world);
        };
        const kept = this.worlds.find(({ key }) => key === worldKey(world.seed, savedDream(world)));
        if (!kept) take();
        else
            this.ask(
                `You have this dream already${walkOf(kept)}. The copy would take its place.`,
                'Take the copy',
                'Keep mine',
                take,
            );
    }

    private async refresh(): Promise<void> {
        this.worlds = await this.actions.list();
        this.question.hidden = true;
        this.frame.hint.textContent = this.worlds.length
            ? 'Every dream waits where you left it. Choose one to go back.'
            : 'No dream is kept here yet.';
        this.frame.show(this.worlds.map((world) => this.printOf(world)));
    }

    private printOf(world: KeptWorld): HTMLDivElement {
        const isWalking = world.key === this.actions.walking();
        const name = `${dreamName(world.dream)}${isWalking ? ' · you are here' : ''}`;
        const print = printOf(pictureOf(world), name, notesOf(world), () => {
            this.frame.hide();
            this.actions.open(world);
        });
        const copyButton = element('button', { text: 'keep a copy' });
        copyButton.addEventListener('click', () => void this.keepCopy(world));
        const forgetButton = element('button', { text: 'forget' });
        forgetButton.addEventListener('click', () => this.askToForget(world));
        return element('div', { className: 'kept' }, [
            print,
            element('div', { className: 'moves' }, isWalking ? [copyButton] : [copyButton, forgetButton]),
        ]);
    }

    private async keepCopy(world: KeptWorld): Promise<void> {
        const text = await this.actions.copyOf(world).catch(() => undefined);
        if (text) download(`wake-up-${world.seed}.json`, text);
        else this.frame.hint.textContent = 'That dream could not be copied.';
    }

    private askToForget(world: KeptWorld): void {
        this.ask(
            `Forget ${dreamName(world.dream)}${leavingOf(world)}? Your walk through it is lost for good.`,
            'Forget it',
            'Keep it',
            () =>
                void this.actions.forget(world).then(
                    () => this.refresh(),
                    () => {
                        this.frame.hint.textContent = 'That dream would not be forgotten.';
                    },
                ),
        );
    }

    /** Puts a question over the prints: `yes` does it, `no` leaves everything as it was. */
    private ask(text: string, yes: string, no: string, act: () => void): void {
        const [yesButton, noButton] = [yes, no].map((answer) => element('button', { text: answer }));
        yesButton.addEventListener('click', () => {
            this.question.hidden = true;
            act();
        });
        noButton.addEventListener('click', () => {
            this.question.hidden = true;
            this.frame.focusFirst();
        });
        this.question.replaceChildren(element('p', { text }), yesButton, noButton);
        this.question.hidden = false;
        noButton.focus();
    }
}
