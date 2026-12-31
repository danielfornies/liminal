import {
    abs,
    Continue,
    cameraViewMatrix,
    clamp,
    cos,
    dot,
    exp,
    Fn,
    float,
    floor,
    fract,
    fwidth,
    If,
    Loop,
    length,
    max,
    min,
    mix,
    mod,
    normalize,
    select,
    sign,
    sin,
    smoothstep,
    sqrt,
    step,
    transpose,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { openSkyAt } from '../../rendering/weather/CoverMap';
import type { SharedUniforms } from '../sharedUniforms';
import { rainAt } from './air';

/** A direction in view space turned into world space. */
export const viewToWorld = (direction: Node<'vec3'>): Node<'vec3'> =>
    normalize(transpose(cameraViewMatrix).mul(vec4(direction, 0)).xyz);

/** A direction in world space turned into view space. */
export const worldToView = (direction: Node<'vec3'>): Node<'vec3'> =>
    normalize(cameraViewMatrix.mul(vec4(direction, 0)).xyz);

const wetHash = Fn(
    ([cell]: [Node<'vec2'>]) => {
        const p = fract(vec3(cell.x, cell.y, cell.x).mul(vec3(0.1031, 0.103, 0.0973))).toVar();
        p.addAssign(dot(p, p.yxz.add(33.33)));
        return fract(p.xxy.add(p.yzz).mul(p.zyx));
    },
    { cell: 'vec2', return: 'vec3' },
);

/** Smooth noise from 0 to 1, for where condensation gathers thicker and thinner. */
export const wetNoise = Fn(
    ([p]: [Node<'vec2'>]) => {
        const cell = floor(p).toVar();
        const f = fract(p).toVar();
        const eased = f.mul(f).mul(f.mul(-2).add(3)).toVar();
        return mix(
            mix(wetHash(cell).x, wetHash(cell.add(vec2(1, 0))).x, eased.x),
            mix(wetHash(cell.add(vec2(0, 1))).x, wetHash(cell.add(vec2(1, 1))).x, eased.x),
            eased.y,
        );
    },
    { p: 'vec2', return: 'float' },
);

/**
 * Rings spreading where raindrops land on a level surface at `position` (world x, z): the slope they give it.
 * `rain` from 0 to 1 is how many cells catch a drop. Each ring stays inside its cell, so one cell is read per
 * layer; two layers of different sizes hide the grid.
 */
export const rainRings = Fn(
    ([position, rain, time]: [Node<'vec2'>, Node<'float'>, Node<'float'>]) => {
        const slope = vec2(0).toVar();
        Loop(2, ({ i }) => {
            const layer = float(i);
            const cellSize = select(i.equal(0), float(0.29), float(0.21));
            const p = position.div(cellSize).add(vec2(0.37, 0.71).mul(layer)).toVar();
            const h = wetHash(floor(p).add(layer.mul(41))).toVar();
            If(h.z.greaterThan(rain), () => {
                Continue();
            });
            const offset = fract(p).sub(0.5).sub(h.xy.sub(0.5).mul(0.3)).toVar();
            const distanceFromDrop = length(offset).toVar();
            const outward = offset.div(max(distanceFromDrop, 1e-3)).toVar();
            // A drop every second or so, at its own moment, its ring spreading and flattening as it goes.
            const age = fract(time.div(h.x.mul(0.5).add(0.8)).add(h.y.mul(7.3))).toVar();
            const front = distanceFromDrop.sub(age.mul(0.33)).toVar();
            const fade = age
                .oneMinus()
                .mul(age.oneMinus())
                .mul(smoothstep(0.07, 0, abs(front)));
            slope.addAssign(outward.mul(cos(front.mul(70)).mul(fade)));
            // The moment it lands, the drop dents the water and throws up a bead that falls back into it.
            const landing = smoothstep(0, 0.07, age).oneMinus();
            slope.addAssign(
                outward.mul(
                    sin(distanceFromDrop.mul(90))
                        .mul(exp(distanceFromDrop.mul(distanceFromDrop).mul(-900)))
                        .mul(landing)
                        .mul(2.5),
                ),
            );
        });
        return slope;
    },
    { position: 'vec2', rain: 'float', time: 'float', return: 'vec2' },
);

/**
 * How full of water the ground's hollows are, `cover` of it lying under them, as the height of {@link puddleAt}'s
 * brim: the hollows' depth above which that share of the ground lies, taking it as spread normally.
 */
export const brimOf = (cover: number): number => {
    const share = Math.min(0.95, Math.max(0.02, cover));
    // The logistic curve, scaled, stands in for the inverse of the normal one.
    return 0.5 + (0.145 * Math.log((1 - share) / share)) / 1.702;
};

/**
 * Where water stands in the hollows of the ground at `position` (world x, z), in x from 0 to 1, and the damp margin
 * round it in y. The lower the `brim`, the further the puddles spread.
 */
const puddleAt = Fn(
    ([position, brim]: [Node<'vec2'>, Node<'float'>]) => {
        const hollow = wetNoise(position.mul(0.43).add(3.7))
            .mul(0.58)
            .add(wetNoise(position.mul(1.37).add(11.3)).mul(0.34))
            .add(wetNoise(position.mul(5.3).add(7.9)).mul(0.08))
            .toVar();
        return vec2(smoothstep(brim, brim.add(0.035), hollow), smoothstep(brim.sub(0.09), brim, hollow));
    },
    { position: 'vec2', brim: 'float', return: 'vec2' },
);

/**
 * Beads of condensation on a surface, `plane` metres across it: the slope they give it in xy, and how much of
 * it they cover in z, read in one cell of `cellSize` metres. `amount` from 0 to 1 is how many cells hold a bead.
 */
const condensationBeads = Fn(
    ([plane, cellSize, amount]: [Node<'vec2'>, Node<'float'>, Node<'float'>]) => {
        const bead = vec3(0).toVar();
        const p = plane.div(cellSize).toVar();
        const h = wetHash(floor(p)).toVar();
        If(h.z.lessThanEqual(amount), () => {
            const radius = fract(h.x.mul(13.7).add(h.y.mul(7.1)))
                .mul(0.16)
                .add(0.14);
            const offset = fract(p).sub(0.5).sub(h.xy.sub(0.5).mul(0.36)).div(radius).toVar();
            const covered = dot(offset, offset).toVar();
            // A bead is a lens: flat on top, steepening towards its rim.
            If(covered.lessThan(1), () => {
                bead.assign(vec3(offset.mul(min(float(1.4).div(sqrt(covered.oneMinus())), 4)), 1));
            });
        });
        return bead;
    },
    { plane: 'vec2', cellSize: 'float', amount: 'float', return: 'vec3' },
);

/**
 * A drop now and then running down a wall, leaving a wet trail: `plane.x` along the wall and `plane.y` height
 * above the floor, in metres. `share` of the lanes carry one, falling `pace` metres a second or so. The slope it
 * gives the wall in xy, and how much it wets in z.
 */
const runningDrop = Fn(
    ([plane, share, pace, time]: [Node<'vec2'>, Node<'float'>, Node<'float'>, Node<'float'>]) => {
        const lane = 0.07;
        const result = vec3(0).toVar();
        const h = wetHash(vec2(floor(plane.x.div(lane)), 91)).toVar();
        If(h.z.lessThanEqual(share), () => {
            const span = h.y.mul(2.2).add(2.6).toVar();
            const head = span.sub(mod(time.mul(pace).mul(h.x.add(0.6)).add(h.y.mul(11)), span));
            const across = fract(plane.x.div(lane))
                .sub(0.5)
                .mul(lane)
                .sub(sin(plane.y.mul(8).add(h.x.mul(20))).mul(0.008))
                .toVar();
            const above = plane.y.sub(head).toVar();
            const drop = vec2(across.div(0.004), above.div(0.006)).toVar();
            const covered = dot(drop, drop).toVar();
            If(covered.lessThan(1), () => {
                result.assign(vec3(drop.mul(min(float(1.4).div(sqrt(covered.oneMinus())), 4)), 1));
            }).Else(() => {
                const trail = smoothstep(0.0022, 0.0006, abs(across))
                    .mul(smoothstep(0, 0.45, above).oneMinus())
                    .mul(step(0, above))
                    .toVar();
                result.assign(vec3(sign(across).negate().mul(trail).mul(0.6), 0, trail));
            });
        });
        return result;
    },
    { plane: 'vec2', share: 'float', pace: 'float', time: 'float', return: 'vec3' },
);

/** A surface as water finds it: see {@link wetnessOn}. */
type DrySurface = {
    /** World position. */
    position: Node<'vec3'>;
    /** World height of the frame the surface was built in: its chunk's floor. */
    floorPlane: Node<'float'>;
    /** The normal so far, bumps and grain and all, in view space. */
    normal: Node<'vec3'>;
    /** The surface's own normal, without bumps, in world space. */
    surfaceNormal: Node<'vec3'>;
    roughness: Node<'float'>;
    metalness: Node<'float'>;
    /** How much the material beads with condensation, from 0 to 1, if it does at all. */
    condensation: Node<'float'> | null;
    /** Whether water stands in the hollows of the ground as it rains. */
    puddles: boolean;
    /** The brim of the water that stands in the ground's hollows without any rain (see {@link brimOf}), if any does. */
    standingBrim: Node<'float'> | null;
};

/** What water does to a surface: see {@link wetnessOn}. */
type Wetness = {
    /** The normal in view space, tilted by beads, rings and drops, and settled flat where water floods it. */
    normal: Node<'vec3'>;
    roughness: Node<'float'>;
    /** The factor on the surface's colour, darker where it soaks the water up. */
    tint: Node<'float'>;
    /** How much the rain has left the surface a mirror, from 0 to 1: the hooded lamps glint in it. */
    rainGloss: Node<'float'>;
};

/** Where on a surface the water lies, in directions across it: x and z on a floor; along and up a wall. */
type WetFrame = {
    position: Node<'vec3'>;
    plane: Node<'vec2'>;
    level: Node<'bool'>;
    /** How many metres one pixel spans here: detail finer than a few pixels is left out, so nothing shimmers. */
    footprint: Node<'float'>;
};

/**
 * The water a surface gathers, added up a source at a time. `wet`, `flooded` and `soaked` say how glossy the water
 * leaves it, how far it fills the surface's own bumps, and how much darker it soaks it, each from 0 to 1.
 */
type Gathered = {
    slope: Node<'vec2'>;
    roughness: Node<'float'>;
    wet: Node<'float'>;
    flooded: Node<'float'>;
    soaked: Node<'float'>;
    rainGloss: Node<'float'>;
};

/** Beads of condensation, and drops crawling down what stands upright. Seen from further off, only a gloss. */
const gatherCondensation = (
    shared: SharedUniforms,
    condensation: Node<'float'>,
    frame: WetFrame,
    gathered: Gathered,
): void => {
    const { plane, footprint, level } = frame;
    const { slope, wet } = gathered;
    wet.assign(condensation.mul(0.35));
    const large = smoothstep(0.003, 0.009, footprint).oneMinus().toVar();
    If(large.greaterThan(0), () => {
        const small = smoothstep(0.0015, 0.004, footprint).oneMinus();
        // Thicker in some patches than others, as it gathers.
        const thickness = condensation.mul(wetNoise(plane.mul(1.7)).mul(1.1).add(0.25)).toVar();
        const beads = condensationBeads(plane, 0.024, thickness.mul(0.45)).toVar();
        const fine = condensationBeads(plane.add(0.37), 0.011, thickness.mul(0.35)).toVar();
        slope.addAssign(beads.xy.mul(large).add(fine.xy.mul(small)));
        wet.assign(mix(wet, max(beads.z.mul(large), fine.z.mul(small)), large));
        If(level.not(), () => {
            const drop = runningDrop(plane, 0.16, 0.05, shared.u_time).toVar();
            const near = smoothstep(0.002, 0.006, footprint).oneMinus();
            slope.addAssign(drop.xy.mul(near));
            wet.assign(max(wet, drop.z.mul(near)));
        });
    });
};

/**
 * How soaked a surface is by the rain, from 0 to 1: as much as the place lets the rain in, as long as it has
 * fallen. Faces turned down, and whatever stands under cover, stay dry. An upright face is looked at a little way
 * out from itself, past the texel of the map its own top fills.
 */
const rainSoak = (
    shared: SharedUniforms,
    position: Node<'vec3'>,
    surfaceNormal: Node<'vec3'>,
    rain: Node<'float'>,
): Node<'float'> => {
    const soak = min(1, rain.mul(0.5)).mul(shared.u_rainSoak).toVar();
    If(soak.greaterThan(0.01), () => {
        const outwards = vec3(surfaceNormal.x, 0, surfaceNormal.z).mul(0.4);
        soak.mulAssign(smoothstep(-0.3, 0.1, surfaceNormal.y).mul(openSkyAt(shared, position.add(outwards))));
    });
    return soak;
};

/** Rings where the drops land on what lies level, and drops running down what stands upright. */
const gatherRainDrops = (
    shared: SharedUniforms,
    frame: WetFrame,
    gathered: Gathered,
    rain: { falling: Node<'float'>; soak: Node<'float'>; standing: Node<'float'>; facingUp: Node<'float'> },
): void => {
    const { position, plane, level, footprint } = frame;
    const { falling, soak, standing, facingUp } = rain;
    const { u_time } = shared;
    const near = smoothstep(0.004, 0.02, footprint).oneMinus().toVar();
    // Most clearly where water stands.
    If(facingUp.greaterThan(0).and(near.greaterThan(0)), () => {
        gathered.slope.addAssign(
            rainRings(position.xz, falling, u_time).mul(mix(0.5, 1, standing).mul(facingUp).mul(near).mul(1.4)),
        );
    });
    // Faster than condensation crawls, in every few metres of height.
    const closeBy = smoothstep(0.002, 0.006, footprint).oneMinus().toVar();
    If(level.not().and(closeBy.greaterThan(0)), () => {
        const drop = runningDrop(vec2(plane.x, mod(plane.y, 5)), falling.mul(0.3).add(0.1), 0.35, u_time).toVar();
        gathered.slope.addAssign(drop.xy.mul(closeBy.mul(soak)));
        gathered.wet.assign(max(gathered.wet, drop.z.mul(closeBy).mul(soak)));
    });
};

/** How much darker the ground is under the water that stands on it. */
export const standingWaterShade = 0.45;

/** Water standing in the hollows of the ground whether it rains or not, and the damp margin round it. */
const gatherStandingWater = (surface: DrySurface, brim: Node<'float'>, gathered: Gathered): void => {
    const level = smoothstep(0.95, 0.99, surface.surfaceNormal.y);
    const puddle = puddleAt(surface.position.xz, brim).mul(level).toVar();
    gathered.wet.assign(max(gathered.wet, puddle.x));
    gathered.flooded.assign(max(gathered.flooded, puddle.x));
    gathered.rainGloss.assign(puddle.x);
    gathered.soaked.assign(max(puddle.x.mul(standingWaterShade), puddle.y.mul(0.22)));
};

/** Rain soaking what it reaches near the player, standing in puddles, ringing and running down. */
const gatherRain = (shared: SharedUniforms, surface: DrySurface, frame: WetFrame, gathered: Gathered): void => {
    const { position, surfaceNormal, metalness, puddles } = surface;
    const { u_rainSoak, u_weather } = shared;
    const { roughness, wet, flooded, soaked, rainGloss } = gathered;
    const rain = rainAt(shared, position.xz).toVar();
    const soak = rainSoak(shared, position, surfaceNormal, rain);
    If(soak.greaterThan(0.01), () => {
        const facingUp = smoothstep(0.75, 0.95, surfaceNormal.y).toVar();
        // Upright faces turned into the wind take more of the rain than those in its lee.
        const windward = clamp(dot(surfaceNormal.xz, u_weather.xy).negate(), 0, 1);
        soak.mulAssign(mix(windward.mul(0.45).add(0.55), 1, facingUp));
        const falling = min(1, rain.div(3).mul(u_weather.z)).mul(soak).div(max(u_rainSoak, 1e-3)).toVar();
        // Porous, rough surfaces darken as they soak it up; metal and gloss only take a film.
        const porous = roughness.mul(0.38).add(0.12).mul(metalness.oneMinus()).toVar();
        // Water stands where the surface is already glossy and level, and in the hollows of the ground.
        const standing = smoothstep(0.08, 0.4, roughness).oneMinus().mul(facingUp).toVar();
        if (puddles) {
            const puddle = puddleAt(position.xz, float(0.74).sub(u_rainSoak.mul(0.18)))
                .mul(smoothstep(0.95, 0.99, surfaceNormal.y))
                .toVar();
            standing.assign(max(standing, puddle.x));
            porous.addAssign(puddle.y.mul(0.12));
        }
        // A film of water over all of it, thicker on what lies level than on what stands upright.
        const film = soak.mul(mix(0.5, 0.85, facingUp)).toVar();
        roughness.assign(mix(roughness, min(roughness, 0.16), film));
        wet.assign(max(wet, standing.mul(soak)));
        rainGloss.assign(max(rainGloss, max(film, standing.mul(soak))));
        flooded.assign(max(flooded, soak.mul(max(standing, facingUp.mul(0.4)))));
        soaked.assign(max(soaked, soak.mul(porous.add(standing.mul(0.12)))));
        gatherRainDrops(shared, frame, gathered, { falling, soak, standing, facingUp });
    });
};

/**
 * Water on a surface: rain soaking what it reaches, puddles, rings where raindrops land, water running down what
 * stands upright, and beads of condensation on warm, wet tile. Condensation is the material's own; rain reaches
 * whatever it falls on, wherever it falls near the player (`u_rainSoak`), and costs nothing anywhere else.
 * Reads derivatives, so it is called outside any branch.
 */
export const wetnessOn = (shared: SharedUniforms, surface: DrySurface): Wetness => {
    const { position, floorPlane, surfaceNormal, condensation } = surface;
    const wetNormal = viewToWorld(surface.normal).toVar();
    const level = wetNormal.y.greaterThan(0.6);
    const across = select(
        level,
        vec3(1, 0, 0),
        normalize(vec3(wetNormal.z.negate(), 0, wetNormal.x).add(vec3(1e-5, 0, 0))),
    ).toVar();
    const up = select(level, vec3(0, 0, 1), vec3(0, 1, 0)).toVar();
    const plane = select(level, position.xz, vec2(dot(position, across), position.y.sub(floorPlane))).toVar();
    const frame: WetFrame = { position, plane, level, footprint: length(fwidth(plane)).toVar() };
    const gathered: Gathered = {
        slope: vec2(0).toVar(),
        roughness: float(surface.roughness).toVar(),
        wet: float(0).toVar(),
        flooded: float(0).toVar(),
        soaked: float(0).toVar(),
        rainGloss: float(0).toVar(),
    };
    if (condensation) {
        gatherCondensation(shared, condensation, frame, gathered);
    }
    if (surface.standingBrim) gatherStandingWater(surface, surface.standingBrim, gathered);
    If(shared.u_rainSoak.greaterThan(0), () => {
        gatherRain(shared, surface, frame, gathered);
    });

    const { slope, roughness, wet, flooded, soaked, rainGloss } = gathered;
    const settled = normalize(mix(wetNormal, surfaceNormal, flooded));
    const tilted = normalize(settled.sub(across.mul(slope.x).add(up.mul(slope.y)).mul(0.22)));
    return {
        normal: worldToView(tilted),
        roughness: mix(roughness, 0.03, wet),
        tint: wet.mul(0.12).oneMinus().mul(soaked.oneMinus()),
        rainGloss,
    };
};
