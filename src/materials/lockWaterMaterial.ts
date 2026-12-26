import { type DataTexture, DoubleSide, type Texture } from 'three';
import {
    abs,
    attribute,
    cameraPosition,
    clamp,
    dot,
    exp,
    Fn,
    float,
    fract,
    If,
    length,
    max,
    mix,
    modelWorldMatrix,
    normalize,
    positionGeometry,
    positionWorld,
    pow,
    reflect,
    smoothstep,
    texture,
    transformDirection,
    uniform,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { seaLockConfig, seaLockWarning } from '../design/seaLock';
import type { LockSignSettings } from './lockSignsMaterial';
import { lampsInSea, sampleLightField } from './nodes/air';
import { isEyeUnderSea, seaWithoutEnd, throughSea } from './nodes/sea';
import type { SharedUniforms } from './sharedUniforms';

/**
 * How the water in a lock looks. `clears` is how much of the light coming up through it each metre takes. Its ripples and
 * the lace of its foam, repeating every so many metres, are carried along by it for `carried` seconds before they are laid
 * afresh, two rounds of them taking turns, so a whirl draws them out into arms.
 */
const lockWaterLook = {
    clears: 0.8,
    carried: 0.9,
    ripples: { meters: 1.7, steepness: 0.42 },
    /** How much of the surface its foam ever hides, and how large its bubbles are, the coarse and the fine. */
    lace: { meters: 0.92, froth: 0.21, most: 0.62 },
    tint: [0.014, 0.034, 0.03],
} as const;

/** Where the lamps under its ceiling burn, in the chamber's frame. */
const lamps = [
    [0, 2.38, 1.05],
    [0, 2.38, -1.25],
] as const;

/** A world direction in the chamber's frame, which is only ever turned by quarters, so its own matrix turns it back. */
export const intoChamber = (direction: Node<'vec3'>): Node<'vec3'> =>
    vec3(
        dot(direction, transformDirection(vec3(1, 0, 0), modelWorldMatrix)),
        direction.y,
        dot(direction, transformDirection(vec3(0, 0, 1), modelWorldMatrix)),
    );

/** The light of the lamps, and of the one that turns while the lock works. */
const [lampLight, warningLight] = [vec3(0.8, 0.93, 1), vec3(1, 0.36, 0.05)];

/** How much of the warning lamp is seen from `at` in the chamber's frame, as its beams go round. */
const warnedAt = ({ alarm, beam }: Pick<LockSignSettings, 'alarm' | 'beam'>, at: Node<'vec3'>): Node<'float'> => {
    const [x, , z] = seaLockWarning.at;
    const away = at.xz.sub(vec2(x, z));
    return alarm.mul(
        pow(abs(dot(away.div(max(length(away), 0.05)), beam)), 8)
            .mul(0.9)
            .add(0.1),
    );
};

/** The size of the chamber's floor, and of a texel of the water on it. */
const [across, along] = [seaLockConfig.half[0] * 2, seaLockConfig.half[1] * 2];

/** What the pattern of the sea holds at a point of the chamber, carried along by a `flow` for one round of the two. */
const carriedPattern = (shared: SharedUniforms, at: Node<'vec2'>, flow: Node<'vec2'>, meters: number): Node<'vec4'> => {
    const { carried } = lockWaterLook;
    const time = shared.u_time.div(carried).toVar();
    const round = (shift: number) => {
        const gone = fract(time.add(shift)).toVar();
        const from = at.sub(flow.mul(gone.sub(0.5).mul(carried)));
        return { read: shared.u_seaPattern.sample(from.div(meters).add(shift * 0.37)), gone };
    };
    const [one, other] = [round(0), round(0.5)];
    return mix(one.read, other.read, abs(one.gone.mul(2).sub(1)));
};

/** The chamber a look one way (`direction`) from `at` meets, both in its frame: dim plates, and the lamps. */
export const chamberIn = (
    signs: Pick<LockSignSettings, 'alarm' | 'beam'>,
    at: Node<'vec3'>,
    direction: Node<'vec3'>,
    lit: Node<'vec3'>,
): Node<'vec3'> => {
    const seen = lit
        .mul(vec3(0.16, 0.2, 0.17))
        .mul(max(direction.y, 0).mul(0.7).add(0.5))
        .toVar();
    for (const lamp of lamps) {
        const towards = max(dot(direction, normalize(vec3(...lamp).sub(at))), 0).toVar();
        seen.addAssign(lampLight.mul(pow(towards, 900).mul(7).add(pow(towards, 60).mul(0.22))));
    }
    const warning = max(dot(direction, normalize(vec3(...seaLockWarning.at).sub(at))), 0).toVar();
    seen.addAssign(warningLight.mul(warnedAt(signs, at)).mul(pow(warning, 500).mul(14).add(pow(warning, 30).mul(0.7))));
    return seen;
};

/** What falls from the lamps on foam at `at`, facing `normal`, both in the chamber's frame. */
const lampsOn = (
    signs: Pick<LockSignSettings, 'alarm' | 'beam'>,
    at: Node<'vec3'>,
    normal: Node<'vec3'>,
): Node<'vec3'> => {
    const light = vec3(0).toVar();
    for (const lamp of lamps) {
        const ray = vec3(...lamp)
            .sub(at)
            .toVar();
        const away = max(length(ray), 0.4).toVar();
        const falls = max(dot(normal, ray.div(away)), 0)
            .mul(0.8)
            .add(0.2);
        light.addAssign(lampLight.mul(falls.div(away.mul(away).add(0.6)).mul(0.4)));
    }
    light.addAssign(warningLight.mul(warnedAt(signs, at)).mul(0.5));
    return light;
};

/**
 * The water in a lock: its surface as the chamber's own simulation has it (`world/LockBasin.ts`), whose depth, flow and
 * foam `water` holds, texel by texel. The lamps lie broken in it, foam turns on it, and it goes under to a dull mirror.
 */
export const createLockWaterMaterial = (
    shared: SharedUniforms,
    water: DataTexture,
    signs: Pick<LockSignSettings, 'alarm' | 'beam'>,
): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({
        name: 'lockWater',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
    });
    const basin = texture(water as Texture);
    const { width, height } = water.image;
    const place = positionGeometry.xz.div(vec2(across, along)).add(0.5);
    material.positionNode = Fn(() => {
        const depth = basin.sample(place).level(float(0)).x;
        return vec3(positionGeometry.x, depth, positionGeometry.z);
    })();
    const uv = varying(place, 'v_lockWater');
    material.outputNode = Fn(() => {
        const read = basin.sample(uv).toVar();
        const step = vec2(1 / width, 1 / height);
        const depthAt = (x: number, z: number) => basin.sample(uv.add(step.mul(vec2(x, z)))).x;
        const slope = vec2(
            depthAt(1, 0)
                .sub(depthAt(-1, 0))
                .div((2 * across) / width),
            depthAt(0, 1)
                .sub(depthAt(0, -1))
                .div((2 * along) / height),
        ).toVar();
        const at = uv.sub(0.5).mul(vec2(across, along)).toVar();
        const flow = read.yz.toVar();
        const { ripples, lace } = lockWaterLook;
        const rough = clamp(length(flow).mul(0.55).add(read.w.mul(0.5)).add(0.12), 0, 1);
        const rippled = carriedPattern(shared, at, flow, ripples.meters).zw.sub(0.5).mul(2);
        slope.addAssign(rippled.mul(ripples.steepness).mul(rough));
        const own = normalize(vec3(slope.x.negate(), 1, slope.y.negate())).toVar();
        const normal = transformDirection(own, modelWorldMatrix).toVar();
        const ray = positionWorld.sub(cameraPosition).toVar();
        const look = ray.div(max(length(ray), 1e-3)).toVar();
        const field = sampleLightField(shared, positionWorld.add(vec3(0, 0.25, 0))).rgb.toVar();
        const drawn = carriedPattern(shared, at, flow, lace.meters).toVar();
        const fine = carriedPattern(shared, at, flow, lace.froth).toVar();
        const thick = clamp(read.w, 0, 1).mul(lace.most).toVar();
        const foam = smoothstep(
            thick.oneMinus(),
            thick.oneMinus().add(0.45),
            drawn.x.mul(0.62).add(drawn.y.mul(0.3)).add(fine.x.mul(0.16)),
        )
            .mul(smoothstep(0.02, 0.2, thick))
            .toVar();
        const from = vec3(at.x, read.x, at.y);
        const seen = vec4(0).toVar();
        If(isEyeUnderSea(shared), () => {
            const facing = abs(dot(normal, look));
            // Down the sides of a whirl there is only more water behind.
            const window = smoothstep(0.58, 0.76, facing)
                .mul(smoothstep(0.25, 0.85, own.y))
                .toVar();
            const lampsAt = lampsInSea(shared);
            const deep = seaWithoutEnd(shared, vec3(look.x, look.y.negate(), look.z), lampsAt).add(field.mul(0.02));
            const bent = normalize(vec3(look.x.mul(1.33), look.y, look.z.mul(1.33)).add(normal.mul(vec3(0.6, 0, 0.6))));
            const over = chamberIn(signs, from, intoChamber(bent), field);
            const under = mix(deep, over, window).mul(foam.mul(0.55).oneMinus()).add(field.mul(foam).mul(0.05));
            seen.assign(vec4(throughSea(shared, under, positionWorld, lampsAt), 0.96));
        }).Else(() => {
            // A whirl is seen from its back as well, through the water it hangs in.
            const facing = max(abs(dot(normal, look)), 0.03);
            const mirrored = pow(clamp(facing.oneMinus(), 0, 1), 5)
                .mul(0.95)
                .add(0.025)
                .toVar();
            const bounce = reflect(look, normal).toVar();
            const room = chamberIn(signs, from, intoChamber(normalize(vec3(bounce.x, abs(bounce.y), bounce.z))), field);
            const path = read.x.div(max(look.y.negate().mul(0.7).add(0.35), 0.35));
            const shown = exp(path.mul(-lockWaterLook.clears)).toVar();
            const body = field.mul(vec3(...lockWaterLook.tint)).mul(shown.oneMinus());
            const covered = mix(mirrored.add(shown.oneMinus().mul(mirrored.oneMinus())), 1, foam.mul(0.86)).toVar();
            const froth = lampsOn(signs, from, own)
                .add(field.mul(0.09))
                .mul(vec3(0.62, 0.72, 0.67))
                .mul(fine.x.mul(0.55).add(0.5));
            const lit = mix(body.mul(mirrored.oneMinus()).add(room.mul(mirrored)), froth, foam.mul(0.86));
            // A film too thin to be water is only a wet floor.
            seen.assign(vec4(lit.div(max(covered, 0.02)), covered.mul(smoothstep(0.002, 0.02, read.x))));
        });
        return seen;
    })();
    return material;
};

