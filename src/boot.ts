/**
 * The first code the page runs, and all it needs before the game: it holds the signature in `index.html` up
 * while the game downloads, lets it go dark, and opens the game on the title card. Import nothing here
 * outright, since whatever it imports delays the signature's end and downloads apart from the game.
 */

/** How long the signature stays at least, from opening the page, so that it surfaces whole; a click or key cuts it short. */
const signatureSeconds = 3.6;
/** How long the dark takes to close over it, as its transition in `index.html` does. */
const darkeningSeconds = 1.4;
/** How long the title's typefaces may keep the card waiting before it opens in another. */
const typefaceSeconds = 4;

const wait = (seconds: number): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, Math.max(0, seconds) * 1000));

/** Resolves at the first click or key. */
const touched = (): Promise<void> =>
    new Promise((resolve) => {
        for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => resolve(), { once: true });
    });

/** Fetches the typefaces of the card, so that it never opens in one and changes to another. */
const typefaces = (): Promise<unknown> =>
    Promise.all(
        ["200 1em 'Spectral'", "300 1em 'Spectral'", "1em 'Ysabeau'"].map((font) => document.fonts.load(font)),
    ).catch(() => undefined);

/** The browser's offer to install the game, which may come before the game that makes it has downloaded. */
let installOffer: Event | undefined;
addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installOffer = event;
});

const signature = document.getElementById('signature');
const skipped = touched();

const boot = async (): Promise<void> => {
    const { opensOnCard, openGame } = await import('./main');
    if (opensOnCard) {
        await Promise.race([typefaces(), wait(typefaceSeconds)]);
        await Promise.race([skipped, wait(signatureSeconds - performance.now() / 1000)]);
        signature?.classList.add('leaving');
        await wait(darkeningSeconds);
    }
    signature?.remove();
    openGame(installOffer);
};

boot().catch((error: unknown) => {
    console.error(error);
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = 'The game did not finish downloading. Check your connection, then reload the page.';
    signature?.append(message);
});
