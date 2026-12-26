import { type Camera, Mesh, type Scene } from 'three';
import { greatWaveConfig, type ShipBound } from '../../design/greatWave';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { createShipMaterial, createShipState } from '../../materials/shipMaterial';
import { clamp, lerp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import { shipGeometry } from './shipGeometry';

/**
 * A small ship on the sea before the great wave, there for the wave to be measured by. The nearer the wave has come, the
 * further out to it the ship has gone, and the fewer of its lights burn, until one is left. Off the last shore it may have
 * turned for home, all of them lit, or be gone (`ShipBound`).
 *
 * - It lies `out` metres off whoever first looks out from a shore, from the first of the wave to the wave at its nearest, and
 *   `aside` along the shore, and stays there: only for someone who comes `nearest` does it stand on out to sea. The foot of the
 *   wave at its nearest is just beyond it.
 * - `heading` is how far its bow is turned from straight out, in radians, so it shows its side: `out`, or bound `home`.
 * - It `heaves` up and down in metres, and pitches and rolls in radians, slowly, as a heavy thing does.
 */
export const shipConfig = {
    out: [232, 300],
    aside: 92,
    nearest: 220,
    heading: { out: 0.95, home: 2.25 },
    heaves: 0.55,
    pitches: 0.03,
    rolls: 0.045,
} as const;

export class FarShip {
    readonly meshes: readonly [Mesh, Mesh];
    /** Where it lies, once it is there. */
    private place?: Vec2;
    /** How far the wave had come when nobody last saw the ship, from its first line to its nearest, from 0 to 1. */
    private ventured = 0;
    private bound: ShipBound = 'out';
    private readonly state = createShipState();

    /** `way` is the way out to the open sea, a unit vector. */
    constructor(
        scene: Scene,
        shared: SharedUniforms,
        layer: number,
        private readonly way: Vec2,
    ) {
        const geometry = shipGeometry();
        this.meshes = [
            new Mesh(geometry, createShipMaterial(shared, this.state, false)),
            new Mesh(geometry, createShipMaterial(shared, this.state, true)),
        ];
        for (const [index, mesh] of this.meshes.entries()) {
            // Past the far plane, where it would be culled.
            mesh.frustumCulled = false;
            mesh.visible = false;
            mesh.layers.set(layer);
            // Over the sea it floats in, and before the wave behind it.
            mesh.renderOrder = -9.4 - index * 0.2;
            mesh.rotation.order = 'YXZ';
            scene.add(mesh);
        }
    }

    /** The share of its lights that burn, but for the one that always does. */
    get lights(): number {
        return this.state.lights.value;
    }

    /** How it is with the wave come so `near`. Only while nobody sees it. */
    fare(near: number, bound: ShipBound): void {
        const [{ at }] = greatWaveConfig.stances;
        const ventured = bound === 'home' ? 0 : clamp((near - at) / (1 - at), 0, 1);
        this.stand((ventured - this.ventured) * (shipConfig.out[1] - shipConfig.out[0]));
        this.bound = bound;
        this.ventured = ventured;
        this.state.lights.value = 1 - ventured;
    }

    /** Has it lie off the eye at `camera`, wherever that is now. */
    layOff({ position }: Camera): void {
        const { aside } = shipConfig;
        const out = lerp(...shipConfig.out, this.ventured);
        const [x, z] = this.way;
        this.place = [position.x + x * out - z * aside, position.z + z * out + x * aside];
    }

    /** Moves it `further` out to sea, in metres. */
    private stand(further: number): void {
        const [x, z] = this.way;
        if (this.place) this.place = [this.place[0] + x * further, this.place[1] + z * further];
    }

    hide(): void {
        for (const mesh of this.meshes) mesh.visible = false;
    }

    update({ position }: Camera, level: number, seconds: number, isSeen: boolean): void {
        for (const mesh of this.meshes) mesh.visible = isSeen && this.bound !== 'gone';
        if (!this.place) return;

        const { nearest, heading, heaves, pitches, rolls } = shipConfig;
        const [x, z] = this.way;
        const off = (this.place[0] - position.x) * x + (this.place[1] - position.z) * z;
        if (off < nearest) this.stand(nearest - off);
        const heave = (Math.sin(seconds * 0.55) * 0.65 + Math.sin(seconds * 0.87 + 1.1) * 0.35) * heaves;
        const pitch = (Math.sin(seconds * 0.47 + 0.7) * 0.7 + Math.sin(seconds * 0.79) * 0.3) * pitches;
        const roll = Math.sin(seconds * 0.62 + 2) * rolls;
        const turn = Math.atan2(x, z) + (this.bound === 'home' ? heading.home : heading.out);
        const [ship, mirrored] = this.meshes;
        ship.position.set(this.place[0], level + heave, this.place[1]);
        ship.rotation.set(pitch, turn, roll);
        mirrored.position.set(this.place[0], level - heave, this.place[1]);
        mirrored.rotation.set(-pitch, turn, -roll);
        mirrored.scale.y = -1;
        for (const mesh of this.meshes) mesh.updateMatrixWorld();
    }
}
