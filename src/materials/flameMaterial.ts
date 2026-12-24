import { AdditiveBlending, DoubleSide } from 'three';
import {
    abs,
    cameraPosition,
    clamp,
    cross,
    Fn,
    float,
    floor,
    fract,
    max,
    mix,
    modelWorldMatrix,
    normalGeometry,
    normalize,
    positionGeometry,
    positionLocal,
    positionView,
    pow,
    sin,
    smoothstep,
    sqrt,
    uv,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { hangingPosition } from '../rendering/weather/swing';
import { flameCard } from '../shared/flameCard';
import { fadeIntoHaze } from './nodes/air';
import { leftByDark } from './nodes/followingDark';
import { leftUnderTiredLamp } from './nodes/tiredLamp';
import type { PaintTable } from './PaintTable';
import type { SharedUniforms } from './sharedUniforms';
import { dustNoise, hash13 } from './volumeMaterial';

/** How far a flame leans to face an eye looking down on it: 0 stays upright and shows its edge, 1 lies flat. */
const leanToEye = 0.6;

/** How tall the flame a corner belongs to burns, in metres, and where its foot stands in the mesh. */
const flameHeight = () => abs(uv().x).div(flameCard.halfWidth);

/** Read from the geometry itself: `positionLocal` is already turned to the eye by the time the colour asks. */
const flameFoot = (): Node<'vec3'> =>
    positionGeometry.sub(normalGeometry.mul(uv().x)).sub(vec3(0, uv().y.mul(flameHeight()), 0));

/** A corner of a flame's card, turned about its foot to face the eye, and swung with the lamp it hangs from. */
const facingPosition = (shared: SharedUniforms, hanging: boolean): Node<'vec3'> =>
    Fn(() => {
        const rise = uv().y.mul(flameHeight()).toVar();
        const foot = flameFoot().toVar();
        if (hanging) {
            positionLocal.assign(foot);
            foot.assign(hangingPosition(shared));
        }
        const toEye = normalize(cameraPosition.sub(modelWorldMatrix.mul(vec4(foot, 1)).xyz)).toVar();
        const up = vec3(0, 1, 0);
        const across = normalize(cross(up, toEye).add(vec3(1e-5, 0, 0))).toVar();
        const leaning = normalize(mix(up, cross(toEye, across), leanToEye));
        return foot.add(across.mul(uv().x)).add(leaning.mul(rise));
    })();

/** Sparks carried up over a flame, at `at` in flame heights: one now and then in each cell of a rising grid. */
const sparksAt = (at: Node<'vec2'>, climbed: Node<'float'>, seed: Node<'float'>): Node<'float'> => {
    const drift = sin(at.y.mul(5).add(climbed.mul(0.9)).add(seed)).mul(0.04);
    const grid = vec2(at.x.add(drift).mul(7), at.y.sub(climbed).mul(2.6)).toVar();
    const cell = floor(grid).toVar();
    const chance = hash13(vec3(cell, seed)).toVar();
    const place = vec2(chance.mul(37).fract(), chance.mul(91).fract()).mul(0.6).add(0.2);
    const away = fract(grid).sub(place).div(vec2(7, 2.6)).length();
    const height = smoothstep(0.35, 0.6, at.y).mul(smoothstep(flameCard.top, 0.8, at.y));
    return smoothstep(0.012, 0.003, away)
        .mul(smoothstep(0.72, 0.76, chance))
        .mul(height);
};

/**
 * Fire, added on top of the scene: each flame is one card turned to the eye, its tongues torn from rising noise,
 * dull red where they thin out and near white at the heart. A flame's size sets how it burns, as it does in
 * life: a candle's stands smooth and barely stirs, a great fire's is ragged and throws sparks. A flame's
 * colour and its brightness now are its row of the `paints`.
 */
export const createFlameMaterial = (
    paints: PaintTable,
    shared: SharedUniforms,
    hanging = false,
): MeshBasicNodeMaterial => {
    const { color: glow } = paints.read();
    const height = varying(flameHeight()).toVar();
    const foot = varying(modelWorldMatrix.mul(vec4(flameFoot(), 1)).xyz);
    const seed = varying(fract(foot.x.mul(3.17).add(foot.z.mul(5.71))).mul(60));
    const color = Fn(() => {
        const wildness = smoothstep(0.05, 0.2, height).toVar();
        // Hot gas climbs as the square root of the flame's height, so small flames flicker faster.
        const climbed = shared.u_time.mul(sqrt(float(1.7).div(max(height, 0.05)))).toVar();
        const at = vec2(uv().x.div(height), uv().y).toVar();
        const leap = dustNoise(vec3(climbed.mul(0.8), seed, 3)).sub(0.5);
        const y = at.y.div(leap.mul(mix(0.12, 0.45, wildness)).add(0.95)).toVar();
        const lean = dustNoise(vec3(seed, y.mul(1.1).sub(climbed), climbed.mul(0.25))).sub(0.5);
        const x = at.x.add(lean.mul(y).mul(mix(0.06, 0.4, wildness))).toVar();
        const coarse = dustNoise(vec3(x.mul(6).add(seed), y.mul(3).sub(climbed.mul(1.5)), climbed.mul(0.4)));
        const fine = dustNoise(vec3(x.mul(14).sub(seed), y.mul(7).sub(climbed.mul(2.6)), climbed.mul(0.7)));
        const torn = coarse.mul(0.68).add(fine.mul(0.32)).sub(0.5);
        const above = clamp(y, 0, 1).toVar();
        // Swells from the foot, widest a quarter of the way up, and draws out to a point.
        const width = pow(above.add(0.015), 0.45)
            .mul(pow(above.oneMinus(), 0.85))
            .mul(mix(0.24, 0.34, wildness));
        const body = abs(x).div(max(width, 0.001)).oneMinus();
        const thick = body.add(torn.mul(wildness).mul(above.mul(3.2).add(0.8))).toVar();
        const lit = smoothstep(0, 0.45, thick)
            .mul(smoothstep(0, 0.12, at.y))
            .mul(smoothstep(1.02, 0.75, y))
            .toVar();
        const heat = clamp(thick.mul(1.15).sub(above.mul(0.55)), 0, 1).toVar();
        const brightest = max(glow.r, glow.g).toVar();
        const rim = glow.mul(vec3(0.16, 0.07, 0.03));
        const heart = vec3(0.5, 0.3, 0.1).mul(brightest);
        const burning = mix(mix(rim, glow.mul(0.32), smoothstep(0.08, 0.5, heat)), heart, smoothstep(0.5, 1, heat));
        // A still flame burns clear and blue round its wick.
        const wick = smoothstep(0.24, 0.04, above).mul(wildness.oneMinus());
        const flame = mix(burning, vec3(0.05, 0.12, 0.4).mul(brightest), wick.mul(0.8)).mul(lit);
        const sparks = sparksAt(at, climbed, seed).mul(smoothstep(0.35, 0.6, height));
        const sides = smoothstep(flameCard.halfWidth, flameCard.halfWidth * 0.8, abs(at.x));
        return flame
            .add(glow.mul(sparks).mul(1.5))
            .mul(sides)
            .mul(fadeIntoHaze(shared, positionView.z.negate()))
            .mul(leftByDark(shared, foot.xz))
            .mul(leftUnderTiredLamp(shared, foot));
    })();
    const material = new MeshBasicNodeMaterial({
        name: 'flame',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: false,
    });
    material.colorNode = vec4(color, 1);
    material.positionNode = facingPosition(shared, hanging);
    return material;
};
