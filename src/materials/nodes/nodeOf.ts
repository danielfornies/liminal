import { Node } from 'three/webgpu';

/**
 * `value` as a node of `TNodeType`, failing loudly if it is no node at all. three.js hands some nodes over
 * untyped (a builder's context, a material's output), and its declarations cannot say of which type they are,
 * so the caller names it.
 */
export const nodeOf = <TNodeType>(value: unknown, what: string): Node<TNodeType> => {
    if (!isNode<TNodeType>(value)) throw new Error(`${what} is not a node`);
    return value;
};

const isNode = <TNodeType>(value: unknown): value is Node<TNodeType> => value instanceof Node;
