import type { ArchetypeId } from '../design/archetypes';
import { pictureOf, roomsOf, stepLabel, stepZones } from '../design/dreamSteps';
import type { DreamStep } from '../design/presets';
import type { ZoneId } from '../types/world';
import { element } from './dom';

/** Where a room's photograph is served, as `scripts/thumbnails/capture.ts` takes it. */
export const thumbnailUrl = (room: ArchetypeId): string => `${import.meta.env.BASE_URL}thumbnails/${room}.webp`;

/** An empty picture, shown in place of a photograph not taken yet. */
const blank = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** A room's photograph, or a blank print where none has been taken yet. */
export const thumbnail = (room: ArchetypeId): HTMLImageElement => {
    const image = element('img', { attributes: { src: thumbnailUrl(room), alt: '', loading: 'lazy' } });
    image.addEventListener('error', () => image.setAttribute('src', blank), { once: true });
    return image;
};

/** A print in the gallery: a photograph, its name, and a line beneath. */
const print = (room: ArchetypeId, name: string, note: string, choose: () => void): HTMLButtonElement => {
    const button = element('button', { className: 'print' }, [
        thumbnail(room),
        element('span', { className: 'name', text: name }),
        element('span', { className: 'note', text: note }),
    ]);
    button.addEventListener('click', choose);
    return button;
};

/**
 * The places a custom dream can hold, shown as prints to choose from. Every place is a zone, and lasts a
 * stretch of the walk. Opening one shows its rooms: take the place as it comes, or ask for every room of
 * its stretch to be one of them.
 */
export class DreamGallery {
    private readonly title = element('h2');
    private readonly hint = element('p', { className: 'hint' });
    private readonly backButton = element('button', { className: 'back', text: '‹ all places' });
    private readonly grid = element('div', { className: 'grid' });
    readonly element = element('div', {
        className: 'gallery',
        attributes: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Choose a place' },
    });

    /** `closed` hears when the gallery shuts, chosen or not, to take the focus back. */
    constructor(
        private readonly choose: (step: DreamStep) => void,
        private readonly closed: () => void,
    ) {
        const closeButton = element('button', { className: 'close', text: 'close' });
        closeButton.addEventListener('click', () => this.close());
        this.backButton.addEventListener('click', () => this.showPlaces());
        this.element.append(element('header', {}, [this.backButton, this.title, closeButton]), this.hint, this.grid);
        this.element.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape') return;

            event.stopPropagation();
            this.close();
        });
        this.element.hidden = true;
    }

    open(): void {
        this.element.hidden = false;
        this.showPlaces();
    }

    close(): void {
        this.element.hidden = true;
        this.closed();
    }

    private showPlaces(): void {
        this.title.textContent = 'Choose a place';
        this.hint.textContent = 'Each place you add is a stretch of the walk, in the order you add them.';
        this.backButton.hidden = true;
        this.grid.replaceChildren(
            ...stepZones.map((zone) => {
                const count = roomsOf(zone).length;
                return print(pictureOf({ zone }), stepLabel({ zone }).place, `${count} rooms`, () =>
                    this.showRooms(zone),
                );
            }),
        );
        this.focusFirst();
    }

    private showRooms(zone: ZoneId): void {
        const { place } = stepLabel({ zone });
        this.title.textContent = place;
        this.hint.textContent = `Take ${place} as it comes, or ask for one room all the way through its stretch.`;
        this.backButton.hidden = false;
        const take = (step: DreamStep) => () => {
            this.choose(step);
            this.close();
        };
        this.grid.replaceChildren(
            print(pictureOf({ zone }), 'Any room', 'its rooms as they come', take({ zone })),
            ...roomsOf(zone).map((room) =>
                print(
                    room,
                    stepLabel({ zone, archetype: room }).room ?? room,
                    'this room all the way',
                    take({ zone, archetype: room }),
                ),
            ),
        );
        this.grid.scrollTop = 0;
        this.focusFirst();
    }

    private focusFirst(): void {
        this.grid.querySelector('button')?.focus();
    }
}
