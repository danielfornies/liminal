import { Loop } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { nodeOf } from './nodeOf';

/**
 * A counted loop from `start` up to `end` whose index is called `name` in the shader. Every loop otherwise
 * calls its index `i`, so a loop inside another, or a helper with a loop called from one, would hide the
 * index of the loop round it.
 */
export const namedLoop = (
    name: string,
    range: { start: number | Node<'int'>; end: number | Node<'int'>; inclusive?: boolean },
    body: (index: Node<'int'>) => void,
): void => {
    const parameter = {
        start: range.start,
        end: range.end,
        type: 'int' as const,
        condition: range.inclusive === true ? '<=' : '<',
        name,
    };
    // three.js hands the loop its index under the name given, behind a proxy that lists no keys.
    Loop(parameter, (inputs) => body(nodeOf<'int'>(Reflect.get(inputs, name), `The index of the loop over ${name}`)));
};
