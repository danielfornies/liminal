import { AdditiveBlending, Color, DoubleSide, Vector2 } from 'three';
import {
    abs,
    attribute,
    cameraPosition,
    clamp,
    cos,
    cross,
    dot,
    Fn,
    float,
    floor,
    If,
    length,
    max,
    mix,
    normalGeometry,
    normalize,
    normalWorld,
    positionGeometry,
    positionWorld,
    pow,
    reflect,
    select,
    sin,
    smoothstep,
    step,
    uniform,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { seaLockGauge } from '../design/seaLock';
import { chamberIn, intoChamber } from './lockWaterMaterial';
import { lampsInSea, sampleLightField } from './nodes/air';
import { isEyeUnderSea, throughSea } from './nodes/sea';
import type { SharedUniforms } from './sharedUniforms';

const [amber, dry] = ['#ff9a2a', '#6fe0d0'].map((each) => new Color(each));
const amberLight = vec3(amber.r, amber.g, amber.b);
const dryLight = vec3(dry.r, dry.g, dry.b);

/**
 * What the lights and the wet of a lock are drawn by, in its chamber's frame: how far the warning lamp has come on
 * (`alarm`) and the way over the floor its `beam` points, how high the water stands (`level`), how `wet` the walls are above
 * it, and how much `steam` the pipes blow.
 */
export const createLockSigns = () => ({
    alarm: uniform(0),
    beam: uniform(new Vector2(1, 0)),
    level: uniform(0),
    wet: uniform(0),
    steam: uniform(0),
});
export type LockSignSettings = ReturnType<typeof createLockSigns>;

const drawnOver = (name: string) =>
    new MeshBasicNodeMaterial({
        name,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: false,
    });

/** A light seen through whatever water lies before it. */
const seenThrough = (shared: SharedUniforms, light: Node<'vec3'>): Node<'vec3'> =>
    Fn(() => {
        const out = light.toVar();
        If(isEyeUnderSea(shared), () => {
            out.assign(throughSea(shared, light, positionWorld, lampsInSea(shared)));
        });
        return out;
    })();

const towardsEye = () => normalize(cameraPosition.sub(positionWorld));

/** The lights up the end wall: amber as high as the water stands, and the lowest of them green once there is none. */
export const createLockGaugeMaterial = (shared: SharedUniforms, { level }: LockSignSettings): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({ name: 'lockGauge', fog: false });
    const { from, apart } = seaLockGauge;
    material.outputNode = Fn(() => {
        const up = varying(positionGeometry.y, 'v_gaugeUp').sub(from).div(apart).add(0.5).toVar();
        const light = floor(up);
        const stands = light.mul(apart).add(from);
        const isWet = step(stands, level.sub(0.02));
        const isDry = step(level, 0.03).mul(step(light, 0.5));
        const across = varying(positionGeometry.x, 'v_gaugeAcross');
        // Hotter along the middle of the glass, where its filament is, and nothing between one glass and the next.
        const off = abs(up.sub(light).sub(0.5));
        const heart = smoothstep(0.3, 0.02, off)
            .mul(0.75)
            .add(0.25)
            .mul(step(off, 0.25))
            .mul(step(abs(across), 0.055));
        const burns = amberLight.mul(isWet.mul(3.4)).add(dryLight.mul(isDry.mul(3.4)));
        return vec4(seenThrough(shared, burns.mul(heart).add(0.004)), 1);
    })();
    return material;
};

/** The warning lamp's glass: it flares as its beam comes round to whoever looks at it. */
export const createLockLampMaterial = (
    shared: SharedUniforms,
    { alarm, beam }: LockSignSettings,
): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({ name: 'lockLamp', fog: false });
    material.outputNode = Fn(() => {
        const eye = intoChamber(towardsEye());
        // It has a glass on both sides, as its two beams have.
        const faces = abs(dot(normalize(vec2(eye.x, eye.z)), beam));
        const burns = alarm.mul(pow(faces, 14).mul(9).add(0.7)).add(0.03);
        return vec4(seenThrough(shared, amberLight.mul(burns)), 1);
    })();
    return material;
};

/** The warning lamp's beams where they hang in the air, or far thicker in the water. */
export const createLockBeamMaterial = (shared: SharedUniforms, { alarm }: LockSignSettings): MeshBasicNodeMaterial => {
    const material = drawnOver('lockBeam');
    material.outputNode = Fn(() => {
        const along = attribute<'vec2'>('uv', 'vec2').y;
        const edge = pow(abs(dot(normalWorld, towardsEye())), 2);
        const near = smoothstep(0.25, 0.9, length(cameraPosition.sub(positionWorld)));
        const thick = select(isEyeUnderSea(shared), float(0.5), float(0.055));
        return vec4(amberLight.mul(alarm).mul(thick).mul(pow(along, 2.4)).mul(edge).mul(near), 1);
    })();
    return material;
};

