import { packUrls } from 'virtual:thumbnail-packs';
import type { ArchetypeId } from '../design/archetypes';
import { element } from './dom';
import { blankPicture } from './GalleryFrame';
import { unpacked } from './packing';
import { packOf } from './thumbnailPack';

/** The photographs of each pack asked for, by room, as addresses an image can show. */
const packs = new Map<string, Promise<Map<string, string>>>();

const fetchPack = async (name: string): Promise<Map<string, string>> => {
    const response = await fetch(packUrls[name], { priority: 'low' });
    if (!response.ok) throw new Error(`No photographs of ${name}: ${response.status}`);

    const files = unpacked(await response.arrayBuffer());
    return new Map(
        [...files].map(([room, file]) => [room, URL.createObjectURL(new Blob([file], { type: 'image/webp' }))]),
    );
};

const photographsIn = (name: string): Promise<Map<string, string>> => {
    const asked = packs.get(name);
    if (asked) return asked;

    const photographs = fetchPack(name);
    packs.set(name, photographs);
    // Asked for again the next time a print of it is shown.
    photographs.catch(() => packs.delete(name));
    return photographs;
};

/** Fetches the gallery's first page of prints behind anything else, so that it opens with them. */
export const fetchPlaces = (): void => {
    photographsIn('places').catch(() => undefined);
};

/** A room's photograph, or a blank print until it has come, and where none has been taken yet. */
export const thumbnail = (room: ArchetypeId): HTMLImageElement => {
    const image = element('img', { attributes: { src: blankPicture, alt: '', decoding: 'async' } });
    const pack = packOf(room);
    // A place none of whose rooms were photographed has no pack.
    if (!pack || !(pack in packUrls)) return image;

    photographsIn(pack).then(
        (photographs) => {
            const photograph = photographs.get(room);
            if (photograph) image.src = photograph;
        },
        (error: unknown) => console.warn('The photographs of the rooms would not load', error),
    );
    return image;
};
