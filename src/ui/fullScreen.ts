import { isHandheld } from '../player/touch';
import { desktop } from '../shared/desktop';

/** Chrome's way of handing the page a key it would keep for itself, which TypeScript knows nothing of. */
type KeyboardWithLock = { lock: (codes: readonly string[]) => Promise<void> };

const isShownAs = (mode: 'fullscreen' | 'standalone'): boolean => matchMedia(`(display-mode: ${mode})`).matches;

/** Whether this is an iPhone or an iPad, which gives a game the whole screen only from the home screen. */
export const isAppleHandheld = isHandheld && 'standalone' in navigator;

export const isFullScreen = (): boolean => desktop?.fullScreen.isOn() ?? !!document.fullscreenElement;

/** Whether the game runs on a phone or a tablet as an app of its own, opened from the home screen. */
export const isApp = (): boolean =>
    isHandheld && !isFullScreen() && (isShownAs('fullscreen') || isShownAs('standalone'));

/**
 * Whether the page can take the whole screen or give it back. It can do neither for an app, which has the screen
 * already, nor once the browser's own key for it was pressed.
 */
export const canChangeFullScreen = (): boolean =>
    !!desktop ||
    isFullScreen() ||
    (!!document.fullscreenEnabled && !isAppleHandheld && !isApp() && !isShownAs('fullscreen'));

/** Takes the whole screen, or gives it back. A browser that refuses leaves it as it is. */
export const toggleFullScreen = async (): Promise<void> => {
    if (desktop) return desktop.fullScreen.toggle();
    if (isFullScreen()) return document.exitFullscreen().catch(() => undefined);

    try {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        // Escape pauses the game, and would leave full screen too. Handed to the page, it leaves only when held down.
        const { keyboard } = navigator as Navigator & { keyboard?: KeyboardWithLock };
        await keyboard?.lock?.(['Escape']);
    } catch {}
};

/** Has `changed` hear whenever the game takes the whole screen or gives it back, whoever asked for it. */
export const watchFullScreen = (changed: () => void): void => {
    desktop?.fullScreen.watch(changed);
    document.addEventListener('fullscreenchange', changed);
    matchMedia('(display-mode: fullscreen)').addEventListener('change', changed);
};
