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
    smoothstep,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { namedLoop } from '../materials/nodes/namedLoop';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { hash13 } from '../materials/volumeMaterial';

/**
 * The endless structure that stands where a place's sky would be, in metres. The world is cut into bays
 * `span` square and a `storey` high. Each column of bays may hold a tower near its corner, rising through
 * every storey, each storey of it its own width between `pylon`'s bounds round the same axis, so it steps in
 * and overhangs as it climbs. Each bay may hold a slab `slab` thick, covering between `cover` of it and all
 * of it, and in the storey at the ground its top lies at the floor. A ray starts `start` metres out and
 * crosses at most `cells` bays.
 */
export const structureBeyondConfig = {
    span: 48,
    storey: 36,
    slab: 3,
    pylon: [5, 15],
    pylonChance: 0.7,
    slabChance: 0.6,
    /** The share of the columns of bays left open as wells, with no slab across them at any storey. */
    wellChance: 0.16,
    cover: 0.4,
    /** How many of a slab's edges carry a seam of cold light under their lip. */
    seamChance: 0.55,
    /**
     * The bands a tower's faces are laid in, `height` apart: the share of them that are rows of slit
     * windows, ledges or louvres, the rest plain cast.
     */
    stratum: { height: 1.7, windows: 0.42, ledges: 0.24, louvres: 0.18 },
    /**
     * The slit windows in a band: how far apart they are and how wide, the share of them still lit, and in
     * `busyChance` of the bands, where people seem still to be, `busy` of them.
     */
    window: { spacing: 1.5, width: 0.9, lit: 0.035, busy: 0.4, busyChance: 0.07 },
    /** The coffers under a slab: how far apart its ribs run, how wide they are, and the share still lit. */
    coffer: { spacing: 6, rib: 0.8, lit: 0.07 },
    /**
     * Spires: the share of bays with one, hanging from the slab above or standing on the slab below, a
     * stub `width` across and a needle a third as wide, `length` in all.
     */
    spire: { chance: 0.14, width: [1.6, 3.4], length: [16, 31] },
    /**
     * How much paler the structure grows as it climbs over the eye, towards a light far overhead that
     * nothing reaches: by `gain` at most, over `rise` metres. It darkens as it falls below by `dark`.
     */
    skyward: { rise: 260, gain: 1.6, dark: 0.35 },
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

/** The nearer of two hits, as {@link boxHit} gives them. */
const nearer = (a: Node<'vec4'>, b: Node<'vec4'>) => select(a.x.lessThan(b.x), a, b);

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

/** What a ray met: the slab of a bay, a tower, or a spire. */
const parts = { slab: 0, tower: 1, spire: 2 } as const;

/** Where along a ray the structure is first met: see {@link crossBays}. */
type StructureHit = {
    /** x the distance from where the ray set out, yzw the normal of the face met; x is far off on a miss. */
    hit: Node<'vec4'>;
    /** Which of {@link parts} the face belongs to. */
    part: Node<'float'>;
    /** The bay the face belongs to, in the structure's frame. */
    bay: Node<'vec3'>;
};

/** Whether the column of bays over `bay` is a well, with no slab across it at any storey. */
const isWell = (bay: Node<'vec3'>) => hash13(vec3(bay.x, 2.9, bay.z)).lessThan(structureBeyondConfig.wellChance);

/** Whether `bay` holds a slab. */
const hasSlab = (bay: Node<'vec3'>) => hash13(bay).lessThan(structureBeyondConfig.slabChance).and(isWell(bay).not());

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
 * The spire in `bay`, if it has one, as the hit of its stub and of its needle: hanging from the middle of
 * the slab above, or standing on the middle of the bay's own.
 */
const spireHits = (origin: Node<'vec3'>, inverse: Node<'vec3'>, bay: Node<'vec3'>, corner: Node<'vec3'>) => {
    const { storey, slab, spire } = structureBeyondConfig;
    const up = vec3(0, 1, 0);
    const above = bay.add(up);
    const roll = hash13(bay.add(vec3(4.4, 1.9, 7.7)));
    const hangs = roll.lessThan(spire.chance * 0.55).and(hasSlab(above));
    const stands = roll
        .greaterThanEqual(spire.chance * 0.55)
        .and(roll.lessThan(spire.chance))
        .and(hasSlab(bay));
    const host = slabIn(select(hangs, above, bay), select(hangs, corner.add(up.mul(storey)), corner));
    const middle = host.low.add(host.high).mul(0.5);
    const root = select(hangs, corner.y.add(storey), corner.y.add(slab));
    const way = select(hangs, float(-1), float(1));
    const length = mix(spire.length[0], spire.length[1], hash13(bay.add(vec3(2.2, 6.1, 0.4))));
    const width = mix(spire.width[0], spire.width[1], hash13(bay.add(vec3(9.9, 0.3, 3.3)))).mul(0.5);
    const stub = boxHit(
        origin,
        inverse,
        vec3(middle.x.sub(width), min(root, root.add(way.mul(length.mul(0.3)))), middle.z.sub(width)),
        vec3(middle.x.add(width), max(root, root.add(way.mul(length.mul(0.3)))), middle.z.add(width)),
    );
    const thin = width.mul(0.34);
    const needle = boxHit(
        origin,
        inverse,
        vec3(middle.x.sub(thin), min(root, root.add(way.mul(length))), middle.z.sub(thin)),
        vec3(middle.x.add(thin), max(root, root.add(way.mul(length))), middle.z.add(thin)),
    );
    const hit = nearer(stub, needle);
    return vec4(select(hangs.or(stands), hit.x, float(1e9)), hit.yzw);
};

/** The tower in `bay`'s column, this storey of it, if the column has one. */
const towerHit = (origin: Node<'vec3'>, inverse: Node<'vec3'>, bay: Node<'vec3'>, corner: Node<'vec3'>) => {
    const { storey, pylon, pylonChance } = structureBeyondConfig;
    const width = mix(pylon[0], pylon[1], hash13(vec3(bay.z, bay.y.mul(1.7).add(3.7), bay.x)));
    const inset = float(pylon[1]).sub(width).mul(0.5);
    const hit = boxHit(
        origin,
        inverse,
        vec3(corner.x.add(inset), corner.y.sub(1), corner.z.add(inset)),
        vec3(corner.x.add(inset).add(width), corner.y.add(storey + 1), corner.z.add(inset).add(width)),
    );
    return vec4(select(hash13(vec3(bay.x, 7.31, bay.z)).lessThan(pylonChance), hit.x, float(1e9)), hit.yzw);
};

/**
 * Walks a ray from `origin` along `ray` through the structure's bays, one at a time, and stops at the first
 * face of a tower, slab or spire it meets.
 */
const crossBays = (origin: Node<'vec3'>, ray: Node<'vec3'>): StructureHit => {
    const { span, storey, cells } = structureBeyondConfig;
    const size = vec3(span, storey, span);
    const inverse = vec3(1).div(ray).toVar();
    const stride = sign(ray).toVar();
    const bay = floor(origin.div(size)).toVar();
    const crossing = bay.add(max(stride, 0)).mul(size).sub(origin).mul(inverse).toVar();
    const delta = abs(size.mul(inverse)).toVar();
    const hit = vec4(1e9, 0, 0, 0).toVar();
    const part = float(0).toVar();
    const hitBay = vec3(0).toVar();
    namedLoop('bay', { start: 0, end: cells }, () => {
        const corner = bay.mul(size).toVar();
        const tower = towerHit(origin, inverse, bay, corner).toVar();
        const { low, high } = slabIn(bay, corner);
        const slabHit = boxHit(origin, inverse, low, high).toVar();
        slabHit.x.assign(select(hasSlab(bay), slabHit.x, float(1e9)));
        const spire = spireHits(origin, inverse, bay, corner).toVar();
        const nearest = nearer(nearer(tower, slabHit), spire);
        If(nearest.x.lessThanEqual(min(min(crossing.x, crossing.y), crossing.z).add(0.01)), () => {
            hit.assign(vec4(max(nearest.x, 0), nearest.yzw));
            part.assign(
                select(
                    spire.x.lessThanEqual(nearest.x),
                    float(parts.spire),
                    select(tower.x.lessThanEqual(nearest.x), float(parts.tower), float(parts.slab)),
                ),
            );
            hitBay.assign(bay);
            Break();
        });
        const alongX = crossing.x.lessThanEqual(crossing.y).and(crossing.x.lessThanEqual(crossing.z));
        const alongY = alongX.not().and(crossing.y.lessThanEqual(crossing.z));
        const choice = vec3(select(alongX, 1, 0), select(alongY, 1, 0), select(alongX.or(alongY), 0, 1));
        bay.addAssign(choice.mul(stride));
        crossing.addAssign(choice.mul(delta));
    });
    return { hit, part, bay: hitBay };
};

/**
 * The face of a tower at `point`, laid in bands that run round it: rows of slit windows, a few lit and a
 * very few rows still busy, recessed ledges with a pale lip, louvres, and plain cast, each band a shade
 * of its own. Returns how much of the haze's light it gives back and how much cold light it gives off.
 */
const strataOf = (point: Node<'vec3'>, across: Node<'float'>, column: Node<'float'>, footprint: Node<'float'>) => {
    const { stratum, window } = structureBeyondConfig;
    const row = floor(point.y.div(stratum.height));
    const inRow = fract(point.y.div(stratum.height)).mul(stratum.height);
    const kind = hash13(vec3(row, column, 1.3));
    const isWindows = kind.lessThan(stratum.windows);
    const isLedge = kind.greaterThanEqual(stratum.windows).and(kind.lessThan(stratum.windows + stratum.ledges));
    const louvreFrom = stratum.windows + stratum.ledges;
    const isLouvre = kind.greaterThanEqual(louvreFrom).and(kind.lessThan(louvreFrom + stratum.louvres));

    const slotAcross = across.div(window.spacing);
    const slit = band(fract(slotAcross).mul(window.spacing), 0.3, 0.3 + window.width, footprint)
        .mul(band(inRow, 0.5, 1.2, footprint))
        .toVar();
    const busy = hash13(vec3(row, column, 5.5)).lessThan(window.busyChance);
    const share = select(busy, float(window.busy), float(window.lit));
    const lit = hash13(vec3(floor(slotAcross), row, column)).lessThan(share);
    const recess = band(inRow, 0, stratum.height - 0.35, footprint);
    const lip = band(inRow, stratum.height - 0.35, stratum.height, footprint);
    const louvre = band(fract(across.div(0.45)).mul(0.45), 0, 0.2, footprint);
    const pilaster = band(fract(across.div(8)).mul(8), 0, 0.9, footprint);

    const tone = mix(0.78, 1.14, hash13(vec3(row, column, 2.2)));
    const relief = select(
        isWindows,
        slit.mul(-0.55),
        select(isLedge, recess.mul(-0.32).add(lip.mul(0.22)), select(isLouvre, louvre.mul(-0.24), float(0))),
    );
    return {
        shade: tone.mul(relief.add(1)).mul(pilaster.mul(-0.18).add(1)),
        glow: select(isWindows.and(lit), slit, float(0)),
    };
};

/**
 * The face of the structure at `point`: how much of the haze's light its concrete gives back (`shade`) and
 * the cold light it gives off (`glow`). Towers are banded, slabs coffered underneath with a few coffers
 * still lit and some burning along the lip of their edges, and spires are dark.
 */
const faceOf = (point: Node<'vec3'>, normal: Node<'vec3'>, at: StructureHit, footprint: Node<'float'>) => {
    const { storey, slab, seamChance, coffer } = structureBeyondConfig;
    const { part, bay } = at;
    const level = abs(normal.y).greaterThan(0.5);
    const across = select(abs(normal.x).greaterThan(0.5), point.z, point.x).toVar();
    const strata = strataOf(point, across, bay.x.add(bay.z.mul(17)), footprint);
    const height = point.y.add(slab).sub(bay.y.mul(storey));
    const seamed = hash13(bay.add(vec3(0.5, 9.1, 2.3))).lessThan(seamChance);
    const seam = select(seamed, band(height, 0.2, 0.5, footprint), float(0));
    const coffers = point.xz.div(coffer.spacing);
    const inCoffer = band(fract(coffers.x).mul(coffer.spacing), coffer.rib, coffer.spacing, footprint)
        .mul(band(fract(coffers.y).mul(coffer.spacing), coffer.rib, coffer.spacing, footprint))
        .toVar();
    const cofferLit = hash13(vec3(floor(coffers.x), bay.y.mul(3.1), floor(coffers.y))).lessThan(coffer.lit);
    const underneath = normal.y.lessThan(-0.5);

    const light = normal.y.mul(0.1).add(normal.x.mul(0.04)).sub(normal.z.mul(0.03)).add(0.3);
    const slabShade = select(level, inCoffer.mul(-0.35).add(1), float(1));
    const towerShade = select(level, float(1), strata.shade);
    const slabGlow = select(level, select(cofferLit.and(underneath), inCoffer.mul(0.8), float(0)), seam.mul(1.6));
    const towerGlow = select(level, float(0), strata.glow.mul(1.1));
    const onTower = part.equal(parts.tower);
    const onSpire = part.equal(parts.spire);
    return {
        shade: light.mul(select(onSpire, float(0.55), select(onTower, towerShade, slabShade))),
        glow: coldLight.mul(select(onSpire, float(0), select(onTower, towerGlow, slabGlow))),
    };
};

/**
 * How much paler than the haze's own light the structure is at `height`: more the higher it stands over the
 * eye, towards a light far overhead, and less the deeper it lies below.
 */
const skywardOf = (height: Node<'float'>) => {
    const { rise, gain, dark } = structureBeyondConfig.skyward;
    const over = height.sub(cameraPosition.y).div(rise);
    return clamp(over, 0, 1)
        .mul(gain)
        .add(1)
        .sub(clamp(over.negate(), 0, 1).mul(dark));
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
 * off, and paler the higher it climbs; a few of its windows and coffers and the seams under its slabs burn
 * cold, and carry further. A ray that finds nothing ends in the haze, lit from far overhead or lost in the
 * dark below. It costs next to nothing where no place near has any (`Atmosphere.beyond`).
 */
export const structureBeyond = (shared: SharedUniforms, direction: Node<'vec3'>, airAt: AirAt): Node<'vec4'> =>
    Fn(() => {
        const { slab, start, skyward } = structureBeyondConfig;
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
                const lit = haze.rgb.mul(shade).mul(skywardOf(point.y));
                const colour = lit.add(glow).mul(clear).add(haze.rgb.mul(clear.oneMinus()));
                result.assign(vec4(colour, clamp(airAt(point.xz, 3).r, 0, 1)));
            }).Else(() => {
                const far = cameraPosition.xz.add(direction.xz.mul(start * 3));
                const up = clamp(direction.y, -1, 1);
                const glare = mix(1 - skyward.dark, 1 + skyward.gain, smoothstep(-0.2, 0.6, up));
                result.assign(vec4(airAt(far, 0).rgb.mul(glare), clamp(airAt(far, 3).r, 0, 1)));
            });
        });
        return result;
    })();
