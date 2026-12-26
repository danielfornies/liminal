import { LinearFilter, RedFormat, RenderTarget, UnsignedByteType, type Vector4 } from 'three';
import { Fn, float, If, ivec2, screenCoordinate, vec2, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial, QuadMesh, type WebGPURenderer } from 'three/webgpu';
import { wallsBetween } from '../materials/nodes/walls';
import { lampCount, type SharedUniforms, vectorsOf } from '../materials/sharedUniforms';
import type { Lamp } from './FixtureLights';

/** Texels a side of each lamp's tile. */
export const pointReachTile = 256;
/** Tiles across the atlas; the rest go down. */
export const pointReachAcross = 4;

/**
 * Hands the lamps to every surface (`u_lamps`), and how much of each the walls around it let through, drawn once a
 * frame into a tile per lamp centred on it and as wide as it reaches, so surfaces read it at a texel instead of
 * marching through the map of walls for every lamp at every pixel (see `pointReach` in the spots). Lamps never move,
 * and the map of walls only changes as the chunks around are baked, so a texel is as good as a pixel.
 */
export class PointReach {
    private readonly target = new RenderTarget(
        pointReachTile * pointReachAcross,
        pointReachTile * (lampCount / pointReachAcross),
        {
            format: RedFormat,
            type: UnsignedByteType,
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            depthBuffer: false,
            generateMipmaps: false,
        },
    );
    private readonly material = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false });
    private readonly quad: QuadMesh;
    private readonly packed: Vector4[];

    constructor(
        private readonly renderer: WebGPURenderer,
        shared: SharedUniforms,
        private readonly lamps: readonly Lamp[],
    ) {
        if (lamps.length > lampCount) throw new Error(`Surfaces read only ${lampCount} lamps`);
        this.packed = vectorsOf(shared.u_lamps);
        const shut = Fn(() => {
            // Texels count from the top left, as the surfaces read them back.
            const texel = ivec2(screenCoordinate.xy).toVar();
            const index = texel.x.div(pointReachTile).add(texel.y.div(pointReachTile).mul(pointReachAcross));
            const lamp = shared.u_lamps.element(index.mul(2)).toVar();
            const local = vec2(texel.mod(pointReachTile)).add(0.5).div(pointReachTile);
            const to = lamp.xz.add(local.sub(0.5).mul(lamp.w.mul(2)));
            const shutOut = float(0).toVar();
            If(lamp.w.greaterThan(0), () => {
                shutOut.assign(wallsBetween(shared, lamp.xz, to, 0.4, 24));
            });
            return vec4(shutOut, 0, 0, 1);
        })();
        this.material.colorNode = shut;
        this.quad = new QuadMesh(this.material);
        shared.u_pointReach.value = this.target.texture;
    }

    update(): void {
        let lit = false;
        this.lamps.forEach(({ position, color, intensity, distance }, index) => {
            const burns = intensity > 0 && distance > 0;
            this.packed[index * 2].set(position.x, position.y, position.z, burns ? distance : 0);
            this.packed[index * 2 + 1].set(color.r * intensity, color.g * intensity, color.b * intensity, 0);
            lit ||= burns;
        });
        if (!lit) return;

        const previous = this.renderer.getRenderTarget();
        this.renderer.setRenderTarget(this.target);
        this.quad.render(this.renderer);
        this.renderer.setRenderTarget(previous);
    }

    dispose(): void {
        this.target.dispose();
        this.material.dispose();
    }
}
