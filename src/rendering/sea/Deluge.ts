import { CylinderGeometry, DoubleSide, Mesh, type Scene } from 'three';
import { atan, Fn, mix, normalize, positionGeometry, sin, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { horizonAir } from '../skyAir';

/**
 * The water that falls off the great wave's crest on whoever is under it (`pours` in `design/waveFall.ts`): sheets of it
 * round them, the nearest in front of their eyes, thicker and thicker until it is all there is to see.
 */
const delugeLook = {
    /** How far off each sheet falls, in metres, how fast, in metres a second, and from what share of the pouring there is any of it. */
    sheets: [
        { radius: 24, falls: 27, from: 0 },
        { radius: 13, falls: 23, from: 0.06 },
        { radius: 6.5, falls: 19, from: 0.22 },
        { radius: 3, falls: 15, from: 0.42 },
        { radius: 1.3, falls: 11, from: 0.62 },
    ],
    /** How high it is drawn from, and how high it boils where it lands, in metres. */
    high: 34,
    boils: 2.6,
} as const;

export class Deluge {
    readonly meshes: Mesh[];
    private readonly pouring = uniform(0);

    constructor(scene: Scene, shared: SharedUniforms, layer: number) {
        const { sheets, high } = delugeLook;
        this.meshes = sheets.map((sheet, index) => {
            const geometry = new CylinderGeometry(sheet.radius, sheet.radius, high, 40, 1, true);
            const mesh = new Mesh(geometry, this.material(shared, sheet, index));
            mesh.name = 'deluge';
            mesh.frustumCulled = false;
            mesh.visible = false;
            mesh.layers.set(layer);
            // Over the wave, the furthest first.
            mesh.renderOrder = 20 + index;
            scene.add(mesh);
            return mesh;
        });
    }

    /** Lets `pours` of it, from 0 to 1, fall round an eye at `[x, z]` whose feet are at `ground`. */
    update(pours: number, [x, ground, z]: readonly [number, number, number]): void {
        this.pouring.value = pours;
        for (const mesh of this.meshes) {
            mesh.visible = pours > 0;
            mesh.position.set(x, ground - 1.5 + delugeLook.high / 2, z);
        }
    }

    private material(
        shared: SharedUniforms,
        { radius, falls, from }: (typeof delugeLook.sheets)[number],
        index: number,
    ): MeshBasicNodeMaterial {
        const { u_seaPattern, u_time } = shared;
        const material = new MeshBasicNodeMaterial({
            name: 'deluge',
            transparent: true,
            depthWrite: false,
            side: DoubleSide,
            fog: false,
        });
        const air = horizonAir(shared, normalize(positionGeometry.xz)).rgb.toVarying('v_delugeAir');
        material.outputNode = Fn(() => {
            const round = atan(positionGeometry.z, positionGeometry.x).mul(radius).toVar();
            const above = positionGeometry.y.add(delugeLook.high / 2 - 1.5).toVar();
            const fell = above.add(u_time.mul(falls)).toVar();
            // The wind of it throws it about, all of it one way and then another.
            const swung = round.add(sin(fell.mul(0.11).add(u_time.mul(1.3)).add(index)).mul(radius * 0.05 + 0.08));
            const read = (across: number, down: number): Node<'vec4'> =>
                u_seaPattern.sample(vec2(swung.div(across).add(index * 0.37), fell.div(down)));
            const masses = read(5 + radius * 0.6, 58).y;
            const ropes = read(0.8 + radius * 0.17, 15).y;
            const drops = read(0.26 + radius * 0.045, 3.7);
            // White water is all holes, however near.
            const froth = read(0.09 + radius * 0.02, 0.62)
                .y.mul(0.6)
                .add(read(0.21 + radius * 0.03, 1.5).y.mul(0.4))
                .toVar();
            const thick = masses.mul(0.32).add(ropes.mul(0.3)).add(drops.y.mul(0.2)).add(froth.mul(0.18)).toVar();
            const share = smoothstep(from, 1, this.pouring).toVar();
            const bar = mix(0.78, 0.36, share).sub(share.pow(9).mul(0.4)).toVar();
            const falling = smoothstep(bar, bar.add(0.17), thick)
                .mul(share.mul(0.5).add(0.5))
                .mul(smoothstep(0.1, 1.5, above.add(ropes.sub(0.5).mul(1.6))));
            // It lands harder than it falls, and stands up again as froth.
            const boiling = smoothstep(delugeLook.boils, 0.2, above.add(ropes.sub(0.5).mul(3.4)))
                .mul(share)
                .mul(drops.y.mul(0.8).add(0.35));
            const covers = falling
                .max(boiling)
                .mul(smoothstep(0, 0.05, share))
                .min(1);
            // Its thick ropes are white, and the water between them nearly black.
            const white = smoothstep(
                0.4,
                0.72,
                ropes.mul(0.34).add(drops.y.mul(0.24)).add(masses.mul(0.12)).add(froth.mul(0.3)),
            );
            const lit = air.mul(vec3(0.7, 0.88, 0.9)).mul(white.mul(1.25).add(0.1));
            return vec4(lit, covers.mul(0.93));
        })();
        return material;
    }
}
