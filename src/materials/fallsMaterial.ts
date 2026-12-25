import { Color, DoubleSide } from 'three';
import { Fn, float, max, min, mix, positionWorld, smoothstep, uv, vec3, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import type { FallsSpec } from './materialSpec';
import { applyAtmosphericFog, atmosphereLayer, sampleLightField } from './nodes/air';
import { solidFbm } from './nodes/solidPattern';
import type { SharedUniforms } from './sharedUniforms';

/** How fast falling water runs down its sheet, in metres a second, and how finely it is drawn out into strands. */
const falls = { speed: 2.6, strands: 6, stretch: 0.55 } as const;

/**
 * A sheet of falling water, drawn out into strands that run down it, clear between them and white where it breaks at its foot
 * (`v` = 0) and its edges. It gives no light of its own: the lamps and the sky of its place light it, as they do everything.
 */
export const createFallsMaterial = (spec: FallsSpec, shared: SharedUniforms): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({
        name: 'falls',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
    });
    const { r, g, b } = new Color(spec.color);
    const tint = vec3(r, g, b);
    material.colorNode = Fn(() => {
        const across = positionWorld.xz.mul(falls.strands);
        const run = positionWorld.y.mul(falls.stretch).add(shared.u_time.mul(falls.speed * falls.stretch));
        const drawn = solidFbm(vec3(across.x, run, across.y)).toVar();
        const strands = smoothstep(0.34, 0.62, drawn).toVar();
        const broken = smoothstep(0.22, 0, uv().y).mul(0.5);
        // Its sides fray where the strands thin out, rather than running down in a line.
        const inFromSide = min(uv().x, uv().x.oneMinus());
        const edges = smoothstep(0.02, 0.18, inFromSide.add(drawn.sub(0.5).mul(0.3)).min(inFromSide.mul(3)));
        const cover = max(strands, broken).mul(0.72).add(0.14).mul(edges).mul(spec.opacity).toVar();

        const sky = atmosphereLayer(shared, positionWorld.xz, 0).toVar();
        const field = sampleLightField(shared, positionWorld);
        const light = sky.rgb.mul(field.a).add(field.rgb);
        const color = tint
            .mul(light)
            .mul(mix(float(0.55), float(1.25), strands))
            .mul((spec.whiteness ?? 1) / Math.PI);
        return vec4(applyAtmosphericFog(shared, color, positionWorld), cover);
    })();
    return material;
};
