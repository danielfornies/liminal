import { clamp } from '../shared/math';
import { element } from './dom';

/** The places half remembered behind a dream not yet begun, as `scripts/backdrops/capture.ts` photographs them. */
const places = Object.values(
    import.meta.glob<string>('./backdrops/*.webp', { query: '?url', import: 'default', eager: true }),
);

/** How long the lids take to close, as their transition in `styles.css` does. */
const closingSeconds = 0.7;
/** How long one place is dwelt on before a blink brings another. */
const dwellSeconds = 17;
/**
 * The mean brightness every picture is brought to, from 0 to 1, so its shapes are seen, and the most its middle may have,
 * where pale words lie over it.
 */
const brightness = { whole: 0.27, middle: 0.32 } as const;
const exposures = { least: 0.35, most: 2.6 } as const;
/** How many samples across and down a picture's brightness is taken from. */
const samples = [32, 18] as const;

const wait = (seconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/**
 * How much a picture is brightened, or dimmed below 1, to stand behind words.
 *
 * @param pixels Its samples, four bytes each, row by row.
 */
export const exposureOf = (pixels: ArrayLike<number>): number => {
    const [across, down] = samples;
    const sums = { whole: 0, middle: 0 };
    let inMiddle = 0;
    for (let y = 0; y < down; y++)
        for (let x = 0; x < across; x++) {
            const at = (y * across + x) * 4;
            const light = (0.2126 * pixels[at] + 0.7152 * pixels[at + 1] + 0.0722 * pixels[at + 2]) / 255;
            sums.whole += light;
            if (Math.abs(x + 0.5 - across / 2) > across * 0.2 || Math.abs(y + 0.5 - down / 2) > down * 0.35) continue;

            sums.middle += light;
            inMiddle++;
        }
    const wanted = Math.min(
        brightness.whole / Math.max(sums.whole / (across * down), 0.01),
        brightness.middle / Math.max(sums.middle / inMiddle, 0.01),
    );
    return clamp(wanted, exposures.least, exposures.most);
};

const pixelsOf = (image: HTMLImageElement): ArrayLike<number> | undefined => {
    const canvas = element('canvas');
    [canvas.width, canvas.height] = samples;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context || !image.naturalWidth) return undefined;

    context.drawImage(image, 0, 0, ...samples);
    return context.getImageData(0, 0, ...samples).data;
};

/**
 * What a sleeper sees behind the title card: a view far out of focus, between lids that hang half open and blink. It is
 * where the last dream was left, or, with none to go back to, one place of the dream after another, each come upon in a
 * blink. In a world stood in, the world itself is the view, and only the lids hang over it.
 */
export class Backdrop {
    private readonly view = element('div', { className: 'view' });
    readonly element = element('div', { className: 'backdrop asleep', attributes: { 'aria-hidden': 'true' } }, [
        this.view,
        element('div', { className: 'eyelid' }),
    ]);
    private looking?: 'remembered' | 'wandering';
    /** The picture before the eyes, or on its way there. */
    private picture?: string;
    private turns = 0;
    private wandering?: number;

    /** Looks at `picture`, the view where a dream was left. */
    remember(picture: string): void {
        window.clearTimeout(this.wandering);
        this.looking = 'remembered';
        void this.turnTo(picture);
    }

    /** Drifts from place to place, going on with the one in view if it drifts already. */
    wander(): void {
        if (this.looking === 'wandering') return;

        this.looking = 'wandering';
        this.wanderOn();
    }

    /** Takes the picture away, once there is a world to see instead. */
    clear(): void {
        window.clearTimeout(this.wandering);
        this.turns++;
        this.looking = undefined;
        this.picture = undefined;
        this.view.replaceChildren();
        this.element.classList.remove('asleep', 'remembered');
    }

    private wanderOn(): void {
        const others = places.filter((place) => place !== this.picture);
        void this.turnTo(others[Math.floor(Math.random() * others.length)]);
        this.wandering = window.setTimeout(() => this.wanderOn(), dwellSeconds * 1000);
    }

    /** Shuts the eyes, and opens them on `picture`. */
    private async turnTo(picture: string): Promise<void> {
        if (picture === this.picture) return;

        this.picture = picture;
        const turn = ++this.turns;
        const image = element('img', { attributes: { src: picture, alt: '' } });
        this.element.classList.add('asleep');
        await Promise.all([image.decode().catch(() => undefined), wait(closingSeconds)]);
        if (turn !== this.turns) return;

        const pixels = pixelsOf(image);
        this.view.style.setProperty('--exposure', pixels ? exposureOf(pixels).toFixed(2) : '1');
        this.view.replaceChildren(image);
        this.element.classList.toggle('remembered', this.looking === 'remembered');
        this.element.classList.remove('asleep');
    }
}
