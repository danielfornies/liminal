import { App, type AppOptions, storedMusicOn } from './App';
import { TitleMusic } from './audio/TitleMusic';
import { type Dream, defaultDream } from './design/presets';
import { element } from './ui/dom';
import { TitleScreen, type WorldOnCard } from './ui/TitleScreen';
import { fetchWorldFiles } from './world/worldFiles';
import { lastPlayedWorld, loadSave } from './world/worldSave';

/** How every world of this visit is opened, apart from its seed and dream. */
export type GameSettings = Omit<AppOptions, 'seed' | 'dream'>;

/** The URL parameters that name a world, left behind with it. */
const worldParameters = ['seed', 'preset', 'dream', 'world'] as const;

/** A world as the card names it, saying how long it has been walked if it was walked before. */
const worldOnCard = (seed: number, dream: Dream): WorldOnCard => {
    const save = loadSave(seed, dream);
    return { seed, dream, walkedSeconds: save.player && (save.playSeconds ?? 0) };
};

/**
 * The game on this page: the title card and the music under it, which last the whole visit, and the world
 * being walked. Opening another world leaves the last behind without a reload, so the music plays on.
 */
export class Game {
    private readonly title: TitleScreen;
    private titleMusic?: TitleMusic;
    private app?: App;

    /** @param fatal Hears a world that could not be built, as where the browser cannot draw it. */
    constructor(
        private readonly root: HTMLElement,
        private readonly settings: GameSettings,
        private readonly fatal: (error: unknown) => void,
    ) {
        this.title = new TitleScreen(root, {
            continueLast: () => {
                const last = lastPlayedWorld();
                if (last) this.switchTo(last.seed, last.dream);
            },
            newWorld: (seed, dream) => this.switchTo(seed, dream),
            enter: () => this.app?.enter(),
        });
    }

    /** Opens on the choice between the world played last, where it was walked, and a new one. */
    offer(): void {
        this.playTitleMusic();
        const last = lastPlayedWorld();
        const card = last && worldOnCard(last.seed, last.dream);
        this.title.choose(card?.walkedSeconds === undefined ? undefined : card, last?.dream ?? defaultDream);
        void fetchWorldFiles();
    }

    /** Leaves the world being walked, if any, and loads the world of this seed and dream behind the card. */
    async open(seed: number, dream: Dream): Promise<void> {
        this.app?.dispose();
        this.app = undefined;
        if (!this.settings.debugView) this.playTitleMusic();
        this.title.load(worldOnCard(seed, dream));
        // Under the card, so the card and the world's own overlays keep their order.
        const world = element('div', { className: 'world-view' });
        this.root.prepend(world);
        try {
            this.app = await App.create(
                world,
                { ...this.settings, seed, dream },
                {
                    title: this.title,
                    titleMusic: this.titleMusic,
                    openWorld: (next, nextDream) => this.switchTo(next, nextDream),
                },
            );
        } catch (error) {
            this.fatal(error);
        }
    }

    /** Opens a world chosen in the game, forgetting the one the URL named, so a reload opens on the card. */
    private switchTo(seed: number, dream: Dream): void {
        const url = new URL(location.href);
        for (const name of worldParameters) url.searchParams.delete(name);
        history.replaceState(null, '', url);
        void this.open(seed, dream);
    }

    /** Plays the music under the card, a new passage once the last has faded out on entering a world. */
    private playTitleMusic(): void {
        if (!this.titleMusic || this.titleMusic.hasEnded) this.titleMusic = new TitleMusic(storedMusicOn());
    }
}
