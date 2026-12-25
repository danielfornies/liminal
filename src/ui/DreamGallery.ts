import { type ArchetypeId, archetypes } from '../design/archetypes';
import { pictureOf, roomsOfPlace, stepLabel, stepPlaces } from '../design/dreamSteps';
import type { DreamStep } from '../design/presets';
import type { ZoneId } from '../types/world';
import { element } from './dom';
import { blankPicture, GalleryFrame, printOf } from './GalleryFrame';

/** Where a room's photograph is served, as `scripts/thumbnails/capture.ts` takes it. */
export const thumbnailUrl = (room: ArchetypeId): string => `${import.meta.env.BASE_URL}thumbnails/${room}.webp`;

/** A room's photograph, or a blank print where none has been taken yet. */
export const thumbnail = (room: ArchetypeId): HTMLImageElement => {
    const image = element('img', { attributes: { src: thumbnailUrl(room), alt: '', loading: 'lazy' } });
    image.addEventListener('error', () => image.setAttribute('src', blankPicture), { once: true });
    return image;
};

/**
 * The places a custom dream can hold, shown as prints to choose from. Every place lasts a stretch of the
 * walk. Opening one shows its rooms: take the place as it comes, or ask for every room of its stretch to be
 * one of them.
 */
export class DreamGallery {
    private readonly backButton = element('button', { className: 'back', text: '‹ all places' });
    private readonly frame: GalleryFrame;

    /** `closed` hears when the gallery shuts, chosen or not, to take the focus back. */
    constructor(
        private readonly choose: (step: DreamStep) => void,
        closed: () => void,
    ) {
        this.frame = new GalleryFrame('Choose a place', { before: [this.backButton] }, closed);
        this.backButton.addEventListener('click', () => this.showPlaces());
    }

    get element(): HTMLDivElement {
        return this.frame.element;
    }

    open(): void {
        this.frame.open();
        this.showPlaces();
    }

    private showPlaces(): void {
        this.frame.title.textContent = 'Choose a place';
        this.frame.hint.textContent = 'Each place you add is a stretch of the walk, in the order you add them.';
        this.backButton.hidden = true;
        this.frame.show(
            stepPlaces.map((zone) =>
                printOf(
                    thumbnail(pictureOf({ zone })),
                    stepLabel({ zone }).place,
                    [`${roomsOfPlace(zone).length} rooms`],
                    () => this.showRooms(zone),
                ),
            ),
        );
    }

    private showRooms(zone: ZoneId): void {
        const { place } = stepLabel({ zone });
        this.frame.title.textContent = place;
        this.frame.hint.textContent = `Take ${place} as it comes, or ask for one room all the way through its stretch.`;
        this.backButton.hidden = false;
        const take = (step: DreamStep) => () => {
            this.choose(step);
            this.frame.close();
        };
        this.frame.show([
            printOf(thumbnail(pictureOf({ zone })), 'Any room', ['its rooms as they come'], take({ zone })),
            ...roomsOfPlace(zone).map((room) =>
                printOf(
                    thumbnail(room),
                    stepLabel({ zone: archetypes[room].zone, archetype: room }).room ?? room,
                    ['this room all the way'],
                    take({ zone: archetypes[room].zone, archetype: room }),
                ),
            ),
        ]);
    }
}