/** Water running down the walls after it has gone from between them, broken into runs that catch the lamps. */
export const createLockWetMaterial = (shared: SharedUniforms, settings: LockSignSettings): MeshBasicNodeMaterial => {
    const material = drawnOver('lockWet');
    const { alarm, level, wet } = settings;
    material.outputNode = Fn(() => {
        const seen = vec3(0).toVar();
        const height = varying(positionGeometry.y, 'v_wetHeight');
        const shown = wet
            .mul(smoothstep(level.add(0.01), level.add(0.12), height))
            .mul(select(isEyeUnderSea(shared), float(0), float(1)))
            // None runs where the hull levels out into the ceiling.
            .mul(smoothstep(-0.98, -0.45, varying(normalGeometry.y, 'v_wetLevels')))
            .toVar();
        If(shown.greaterThan(0.004), () => {
            const at = attribute<'vec2'>('uv', 'vec2');
            const time = shared.u_time;
            const sheet = shared.u_seaPattern.sample(vec2(at.x.div(0.7), at.y.mul(0.17).add(time.mul(0.11)))).toVar();
            const runs = shared.u_seaPattern
                .sample(vec2(at.x.div(0.31).add(0.37), at.y.mul(0.09).add(time.mul(0.27))))
                .toVar();
            // Whole sheets of it at first, and then only a run here and there.
            const torn = smoothstep(
                mix(0.78, 0.34, shown),
                mix(0.95, 0.66, shown),
                sheet.x.mul(0.55).add(runs.y.mul(0.6)),
            );
            const own = varying(normalGeometry, 'v_wetNormal');
            const aside = normalize(cross(vec3(0, 1, 0), own));
            const slope = sheet.zw.add(runs.zw).sub(1).mul(0.9);
            const bumped = normalize(own.add(aside.mul(slope.x)).add(vec3(0, 1, 0).mul(slope.y.mul(0.35))));
            const look = intoChamber(towardsEye()).negate().toVar();
            const facing = clamp(dot(bumped, look).negate(), 0, 1);
            const mirrored = pow(facing.oneMinus(), 5).mul(0.9).add(0.07);
            const field = sampleLightField(shared, positionWorld.add(vec3(0, 0.1, 0))).rgb;
            const from = varying(positionGeometry, 'v_wetAt');
            const room = chamberIn(
                settings,
                from,
                normalize(reflect(look, bumped)),
                field.add(amberLight.mul(alarm.mul(0.05))),
            );
            seen.assign(
                room
                    .mul(mirrored)
                    .mul(torn)
                    .mul(min1(shown.mul(1.6))),
            );
        });
        return vec4(seen, 1);
    })();
    return material;
};

const min1 = (value: Node<'float'>): Node<'float'> => clamp(value, 0, 1);

/** What the pipes blow out behind the last of the water. */
export const createLockSteamMaterial = (
    shared: SharedUniforms,
    { alarm, steam }: LockSignSettings,
): MeshBasicNodeMaterial => {
    const material = drawnOver('lockSteam');
    material.outputNode = Fn(() => {
        const uv = attribute<'vec2'>('uv', 'vec2');
        const gone = uv.y.oneMinus().toVar();
        const time = shared.u_time;
        const round = uv.x.mul(Math.PI * 2);
        // Read across the cone, not round it, so it billows whole rather than in strips.
        const spot = vec2(sin(round), cos(round))
            .mul(gone.mul(0.22).add(0.03))
            .add(vec2(gone.mul(0.5).sub(time.mul(0.8)), 0));
        const billows = shared.u_seaPattern.sample(spot).y;
        const curls = shared.u_seaPattern.sample(spot.mul(2.3).add(vec2(time.mul(-0.4), 0.3))).y;
        const edge = pow(abs(dot(normalWorld, towardsEye())), 2.2);
        const thins = pow(gone.oneMinus(), 1.1).mul(smoothstep(0, 0.1, gone));
        const lit = sampleLightField(shared, positionWorld)
            .rgb.mul(0.3)
            .add(vec3(0.045))
            .add(amberLight.mul(alarm.mul(0.05)));
        const thick = smoothstep(0.1, 0.95, billows.mul(0.65).add(curls.mul(0.35)))
            .mul(edge)
            .mul(thins)
            .mul(steam)
            // From within it, it is a haze and no longer a shape.
            .mul(
                smoothstep(0.3, 1.9, length(cameraPosition.sub(positionWorld)))
                    .mul(0.9)
                    .add(0.1),
            );
        return vec4(lit.mul(max(thick, 0)), 1);
    })();
    return material;
};
