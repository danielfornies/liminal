import { LinearFilter, RedFormat, RenderTarget, UnsignedByteType, Vector4 } from 'three';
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
 * Hands the lamps to every surface (`u_lamps`), and how much of each the walls around it let through, drawn into a
 * tile per lamp centred on it and as wide as it reaches, so surfaces read it at a texel instead of marching through the
 * map of walls for every lamp at every pixel (see `pointReach` in the spots). The tiles are drawn again only once a
 * lamp that burns has another place or reach than its tile was drawn for, or the map of walls has changed.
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
    private readonly lit: { value: number };
    /** Each lamp as its tile was last drawn, and the map of walls then, by how often it had changed. */
    private readonly drawn = Array.from({ length: lampCount }, () => new Vector4());
    private drawnWalls?: number;

    constructor(
        private readonly renderer: WebGPURenderer,
        shared: SharedUniforms,
        private readonly lamps: readonly Lamp[],
    ) {
        if (lamps.length > lampCount) throw new Error(`Surfaces read only ${lampCount} lamps`);
        this.packed = vectorsOf(shared.u_lamps);
        this.lit = shared.u_lampsLit;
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

    /** Hands over the lamps as they are now, `walls` being how often the map of walls has changed so far. */
    update(walls: number): void {
        let isStale = false;
        this.lit.value = 0;
        this.lamps.forEach(({ position, color, intensity, distance, spread }, index) => {
            const burns = intensity > 0 && distance > 0;
            if (burns) this.lit.value = index + 1;
            const lamp = this.packed[index * 2].set(position.x, position.y, position.z, burns ? distance : 0);
            this.packed[index * 2 + 1].set(color.r * intensity, color.g * intensity, color.b * intensity, spread);
            // How high it hangs makes no difference to its tile, and nobody reads the tile of one that is out.
            const { x, z, w } = this.drawn[index];
            isStale ||= burns && (walls !== this.drawnWalls || lamp.x !== x || lamp.z !== z || lamp.w !== w);
        });
        if (!isStale) return;

        for (const [index, lamp] of this.drawn.entries()) lamp.copy(this.packed[index * 2]);
        this.drawnWalls = walls;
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
