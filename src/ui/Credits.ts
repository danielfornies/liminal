import { author, copyrightYears } from '../design/authorship';
import type { CreditSection } from './creditsList';
import { element } from './dom';
import { GalleryFrame } from './GalleryFrame';
import { Roll } from './Roll';

const namesOf = (names: readonly string[]): HTMLElement =>
    element(
        'ul',
        { className: 'names' },
        names.map((text) => element('li', { text })),
    );

const bodyOf = (section: CreditSection): HTMLElement[] => {
    switch (section.kind) {
        case 'author':
            return [
                element('p', { className: 'author', text: section.name }),
                ...(section.works.length ? [namesOf(section.works)] : []),
            ];
        case 'people':
            return [namesOf(section.names)];
        case 'works':
            return [
                element(
                    'dl',
                    {},
                    section.works.flatMap(({ title, by }) => [
                        element('dt', { text: title }),
                        element('dd', { text: by }),
                    ]),
                ),
            ];
        case 'notice':
            return [
                element('details', {}, [
                    element('summary', { text: `${section.licence} licence` }),
                    element('pre', { text: section.text }),
                ]),
            ];
    }
};

const sectionOf = (section: CreditSection): HTMLElement => {
    const { title, note, page, kind } = section;
    return element('section', { className: kind }, [
        element('h3', { text: title }),
        ...(note ? [element('p', { text: note })] : []),
        ...(page
            ? [
                  element('p', {}, [
                      element('a', {
                          text: page.name,
                          attributes: { href: page.url, target: '_blank', rel: 'noopener' },
                      }),
                      ...(section.kind === 'notice' || section.kind === 'author' ? [] : [` · ${section.licence}`]),
                  ]),
              ]
            : []),
        ...bodyOf(section),
    ]);
};

/**
 * Whose work the dream is made of, rolling up over the card as at the end of a film: whose game it is, and then everyone who
 * gave something to it, with the licence it was given under. Nothing of it is fetched until it is asked for.
 */
export class Credits {
    private readonly frame: GalleryFrame;
    private readonly roll: Roll;
    private readonly wantsStillness = matchMedia('(prefers-reduced-motion: reduce)');

    /**
     * @param closed Hears when the player shuts it, or when it has rolled to its end if it `closesItself`.
     */
    constructor(
        closed: () => void,
        private readonly closesItself = false,
    ) {
        this.frame = new GalleryFrame('Credits', {}, () => {
            this.roll.stop();
            closed();
        });
        const { element: root, title, grid } = this.frame;
        root.classList.add('credits');
        title.hidden = true;
        grid.tabIndex = 0;
        this.roll = new Roll(
            grid,
            () => grid.querySelector('details[open]') !== null,
            () => {
                if (this.closesItself) this.frame.close();
            },
        );
        grid.addEventListener('pointerdown', () => this.roll.pause());
    }

    get element(): HTMLDivElement {
        return this.frame.element;
    }

    open(): void {
        this.frame.hint.textContent = '';
        this.frame.open();
        this.frame.focusFirst();
        void this.fill();
    }

    private async fill(): Promise<void> {
        const { frame } = this;
        try {
            const { creditSections } = await import('./creditsList');
            const sections = (await creditSections()).map(sectionOf);
            if (frame.element.hidden) return;

            frame.show([
                element('p', { className: 'name', text: 'Wake up' }),
                ...sections,
                element('p', { className: 'copyright' }, [
                    `© ${copyrightYears.replace('-', '–')} ${author}`,
                    element('br'),
                    'All rights reserved',
                ]),
            ]);
            frame.grid.focus();
            if (!this.wantsStillness.matches) this.roll.start();
        } catch (error) {
            console.warn('The credits would not load', error);
            if (this.closesItself) frame.close();
            else frame.hint.textContent = 'The credits would not load. Check your connection, then open them again.';
        }
    }
}
