import { App, type AppOptions, storedMusicOn } from './App';
import { TitleMusic } from './audio/TitleMusic';
import { type Dream, defaultDream } from './design/presets';
import type { KeptSharpness } from './rendering/KeptSharpness';
import type { OpeningWatch } from './rendering/OpeningWatch';
import { engineOf, engines, keepPicture, type PictureSettings } from './rendering/picture';
import { element } from './ui/dom';
import { PadControls } from './ui/PadControls';
import { TitleScreen, type WorldOnCard } from './ui/TitleScreen';
import { shelfDatabase } from './world/shelfDatabase';
import { WorldShelf } from './world/WorldShelf';
import { fetchWorldFiles } from './world/worldFiles';
import { lastPlayedWorld, loadSave, savedDream, type WorldExport, worldKey } from './world/worldSave';

/** How every world of this visit is opened, apart from its seed and dream. */
export type GameSettings = Omit<AppOptions, 'seed' | 'dream' | 'drawing' | 'sharpness'>;

/** The URL parameters that name a world, left behind with it. */
const worldParameters = ['seed', 'preset', 'dream', 'world'] as const;

/** A world as the card names it, saying how long it has been walked if it was walked before. */
const worldOnCard = (seed: number, dream: Dream): WorldOnCard => {
    const save = loadSave(seed, dream);
    return {
        seed,
        dream,
        walkedSeconds: save.player && (save.playSeconds ?? 0),
        left: save.left,
        ...(save.sunken ? { sunken: true as const } : {}),
    };
};

/**
 * The game on this page: the title card and the music under it, which last the whole visit, and the world
 * being walked. Opening another world leaves the last behind, kept as it was left, without a reload, so the
 * music plays on.
 */
export class Game {
    private readonly title: TitleScreen;
    private titleMusic?: TitleMusic;
    private app?: App;
    private readonly shelf = new WorldShelf(shelfDatabase);
    /** The world *Continue* takes up. */
    private last?: { seed: number; dream: Dream };
    /** The key of the world opened, once it is loading, until the card is back to choosing. */
    private walking?: string;
    /** How the picture is drawn, in this world and the next. */
    private picture: PictureSettings;
    /** How many worlds were asked for, so that of two asked for at once only the later opens. */
    private asked = 0;

