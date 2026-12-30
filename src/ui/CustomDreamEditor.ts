import { pictureOf, stepLabel } from '../design/dreamSteps';
import type { Dream, DreamStep } from '../design/presets';
import { DreamGallery } from './DreamGallery';
import { element } from './dom';
import { thumbnail } from './thumbnails';

/** A small button on a print in the strip, named for those who cannot see its sign. */
const control = (text: string, label: string, act: () => void): HTMLButtonElement => {
    const button = element('button', { text, attributes: { 'aria-label': label, title: label } });
    button.addEventListener('click', act);
    return button;
};

/**
 * The places of a custom dream on the title card: a strip of prints in the order they will be walked,
 * each to move earlier or later or take away, and a way into the gallery to add another.
 */
export class CustomDreamEditor {
    readonly element: HTMLDivElement;
    readonly gallery = new DreamGallery(
        (step) => {
            this.steps.push(step);
            this.showSteps();
        },
        () => this.addButton.focus(),
    );
    private readonly strip = element('ol', { className: 'strip' });
    private readonly addButton = element('button', { className: 'add' });
    private readonly steps: DreamStep[] = [];

    constructor() {
        this.element = element('div', { className: 'setting steps' }, [
            element('span', { text: 'places' }),
            element('div', { className: 'walk' }, [this.strip, this.addButton]),
        ]);
        this.addButton.addEventListener('click', () => this.openGallery());
        this.showSteps();
    }

    /** Sets the places to `steps`, as a custom dream walked before named them. */
    setSteps(steps: readonly DreamStep[]): void {
        this.steps.splice(0, this.steps.length, ...steps);
        this.showSteps();
    }

    /** The custom dream as it stands, or undefined while it holds no place. */
    get dream(): Extract<Dream, { kind: 'custom' }> | undefined {
        return this.steps.length ? { kind: 'custom', steps: [...this.steps] } : undefined;
    }

    openGallery(): void {
        this.gallery.open();
    }

    private move(index: number, by: number): void {
        const to = index + by;
        if (to < 0 || to >= this.steps.length) return;

        [this.steps[index], this.steps[to]] = [this.steps[to], this.steps[index]];
        this.showSteps();
    }

    private remove(index: number): void {
        this.steps.splice(index, 1);
        this.showSteps();
    }

    private showSteps(): void {
        this.addButton.textContent = this.steps.length ? '+ add a place' : '+ choose the first place';
        this.strip.replaceChildren(
            ...this.steps.map((step, index) => {
                const { place, room } = stepLabel(step);
                return element('li', { className: 'step' }, [
                    thumbnail(pictureOf(step)),
                    element('span', { className: 'name', text: place }),
                    element('span', { className: 'room', text: room ?? 'any room' }),
                    element('span', { className: 'moves' }, [
                        control('‹', `Walk ${place} earlier`, () => this.move(index, -1)),
                        control('›', `Walk ${place} later`, () => this.move(index, 1)),
                        control('×', `Take ${place} out`, () => this.remove(index)),
                    ]),
                ]);
            }),
        );
    }
}
