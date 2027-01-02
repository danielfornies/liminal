import { cameraPosition, float, length, normalWorldGeometry, positionWorld } from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { skyAlong } from '../rendering/SkyDome';
import { wellAt } from '../rendering/structureBeyond';
import type { SharedUniforms } from './sharedUniforms';

/**
 * A surface that opens onto what stands in place of the sky, the endless structure of the megastructure above all
 * (`rendering/structureBeyond.ts`). It shows along each look what the sky dome does, so it meets the dome over it and under
 * it without a seam, and hides whatever rooms the world goes on with behind it. The structure begins behind the surface, and
 * leaves clear the well the room before it stands in, so the view is the same from the room and from a doorway into it.
 */
export const createBeyondMaterial = (shared: SharedUniforms): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({ name: 'beyond', fog: false });
    const toSurface = positionWorld.sub(cameraPosition).toVar();
    const started = length(toSurface).toVar();
    const well = wellAt(positionWorld.xz.add(normalWorldGeometry.xz), float(1));
    material.outputNode = skyAlong(shared, toSurface.div(started), { started, well });
    return material;
};
