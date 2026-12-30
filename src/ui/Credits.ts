import type { CreditSection } from './creditsList';
import { element } from './dom';
import { GalleryFrame } from './GalleryFrame';

const sectionOf = ({ title, note, page, names, licence }: CreditSection): HTMLElement =>
    element('section', {}, [
        element('h3', { text: title }),
        element('p', {}, [
            note,
            ...(page
                ? [
                      ' ',
                      element('a', {
                          text: page.name,
                          attributes: { href: page.url, target: '_blank', rel: 'noopener' },
                      }),
                  ]
                : []),
        ]),
        ...(names.length ? [element('p', { className: 'names', text: names.join(' · ') })] : []),
        ...(licence
            ? [element('details', {}, [element('summary', { text: 'licence' }), element('pre', { text: licence })])]
            : []),
    ]);

/** Whose work the dream is made of, laid over the card. Nothing of it is fetched until it is asked for. */
export class Credits {
    private readonly frame: GalleryFrame;
    private isFilled = false;

    /** @param closed Hears when the player shuts it. */
    constructor(closed: () => void) {
        this.frame = new GalleryFrame('Credits', {}, closed);
        this.frame.element.classList.add('credits');
        this.frame.title.textContent = 'Credits';
    }

    get element(): HTMLDivElement {
        return this.frame.element;
    }

    open(): void {
        this.frame.open();
        this.frame.focusFirst();
        if (!this.isFilled) void this.fill();
    }

    private async fill(): Promise<void> {
        try {
            const { creditSections } = await import('./creditsList');
            this.frame.show((await creditSections()).map(sectionOf));
            this.isFilled = true;
            this.frame.hint.textContent = 'Most of what you walk past was given away by the people who made it.';
        } catch (error) {
            console.warn('The credits would not load', error);
            this.frame.hint.textContent = 'The credits would not load. Check your connection, then open them again.';
        }
    }
}
