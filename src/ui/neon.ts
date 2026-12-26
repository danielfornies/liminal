import { element } from './dom';

/**
 * A letter as a sign maker bends it: an outer tube, and an inner one running along inside it. `cut` is how far
 * down it is broken across, where no tube runs level with the break.
 */
type NeonLetter = { width: number; cut: number; outer: string; inner: string };

/** The letters of the signs, drawn 100 tall from the top of the line, as wide as `width`. */
const letters = {
    A: { width: 80, cut: 66, outer: 'M0 100 40 0 80 100', inner: 'M20 100 40 50 60 100' },
    D: {
        width: 74,
        cut: 56,
        outer: 'M0 100V0H24A50 50 0 0 1 24 100H14',
        inner: 'M18 82V18H24A32 32 0 0 1 24 82',
    },
    E: {
        width: 58,
        cut: 33,
        outer: 'M58 0H14Q0 0 0 14V86Q0 100 14 100H58',
        inner: 'M58 18H18V82H58M32 50H52',
    },
    F: { width: 58, cut: 70, outer: 'M0 100V14Q0 0 14 0H58', inner: 'M18 100V18H58M32 50H52' },
    K: { width: 66, cut: 34, outer: 'M0 0V100M66 0 18 50 66 100', inner: 'M66 27 44 50 66 73' },
    O: {
        width: 90,
        cut: 42,
        outer: 'M52 .6A45 50 0 1 1 38 .6',
        inner: 'M38 80.9A27 32 0 1 1 52 80.9',
    },
    P: {
        width: 62,
        cut: 74,
        outer: 'M0 100V0H32A30 30 0 0 1 32 60H18',
        inner: 'M18 42V18H32A12 12 0 0 1 32 42',
    },
    U: { width: 72, cut: 46, outer: 'M0 0V64A36 36 0 0 0 72 64V0', inner: 'M18 0V64A18 18 0 0 0 54 64V0' },
    W: { width: 112, cut: 60, outer: 'M0 0 30 100 56 34 82 100 112 0', inner: 'M20 0 34 47M92 0 78 47' },
} satisfies Record<string, NeonLetter>;

type NeonWord = readonly (keyof typeof letters)[];

/** Room around a letter for the light it sheds, as `neon.css` takes back. */
const margin = 40;
/** How far the upper half of each letter in turn has slipped sideways from the lower. */
const slips = [5, -7, 9, -5, 7, -8];

type Layer = 'halo' | 'glass' | 'gas';

/** A letter's two tubes in some of their layers: the light around them, the coloured glass, the white of the gas within. */
const tubes = ({ outer, inner }: NeonLetter, layers: readonly Layer[]): string =>
    Object.entries({ outer, inner })
        .map(([name, path]) => {
            const drawn = layers.map((layer) => `<path class="${layer}" d="${path}"/>`).join('');
            return `<g class="${name}">${drawn}</g>`;
        })
        .join('');

/** Whether a sign's letters are each broken across, or still in one piece. */
type NeonState = 'broken' | 'whole';

/**
 * A letter's light, and over it the glass: once if the letter is whole, or drawn twice, each drawing cut down to
 * the half that is left of it.
 */
const letterMarkup = (letter: NeonLetter, order: number, state: NeonState): string => {
    const { width, cut } = letter;
    const box = `${-margin} ${-margin} ${width + 2 * margin} ${100 + 2 * margin}`;
    const drawing = (className: string, layers: readonly Layer[]): string =>
        `<svg class="${className}" viewBox="${box}">${tubes(letter, layers)}</svg>`;
    const pieces = state === 'whole' ? ['uncut'] : ['upper', 'lower'];
    const glass = pieces.map((piece) => drawing(piece, ['glass', 'gas'])).join('');
    const style = `--width:${width};--cut:${cut};--slip:${slips[order % slips.length]};--order:${order}`;
    return `<span class="letter ${state}" style="${style}">${drawing('light', ['halo'])}${glass}</span>`;
};

/** The inside of an element of class `neon` (`neon.css`): the words of a sign. */
export const neonMarkup = (words: readonly NeonWord[], state: NeonState): string => {
    let order = 0;
    return words
        .map((word) => {
            const drawn = word.map((glyph) => letterMarkup(letters[glyph], order++, state)).join('');
            return `<span class="word">${drawn}</span>`;
        })
        .join('');
};

/** A card's title as a neon sign. */
export const neonTitle = (words: readonly NeonWord[], state: NeonState): HTMLHeadingElement => {
    const label = words.map((word) => word.join('')).join(' ');
    const sign = element('span', { className: 'neon', attributes: { role: 'img', 'aria-label': label } });
    sign.innerHTML = neonMarkup(words, state);
    return element('h1', {}, [sign]);
};
