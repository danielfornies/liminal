import { element } from './dom';

/** An empty picture, shown in place of a photograph there is none of. */
export const blankPicture = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** A print in a gallery: a photograph, its name, and the lines beneath. */
export const printOf = (
    image: HTMLImageElement,
    name: string,
    notes: string[],
    choose: () => void,
): HTMLButtonElement => {
    const button = element('button', { className: 'print' }, [
        image,
        element('span', { className: 'name', text: name }),
        ...notes.map((text) => element('span', { className: 'note', text })),
    ]);
    button.addEventListener('click', choose);
    return button;
};

/** A gallery laid over the whole title card: a title, a line under it, and a grid of prints to choose from. */
export class GalleryFrame {
    readonly title = element('h2');
    readonly hint = element('p', { className: 'hint', attributes: { 'aria-live': 'polite' } });
    readonly grid = element('div', { className: 'grid' });
    readonly element: HTMLDivElement;
    private readonly closeButton = element('button', { className: 'close', text: 'close' });

    /**
     * @param before What stands in the header ahead of the title, and `after` what follows it.
     * @param closed Hears when the player shuts the gallery, to take the focus back.
     */
    constructor(
        label: string,
        { before = [], after = [] }: { before?: Node[]; after?: Node[] },
        private readonly closed: () => void,
    ) {
        this.element = element(
            'div',
            { className: 'gallery', attributes: { role: 'dialog', 'aria-modal': 'true', 'aria-label': label } },
            [element('header', {}, [...before, this.title, ...after, this.closeButton]), this.hint, this.grid],
        );
        this.closeButton.addEventListener('click', () => this.close());
        this.element.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape') return;

            event.stopPropagation();
            this.close();
        });
        this.element.hidden = true;
    }

    open(): void {
        this.element.hidden = false;
    }

    /** Shuts it and lets go of its prints: a page of photographs takes tens of megabytes unpacked, seen or not. */
    hide(): void {
        this.element.hidden = true;
        this.grid.replaceChildren();
    }

    close(): void {
        this.hide();
        this.closed();
    }

    /** Lays out the prints from the top, the first ready to be chosen. */
    show(prints: Node[]): void {
        this.grid.replaceChildren(...prints);
        this.grid.scrollTop = 0;
        this.focusFirst();
    }

    focusFirst(): void {
        (this.grid.querySelector('button') ?? this.closeButton).focus();
    }
}
