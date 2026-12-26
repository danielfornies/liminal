import { element } from './dom';

/** A letter as a sign maker bends it: an outer tube, and an inner one running along inside it. */
type NeonLetter = { width: number; outer: string; inner: string };

/** The letters of the cards' titles, drawn 100 tall from the top of the line, as wide as `width`. */
const letters = {
    A: { width: 80, outer: 'M0 100 40 0 80 100', inner: 'M20 100 40 50 60 100' },
    E: {
        width: 58,
        outer: 'M58 0H14Q0 0 0 14V86Q0 100 14 100H58',
        inner: 'M58 18H18V82H58M32 50H52',
    },
    K: { width: 66, outer: 'M0 0V100M66 0 18 50 66 100', inner: 'M66 27 44 50 66 73' },
    P: {
        width: 62,
        outer: 'M0 100V0H32A30 30 0 0 1 32 60H18',
        inner: 'M18 42V18H32A12 12 0 0 1 32 42',
    },
    U: { width: 72, outer: 'M0 0V64A36 36 0 0 0 72 64V0', inner: 'M18 0V64A18 18 0 0 0 54 64V0' },
    W: { width: 112, outer: 'M0 0 30 100 56 34 82 100 112 0', inner: 'M20 0 34 47M92 0 78 47' },
} satisfies Record<string, NeonLetter>;

type NeonGlyph = keyof typeof letters;

const letterGap = 38;
const wordGap = 78;
/** Room around the letters for the light they shed. */
const margin = 40;

const svgElement = (tag: string, attributes: Record<string, string>, children: Node[] = []): SVGElement => {
    const created = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) created.setAttribute(name, value);
    created.append(...children);
    return created;
};

/** One length of tubing: the light around it, the coloured glass, and the white of the gas within. */
const tube = (path: string, className: string): SVGElement =>
    svgElement(
        'g',
        { class: className },
        ['halo', 'glass', 'gas'].map((layer) => svgElement('path', { class: layer, d: path })),
    );

/** A card's title as a neon sign, its tubes striking one after another as it is shown. */
export const neonTitle = (words: readonly (readonly NeonGlyph[])[]): HTMLHeadingElement => {
    let left = 0;
    const tubes: SVGElement[] = [];
    for (const word of words) {
        for (const glyph of word) {
            const { width, outer, inner } = letters[glyph];
            const letter = svgElement('g', { transform: `translate(${left} 0)` }, [
                tube(outer, 'outer'),
                tube(inner, 'inner'),
            ]);
            letter.style.setProperty('--order', String(tubes.length));
            tubes.push(letter);
            left += width + letterGap;
        }
        left += wordGap - letterGap;
    }
    const width = left - wordGap + 2 * margin;
    const sign = svgElement(
        'svg',
        { viewBox: `${-margin} ${-margin} ${width} ${100 + 2 * margin}`, 'aria-hidden': 'true' },
        tubes,
    );
    const label = words.map((word) => word.join('')).join(' ');
    return element('h1', { attributes: { 'aria-label': label } }, [sign]);
};
