import { AdditiveBlending, PlaneGeometry } from 'three';
import {
    cameraPosition,
    cameraProjectionMatrix,
    cameraViewMatrix,
    exp,
    Fn,
    float,
    fract,
    instanceIndex,
    length,
    positionLocal,
    sin,
    smoothstep,
    step,
    uv,
    varying,
    vec3,
    vec4,
} from 'three/tsl';
import { InstancedMesh, MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { daylightLeft, surgeUnder } from '../../materials/nodes/sea';
import type { SharedUniforms } from '../../materials/sharedUniforms';

/**
 * What sifts through the sea for ever, from everything that ever died in it: specks in a box `reach` metres either way about
 * the eye, that comes round again on itself. What they are, and whether they sink or rise, is the water's own
 * (`motes` in `design/seaWaters.ts`).
 */
const snowLook = { count: 1100, reach: 7, size: [0.004, 0.016], drift: 0.35 } as const;

/** A number of a speck's own, from 0 to 1. */
const own = (step: number): Node<'float'> => fract(float(instanceIndex).add(1).mul(step));

export class MarineSnow {
    readonly mesh: InstancedMesh;

    constructor(shared: SharedUniforms, layer: number) {
        const { count, reach, size, drift } = snowLook;
        const { u_seaMotes, u_seaMotesFall } = shared;
        const material = new MeshBasicNodeMaterial({
            name: 'marineSnow',
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            fog: false,
        });
        const time = shared.u_time;
        const fade = varying(float(0), 'v_snowFade');
        const lit = varying(vec3(0), 'v_snowLight');
        material.vertexNode = Fn(() => {
            const [a, b, c, d] = [own(0.819173), own(0.671044), own(0.5497), own(0.45036)];
            const box = reach * 2;
            const wander = vec3(
                sin(time.mul(0.11).add(a.mul(40))),
                sin(time.mul(0.17).add(b.mul(40))).mul(0.3),
                sin(time.mul(0.13).add(c.mul(40))),
            ).mul(drift);
            const rest = vec3(a, b, c)
                .mul(box)
                .add(wander)
                .sub(vec3(0, u_seaMotesFall.x.mul(d.mul(0.8).add(0.6)), 0));
            // The box follows the eye, and each speck comes round in it without ever seeming to move with it.
            const about = fract(rest.sub(cameraPosition).div(box)).sub(0.5).mul(box).toVar();
            const still = cameraPosition.add(about).toVar();
            const pull = surgeUnder(shared, still).mul(0.3);
            const at = still.add(vec3(pull.x, 0, pull.y)).toVar();
            const distance = length(about).toVar();
            fade.assign(
                smoothstep(reach * 0.55, reach, distance)
                    .oneMinus()
                    .mul(smoothstep(0.35, 0.9, distance))
                    .mul(smoothstep(0, 0.25, shared.u_sea.x.sub(at.y)))
                    // The last of them come and go as the water turns.
                    .mul(smoothstep(0, 0.06, u_seaMotesFall.z.add(0.06).sub(a))),
            );
            // What shines by itself comes and goes like an ember.
            const glows = sin(time.mul(b.add(0.7)).add(c.mul(50)))
                .mul(0.5)
                .add(0.5)
                .mul(u_seaMotes.w);
            lit.assign(
                shared.u_seaLight
                    .mul(daylightLeft(shared, shared.u_sea.x.sub(at.y)))
                    .add(0.004)
                    .add(glows)
                    .mul(u_seaMotes.xyz),
            );
            const seen = cameraViewMatrix.mul(vec4(at, 1)).toVar();
            const wide = d
                .mul(d)
                .mul(size[1] - size[0])
                .add(size[0])
                .mul(u_seaMotesFall.y)
                // One that does not show covers nothing.
                .mul(step(0.001, fade));
            return cameraProjectionMatrix.mul(vec4(seen.xy.add(positionLocal.xy.mul(wide)), seen.zw));
        })();
        material.colorNode = Fn(() => {
            const soft = exp(length(uv().sub(0.5)).mul(-7))
                .sub(0.03)
                .max(0);
            return vec4(lit.mul(fade).mul(soft), 1);
        })();
        this.mesh = new InstancedMesh(new PlaneGeometry(2, 2), material, count);
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        this.mesh.renderOrder = 5;
        this.mesh.layers.set(layer);
    }
}