/** What a jet of water from one of a lock's pipes is drawn with: `flows` is how hard it runs, `level` how high the water stands. */
export type JetSettings = { flows: { value: number }; level: { value: number } };

/** The water thrown out by the pipes that fill a lock: ropes of it, torn white as they fall, that end where the water stands. */
export const createLockJetMaterial = (
    shared: SharedUniforms,
): { material: MeshBasicNodeMaterial; settings: JetSettings } => {
    const settings = { flows: uniform(0), level: uniform(0) };
    const material = new MeshBasicNodeMaterial({
        name: 'lockJet',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
    });
    const { flows, level } = settings;
    material.outputNode = Fn(() => {
        const uv = attribute<'vec2'>('uv', 'vec2');
        const height = varying(positionGeometry.y, 'v_jetHeight');
        height.lessThan(level.sub(0.02)).discard();
        // It falls faster the further it has gone, and is drawn out longer.
        const fallen = pow(uv.x, 0.8);
        const time = shared.u_time;
        const strands = shared.u_seaPattern.sample(vec2(uv.y.mul(0.5), fallen.mul(0.4).sub(time.mul(0.9)))).toVar();
        const broken = shared.u_seaPattern.sample(vec2(uv.y.add(0.4), fallen.mul(0.9).sub(time.mul(1.7)))).toVar();
        const torn = strands.x.mul(0.7).add(broken.y.mul(0.6));
        const body = smoothstep(fallen.mul(0.35).add(0.22), fallen.mul(0.25).add(0.75), torn);
        const field = sampleLightField(shared, positionWorld).rgb;
        const white = field.mul(vec3(0.27, 0.31, 0.29)).mul(broken.x.mul(0.7).add(0.55));
        const color = Fn(() => {
            const out = white.toVar();
            If(isEyeUnderSea(shared), () => {
                out.assign(throughSea(shared, white, positionWorld, lampsInSea(shared)));
            });
            return out;
        })();
        return vec4(color, clamp(body.mul(0.8).add(0.12), 0, 1).mul(flows));
    })();
    return { material, settings };
};
