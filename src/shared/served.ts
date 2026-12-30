/**
 * Where a file under `public/` is served. The build names its files from the page, so that the game runs from any
 * folder: the root of its own site, a folder of a store's, or a desktop's disk. A worker names them from itself
 * instead, and is served from `assets/`, one folder down.
 */
export const servedUrl = (path: string): string => {
    const named = `${import.meta.env.BASE_URL}${path}`;
    if (typeof location === 'undefined') return named;

    return new URL(named, typeof document === 'undefined' ? new URL('../', location.href) : document.baseURI).href;
};
