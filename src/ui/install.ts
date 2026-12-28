import { isHandheld } from '../player/touch';
import { isApp, isAppleHandheld } from './fullScreen';

/** The browser's offer to install the game as an app, which Chrome and its kin make. It can be taken up once. */
type InstallOffer = Event & { prompt: () => Promise<unknown> };

const isInstallOffer = (event: Event): event is InstallOffer => 'prompt' in event;

let offer: InstallOffer | undefined;
let changed: (() => void) | undefined;

const keep = (made: Event | undefined): void => {
    offer = made && isInstallOffer(made) ? made : undefined;
    changed?.();
};

/** Keeps the browser's offer for the card to make, from `early`, one made while the game was still downloading. */
export const watchInstall = (early: Event | undefined): void => {
    keep(early);
    addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        keep(event);
    });
    addEventListener('appinstalled', () => keep(undefined));
};

/** Has `heard` hear whenever the game can be installed, or no longer can. */
export const onInstallChange = (heard: () => void): void => {
    changed = heard;
};

/**
 * How a phone or a tablet can install the game: by the browser asking the player, or, on an iPhone or an iPad,
 * by the player's own hand. Undefined where it cannot, or already runs as an app.
 */
export const installWay = (): 'asked' | 'byHand' | undefined => {
    if (!isHandheld || isApp()) return undefined;

    return offer ? 'asked' : isAppleHandheld ? 'byHand' : undefined;
};

/** Has the browser ask the player whether to install the game. */
export const askToInstall = async (): Promise<void> => {
    const asked = offer;
    keep(undefined);
    await asked?.prompt().catch(() => undefined);
};
