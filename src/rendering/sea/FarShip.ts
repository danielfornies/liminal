import { type Camera, Mesh, type Scene } from 'three';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { createShipMaterial } from '../../materials/shipMaterial';
import type { Vec2 } from '../../types/geometry';
import { shipGeometry } from './shipGeometry';

/**
 * A small ship on the sea before the great wave, its bow to it, there for the wave to be measured by.
 *
 * - It lies `out` metres off whoever first looks out from a shore and `aside` along the shore, and stays there: only for someone who
 *   comes `nearest` does it stand on out to sea. The foot of the wave at its nearest is just beyond it.
 * - `heading` is how far its bow is turned from straight out, in radians, so it shows its side.
 * - It `heaves` up and down in metres, and pitches and rolls in radians, slowly, as a heavy thing does.
 */
export const shipConfig = {
    out: 290,
    aside: 92,
    nearest: 220,
    heading: 0.95,
    heaves: 0.55,
    pitches: 0.03,
    rolls: 0.045,
} as const;

export class FarShip {
    readonly meshes: readonly [Mesh, Mesh];
    /** Where it lies, once it is there. */
    private place?: Vec2;

    /** `way` is the way out to the open sea, a unit vector. */
    constructor(
        scene: Scene,
        shared: SharedUniforms,
        layer: number,
        private readonly way: Vec2,
    ) {
        const geometry = shipGeometry();
        this.meshes = [
            new Mesh(geometry, createShipMaterial(shared, false)),
            new Mesh(geometry, createShipMaterial(shared, true)),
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

    /** Has it lie off the eye at `camera`, wherever that is now. */
    layOff({ position }: Camera): void {
        const { out, aside } = shipConfig;
        const [x, z] = this.way;
        this.place = [position.x + x * out - z * aside, position.z + z * out + x * aside];
    }

    hide(): void {
        for (const mesh of this.meshes) mesh.visible = false;
    }

    update({ position }: Camera, level: number, seconds: number, isSeen: boolean): void {
        for (const mesh of this.meshes) mesh.visible = isSeen && this.place !== undefined;
        if (!this.place) return;

        const { nearest, heading, heaves, pitches, rolls } = shipConfig;
        const [x, z] = this.way;
        const off = (this.place[0] - position.x) * x + (this.place[1] - position.z) * z;
        if (off < nearest) this.place = [this.place[0] + x * (nearest - off), this.place[1] + z * (nearest - off)];
        const heave = (Math.sin(seconds * 0.55) * 0.65 + Math.sin(seconds * 0.87 + 1.1) * 0.35) * heaves;
        const pitch = (Math.sin(seconds * 0.47 + 0.7) * 0.7 + Math.sin(seconds * 0.79) * 0.3) * pitches;
        const roll = Math.sin(seconds * 0.62 + 2) * rolls;
        const turn = Math.atan2(x, z) + heading;
        const [ship, mirrored] = this.meshes;
        ship.position.set(this.place[0], level + heave, this.place[1]);
        ship.rotation.set(pitch, turn, roll);
        mirrored.position.set(this.place[0], level - heave, this.place[1]);
        mirrored.rotation.set(-pitch, turn, -roll);
        mirrored.scale.y = -1;
        for (const mesh of this.meshes) mesh.updateMatrixWorld();
    }
}
