import {
    BufferGeometry,
    CylinderGeometry,
    Float32BufferAttribute,
    Group,
    type Material,
    Mesh,
    PlaneGeometry,
    type Scene,
    SphereGeometry,
} from 'three';
import { lockHull, seaLockConfig, seaLockGauge, seaLockWarning } from '../../design/seaLock';
import {
    createLockBeamMaterial,
    createLockGaugeMaterial,
    createLockLampMaterial,
    createLockSteamMaterial,
    createLockWetMaterial,
    type LockSignSettings,
} from '../../materials/lockSignsMaterial';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { clamp } from '../../shared/math';
import { onCircle } from '../../shared/vectors';
import type { LockPlace } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { LockPhase, SeaLock } from '../../world/SeaLock';
import type { SeededSpot } from '../SpotLights';

/** The phases the warning lamp turns through, and those the water is on its way out in or gone. */
const warned: readonly LockPhase[] = ['shutting', 'bolting', 'draining', 'dripping', 'filling'];

const signs = {
    /** How soon the lamp comes on and goes out, a second. */
    comes: 4,
    /** Seconds the walls take to run dry, and the pipes to blow themselves out. */
    dries: 11,
    blows: 0.9,
    /** The lamp's beams: how far down they point, how wide they grow, how far they reach and how hard they burn. */
    beam: { down: 0.22, spread: 0.42, reach: 4.6, candela: 75, color: 0xff9a2a },
    /** The part of a beam that is seen in the air, and the steam from a pipe: how long, and how wide at its end. */
    shaft: { long: 1.7, wide: 0.5 },
    steam: { long: 1.6, wide: 0.6 },
} as const;

/** The walls the water runs down, just off their plates: both sides of the hull and the end opposite the way in from the sea. */
const wetGeometry = (): BufferGeometry => {
    const { half, height } = seaLockConfig;
    const [wide, deep] = half;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const quad = (corners: readonly Vec3[], normal: Vec3, laid: readonly Vec2[]) => {
        for (const corner of [0, 1, 2, 0, 2, 3]) {
            positions.push(...corners[corner]);
            normals.push(...normal);
            uvs.push(...laid[corner]);
        }
    };
    const off = 0.008;
    const section = lockHull(10);
    for (const side of [-1, 1]) {
        let up = 0;
        for (const [index, [x1, y1]] of section.slice(1).entries()) {
            const [x0, y0] = section[index];
            const long = Math.hypot(x1 - x0, y1 - y0);
            const [nx, ny] = [-(y1 - y0) / long, (x1 - x0) / long];
            const at = (x: number, y: number, z: number): Vec3 => [side * (x + nx * off), y + ny * off, z];
            quad(
                [at(x0, y0, -deep), at(x0, y0, deep), at(x1, y1, deep), at(x1, y1, -deep)],
                [side * nx, ny, 0],
                [
                    [-deep, up],
                    [deep, up],
                    [deep, up + long],
                    [-deep, up + long],
                ],
            );
            up += long;
        }
    }
    const z = -deep + off;
    const { half: jamb, high } = seaLockConfig.doorway;
    for (const [x0, x1, y0, y1] of [
        [-wide, -jamb, 0, height],
        [jamb, wide, 0, height],
        [-jamb, jamb, high, height],
    ])
        quad(
            [
                [x0, y0, z],
                [x1, y0, z],
                [x1, y1, z],
                [x0, y1, z],
            ],
            [0, 0, 1],
            [
                [5 + x0, y0],
                [5 + x1, y0],
                [5 + x1, y1],
                [5 + x0, y1],
            ],
        );
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    return geometry;
};

/** An open cone with its tip at the origin, `long` along +x, whose `uv.y` runs from 1 at the tip to 0. */
const coneGeometry = ({ long, wide }: { long: number; wide: number }, tip: number): BufferGeometry =>
    new CylinderGeometry(tip, wide, long, 22, 6, true).translate(0, -long / 2, 0).rotateZ(Math.PI / 2);

/**
 * What moves and shines in the chamber of a lock at the bottom of the sea besides its water: the warning lamp turning while it
 * works, the lights that say how high the water stands, the walls running wet behind it, and the steam its pipes blow last.
 * Drawn only while the player is in a lock's chunk.
 */
export class LockSigns {
    /** The warning lamp's light on the walls: two beams, back to back; none while it is out. */
    spots: readonly SeededSpot[] = [];
    readonly meshes: readonly Mesh[];
    private readonly group = new Group();
    private readonly beams: readonly Mesh[];
    private readonly wet: Mesh;
    private readonly steams: readonly Mesh[];
    private phase: LockPhase = 'open';
    private angle = 0;