    /**
     * @param opening Remembers the dream in front of the player, for the next page to know if this one was closed on it.
     * @param sharpness Remembers how sharp a picture this machine keeps up with.
     * @param fatal Hears a world that could not be built, as where the browser cannot draw it.
     */
    constructor(
        private readonly root: HTMLElement,
        private readonly settings: GameSettings,
        private readonly opening: OpeningWatch,
        private readonly sharpness: KeptSharpness,
        private readonly fatal: (error: unknown) => void,
    ) {
        this.picture = settings.picture;
        this.title = new TitleScreen(root, {
            continueLast: () => {
                if (this.last) this.switchTo(this.last, true);
            },
            newWorld: (seed, dream) => this.switchTo({ seed, dream }),
            enter: () => this.app?.enter(),
            settings: {
                musicOn: storedMusicOn,
                toggleMusic: () => this.app?.toggleMusic(),
                picture: () => this.picture,
                applyPicture: (picture) => {
                    if (picture.engine !== this.picture.engine) opening.choose(engines[picture.engine]);
                    this.picture = picture;
                    keepPicture(picture);
                    this.app?.drawAs(picture);
                },
            },
            kept: {
                list: () => this.shelf.list(),
                walking: () => this.walking,
                open: (world) => {
                    if (world.key === this.walking) this.app?.enter();
                    else this.switchTo(world, true);
                },
                openCopy: (world) => void this.openCopy(world),
                copyOf: (world) => this.shelf.copyOf(world),
                forget: (world) => this.shelf.forget(world),
                // The last world may have been forgotten, and the card must offer another.
                closed: () => {
                    if (!this.walking) void this.choose();
                },
            },
        });
        new PadControls(() => this.app?.hands);
        const { lost, drawing } = opening;
        if (lost) {
            sharpness.fallBack(lost.drawing !== engines.light);
            if (engineOf(drawing) !== this.picture.engine) {
                this.picture = { ...this.picture, engine: engineOf(drawing) };
                keepPicture(this.picture);
            }
            const now = lost.drawing === drawing ? '' : ` This one is ${drawing}.`;
            this.title.note(`This machine let go of the last dream (${lost.drawing}: ${lost.stage}).${now}`);
        }
        window.addEventListener('pagehide', () => opening.left());
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) opening.left();
            else if (this.walking) opening.returned();
        });
    }

    /** Opens on the choice between the world played last, where it was walked, another kept, and a new one. */
    offer(): void {
        this.playTitleMusic();
        void this.choose();
        void fetchWorldFiles();
    }

    /** Shows the choice of worlds: the one played last, or where it was never walked, the last that was. */
    private async choose(trouble?: string): Promise<void> {
        const played = lastPlayedWorld();
        const card = played && worldOnCard(played.seed, played.dream);
        const last: WorldOnCard | undefined =
            (await this.shelf.lastLeft()) ?? (card?.walkedSeconds === undefined ? (await this.shelf.list())[0] : card);
        this.last = last;
        this.title.choose(last, last?.dream ?? played?.dream ?? defaultDream, trouble);
    }

    /**
     * Leaves the world being walked, if any, and loads the world of this seed and dream behind the card. A world
     * known to be `kept` is never begun afresh where it cannot be read: the card offers the choice again.
     */
    async open(seed: number, dream: Dream, kept = false): Promise<void> {
        const asked = ++this.asked;
        this.leave();
        const isOut = await this.shelf.bringOut(seed, dream);
        if (asked !== this.asked) return;

        if (kept && !isOut) {
            await this.choose('That dream would not come back. Try again in a while.');
            return;
        }
        this.walking = worldKey(seed, dream);
        this.playTitleMusic();
        this.title.load(worldOnCard(seed, dream));
        // Under the card, so the card and the world's own overlays keep their order.
        const world = element('div', { className: 'world-view' });
        this.root.prepend(world);
        try {
            this.app = await App.create(
                world,
                {
                    ...this.settings,
                    picture: this.picture,
                    seed,
                    dream,
                    drawing: this.opening.begin(),
                    sharpness: this.sharpness.value,
                },
                {
                    title: this.title,
                    titleMusic: () => this.playTitleMusic(),
                    openWorld: (next, nextDream) => this.switchTo({ seed: next, dream: nextDream }),
                    openCopy: (copy) => void this.openCopy(copy),
                    reached: (stage) => {
                        if (!document.hidden) this.opening.reached(stage);
                    },
                    lostPicture: (reason) => this.lostPicture(reason),
                    leftOff: () => {
                        if (!this.settings.debugView && !this.settings.playthrough)
                            void this.shelf.layDown(seed, dream);
                    },
                    keepsUp: (sharpness, hasTimeToSpare) => this.sharpness.keepsUp(sharpness, hasTimeToSpare),
                },
            );
        } catch (error) {
            this.fatal(error);
        }
    }

    /**
     * Begins the page again once its picture is gone, drawn a lighter way if there is one and it went before the player's
     * eyes. Out of sight it may be taken from any page, and the page waits to be looked at.
     */
    private lostPicture(reason: string): void {
        // Whatever photographs or plays the dream hears of it from the page, which must stay to say so.
        if (this.settings.debugView || this.settings.playthrough) return;

        if (document.hidden) {
            document.addEventListener('visibilitychange', () => location.reload(), { once: true });
            return;
        }

        this.opening.lose(reason);
        if (this.opening.hasLighter) location.reload();
        // Back to the card, which waits to be asked, or a world the URL names would be lost over and over.
        else location.replace(location.pathname);
    }

    /** Saves the world being walked and takes it off the page. */
    private leave(): void {
        this.opening.left();
        this.app?.dispose();
        this.app = undefined;
        this.walking = undefined;
    }

    /** Opens a world read from a file. The one being walked is left first, or it would be saved over the copy. */
    private async openCopy(world: WorldExport): Promise<void> {
        this.leave();
        await this.shelf.keepCopy(world);
        this.switchTo({ seed: world.seed, dream: savedDream(world) }, true);
    }

    /** Opens a world chosen in the game, forgetting the one the URL named, so a reload opens on the card. */
    private switchTo({ seed, dream }: { seed: number; dream: Dream }, kept = false): void {
        const url = new URL(location.href);
        for (const name of worldParameters) url.searchParams.delete(name);
        history.replaceState(null, '', url);
        void this.open(seed, dream, kept);
    }

    /** Plays the music under the card, a new passage once the last has faded out on entering a world; none for a pinned camera. */
    private playTitleMusic(): TitleMusic | undefined {
        if (this.settings.debugView) return undefined;

        if (!this.titleMusic || this.titleMusic.hasEnded) this.titleMusic = new TitleMusic(storedMusicOn());
        return this.titleMusic;
    }
}
