import { Color, DoubleSide, Vector3 } from 'three';
import {
    abs,
    cameraPosition,
    cameraViewMatrix,
    clamp,
    cos,
    dot,
    exp,
    Fn,
    float,
    fract,
    frontFacing,
    If,
    length,
    max,
    min,
    mix,
    mx_worley_noise_float,
    normalize,
    positionWorld,
    pow,
    reflect,
    screenUV,
    select,
    sin,
    smoothstep,
    sqrt,
    step,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { coverAt } from '../rendering/weather/CoverMap';
import type { WaterSpec } from './materialSpec';
import { luminance, rainAt, sampleLightField } from './nodes/air';
import { drainedPosition } from './nodes/drained';
import { carriedPattern, seaCarries, seaDepthIn, seaDrawAt, seaFlowAt } from './nodes/seaRooms';
import { viewUnderWater } from './nodes/viewUnderWater';
import { simulatedWaterAt, waderChurn } from './nodes/waterDisturbance';
import { rainRings } from './nodes/wetness';
import type { SharedUniforms } from './sharedUniforms';
import { HazedMaterial } from './surfaceMaterial';

/** The sky a pool shows where the room's mirror does not reach, and through its surface from below. */
const fallbackSky = new Color(0.8, 0.9, 0.92);

/**
 * The slope of amplitude * sin(dot(direction, position) * frequency + time * speed). Water waves of wavenumber
 * k move at sqrt(g k); a sheltered indoor pool's are slowed to half that, so fine ripples still run ahead of
 * the swell the way they do on real water instead of all drifting together.
 */
const waveSlope = (
    shared: SharedUniforms,
    position: Node<'vec2'>,
    [x, z]: [number, number],
    frequency: number,
    amplitude: number,
): Node<'vec2'> => {
    const length = Math.hypot(x, z);
    const direction = vec2(x / length, z / length);
    const speed = 0.5 * Math.sqrt(9.81 * frequency);
    return direction.mul(
        cos(dot(position, direction).mul(frequency).add(shared.u_time.mul(speed))).mul(frequency * amplitude),
    );
};

/** The surface normal: the pool's own swell plus `disturbance`, the slope of what has stirred it. */
const waterNormal = (
    shared: SharedUniforms,
    position: Node<'vec2'>,
    disturbance: Node<'vec2'>,
    hasFilm: boolean,
): Node<'vec3'> => {
    const { u_time } = shared;
    // A slow warp bends the crests so the swell never lines up in straight rows.
    const warped = position
        .add(
            vec2(sin(position.y.mul(0.63).add(u_time.mul(0.21))), cos(position.x.mul(0.71).sub(u_time.mul(0.17)))).mul(
                0.22,
            ),
        )
        .toVar();
    const swell = waveSlope(shared, warped, [1, 0.3], 1.7, 0.014)
        .add(waveSlope(shared, warped, [-0.4, 1], 2.6, 0.011))
        .add(waveSlope(shared, position, [0.7, -0.8], 4.3, 0.007));
    // Dark water has fine ripples of its own, which go where it goes.
    const slope = (hasFilm ? swell : withRipples(shared, position, warped, swell)).add(disturbance).toVar();
    return normalize(vec3(slope.x.negate(), 1, slope.y.negate()));
};

/** The finest of a pool's own waves, on its `swell`. */
const withRipples = (
    shared: SharedUniforms,
    position: Node<'vec2'>,
    warped: Node<'vec2'>,
    swell: Node<'vec2'>,
): Node<'vec2'> =>
    swell
        .add(waveSlope(shared, warped, [-0.9, -0.2], 7.9, 0.0035))
        .add(waveSlope(shared, position, [0.2, 0.9], 13, 0.0018))
        .add(waveSlope(shared, warped, [-0.6, -0.7], 21, 0.0009));

/**
 * How much of the water at `at` lies under foam, from its `amount` in the simulation: clusters of bubbles that
 * thin to a lace at the edges and drift a little as they burst.
 */
const foam = (shared: SharedUniforms, at: Node<'vec2'>, amount: Node<'float'>): Node<'float'> =>
    Fn(() => {
        const covered = float(0).toVar();
        If(amount.greaterThan(0.02), () => {
            const drift = shared.u_time.mul(0.25);
            const coarse = mx_worley_noise_float(vec3(at.mul(9), drift));
            const fine = mx_worley_noise_float(vec3(at.mul(26), drift.mul(1.7)));
            const bubbles = coarse.mul(0.6).add(fine.mul(0.4)).toVar();
            const reach = clamp(amount, 0, 1.2).mul(0.8);
            covered.assign(
                smoothstep(reach.sub(0.15), reach.add(0.05), bubbles)
                    .oneMinus()
                    .mul(min(amount.mul(3), 0.92)),
            );
        });
        return covered;
    })();

/** How much of dark water lies under foam, from its `amount` in the simulation and by the door it goes out by. */
const foamOn = ({ lace, grain, churned }: Film, amount: Node<'float'>): Node<'float'> => {
    const thick = clamp(amount.mul(1.1).add(churned), 0, 1);
    return smoothstep(
        thick.mul(0.85).oneMinus(),
        thick.mul(0.85).oneMinus().add(0.32),
        lace.mul(0.5).add(grain.mul(0.45)).add(0.1),
    )
        .mul(smoothstep(0.02, 0.2, thick))
        .mul(0.8);
};

/** How light passing a body of water fares: its colour, how clear it is, and the sky it shows. */
type WaterLook = { waterColor: Node<'vec3'>; clarity: Node<'float'>; sky: Node<'vec3'>; mirrorsRoom: boolean };

/**
 * What lies on dark water standing in a room and hangs in it, all of it going where the water goes (`nodes/seaRooms.ts`): its
 * `slope`, the `scum` that hides it, how much `silt` it carries, how thick foam would lie where there is any (`lace`, and the `grain` that breaks it up), how deep it
 * is, how far it is churned white by the door it goes out or comes in by, and how much of it is `left`, less in patches as the last
 * of it goes.
 */
type Film = {
    slope: Node<'vec2'>;
    scum: Node<'float'>;
    silt: Node<'float'>;
    lace: Node<'float'>;
    grain: Node<'float'>;
    depth: Node<'float'>;
    churned: Node<'float'>;
    left: Node<'float'>;
};

/**
 * How that is laid: `broad` drifts and `fine` lace, over so many metres and carried so many seconds; how steep its ripples are when it
 * stands and when it runs; how much of it gathers along the walls; how far off
 * the light it shines with is taken from, where no mirror reaches; and how often the ceiling drips.
 */
const filmLook = {
    broad: { meters: 5.4, carried: seaCarries.broad },
    fine: { meters: 0.95, carried: seaCarries.fine },
    steep: { broad: [0.012, 0.07], fine: [0.012, 0.1] },
    wanders: 0.02,
    byWalls: 0.3,
    looksInto: 1.9,
    scumShade: 0.34,
    drips: 0.012,
    dripsSeen: 7,
    lastOfIt: 0.045,
} as const;

/** The waves the sea comes back into the rooms on: how far apart they are and how far they get, in metres, and how steep they stand. */
const comingWaves = { apart: 4.6, gets: 15, steep: 0.55 } as const;

/**
 * The slope of those waves away from the door they come in by, in `x`, and the foam they carry, in `y`, `away` metres from it, more
 * of it the higher the `unevenness` there.
 */
const waveAt = (
    { u_seaIndoors, u_seaDraw }: SharedUniforms,
    away: Node<'float'>,
    unevenness: Node<'float'>,
): Node<'vec2'> => {
    const { apart, gets, steep } = comingWaves;
    const behind = u_seaIndoors.w.sub(away).toVar();
    const within = fract(behind.div(apart)).mul(apart).toVar();
    const hard = clamp(u_seaDraw.z.mul(-3.4), 0, 1)
        .mul(exp(away.div(-gets)))
        .mul(step(0, behind));
    const face = exp(within.div(-0.3)).negate();
    const crest = within.sub(0.95).div(0.5);
    const back = exp(crest.mul(crest).negate()).mul(0.4);
    return vec2(face.add(back).mul(steep), exp(within.div(-0.8)).mul(smoothstep(0.32, 0.72, unevenness))).mul(hard);
};

/** The rings of what drips from the ceiling, near enough to be seen. */
const dripRings = (shared: SharedUniforms, at: Node<'vec2'>): Node<'vec2'> =>
    Fn(() => {
        const slope = vec2(0).toVar();
        If(length(at.sub(cameraPosition.xz)).lessThan(filmLook.dripsSeen), () => {
            slope.assign(rainRings(at, float(filmLook.drips), shared.u_time).mul(0.035));
        });
        return slope;
    })();

const filmOn = (shared: SharedUniforms, at: Node<'vec2'>, amount: number): Film => {
    const { broad, fine, steep, wanders, byWalls, lastOfIt } = filmLook;
    const { u_time, u_seaDraw, u_seaDrawn } = shared;
    const runs = seaFlowAt(shared, at).toVar();
    const drawn = seaDrawAt(shared, at).toVar();
    const speed = length(runs.add(drawn.mul(u_seaDraw.z)));
    // Water that goes nowhere still turns about, too slowly to be caught at it.
    const wander = vec2(sin(at.y.mul(0.43).add(u_time.mul(0.05))), cos(at.x.mul(0.37).sub(u_time.mul(0.041)))).mul(
        wanders,
    );
    const flow = runs.add(wander).toVar();
    const stirred = clamp(speed.mul(2.2), 0, 1).toVar();
    const drifts = carriedPattern(shared, at, flow, broad, [drawn.mul(u_seaDrawn.x), drawn.mul(u_seaDrawn.y)]).toVar();
    const ripples = carriedPattern(shared, at, flow, fine, [drawn.mul(u_seaDrawn.z), drawn.mul(u_seaDrawn.w)]).toVar();
    const lace = ripples.x;
    const slope = drifts.zw
        .sub(0.5)
        .mul(mix(steep.broad[0], steep.broad[1], stirred))
        .add(ripples.zw.sub(0.5).mul(mix(steep.fine[0], steep.fine[1], stirred)))
        .add(dripRings(shared, at));
    const wall = shared.u_lightOcclusion.sample(at.div(shared.u_lightFieldSpan.x)).x;
    // It lies in some parts of a room and leaves others clear.
    const lies = sin(at.x.mul(0.41).add(at.y.mul(0.17)))
        .mul(sin(at.y.mul(0.37).sub(at.x.mul(0.13)).add(1.1)))
        .mul(0.45)
        .add(0.6);
    // A skin of dust and froth, not a net: the lace only thins it here and there.
    const gathers = drifts.y.mul(0.66).add(ripples.y.mul(0.34)).add(wall.mul(byWalls));
    const skin = mix(float(0.42), float(1), smoothstep(0.1, 0.6, lace));
    const towards = at.sub(u_seaDraw.xy).toVar();
    const away = max(length(towards), 0.2).toVar();
    // Ragged, and thrown up more in some places than in others.
    const ragged = drifts.y.sub(0.5).mul(2.1).add(drifts.z.sub(0.5).mul(1.1)).add(ripples.z.sub(0.5).mul(0.35));
    const wave = waveAt(shared, max(away.add(ragged), 0.2), drifts.w)
        .mul(smoothstep(0, 0.4, length(drawn)))
        .toVar();
    const depth = seaDepthIn(shared, at).toVar();
    const brim = drifts.y.mul(0.7).add(ripples.y.mul(0.3)).mul(lastOfIt);
    return {
        slope: slope.add(towards.div(away).mul(wave.x)),
        scum: smoothstep(0.62, 0.98, gathers).mul(skin).mul(lies).mul(amount).toVar(),
        silt: smoothstep(0.3, 0.75, drifts.y.mul(0.75).add(ripples.y.mul(0.25))).toVar(),
        lace,
        grain: ripples.y,
        depth,
        churned: exp(away.div(-0.7))
            .mul(clamp(abs(u_seaDraw.z).mul(1.9), 0, 0.55))
            .add(wave.y),
        left: smoothstep(brim, brim.add(0.006), depth).toVar(),
    };
};

/**
 * The surface at `at`: its normal, with the simulated water and the wader's churn on the swell, and how much of
 * the simulation reaches it. Only the water the simulation holds takes it, not a fountain on a terrace over the
 * pool, say.
 */
const surfaceAt = (shared: SharedUniforms, at: Node<'vec2'>, film?: Film) => {
    const water = simulatedWaterAt(shared, at);
    const simulated = smoothstep(0.15, 0.3, abs(positionWorld.y.sub(water.level)))
        .oneMinus()
        .mul(water.reach)
        .toVar();
    const surface = water.surface.mul(simulated).toVar();
    const churn = waderChurn(shared, at).toVar();
    // Rain falling on open water rings it as it does the puddles.
    const sheltered = positionWorld.y.lessThan(coverAt(shared, at).sub(0.15));
    const rain = select(sheltered, 0, rainAt(shared, at).div(3).mul(shared.u_weather.z)).toVar();
    const rings = select(rain.greaterThan(0.02), rainRings(at, rain, shared.u_time).mul(0.05), vec2(0));
    const stirred = surface.xy.add(churn.xy).add(rings);
    const normal = waterNormal(shared, at, film ? stirred.add(film.slope) : stirred, !!film).toVar();
    // Dark water knows how deep its room is as far as anybody can see, and any other only where it is simulated.
    const depth = film ? mix(film.depth, water.depth, simulated) : water.depth;
    const known = film ? float(1) : simulated;
    return { normal, surface, churn, known, depth };
};

/** The room's mirror in the water, bent by its `normal`, or the sky where the mirror does not reach, and any other `light` there. */
const mirrorIn = (
    shared: SharedUniforms,
    normal: Node<'vec3'>,
    sky: Node<'vec3'>,
    light?: Node<'vec3'>,
): Node<'vec3'> => {
    const projected = shared.u_reflectionMatrix.mul(vec4(positionWorld, 1)).toVar();
    const mirrorAt = projected.xy.div(projected.w).add(normal.xz.mul(0.07)).toVar();
    const onPlane = smoothstep(0.3, 0.8, abs(positionWorld.y.sub(shared.u_reflectionHeight))).oneMinus();
    // Render targets are read with v running down the image.
    const mirrored = shared.u_reflectionMap.sample(vec2(mirrorAt.x, mirrorAt.y.oneMinus())).rgb;
    const reaches = shared.u_reflectionIntensity.mul(onPlane).toVar();
    if (!light) return mix(sky, mirrored, reaches);

    const around = Fn(() => {
        const seen = vec3(sky).toVar();
        If(reaches.lessThan(0.97), () => {
            seen.addAssign(light);
        });
        return seen;
    })();
    return mix(around, mirrored, reaches);
};

/**
 * What shows through the water from above: whatever lies below, bent where the surface slopes as light leaving
 * it is, and dimmed along the refracted ray's path down to it, red first, so the shallows show their floor plainly
 * and the deep end goes dark and blue-green, the more so at a glancing look. Over it, the light the water itself
 * scatters: dark in an unlit hall, glowing where lamps shine. Water the simulation does not hold keeps a depth of
 * its own clarity.
 */
const seenThrough = (
    shared: SharedUniforms,
    look: WaterLook,
    { normal, known, depth }: { normal: Node<'vec3'>; known: Node<'float'>; depth: Node<'float'> },
    toCamera: Node<'vec3'>,
    field: Node<'vec4'>,
): Node<'vec3'> => {
    const { waterColor, clarity } = look;
    const distance = length(cameraPosition.sub(positionWorld));
    const thickness = select(known.greaterThan(0.5), min(depth, 2), float(0.8));
    const bend = cameraViewMatrix.mul(vec4(normal.x, 0, normal.z, 0)).xy.mul(thickness.mul(0.25).div(distance));
    // Screen coordinates run down the view; the camera's own frame runs up it.
    const behind = viewUnderWater.sample(screenUV.add(vec2(bend.x, bend.y.negate()))).rgb;
    const along = clamp(dot(normal, toCamera), 0.05, 1);
    const refracted = sqrt(
        along
            .mul(along)
            .oneMinus()
            .div(1.33 * 1.33)
            .oneMinus(),
    );
    const extinction = vec3(1.45, 1, 0.8).mul(mix(2.2, 0.18, clarity));
    const transmitted = mix(
        vec3(max(mix(0.3, 0.82, clarity), 0)),
        exp(extinction.mul(depth.div(refracted)).negate()),
        known,
    ).toVar();
    const scattered = clamp(field.a.mul(0.8).add(dot(field.rgb, luminance)).mul(0.7), 0.05, 1.6);
    const body = waterColor.mul(scattered).mul(dot(transmitted, luminance).oneMinus());
    return behind.mul(transmitted).add(body);
};

const colorOf = (color: Color | string): Node<'vec3'> => uniform(new Vector3(...new Color(color).toArray()));

/** Whether water mirrors the room round it. */
export const isMirror = ({ sky, mirrorsRoom }: WaterSpec): boolean => !sky || !!mirrorsRoom;

/**
 * Pool water: layered wave normals with the simulated water on them, the floor seen through it bent and dimmed,
 * the shared planar reflection over that, foam, and Snell's window from below.
 */
export const createWaterMaterial = (spec: WaterSpec, shared: SharedUniforms): HazedMaterial => {
    const at = positionWorld.xz;
    const film = spec.film && filmOn(shared, at, spec.film.amount);
    const color = colorOf(spec.color);
    const look: WaterLook = {
        waterColor: spec.film && film ? mix(color, colorOf(spec.film.silt), film.silt.mul(0.75)) : color,
        clarity: uniform(spec.clarity ?? 0.75),
        sky: colorOf(spec.sky ?? fallbackSky),
        mirrorsRoom: isMirror(spec),
    };
    const { waterColor, sky, mirrorsRoom } = look;
    const surface = surfaceAt(shared, at, film);
    const { normal } = surface;
    const toCamera = normalize(cameraPosition.sub(positionWorld)).toVar();

    // Seen from below: Snell's window lets the light in overhead; beyond it the surface mirrors the deep.
    const window = smoothstep(0.6, 0.7, abs(dot(normal, toCamera)));
    const through = sky.mul(shared.u_daylight.mul(0.9).add(0.5));
    const below = vec4(mix(waterColor.mul(0.3), through, window), mix(0.95, 0.75, window));

    const fresnel = pow(clamp(dot(normal, toCamera), 0, 1).oneMinus(), 5)
        .mul(0.98)
        .add(0.02)
        .toVar();
    const field = sampleLightField(shared, positionWorld.add(vec3(0, 0.3, 0))).toVar();
    // Where no mirror reaches, dark water still shows the light of the room it looks into.
    const beyond = film
        ? sampleLightField(
              shared,
              positionWorld.add(reflect(toCamera.negate(), normal).mul(filmLook.looksInto)),
          ).rgb.mul(0.55)
        : undefined;
    const overhead = mirrorsRoom ? mirrorIn(shared, normal, sky, beyond) : sky.mul(clamp(shared.u_daylight, 0.06, 1));
    const seen = mix(seenThrough(shared, look, surface, toCamera, field), overhead, fresnel);
    // Crests of stirred water gather the light overhead into glints.
    const glint = sky.mul(max(surface.churn.z, 0).mul(0.1).add(max(surface.surface.z, 0).mul(6)));
    // Foam lies on the water, white in whatever light reaches it.
    const froth = (film ? foamOn(film, surface.surface.w) : foam(shared, at, surface.surface.w)).toVar();
    const lit = clamp(field.a.add(dot(field.rgb, luminance)), 0.05, 1.6);
    const foamLight = vec3(lit.mul(0.8)).add(sky.mul(shared.u_daylight.mul(0.2)));
    const clear = mix(seen.add(glint), foamLight.mul(film ? 0.62 : 1), froth);
    const above =
        spec.film && film
            ? vec4(mix(clear, colorOf(spec.film.scum).mul(lit).mul(filmLook.scumShade), film.scum), film.left)
            : vec4(clear, 1);

    const material = new HazedMaterial(shared, {
        name: 'water',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        // Level water never lies over itself, so both its sides are drawn at once.
        forceSinglePass: true,
    });
    material.colorNode = select(frontFacing, above, below);
    if (spec.drains) material.positionNode = drainedPosition(shared);
    return material;
};
