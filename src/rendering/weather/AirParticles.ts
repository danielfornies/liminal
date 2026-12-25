import { Mesh, type Scene, type Vector3 } from 'three';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { SeededRandom } from '../../shared/random';
import { type ParticleKind, particleKinds } from '../../types/zones';
import { particleChannels } from '../atmosphere/atmosphereBlend';
import { type ParticleLook, particleLooks } from './particleLooks';
import { createParticleGeometry, createParticleMaterial, type ParticleMaterial } from './particleMaterial';

/** What the motes follow each frame. */
export type AirState = {
    eye: Vector3;
    deltaSeconds: number;
    /** The wind's speed now where all of it reaches, metres a second, and where it blows, `[x, z]`. */
    windSpeed: number;
    windDirection: [number, number];
    /** How much of the wind reaches the eye, from 0 to 1. */
    windHere: number;
    /** How thick the weather makes what follows it (see `ParticleLook.follows`): rain, blown dust, torn leaves. */
    weather: Record<NonNullable<ParticleLook['follows']>, number>;
    /** How hard the wind gusts at the eye now, from 0 to 1. */
    gust: number;
    /** Radians of view one pixel spans. */
    pixelAngle: number;
    /** The most of each kind there is in the air near the eye: a kind with none near is not drawn at all. */
    densityNear: (kind: ParticleKind) => number;
};

type Cloud = {
    kind: ParticleKind;
    look: ParticleLook;
    mesh: Mesh;
    material: ParticleMaterial;
    /** How far the air has carried the motes, wrapped into the box, in metres. */
    travel: [number, number, number];
};

/**
 * The air around the player, with whatever hangs in it (`Atmosphere.particles`): dust in the light, rain
 * under the lamps, steam, blown sand, falling ash and leaves, fireflies. Each kind is one draw of a few
 * hundred quads, animated and lit on the GPU, and skipped while there is none of it near.
 */
export class AirParticles {
    private readonly clouds: Cloud[];

    /** `share` of each kind's motes are drawn, as the quality allows. */
    constructor(scene: Scene, shared: SharedUniforms, layer: number, share: number) {
        this.clouds = particleKinds.map((kind, index) => {
            const look = particleLooks[kind];
            const count = Math.max(1, Math.round(look.count * share));
            const geometry = createParticleGeometry(count);
            const random = new SeededRandom(0x5eed + index * 977);
            const seeds = geometry.getAttribute('a_seed').array as Float32Array;
            const randoms = geometry.getAttribute('a_random').array as Float32Array;
            for (let mote = 0; mote < count; mote++) {
                seeds.set([random.next(), random.next(), random.next()], mote * 3);
                randoms.set([random.next(), random.next(), random.next(), random.next()], mote * 4);
            }
            const material = createParticleMaterial(look, shared, particleChannels[kind]);
            const mesh = new Mesh(geometry, material);
            mesh.frustumCulled = false;
            mesh.layers.set(layer);
            // After the water and the glass, which would otherwise draw over what hangs above them.
            mesh.renderOrder = 10;
            mesh.visible = false;
            mesh.name = `air:${kind}`;
            scene.add(mesh);
            return { kind, look, mesh, material, travel: [0, 0, 0] as [number, number, number] };
        });
    }

    /** Each kind's mesh, hidden while none of it is in the air. */
    get meshes(): Mesh[] {
        return this.clouds.map(({ mesh }) => mesh);
    }

    update(state: AirState): void {
        const [windX, windZ] = state.windDirection;
        for (const cloud of this.clouds) {
            const { look, material, mesh, travel } = cloud;
            const weathered = look.follows ? state.weather[look.follows] : 1;
            mesh.visible = state.densityNear(cloud.kind) * weathered > 0.001;
            if (!mesh.visible) continue;

            const carried = state.windSpeed * state.windHere * look.carried * (1 + (look.gustCarry ?? 0) * state.gust);
            const motion: [number, number, number] = [
                look.velocity[0] + windX * carried,
                look.velocity[1],
                look.velocity[2] + windZ * carried,
            ];
            const { settings } = material;
            const box = settings.boxSize.value;
            const size = [box.x, box.y, box.z];
            for (let axis = 0; axis < 3; axis++) {
                const moved = travel[axis] + motion[axis] * state.deltaSeconds;
                travel[axis] = ((moved % size[axis]) + size[axis]) % size[axis];
            }
            settings.center.value.copy(state.eye);
            settings.travel.value.set(...travel);
            settings.motion.value.set(...motion);
            settings.pixelAngle.value = state.pixelAngle;
            const lifted = look.gusting === undefined ? 1 : (1 + look.gusting * state.gust) / (1 + look.gusting * 0.5);
            settings.densityScale.value = weathered * lifted;
        }
    }
}
