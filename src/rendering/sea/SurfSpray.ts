import { PlaneGeometry } from 'three';
import { InstancedMesh } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { createSurfSprayMaterial, surfSprayLook } from '../../materials/surfSprayMaterial';

/** Quads of spray at full quality. Most are out of sight at any moment, since only those over a breaking crest are drawn. */
const quads = 900;

/** What the wind and the fall of the breakers throw up along the shore near the eye: one draw, and none away from the surf. */
export class SurfSpray {
    readonly mesh: InstancedMesh;

    /** `share` of it is drawn, as the quality allows. */
    constructor(shared: SharedUniforms, layer: number, share: number) {
        const geometry = new PlaneGeometry(2, 2);
        this.mesh = new InstancedMesh(geometry, createSurfSprayMaterial(shared), Math.round(quads * share));
        this.mesh.name = 'surf spray';
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        // Over the sea and the wave behind it.
        this.mesh.renderOrder = 4;
        this.mesh.layers.set(layer);
    }

    /** Shows it to an eye out of the water with the surf `off` metres away. */
    update(off: number | undefined, isUnderSea: boolean): void {
        this.mesh.visible = !isUnderSea && off !== undefined && off < surfSprayLook.reach;
    }

    hide(): void {
        this.mesh.visible = false;
    }
}
