import { element } from './dom';

/**
 * A card's title. Asleep, its letters lie at different depths, and the eye's focus wanders across them, so that some are
 * always soft. Awake, all of it is plain to see.
 */
export const cardTitle = (text: string, state: 'asleep' | 'awake'): HTMLHeadingElement => {
    if (state === 'awake') return element('h1', { text });

    const letters = [...text].map((letter, order) =>
        element('span', { className: 'letter', text: letter, attributes: { style: `--order:${order}` } }),
    );
    return element('h1', { attributes: { 'aria-label': text } }, [
        element('span', { className: 'letters', attributes: { 'aria-hidden': 'true' } }, letters),
    ]);
};
