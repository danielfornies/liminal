import {
    AdditiveBlending,
    Color,
    Mesh,
    type Scene,
    ShaderMaterial,
    UniformsLib,
    UniformsUtils,
    Vector2,
    Vector3,
} from 'three';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { airParameters } from '../../materials/surfaceShader';
import { SeededRandom } from '../../shared/random';
import { coverGlsl, coverTexelMeters } from './CoverMap';
import particleLight from './glsl/particleLight.glsl?raw';
import splashFragment from './glsl/splash.frag.glsl?raw';
import splashVertex from './glsl/splash.vert.glsl?raw';
import { createParticleGeometry } from './particleMaterial';

/** How the drops burst where they land. */
export const splashConfig = {
    /** Bursts at once in a downpour, at full quality. */
    count: 900,
    /** Metres across the square of ground round the eye they land in. */
    span: 18,
    /** Seconds a burst lasts, about. */
    lifeSeconds: 0.24,
    /** Metres across a crown, and a droplet's radius in it. */
    size: 0.11,
    dropletRadius: 0.006,
    color: '#cdd9e6',
    /** How much of the light falling on a droplet it sends to the eye. */
    opacity: 1.4,
    /** Distance from the eye, in metres, within which they fade away. */
    near: [0.6, 1.4],
} as const;

/**
 * Raindrops bursting where they land: on the ground, on the tops of cars, benches and walls, and on the
 * water, wherever the map of what stands overhead (`CoverMap`) says the rain reaches. One draw of a few
 * hundred tiny quads, lit by the lamps as the falling rain is, and skipped while no rain falls near.
 */
export class RainSplashes {
    private readonly mesh: Mesh;
    private readonly material: ShaderMaterial;

    /** `share` of the bursts are drawn, as the quality allows; on `layer`. */
    constructor(scene: Scene, shared: SharedUniforms, layer: number, share: number) {
        const count = Math.max(1, Math.round(splashConfig.count * share));
        const geometry = createParticleGeometry(count);
        const random = new SeededRandom(0x5b1a5);
        const seeds = geometry.getAttribute('a_seed').array as Float32Array;
        const randoms = geometry.getAttribute('a_random').array as Float32Array;
        for (let burst = 0; burst < count; burst++) {
            seeds.set([random.next(), random.next(), random.next()], burst * 3);
            randoms.set([random.next(), random.next(), random.next(), random.next()], burst * 4);
        }
        this.material = new ShaderMaterial({
            name: 'rain splashes',
            defines: { COVER_TEXEL: coverTexelMeters.toFixed(4) },
            uniforms: {
                ...UniformsUtils.clone(UniformsLib.fog),
                ...shared,
                u_center: { value: new Vector3() },
                u_span: { value: splashConfig.span },
                u_lifeSeconds: { value: splashConfig.lifeSeconds },
                u_size: { value: splashConfig.size },
                u_dropletRadius: { value: splashConfig.dropletRadius },
                u_color: { value: new Color(splashConfig.color) },
                u_opacity: { value: splashConfig.opacity },
                u_near: { value: new Vector2(...splashConfig.near) },
                u_pixelAngle: { value: 0.001 },
            },
            vertexShader: `#include <common>\n${airParameters}\n${coverGlsl}\n${particleLight}\n${splashVertex}`,
            fragmentShader: splashFragment,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            fog: true,
        });
        this.mesh = new Mesh(geometry, this.material);
        this.mesh.frustumCulled = false;
        this.mesh.layers.set(layer);
        // After the water and the glass, as the rain falling above them is.
        this.mesh.renderOrder = 10;
        this.mesh.visible = false;
        this.mesh.name = 'rain splashes';
        scene.add(this.mesh);
    }

    /** Keeps the bursts round `eye` while rain falls near (`falling`); `pixelAngle` in radians. */
    update(eye: Vector3, falling: boolean, pixelAngle: number): void {
        this.mesh.visible = falling;
        if (!this.mesh.visible) return;

        this.material.uniforms.u_center.value.copy(eye);
        this.material.uniforms.u_pixelAngle.value = pixelAngle;
    }
}
