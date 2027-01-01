import { CylinderGeometry, DoubleSide, Mesh, type Scene } from 'three';
import {
    atan,
    clamp,
    Fn,
    max,
    mix,
    normalize,
    positionGeometry,
    smoothstep,
    step,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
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
            // Two falls of it, one through the other and faster, or it would come down as one cloth.
            const fallOf = (offset: number, faster: number) => {
                const down = above.add(u_time.mul(falls * faster));
                const read = (across: number, long: number): Node<'vec4'> =>
                    u_seaPattern.sample(vec2(round.div(across).add(offset), down.div(long))).toVar();
                // Heads of it, hardly longer than they are wide, all of them full of holes.
                const masses = read(3.4 + radius * 0.7, 6.1 + radius * 1.3);
                const heads = read(1.9 + radius * 0.24, 2.7 + radius * 0.42);
                const lumps = read(0.83 + radius * 0.09, 1.07 + radius * 0.15);
                const froth = read(0.37 + radius * 0.034, 0.44 + radius * 0.047);
                return {
                    thick: masses.y
                        .mul(0.32)
                        .add(heads.y.mul(0.32))
                        .add(lumps.y.mul(0.22))
                        .add(froth.y.mul(0.14))
                        .toVar(),
                    leans: masses.w.sub(0.5).mul(0.6).add(heads.w.sub(0.5).mul(0.9)).add(lumps.w.sub(0.5).mul(0.7)),
                    froth: froth.y,
                };
            };
            const [slow, fast] = [fallOf(index * 0.37, 1), fallOf(index * 0.61 + 0.43, 1.55)];
            const isFast = step(slow.thick, fast.thick).toVar();
            const thick = max(slow.thick, fast.thick).toVar();
            const share = smoothstep(from, 1, this.pouring).toVar();
            const bar = mix(0.78, 0.47, share).sub(share.pow(7).mul(0.45)).toVar();
            const falling = smoothstep(bar, bar.add(0.13), thick)
                .mul(share.mul(0.35).add(0.65))
                .mul(smoothstep(0.1, 1.5, above.add(thick.sub(0.5).mul(2.4))));
            // It lands harder than it falls, and stands up again as froth.
            const boiling = smoothstep(delugeLook.boils, 0.2, above.add(thick.sub(0.5).mul(5)))
                .mul(share)
                .mul(thick.mul(0.8).add(0.35));
            const covers = falling
                .max(boiling)
                .mul(smoothstep(0, 0.05, share))
                .min(1);
            // Each head is lit from over it and dark beneath.
            const white = clamp(
                mix(slow.leans, fast.leans, isFast).mul(1.7).add(thick.sub(bar).mul(0.9)).add(0.42),
                0.04,
                1.3,
            )
                .mul(mix(slow.froth, fast.froth, isFast).mul(0.7).add(0.62))

                // By the end there is so much of it that no light comes through.
                .mul(share.pow(3).mul(0.8).oneMinus());
            const lit = air.mul(vec3(0.7, 0.88, 0.9)).mul(white.mul(1.05).add(0.06));
            return vec4(lit, covers.mul(0.93));
        })();
        return material;
    }
}