    constructor(
        scene: Scene,
        shared: SharedUniforms,
        private readonly settings: LockSignSettings,
        layer: number,
    ) {
        const { x, from, count, apart } = seaLockGauge;
        const tall = count * apart;
        const gauge = new Mesh(new PlaneGeometry(0.11, tall), createLockGaugeMaterial(shared, settings));
        gauge.geometry.translate(0, from + tall / 2 - apart / 2, 0);
        gauge.position.set(x, 0, -seaLockConfig.half[1] + 0.053);
        const lamp = new Mesh(new SphereGeometry(0.085, 18, 12), createLockLampMaterial(shared, settings));
        lamp.position.set(...seaLockWarning.at);
        const cones = (shape: { long: number; wide: number }, tip: number, material: Material) =>
            [0, 1].map(() => new Mesh(coneGeometry(shape, tip), material));
        this.beams = cones(signs.shaft, 0.05, createLockBeamMaterial(shared, settings));
        for (const beam of this.beams) beam.position.set(...seaLockWarning.at);
        this.wet = new Mesh(wetGeometry(), createLockWetMaterial(shared, settings));
        this.steams = cones(signs.steam, 0.07, createLockSteamMaterial(shared, settings));
        for (const [index, steam] of this.steams.entries()) {
            const [inlet, y, z] = seaLockConfig.inlets[index];
            const inward = -Math.sign(inlet);
            steam.position.set(inlet + inward * 0.34, y - 0.05, z);
            // Down and across, out of the mouth of the pipe.
            steam.rotation.set(0, inward > 0 ? 0 : Math.PI, -0.45, 'YXZ');
        }
        this.meshes = [gauge, lamp, ...this.beams, this.wet, ...this.steams];
        this.group.name = 'lockSigns';
        this.group.visible = false;
        for (const mesh of this.meshes) {
            mesh.layers.set(layer);
            this.group.add(mesh);
        }
        gauge.layers.set(0);
        lamp.layers.set(0);
        scene.add(this.group);
    }

    /** Follows the `lock` the player is by, standing at `place`; nothing of it is drawn away from one. */
    update(deltaSeconds: number, lock: SeaLock, place?: LockPlace): void {
        const { alarm, beam, level, wet, steam } = this.settings;
        this.group.visible = place !== undefined;
        if (!place) {
            for (const each of [alarm, wet, steam]) each.value = 0;
            this.spots = [];
            this.phase = 'open';
            return;
        }
        const { phase } = lock;
        const isWarned = warned.includes(phase);
        alarm.value = clamp(alarm.value + (isWarned ? 1 : -1) * signs.comes * deltaSeconds, 0, 1);
        level.value = place.end === 'land' ? 0 : (lock.depthAt('sea') ?? seaLockConfig.height);
        // The dark between its ends is one chamber to whoever stands in it: what is wet stays so.
        wet.value = phase === 'draining' ? 1 : wet.value * Math.exp(-deltaSeconds / (signs.dries / 2.5));
        if (phase === 'dripping' && this.phase !== 'dripping') steam.value = 1;
        steam.value *= Math.exp(-deltaSeconds * signs.blows);
        this.phase = phase;

        this.group.position.set(...place.middle);
        const turned = (place.turns * Math.PI) / 2;
        this.group.rotation.y = turned;
        this.angle = (this.angle + (deltaSeconds * Math.PI * 2) / seaLockWarning.turns) % (Math.PI * 2);
        beam.value.set(Math.cos(this.angle), Math.sin(this.angle));
        for (const [index, shaft] of this.beams.entries()) {
            shaft.visible = alarm.value > 0.01;
            shaft.rotation.set(0, -this.angle + index * Math.PI, -signs.beam.down, 'YXZ');
        }
        this.wet.visible = wet.value > 0.01;
        for (const each of this.steams) each.visible = steam.value > 0.01;
        this.spots = alarm.value > 0.01 ? [0, 1].map((side) => this.thrown(place, turned, side * Math.PI)) : [];
    }

    private thrown({ middle }: LockPlace, turned: number, around: number): SeededSpot {
        const { down, spread, reach, candela, color } = signs.beam;
        const [x, y, z] = seaLockWarning.at;
        const [cos, sin] = [Math.cos(turned), Math.sin(turned)];
        const heading = this.angle + around - turned;
        const level = Math.cos(down);
        return {
            spot: {
                kind: 'flood',
                apex: [middle[0] + x * cos + z * sin, middle[1] + y, middle[2] + z * cos - x * sin],
                axis: onCircle(heading, level, -Math.sin(down)),
                spread,
                hooded: true,
                reach,
                color,
                candela: candela * this.settings.alarm.value,
                behavior: steadyLight,
            },
            seed: 0,
        };
    }
}
