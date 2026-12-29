import {
    Fn,
    float,
    globalId,
    normalize,
    storageTexture3D,
    texture3D,
    textureStore,
    uint,
    uniform,
    uvec3,
    vec2,
    vec4,
} from 'three/tsl';
import {
    HalfFloatType,
    LinearFilter,
    Matrix4,
    type Node,
    type PerspectiveCamera,
    Storage3DTexture,
    Vector2,
    type WebGPURenderer,
} from 'three/webgpu';
import { clearAir, hazeGridConfig, hazeOver } from '../materials/nodes/air';
import { namedLoop } from '../materials/nodes/namedLoop';
import type { SharedUniforms } from '../materials/sharedUniforms';

/** How many texels across and down one workgroup marches. */
const groupSide = 8;

/** How many textures a surface that reads the grid may read: one more than the 16 every GPU promises. */
const texturesRead = 17;

/** What to ask of the GPU for it to hold the grid: nothing where it has no room, and every surface marches its own haze. */
export const hazeGridLimits = async (powerPreference: GPUPowerPreference): Promise<Record<string, number>> => {
    // Asked for as three.js asks for its own, so both are the same GPU.
    const wanted = { powerPreference, featureLevel: 'compatibility' };
    const adapter = await navigator.gpu?.requestAdapter(wanted);
    const most = adapter?.limits.maxSampledTexturesPerShaderStage ?? 0;
    return most >= texturesRead ? { maxSampledTexturesPerShaderStage: texturesRead } : {};
};

/** Whether a renderer can hold the grid: see {@link hazeGridLimits}. */
const holdsHazeGrid = ({ backend }: WebGPURenderer): boolean =>
    'device' in backend &&
    backend.device instanceof GPUDevice &&
    backend.device.limits.maxSampledTexturesPerShaderStage >= texturesRead;

/** Whatever draws the scene draws it through this, so that the haze is there for its `camera`. */
export type Haze = { during(camera: PerspectiveCamera, draw: () => void): void };

/**
 * The haze of a view, marched once for all that is drawn in it, rather than again at every pixel of
 * every surface: a coarse picture of the view, `deep` layers one behind the other, each holding the light the haze adds
 * between the eye and there, and in alpha what it lets through. Haze is soft, so a coarse picture shows all there is of it.
 */
class HazeGrid implements Haze {
    private readonly texture: Storage3DTexture;
    private readonly eye = uniform(new Matrix4());
    /** How far across and up the view reaches from its middle, a metre from the eye. */
    private readonly reach = uniform(new Vector2());
    private readonly kernel;

    constructor(
        private readonly renderer: WebGPURenderer,
        shared: SharedUniforms,
    ) {
        const { across, down, deep, far } = hazeGridConfig;
        this.texture = new Storage3DTexture(across, down, deep);
        Object.assign(this.texture, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
        this.kernel = Fn(() => {
            const at = vec2(globalId.xy).add(0.5).div(vec2(across, down)).mul(2).sub(1).mul(vec2(1, -1));
            const eye = this.eye.mul(vec4(0, 0, 0, 1)).xyz.toVar();
            const way = normalize(this.eye.mul(vec4(at.mul(this.reach), -1, 0)).xyz).toVar();
            const air = clearAir(shared, way);
            const edge = (layer: Node<'float'>) => layer.div(deep).pow(2).mul(far).add(shared.u_shelteredReach);
            namedLoop('layer', { start: 0, end: deep }, (layer) => {
                const [from, to] = [edge(float(layer)).toVar(), edge(float(layer).add(1)).toVar()];
                const distance = from.add(to).mul(0.5).toVar();
                hazeOver(shared, air, { point: eye.add(way.mul(distance)).toVar(), distance, from, to });
                textureStore(
                    storageTexture3D(this.texture).toWriteOnly(),
                    uvec3(globalId.x, globalId.y, uint(layer)),
                    vec4(air.scattered, air.transmittance),
                );
            });
        })().computeKernel([groupSide, groupSide]);
        this.kernel.dispatchSize = [Math.ceil(across / groupSide), Math.ceil(down / groupSide), 1];
        shared.u_hazeGrid = texture3D(this.texture);
    }

    during(camera: PerspectiveCamera, draw: () => void): void {
        camera.updateMatrixWorld();
        this.eye.value.copy(camera.matrixWorld);
        const [across, , , , , up] = camera.projectionMatrix.elements;
        this.reach.value.set(1 / across, 1 / up);
        this.renderer.compute(this.kernel);
        draw();
    }
}

/** The haze for the surfaces that read `shared`, to be made before any of them is compiled. */
export const hazeOf = (renderer: WebGPURenderer, shared: SharedUniforms): Haze =>
    holdsHazeGrid(renderer) ? new HazeGrid(renderer, shared) : { during: (_, draw) => draw() };
