import { LinearFilter, type PointLight, RedFormat, RenderTarget, UnsignedByteType, Vector4 } from 'three';
import { Fn, float, If, ivec2, screenCoordinate, vec2, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial, QuadMesh, type WebGPURenderer } from 'three/webgpu';
import { wallsBetween } from '../materials/nodes/walls';
import { pointReachCount, type SharedUniforms } from '../materials/sharedUniforms';

/** Texels a side of each light's tile. */
export const pointReachTile = 256;
/** Tiles across the atlas; the rest go down. The surfaces' lookup (`pointReach`) assumes 4 by 2. */
const tilesAcross = 4;

/** Each point light's tile in the atlas, by the light: see {@link reachIndexOf}. */
const tileIndices = new WeakMap<PointLight, number>();

/** Which tile of the atlas holds how far `light` reaches past the walls, if it has one. */
export const reachIndexOf = (light: PointLight): number | undefined => tileIndices.get(light);

/**
 * How much of each point light the walls around it let through, drawn once a frame into a tile per light
 * centred on it and as wide as it reaches, so surfaces read it at a texel instead of marching through the map
 * of walls for every light at every pixel (see `pointReach` in the spots). Lamps never move, and the map of
 * walls only changes as the chunks around are baked, so a texel is as good as a pixel.
 */
export class PointReach {
    private readonly target = new RenderTarget(pointReachTile * tilesAcross, pointReachTile * 2, {
        format: RedFormat,
        type: UnsignedByteType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
    });
    private readonly material = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false });
    private readonly quad: QuadMesh;

    constructor(
        private readonly renderer: WebGPURenderer,
        private readonly shared: SharedUniforms,
        private readonly lights: readonly PointLight[],
    ) {
        if (lights.length > pointReachCount) throw new Error(`Only ${pointReachCount} point lights have tiles`);
        lights.forEach((light, index) => {
            tileIndices.set(light, index);
        });
        const shut = Fn(() => {
            // Texels count from the top left, as the surfaces read them back.
            const texel = ivec2(screenCoordinate.xy).toVar();
            const index = texel.x.div(pointReachTile).add(texel.y.div(pointReachTile).mul(tilesAcross));
            const tile = shared.u_pointReachTiles.element(index).toVar();
            const local = vec2(texel.mod(pointReachTile)).add(0.5).div(pointReachTile);
            const to = tile.xy.add(local.sub(0.5).mul(tile.z.mul(2)));
            const shutOut = float(0).toVar();
            If(tile.w.greaterThan(0), () => {
                shutOut.assign(wallsBetween(shared, tile.xy, to, 0.4, 24));
            });
            return vec4(shutOut, 0, 0, 1);
        })();
        this.material.colorNode = shut;
        this.quad = new QuadMesh(this.material);
        shared.u_pointReach.value = this.target.texture;
    }

    update(): void {
        const tiles = this.shared.u_pointReachTiles.array;
        let lit = false;
        this.lights.forEach((light, index) => {
            const tile = tiles[index];
            if (!(tile instanceof Vector4)) return;

            if (light.intensity > 0 && light.distance > 0) {
                tile.set(light.position.x, light.position.z, light.distance, 1);
                lit = true;
            } else tile.set(0, 0, 1, 0);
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
