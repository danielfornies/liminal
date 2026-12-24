import type { Node } from 'three/webgpu';
import { hangingPosition } from '../rendering/weather/swing';
import type { Motion } from '../types/machinery';
import { drivenPosition } from './nodes/drives';
import type { SharedUniforms } from './sharedUniforms';

/** TSL: where an unlit vertex goes: a lamp's shade swings on its cable, a machine's lamp goes with its machine. */
export const movedPosition = (shared: SharedUniforms, motion: Motion): Node<'vec3'> | null => {
    if (motion === 'still') return null;

    return motion === 'driven' ? drivenPosition(shared) : hangingPosition(shared);
};
