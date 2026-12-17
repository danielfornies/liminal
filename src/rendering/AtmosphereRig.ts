import { Color, DirectionalLight, FogExp2, HemisphereLight, type Scene, Vector3, type WebGLRenderer } from 'three';
import { dampFactor, lerp } from '../shared/math';
import type { Vec3 } from '../types/geometry';
import type { Atmosphere } from '../types/zones';

/** An atmosphere flattened into blendable values. */
type AtmosphereState = {
    fogColor: Color;
    fogDensity: number;
    skyColor: Color;
    groundColor: Color;
    hemisphereIntensity: number;
    sunIntensity: number;
    environmentIntensity: number;
    exposure: number;
    reflectionIntensity: number;
    tint: Vector3;
};

const stateOf = (atmosphere: Atmosphere): AtmosphereState => ({
    fogColor: new Color(atmosphere.fog.color),
    fogDensity: atmosphere.fog.densityPerMeter,
    skyColor: new Color(atmosphere.hemisphere.skyColor),
    groundColor: new Color(atmosphere.hemisphere.groundColor),
    hemisphereIntensity: atmosphere.hemisphere.intensity,
    sunIntensity: atmosphere.sun.intensity,
    environmentIntensity: atmosphere.environment.intensity,
    exposure: atmosphere.exposure,
    reflectionIntensity: atmosphere.reflection.intensity,
    tint: new Vector3(...atmosphere.grade.tint),
});

const blendState = (current: AtmosphereState, target: AtmosphereState, t: number): void => {
    current.fogColor.lerp(target.fogColor, t);
    current.skyColor.lerp(target.skyColor, t);
    current.groundColor.lerp(target.groundColor, t);
    current.tint.lerp(target.tint, t);
    current.fogDensity = lerp(current.fogDensity, target.fogDensity, t);
    current.hemisphereIntensity = lerp(current.hemisphereIntensity, target.hemisphereIntensity, t);
    current.sunIntensity = lerp(current.sunIntensity, target.sunIntensity, t);
    current.environmentIntensity = lerp(current.environmentIntensity, target.environmentIntensity, t);
    current.exposure = lerp(current.exposure, target.exposure, t);
    current.reflectionIntensity = lerp(current.reflectionIntensity, target.reflectionIntensity, t);
};

const sunDirection = new Vector3().setFromSphericalCoords(1, (28 * Math.PI) / 180, (35 * Math.PI) / 180);
const shadowHalfExtent = 26;
const blendRatePerSecond = 1.2;

/**
 * Fog, sky fill, the sun through the skylights and exposure. Drifts towards the atmosphere of the zone
 * the player stands in, so crossing from spa to office changes the light gradually.
 */
export class AtmosphereRig {
    private readonly state: AtmosphereState;
    private readonly targets = new Map<Atmosphere, AtmosphereState>();
    private readonly hemisphere = new HemisphereLight();
    private readonly sun = new DirectionalLight(0xfff1dc, 0);
    private readonly fog: FogExp2;

    constructor(
        private readonly scene: Scene,
        private readonly renderer: WebGLRenderer,
        shadowMapSize: number,
        initial: Atmosphere,
    ) {
        this.state = stateOf(initial);
        this.fog = new FogExp2(this.state.fogColor.getHex(), this.state.fogDensity);
        scene.fog = this.fog;
        scene.background = this.state.fogColor;
        this.sun.castShadow = true;
        const shadow = this.sun.shadow;
        shadow.mapSize.set(shadowMapSize, shadowMapSize);
        Object.assign(shadow.camera, {
            left: -shadowHalfExtent,
            right: shadowHalfExtent,
            top: shadowHalfExtent,
            bottom: -shadowHalfExtent,
            near: 1,
            far: 160,
        });
        shadow.camera.updateProjectionMatrix();
        shadow.bias = -0.0004;
        shadow.normalBias = 0.04;
        shadow.radius = 3;
        scene.add(this.hemisphere, this.sun, this.sun.target);
    }

    get reflectionIntensity(): number {
        return this.state.reflectionIntensity;
    }

    get tint(): Vec3 {
        return [this.state.tint.x, this.state.tint.y, this.state.tint.z];
    }

    update(deltaSeconds: number, target: Atmosphere, focus: Vector3): void {
        let targetState = this.targets.get(target);
        if (!targetState) {
            targetState = stateOf(target);
            this.targets.set(target, targetState);
        }
        blendState(this.state, targetState, dampFactor(blendRatePerSecond, deltaSeconds));
        this.apply();
        this.followFocus(focus);
    }

    private apply(): void {
        const { state } = this;
        this.fog.color.copy(state.fogColor);
        this.fog.density = state.fogDensity;
        this.hemisphere.color.copy(state.skyColor);
        this.hemisphere.groundColor.copy(state.groundColor);
        this.hemisphere.intensity = state.hemisphereIntensity;
        this.sun.intensity = state.sunIntensity;
        this.sun.shadow.autoUpdate = state.sunIntensity > 0.05;
        this.scene.environmentIntensity = state.environmentIntensity;
        this.renderer.toneMappingExposure = state.exposure;
    }

    /** Keeps the sun's shadow box around the player, snapped to whole shadow texels against shimmer. */
    private followFocus(focus: Vector3): void {
        const texel = (shadowHalfExtent * 2) / this.sun.shadow.mapSize.x;
        const x = Math.round(focus.x / texel) * texel;
        const z = Math.round(focus.z / texel) * texel;
        this.sun.target.position.set(x, 0, z);
        this.sun.position.set(x, 0, z).addScaledVector(sunDirection, 80);
        this.sun.target.updateMatrixWorld();
    }
}
