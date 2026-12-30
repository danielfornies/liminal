/** The names under which the page's side and the window's side of the desktop version speak to each other. */
export const channels = {
    cards: 'dreams:cards',
    save: 'dreams:save',
    put: 'dreams:put',
    delete: 'dreams:delete',
    isFullScreen: 'window:isFullScreen',
    toggleFullScreen: 'window:toggleFullScreen',
    fullScreenChanged: 'window:fullScreenChanged',
    quit: 'game:quit',
} as const;
