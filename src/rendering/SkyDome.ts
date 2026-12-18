import { BackSide, Mesh, type Scene, ShaderMaterial, SphereGeometry } from 'three';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { airParameters } from '../materials/surfaceShader';
import skyFragment from './glsl/sky.frag.glsl?raw';
import skyVertex from './glsl/sky.vert.glsl?raw';

/** Metres to the dome: inside the far plane, beyond which every place's haze has closed in. */
const skyDistance = 120;

/**
 * The sky, drawn behind everything and following the eye: each place's own zenith overhead, its sun or
 * moon, drifting cloud as heavy as the place's sky asks, stars where the night is clear, and the haze of
 * the places a ray crosses, settling into mist along the horizon. It reads the air's soft copy, so the
 * borders between places never draw lines across it.
 */
export class SkyDome {
    private readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

    /** `layer` keeps the dome out of passes that take it for a solid surface, such as ambient occlusion. */
    constructor(scene: Scene, shared: SharedUniforms, layer: number) {
        const material = new ShaderMaterial({
            name: 'sky',
            uniforms: { ...shared, u_skyDistance: { value: skyDistance } },
            vertexShader: skyVertex,
            fragmentShader: `${airParameters}\n${skyFragment}`.replace(
                'uniform float u_skyDistance;',
                'uniform float u_skyDistance;\nuniform float u_time;',
            ),
            side: BackSide,
            depthWrite: false,
            fog: false,
        });
        this.mesh = new Mesh(new SphereGeometry(skyDistance, 48, 24), material);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = -1000;
        this.mesh.layers.set(layer);
        this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
            this.mesh.position.setFromMatrixPosition(camera.matrixWorld);
            this.mesh.updateMatrixWorld();
        };
        scene.add(this.mesh);
    }
}
