import {
    abs,
    Break,
    cameraPosition,
    clamp,
    dot,
    exp,
    Fn,
    float,
    floor,
    fract,
    If,
    max,
    min,
    mix,
    screenSize,
    select,
    sign,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { namedLoop } from '../materials/nodes/namedLoop';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { hash13 } from '../materials/volumeMaterial';

/**
 * The endless structure that stands where a place's sky would be, in metres. The world is cut into bays
 * `span` square and a `storey` high. Each column of bays may hold a pylon at its corner, `pylon` wide,
 * rising through every storey. Each bay may hold a slab `slab` thick, covering between `cover` of it and all
 * of it, and in the storey at the ground its top lies at the floor. A ray starts `start` metres out and
 * crosses at most `cells` bays.
 */
export const structureBeyondConfig = {
    span: 48,
    storey: 36,
    slab: 3,
    pylon: [6, 13],
    pylonChance: 0.7,
    slabChance: 0.6,
    cover: 0.4,
    /** How many of a slab's edges carry a seam of cold light under their lip. */
    seamChance: 0.55,
    /** Windows on a pylon's faces: the grid they sit on, and the share of them still lit. */
    window: { across: 3.2, up: 4.5, lit: 0.05 },
    /** The coffers under a slab: how far apart its ribs run, how wide they are, and the share still lit. */
    coffer: { spacing: 6, rib: 0.8, lit: 0.07 },
    start: 40,
    cells: 28,
} as const;

/** The cold light of the structure's windows and seams. */
const coldLight = vec3(0.75, 0.86, 1);

/** Where a ray first meets a box: x the distance, from the ray's origin; yzw the face's normal. A miss is far off. */
const boxHit = (origin: Node<'vec3'>, inverse: Node<'vec3'>, low: Node<'vec3'>, high: Node<'vec3'>) => {
    const a = low.sub(origin).mul(inverse);
    const b = high.sub(origin).mul(inverse);
    const near = min(a, b).toVar();
    const far = max(a, b);
    const entry = max(max(near.x, near.y), near.z).toVar();
    const exit = min(min(far.x, far.y), far.z);
    const axis = vec3(
        select(near.x.greaterThanEqual(entry), 1, 0),
        select(near.y.greaterThanEqual(entry), 1, 0),
        select(near.z.greaterThanEqual(entry), 1, 0),
    );
    const normal = axis.mul(sign(inverse)).negate();
    return vec4(select(entry.lessThanEqual(exit).and(exit.greaterThanEqual(0)), entry, float(1e9)), normal);
};

/**
 * How much of a pixel `footprint` metres across, centred at `coordinate`, falls between `from` and `to`: a
 * band seen sharp near by and averaged into a faint glimmer far off.
 */
const band = (coordinate: Node<'float'>, from: number, to: number, footprint: Node<'float'>) => {
    const width = max(footprint, 0.02);
    const half = width.mul(0.5);
    return clamp(
        min(coordinate.add(half), to)
            .sub(max(coordinate.sub(half), from))
            .div(width),
        0,
        1,
    );
};

/** Where along a ray the structure is first met: see {@link crossBays}. */
type StructureHit = {
    /** x the distance from where the ray set out, yzw the normal of the face met; x is far off on a miss. */
    hit: Node<'vec4'>;
    /** 1 on a pylon, 0 on a slab. */
    onPylon: Node<'float'>;
    /** The bay the face belongs to, in the structure's frame. */
    bay: Node<'vec3'>;
};

/** The slab in `bay` whose corner is `corner`, as its two opposite corners: a share of the bay, set somewhere in it. */
const slabIn = (bay: Node<'vec3'>, corner: Node<'vec3'>) => {
    const { span, slab, cover } = structureBeyondConfig;
    const reach = vec3(
        mix(cover, 1, hash13(bay.add(vec3(1.3, 0.2, 0)))),
        0,
        mix(cover, 1, hash13(bay.add(vec3(0, 0.7, 2.9)))),
    ).mul(span);
    const offset = vec3(span, 0, span)
        .sub(reach)
        .mul(vec3(hash13(bay.add(5.1)), 0, hash13(bay.add(8.3))));
    const low = corner.add(offset);
    return { low, high: low.add(reach).add(vec3(0, slab, 0)) };
};

/**
 * Walks a ray from `origin` along `ray` through the structure's bays, one at a time, and stops at the first
 * face of a pylon or slab it meets.
 */
const crossBays = (origin: Node<'vec3'>, ray: Node<'vec3'>): StructureHit => {
    const { span, storey, pylon, pylonChance, slabChance, cells } = structureBeyondConfig;
    const size = vec3(span, storey, span);
    const inverse = vec3(1).div(ray).toVar();
    const stride = sign(ray).toVar();
    const bay = floor(origin.div(size)).toVar();
    const crossing = bay.add(max(stride, 0)).mul(size).sub(origin).mul(inverse).toVar();
    const delta = abs(size.mul(inverse)).toVar();
    const hit = vec4(1e9, 0, 0, 0).toVar();
    const onPylon = float(0).toVar();
    const hitBay = vec3(0).toVar();
    namedLoop('bay', { start: 0, end: cells }, () => {
        const corner = bay.mul(size).toVar();
        const width = mix(pylon[0], pylon[1], hash13(vec3(bay.z, 3.7, bay.x)));
        const pylonHit = boxHit(
            origin,
            inverse,
            vec3(corner.x, corner.y.sub(1), corner.z),
            vec3(corner.x.add(width), corner.y.add(storey + 1), corner.z.add(width)),
        ).toVar();
        pylonHit.x.assign(select(hash13(vec3(bay.x, 7.31, bay.z)).lessThan(pylonChance), pylonHit.x, float(1e9)));
        const { low, high } = slabIn(bay, corner);
        const slabHit = boxHit(origin, inverse, low, high).toVar();
        slabHit.x.assign(select(hash13(bay).lessThan(slabChance), slabHit.x, float(1e9)));
        const nearest = select(pylonHit.x.lessThan(slabHit.x), pylonHit, slabHit);
        If(nearest.x.lessThanEqual(min(min(crossing.x, crossing.y), crossing.z).add(0.01)), () => {
            hit.assign(vec4(max(nearest.x, 0), nearest.yzw));
            onPylon.assign(select(pylonHit.x.lessThan(slabHit.x), 1, 0));
            hitBay.assign(bay);
            Break();
        });
        const alongX = crossing.x.lessThanEqual(crossing.y).and(crossing.x.lessThanEqual(crossing.z));
        const alongY = alongX.not().and(crossing.y.lessThanEqual(crossing.z));
        const choice = vec3(select(alongX, 1, 0), select(alongY, 1, 0), select(alongX.or(alongY), 0, 1));
        bay.addAssign(choice.mul(stride));
        crossing.addAssign(choice.mul(delta));
    });
    return { hit, onPylon, bay: hitBay };
};

/**
 * The face of the structure at `point`: how much of the haze's light its concrete gives back (`shade`) and
 * the cold light it gives off (`glow`). Pylons are ribbed, with a few lit windows; slabs are coffered
 * underneath, a few coffers still lit, and some burn along the lip of their edges.
 */
const faceOf = (point: Node<'vec3'>, normal: Node<'vec3'>, at: StructureHit, footprint: Node<'float'>) => {
    const { storey, slab, seamChance, window, coffer } = structureBeyondConfig;
    const { onPylon, bay } = at;
    const level = abs(normal.y).greaterThan(0.5);
    const across = select(abs(normal.x).greaterThan(0.5), point.z, point.x).toVar();
    const windowAcross = across.div(window.across);
    const windowUp = point.y.div(window.up);
    const windowLit = hash13(vec3(floor(windowAcross), floor(windowUp), bay.x.add(bay.z.mul(17)))).lessThan(window.lit);
    const pane = band(fract(windowAcross).mul(window.across), 1, 2.2, footprint)
        .mul(band(fract(windowUp).mul(window.up), 1.4, 3.4, footprint))
        .toVar();
    const rib = band(fract(windowAcross).mul(window.across), 2.6, 3.2, footprint);
    const height = point.y.add(slab).sub(bay.y.mul(storey));
    const seamed = hash13(bay.add(vec3(0.5, 9.1, 2.3))).lessThan(seamChance);
    const seam = select(seamed, band(height, 0.2, 0.5, footprint), float(0));
    const coffers = point.xz.div(coffer.spacing);
    const inCoffer = band(fract(coffers.x).mul(coffer.spacing), coffer.rib, coffer.spacing, footprint)
        .mul(band(fract(coffers.y).mul(coffer.spacing), coffer.rib, coffer.spacing, footprint))
        .toVar();
    const cofferLit = hash13(vec3(floor(coffers.x), bay.y.mul(3.1), floor(coffers.y))).lessThan(coffer.lit);
    const underneath = normal.y.lessThan(-0.5);

    const pylonShade = rib.mul(-0.25).add(1);
    const slabShade = select(level, inCoffer.mul(-0.35).add(1), float(1));
    const shade = normal.y.mul(0.1).add(normal.x.mul(0.04)).sub(normal.z.mul(0.03)).add(0.3);
    const pylonGlow = select(windowLit.and(level.not()), pane, float(0));
    const slabGlow = select(level, select(cofferLit.and(underneath), inCoffer.mul(0.8), float(0)), seam.mul(1.6));
    return {
        shade: shade.mul(mix(slabShade, pylonShade, onPylon)),
        glow: coldLight.mul(mix(slabGlow, pylonGlow.mul(1.1), onPylon)),
    };
};

/**
 * How much of what lies `distance` along a ray from the eye to `height` shows through the haze, `density`
 * per metre. The haze thins above head height, as the sky's does, but never quite goes, so the storeys
 * overhead recede into it too.
 */
const clearThrough = (
    shared: SharedUniforms,
    distance: Node<'float'>,
    height: Node<'float'>,
    density: Node<'float'>,
) => {
    const rate = shared.u_atmosphereWindow.w;
    const low = min(cameraPosition.y, height);
    const high = max(cameraPosition.y, height);
    const rise = high.sub(low);
    const below = select(rise.lessThan(0.01), select(low.lessThan(4), 1, 0), clamp(float(4).sub(low).div(rise), 0, 1));
    const [from, to] = [max(low, 4).sub(4), max(high, 4).sub(4)];
    const above = select(
        to.sub(from).lessThan(0.5),
        exp(from.add(to).mul(0.5).mul(rate).negate()),
        exp(from.mul(rate).negate())
            .sub(exp(to.mul(rate).negate()))
            .div(rate.mul(to.sub(from))),
    );
    const thinning = mix(below.add(below.oneMinus().mul(above)), 1, 0.35);
    const depth = density.mul(distance).mul(thinning);
    return exp(depth.mul(depth).negate());
};

/** The sky's air at a world point, by layer: see `skyAir` in SkyDome.ts. */
type AirAt = (position: Node<'vec2'>, layer: number) => Node<'vec4'>;

/**
 * The endless structure one way from the eye, already hazed: rgb its colour, a how much of it shows. Its
 * concrete is the haze's own colour, darker, so it stands out of the haze near by and melts into it far
 * off; a few of its windows and coffers and the seams under its slabs burn cold, and carry further. It
 * costs next to nothing where no place near has any (`Atmosphere.beyond`).
 */
export const structureBeyond = (shared: SharedUniforms, direction: Node<'vec3'>, airAt: AirAt): Node<'vec4'> =>
    Fn(() => {
        const { slab, start } = structureBeyondConfig;
        const result = vec4(0).toVar();
        If(airAt(cameraPosition.xz.add(direction.xz.mul(start * 1.5)), 3).r.greaterThan(0.002), () => {
            // The structure's own frame, lifted so that the slab of the ground storey tops out at the floor.
            const origin = cameraPosition.add(direction.mul(start)).add(vec3(0, slab, 0));
            const at = crossBays(origin, direction.add(1e-6));
            If(at.hit.x.lessThan(1e8), () => {
                const distance = at.hit.x.add(start).toVar();
                const normal = at.hit.yzw.toVar();
                const point = cameraPosition.add(direction.mul(distance)).toVar();
                const haze = airAt(point.xz, 0).toVar();
                // How wide a pixel is where the ray lands, so far detail blurs into a glimmer, not a flicker.
                const slant = max(abs(dot(normal, direction)), 0.2);
                const footprint = distance.mul(1.45).div(screenSize.y).div(slant);
                const { shade, glow } = faceOf(point, normal, at, footprint);
                const clear = clearThrough(shared, distance, point.y, haze.a);
                const colour = haze.rgb.mul(shade).add(glow).mul(clear).add(haze.rgb.mul(clear.oneMinus()));
                result.assign(vec4(colour, clamp(airAt(point.xz, 3).r, 0, 1)));
            });
        });
        return result;
    })();
