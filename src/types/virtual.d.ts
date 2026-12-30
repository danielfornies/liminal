/** A hash of the texture worker's sources, from the `texture-version` plugin in `vite.config.ts`. */
declare module 'virtual:texture-version' {
    export const textureVersion: string;
}

/** The photographs of the rooms, packed (`thumbnailPacks` in `vite.config.ts`). */
declare module 'virtual:thumbnail-packs' {
    /** Where each pack is served, by its name (`packOf` in `ui/thumbnailPack.ts`). */
    export const packUrls: Readonly<Record<string, string>>;
}
