import {
    LinearFilter,
    type PointLight,
    RedFormat,
    ShaderMaterial,
    UnsignedByteType,
    type WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import walls from '../materials/glsl/walls.glsl?raw';
import { pointReachCount, type SharedUniforms } from '../materials/sharedUniforms';

/** Texels a side of each light's tile. Matches `POINT_REACH_TILE` in the spots shader. */
const pointReachTile = 256;
/** Tiles across the atlas; the rest go down. The shader's lookup assumes 4 by 2. */
const tilesAcross = 4;

const fragmentShader = `
uniform vec4 u_lightFieldSpan;
// Matches \`pointReachCount\`.
uniform vec4 u_pointReachTiles[${pointReachCount}];
${walls}
void main() {
    ivec2 texel = ivec2(gl_FragCoord.xy);
    int tileSize = ${pointReachTile};
    int index = texel.x / tileSize + (texel.y / tileSize) * ${tilesAcross};
    vec4 tile = u_pointReachTiles[index];
    vec2 local = (vec2(texel % tileSize) + 0.5) / float(tileSize);
    vec2 to = tile.xy + (local - 0.5) * 2.0 * tile.z;
    float shut = tile.w > 0.0 ? wallsBetween(tile.xy, to, 0.4, 24.0) : 0.0;
    gl_FragColor = vec4(shut, 0.0, 0.0, 1.0);
}`;

/**
 * How much of each point light the walls around it let through, drawn once a frame into a tile per light
 * centred on it and as wide as it reaches, so surfaces read it at a texel instead of marching through the
 * map of walls for every light at every pixel (see `pointReach` in the spots shader). Lamps never move,
 * and the map of walls only changes as the chunks around are baked, so a texel is as good as a pixel.
 *
 * Tiles follow the order of the point lights handed to `update`, which must be the order three.js lights
 * them in: the order they were added to the scene, none of them casting shadows.
 */
export class PointReach {
    private readonly target = new WebGLRenderTarget(pointReachTile * tilesAcross, pointReachTile * 2, {
        format: RedFormat,
        type: UnsignedByteType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
    });
    private readonly quad: FullScreenQuad;

    constructor(
        private readonly renderer: WebGLRenderer,
        private readonly shared: SharedUniforms,
    ) {
        this.quad = new FullScreenQuad(
            new ShaderMaterial({
                uniforms: {
                    u_lightOcclusion: shared.u_lightOcclusion,
                    u_lightFieldSpan: shared.u_lightFieldSpan,
                    u_pointReachTiles: shared.u_pointReachTiles,
                },
                fragmentShader,
                depthTest: false,
                depthWrite: false,
            }),
        );
        shared.u_pointReach.value = this.target.texture;
    }

    update(lights: readonly PointLight[]): void {
        const tiles = this.shared.u_pointReachTiles.value;
        let lit = false;
        tiles.forEach((tile, index) => {
            const light = lights[index];
            if (light && light.intensity > 0 && light.distance > 0) {
                tile.set(light.position.x, light.position.z, light.distance, 1);
                lit = true;
            } else tile.set(0, 0, 1, 0);
        });
        if (!lit || !this.shared.u_lightOcclusion.value) return;
        const previous = this.renderer.getRenderTarget();
        this.renderer.setRenderTarget(this.target);
        this.quad.render(this.renderer);
        this.renderer.setRenderTarget(previous);
    }

    dispose(): void {
        this.target.dispose();
        this.quad.dispose();
    }
}
