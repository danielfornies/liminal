import type { ShelfDatabase } from '../world/shelfDatabase';

/**
 * What the desktop version lends the page (`desktop/src/preload.ts`), and a browser has none of: the player's dreams as
 * files, the window, and the way out of the game.
 */
export type Desktop = {
    dreams: Omit<ShelfDatabase, 'travels'>;
    fullScreen: {
        isOn: () => boolean;
        toggle: () => void;
        /** Has `changed` hear whenever the window takes the whole screen or gives it back. */
        watch: (changed: () => void) => void;
    };
    quit: () => void;
};
