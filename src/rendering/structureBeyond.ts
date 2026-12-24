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
    length,
    max,
    min,
    mix,
    screenSize,
    select,
    sign,
    smoothstep,
    vec2,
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
    pylonChance: 0.82,
    slabChance: 0.6,
    /** The share of the columns of bays left open as wells, with no slab across them at any storey. */
    wellChance: 0.16,
    cover: 0.4,
    /** How many of a slab's edges carry a seam of cold light under their lip. */
    seamChance: 0.55,
    /**
     * The bands a tower's faces are laid in, `height` apart: the share of them that are rows of slit
     * windows, translucent glass lit from somewhere behind it, ledges or louvres, the rest plain cast.
     */
    stratum: { height: 1.7, windows: 0.5, glazed: 0.13, ledges: 0.17, louvres: 0.1 },
    /**
     * The slit windows in a band: how far apart they are and how wide, the share of them still lit, and in
     * `busyChance` of the bands, where people seem still to be, `busy` of them.
     */
    window: { spacing: 1.5, width: 0.9, lit: 0.09, busy: 0.5, busyChance: 0.16 },
    /** Panes of translucent glass: how wide each is, and how brightly the light behind one shows at most. */
    pane: { width: 2.6, glow: 0.42 },
    /** The share of towers with a line of light running up their faces for ever, `width` metres wide. */
    riser: { chance: 0.3, width: 0.35 },
    /** The coffers under a slab: how far apart its ribs run, how wide they are, and the share still lit. */
    coffer: { spacing: 6, rib: 0.8, lit: 0.07 },
    /**
     * Spires: the share of bays with one, hanging from the slab above or standing on the slab below, a
     * stub `width` across and a needle a third as wide, `length` in all.
     */
    spire: { chance: 0.3, width: [1.6, 3.4], length: [16, 31] },
    /**
     * Cables slung from tower to tower: the share of neighbouring towers joined at each storey, how high over
     * the storey's foot they are made fast, how deep they sag, how thick they are, and the share strung with
     * lamps `lampSpacing` apart. Each joint is a bundle of three.
     */
    cable: { chance: 0.42, height: [20, 34], sag: [3, 11], radius: 0.13, lampChance: 0.3, lampSpacing: 6 },
    /**
     * How light passes the haze: it is dimmed by only `carry` of the haze that hides the concrete it burns on, and
     * is spread over `spread` metres by the time the concrete is gone, so a tower far off is a drift of soft
     * lights with nothing round them. `aura` is how brightly a lit quarter of a tower glows through by then.
     */
    haze: { carry: 0.42, spread: 1.6, aura: 0.34 },
    /**
     * The lights of what lies too deep to see, like a city's under cloud from the air: sheets of them `depths`
     * metres under the eye, their lamps `spacing` apart in districts `district` across, and cloud drifting over.
     */
    lightsBelow: { depths: [150, 330], spacing: 7, district: 80, glow: 0.5 },
    /**
     * How much paler the structure grows as it climbs over the eye, towards a light far overhead that
     * nothing reaches: by `gain` at most, over `rise` metres. It darkens as it falls below by `dark`.
     */
    skyward: { rise: 260, gain: 1.6, dark: 0.35 },
    start: 40,
    cells: 28,
} as const;

/** The cold light of the structure's windows and seams, the lamplight of those who live in it, and the red of its beacons. */
const coldLight = vec3(0.75, 0.86, 1);
const lampLight = vec3(1, 0.66, 0.34);
const beaconLight = vec3(1, 0.12, 0.07);

/** The light of a window or a lamp whose roll is `roll`: cold for most, lamplight for the rest. */
const lightOf = (roll: Node<'float'>) => select(roll.lessThan(0.64), coldLight, lampLight);

/** The length of the vector `x`, `y`. */
const distanceOf = (x: Node<'float'>, y: Node<'float'>) => length(vec2(x, y));

/** Smooth noise from 0 to 1 over `point`, a lump to a unit, a pattern of its own for each `salt`. */
const lumps = (point: Node<'vec2'>, salt: number | Node<'float'>) => {
    const cell = floor(point).toVar();
    const within = fract(point).toVar();
    const eased = within.mul(within).mul(within.mul(-2).add(3)).toVar();
    const corner = (x: number, y: number) => hash13(vec3(cell.x.add(x), cell.y.add(y), salt));
    return mix(mix(corner(0, 0), corner(1, 0), eased.x), mix(corner(0, 1), corner(1, 1), eased.x), eased.y);
};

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
    /** The cable the ray passes first: x how far along it, y how much of the pixel it covers, z how much of that is lamp. */
    cable: Node<'vec3'>;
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

/** Whether the column of bays at `x`, `z` holds a tower. */
const hasTower = (x: Node<'float'>, z: Node<'float'>) =>
    hash13(vec3(x, 7.31, z)).lessThan(structureBeyondConfig.pylonChance);

/**
 * The bundle of cables slung through `bay` along x or, with `turned`, along z, from the tower in one column to the
 * tower in the next: how far along the ray it is passed, how much of the pixel it covers, and how much of that
 * is one of its lamps. They hang in the upright plane through the towers' axes, so each takes one crossing.
 */
const cableHit = (
    origin: Node<'vec3'>,
    ray: Node<'vec3'>,
    bay: Node<'vec3'>,
    corner: Node<'vec3'>,
    turned: boolean,
) => {
    const { span, pylon, cable, start } = structureBeyondConfig;
    const axis = pylon[1] / 2;
    const [along, across] = turned ? (['z', 'x'] as const) : (['x', 'z'] as const);
    const distance = corner[across].add(axis).sub(origin[across]).div(ray[across]).toVar();
    const point = origin.add(ray.mul(distance)).toVar();
    const from = point[along].sub(corner[along]).sub(axis).toVar();
    const inBay = point[along]
        .greaterThanEqual(corner[along])
        .and(point[along].lessThan(corner[along].add(span)))
        .and(point.y.greaterThanEqual(corner.y))
        .and(point.y.lessThan(corner.y.add(structureBeyondConfig.storey)));
    const found = vec3(1e9, 0, 0).toVar();
    If(distance.greaterThan(0).and(inBay), () => {
        // The stretch before this bay's own tower belongs to the cable slung from the column before.
        const owner = select(from.lessThan(0), bay[along].sub(1), bay[along]).toVar();
        const next = owner.add(1);
        const line = bay[across];
        const joined = turned
            ? hasTower(line, owner).and(hasTower(line, next))
            : hasTower(owner, line).and(hasTower(next, line));
        const key = vec3(owner, bay.y.mul(2.3).add(turned ? 40.7 : 11.9), line);
        const roll = hash13(key).toVar();
        const share = select(from.lessThan(0), from.add(span), from).div(span).toVar();
        const bow = share.mul(share.oneMinus()).mul(4);
        const made = mix(cable.height[0], cable.height[1], hash13(key.add(3.3)));
        const sag = mix(cable.sag[0], cable.sag[1], hash13(key.add(6.1))).toVar();
        const height = point.y.sub(corner.y).sub(made).toVar();
        const strand = (more: number, over: number) => abs(height.sub(over).add(bow.mul(sag.mul(more))));
        const off = min(min(strand(1, 0), strand(0.72, 0.7)), strand(1.25, -0.5));
        const footprint = max(distance.add(start).mul(1.45).div(screenSize.y), 0.02).toVar();
        const cover = clamp(float(cable.radius).add(footprint.mul(0.5)).sub(off).div(footprint), 0, 1).mul(
            clamp(footprint.reciprocal().mul(cable.radius * 2), 0.25, 1),
        );
        const beside = abs(fract(share.mul(span / cable.lampSpacing)).sub(0.5)).mul(cable.lampSpacing);
        const lamp = smoothstep(0, footprint.mul(1.5).add(0.45), distanceOf(beside, strand(1, -0.4))).oneMinus();
        const lamps = select(roll.lessThan(cable.chance * cable.lampChance), lamp, float(0));
        If(joined.and(roll.lessThan(cable.chance)), () => {
            found.assign(vec3(distance, max(cover, lamps), lamps));
        });
    });
    return found;
};

/** The tower in `bay`'s column, this storey of it, if the column has one. */
const towerHit = (origin: Node<'vec3'>, inverse: Node<'vec3'>, bay: Node<'vec3'>, corner: Node<'vec3'>) => {
    const { storey, pylon } = structureBeyondConfig;
    const width = mix(pylon[0], pylon[1], hash13(vec3(bay.z, bay.y.mul(1.7).add(3.7), bay.x)));
    const inset = float(pylon[1]).sub(width).mul(0.5);
    const hit = boxHit(
        origin,
        inverse,
        vec3(corner.x.add(inset), corner.y.sub(1), corner.z.add(inset)),
        vec3(corner.x.add(inset).add(width), corner.y.add(storey + 1), corner.z.add(inset).add(width)),
    );
    return vec4(select(hasTower(bay.x, bay.z), hit.x, float(1e9)), hit.yzw);
};

/**
 * Walks a ray from `origin` along `ray` through the structure's bays, one at a time, and stops at the first
 * face of a tower, slab or spire it meets, keeping the first cable it passes on the way.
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
    const cable = vec3(1e9, 0, 0).toVar();
    namedLoop('bay', { start: 0, end: cells }, () => {
        const corner = bay.mul(size).toVar();
        const tower = towerHit(origin, inverse, bay, corner).toVar();
        const { low, high } = slabIn(bay, corner);
        const slabHit = boxHit(origin, inverse, low, high).toVar();
        slabHit.x.assign(select(hasSlab(bay), slabHit.x, float(1e9)));
        const spire = spireHits(origin, inverse, bay, corner).toVar();
        const nearest = nearer(nearer(tower, slabHit), spire).toVar();
        If(cable.y.lessThan(0.05), () => {
            const slung = cableHit(origin, ray, bay, corner, false).toVar();
            const crossed = cableHit(origin, ray, bay, corner, true).toVar();
            const first = select(crossed.y.greaterThan(slung.y), crossed, slung).toVar();
            If(first.y.greaterThan(cable.y).and(first.x.lessThan(nearest.x)), () => {
                cable.assign(first);
            });
        });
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
    return { hit, part, bay: hitBay, cable };
};

/**
 * The face of a tower at `point`, laid in bands that run round it: rows of slit windows, some lit and a few
 * rows still busy, bands of translucent glass with a light somewhere behind, recessed ledges with a pale lip,
 * louvres, and plain cast, each band a shade of its own. Returns how much of the haze's light it gives back and the
 * light it gives off, `spread` metres wide by the time it has come through the haze.
 */
const strataOf = (
    point: Node<'vec3'>,
    across: Node<'float'>,
    column: Node<'float'>,
    { footprint, spread }: { footprint: Node<'float'>; spread: Node<'float'> },
) => {
    const { stratum, window, pane, riser } = structureBeyondConfig;
    const row = floor(point.y.div(stratum.height)).toVar();
    const inRow = fract(point.y.div(stratum.height)).mul(stratum.height).toVar();
    const kind = hash13(vec3(row, column, 1.3)).toVar();
    const [glazedFrom, ledgesFrom] = [stratum.windows, stratum.windows + stratum.glazed];
    const louvresFrom = ledgesFrom + stratum.ledges;
    const isWindows = kind.lessThan(glazedFrom);
    const isGlazed = kind.greaterThanEqual(glazedFrom).and(kind.lessThan(ledgesFrom));
    const isLedge = kind.greaterThanEqual(ledgesFrom).and(kind.lessThan(louvresFrom));
    const isLouvre = kind.greaterThanEqual(louvresFrom).and(kind.lessThan(louvresFrom + stratum.louvres));

    const slotAcross = across.div(window.spacing);
    const slot = floor(slotAcross);
    const slitAt = (width: Node<'float'>) =>
        band(fract(slotAcross).mul(window.spacing), 0.3, 0.3 + window.width, width).mul(band(inRow, 0.45, 1.3, width));
    const slit = slitAt(footprint).toVar();
    const soft = max(footprint, spread).toVar();
    const busy = hash13(vec3(row, column, 5.5)).lessThan(window.busyChance);
    const share = select(busy, float(window.busy), float(window.lit));
    const lit = hash13(vec3(slot, row, column)).toVar();
    // Every lit window its own strength: a lamp close to the glass, or one left on rooms away.
    const strength = fract(lit.mul(97)).mul(0.8).add(0.35);

    const inPane = band(fract(across.div(pane.width)).mul(pane.width), 0.08, pane.width - 0.08, footprint);
    const behind = lumps(vec2(across.div(pane.width * 2.2), point.y.mul(0.35)), column);
    const paneLight = hash13(vec3(floor(across.div(pane.width)), row, column.add(0.7)));
    const glazed = inPane.mul(behind.mul(0.7).add(0.3)).mul(paneLight.mul(paneLight)).mul(pane.glow);

    const recess = band(inRow, 0, stratum.height - 0.35, footprint);
    const lip = band(inRow, stratum.height - 0.35, stratum.height, footprint);
    const louvre = band(fract(across.div(0.45)).mul(0.45), 0, 0.2, footprint);
    const pilaster = band(fract(across.div(8)).mul(8), 0, 0.9, footprint);
    const rises = hash13(vec3(column, 8.8, 4.1)).lessThan(riser.chance);
    const broken = hash13(vec3(column, floor(point.y.div(11)), 6.6)).lessThan(0.8);
    const line = band(fract(across.div(24).add(0.5)).mul(24), 0, riser.width, max(footprint, spread.mul(0.4)));

    const tone = mix(0.78, 1.14, hash13(vec3(row, column, 2.2)));
    const relief = select(
        isWindows,
        slit.mul(-0.55),
        select(isLedge, recess.mul(-0.32).add(lip.mul(0.22)), select(isLouvre, louvre.mul(-0.24), float(0))),
    );
    const windows = select(isWindows.and(lit.lessThan(share)), slitAt(soft).mul(strength), float(0));
    const quarter = hash13(vec3(floor(row.div(6)), column, 3.7));
    return {
        shade: tone.mul(relief.add(1)).mul(pilaster.mul(-0.18).add(1)),
        glow: lightOf(quarter)
            .mul(windows.mul(1.25).add(select(isGlazed, glazed, float(0))))
            .add(coldLight.mul(select(rises.and(broken), line.mul(0.8), float(0)))),
        light: lightOf(quarter),
    };
};

/**
 * The face of the structure at `point`: how much of the haze's light its concrete gives back (`shade`), the light it
 * gives off (`glow`), and the soft light of the quarter round it (`aura`), which is all that is left of its
 * windows far off. Towers are banded, slabs coffered underneath with a few coffers still lit and some burning along
 * the lip of their edges, and spires are dark but for the red lamps up each.
 */
const faceOf = (
    point: Node<'vec3'>,
    normal: Node<'vec3'>,
    at: StructureHit,
    seen: { footprint: Node<'float'>; spread: Node<'float'> },
) => {
    const { storey, slab, seamChance, coffer, haze } = structureBeyondConfig;
    const { part, bay } = at;
    const { footprint } = seen;
    const level = abs(normal.y).greaterThan(0.5);
    const across = select(abs(normal.x).greaterThan(0.5), point.z, point.x).toVar();
    const column = bay.x.add(bay.z.mul(17)).toVar();
    const strata = strataOf(point, across, column, seen);
    const height = point.y.add(slab).sub(bay.y.mul(storey)).toVar();
    const seamed = hash13(bay.add(vec3(0.5, 9.1, 2.3))).lessThan(seamChance);
    const seam = select(seamed, band(height, 0.2, 0.5, max(footprint, seen.spread.mul(0.5))), float(0));
    const coffers = point.xz.div(coffer.spacing);
    const inCoffer = band(fract(coffers.x).mul(coffer.spacing), coffer.rib, coffer.spacing, footprint)
        .mul(band(fract(coffers.y).mul(coffer.spacing), coffer.rib, coffer.spacing, footprint))
        .toVar();
    const cofferLit = hash13(vec3(floor(coffers.x), bay.y.mul(3.1), floor(coffers.y))).lessThan(coffer.lit);
    const underneath = normal.y.lessThan(-0.5);
    const lamps = band(fract(height.div(7)).mul(7), 0, 0.45, footprint);
    const beacon = lamps.mul(smoothstep(4, 6, height)).mul(smoothstep(storey - 6, storey - 4, height).oneMinus());

    const light = normal.y.mul(0.1).add(normal.x.mul(0.04)).sub(normal.z.mul(0.03)).add(0.3);
    const slabShade = select(level, inCoffer.mul(-0.35).add(1), float(1));
    const towerShade = select(level, float(1), strata.shade);
    const slabGlow = coldLight.mul(
        select(level, select(cofferLit.and(underneath), inCoffer.mul(0.8), float(0)), seam.mul(1.6)),
    );
    const towerGlow = select(level, vec3(0), strata.glow);
    const spireGlow = beaconLight.mul(select(level, beacon.mul(2.4), float(0)));
    const onTower = part.equal(parts.tower);
    const onSpire = part.equal(parts.spire);
    const quarter = smoothstep(0.42, 0.95, lumps(vec2(across.div(9), point.y.div(13)), column.add(0.3)));
    return {
        shade: light.mul(select(onSpire, float(0.55), select(onTower, towerShade, slabShade))),
        glow: select(onSpire, spireGlow, select(onTower, towerGlow, slabGlow)),
        aura: strata.light.mul(select(onTower.and(level.not()), quarter.mul(haze.aura), float(0))),
    };
};

/**
 * One sheet of the lights lying `depth` metres under the eye, where the ray along `direction` crosses it: lamps
 * strewn in districts, sharp where the cloud drifting over them is thin and a soft glow where it is thick.
 */
const sheetOfLights = (shared: SharedUniforms, direction: Node<'vec3'>, depth: number) => {
    const { spacing, district } = structureBeyondConfig.lightsBelow;
    const reach = float(depth).div(max(direction.y.negate(), 0.02)).toVar();
    const point = cameraPosition.xz.add(direction.xz.mul(reach)).toVar();
    const drift = vec2(shared.u_time.mul(0.9), shared.u_time.mul(0.4));
    const lively = smoothstep(0.35, 0.85, lumps(point.div(district), depth)).toVar();
    const cloud = smoothstep(0.25, 0.8, lumps(point.add(drift).div(district * 0.7), depth + 0.5)).toVar();
    const cell = floor(point.div(spacing)).toVar();
    const roll = hash13(vec3(cell, depth)).toVar();
    const wander = vec2(fract(roll.mul(31)), fract(roll.mul(57)))
        .sub(0.5)
        .mul(0.5);
    const off = fract(point.div(spacing)).sub(0.5).sub(wander);
    const blur = mix(0.1, 0.42, cloud).add(reach.div(screenSize.y).mul(1.45 / spacing));
    const lamp = smoothstep(0, blur, distanceOf(off.x, off.y))
        .oneMinus()
        .mul(select(roll.lessThan(0.55), 1, 0));
    const street = band(fract(point.x.div(spacing * 6)).mul(spacing * 6), 0, 2.5, blur.mul(spacing)).add(
        band(fract(point.y.div(spacing * 5)).mul(spacing * 5), 0, 2, blur.mul(spacing)),
    );
    const light = lightOf(lumps(point.div(district * 1.3), depth + 0.9).mul(1.3))
        .mul(
            lamp
                .mul(mix(1.6, 0.5, cloud))
                .add(street.mul(0.22))
                .add(cloud.mul(0.16)),
        )
        .mul(lively);
    return light.mul(exp(reach.mul(-1 / 420)));
};

/** The lights of the storeys too deep to see, coming up through the haze and the cloud lying over them. */
const lightsBelow = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'vec3'> => {
    const { depths, glow } = structureBeyondConfig.lightsBelow;
    const result = vec3(0).toVar();
    If(direction.y.lessThan(-0.08), () => {
        const [near, deep] = depths.map((depth) => sheetOfLights(shared, direction, depth));
        result.assign(
            near
                .add(deep.mul(0.7))
                .mul(glow)
                .mul(smoothstep(0.08, 0.3, direction.y.negate())),
        );
    });
    return result;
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
 * off, and paler the higher it climbs. Its lights carry further than it does, softening as they come, so its
 * furthest towers are only their lights. A ray that finds nothing ends in the haze, lit from far overhead, or over
 * the lights of the storeys too deep to see. It costs next to nothing where no place near has any (`Atmosphere.beyond`).
 */
export const structureBeyond = (shared: SharedUniforms, direction: Node<'vec3'>, airAt: AirAt): Node<'vec4'> =>
    Fn(() => {
        const { slab, start, skyward, haze: passing } = structureBeyondConfig;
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
                const clear = clearThrough(shared, distance, point.y, haze.a).toVar();
                const carried = clearThrough(shared, distance, point.y, haze.a.mul(passing.carry)).toVar();
                const veiled = clear.oneMinus().toVar();
                const { shade, glow, aura } = faceOf(point, normal, at, {
                    footprint,
                    spread: veiled.mul(passing.spread),
                });
                const lit = haze.rgb.mul(shade).mul(skywardOf(point.y));
                const lights = glow.add(aura.mul(veiled)).mul(carried);
                const beneath = lightsBelow(shared, direction).mul(veiled.mul(veiled));
                const colour = lit.mul(clear).add(haze.rgb.mul(veiled)).add(lights).add(beneath);
                result.assign(vec4(colour, clamp(airAt(point.xz, 3).r, 0, 1)));
            }).Else(() => {
                const far = cameraPosition.xz.add(direction.xz.mul(start * 3));
                const up = clamp(direction.y, -1, 1);
                const glare = mix(1 - skyward.dark, 1 + skyward.gain, smoothstep(-0.2, 0.6, up));
                const open = airAt(far, 0).rgb.mul(glare).add(lightsBelow(shared, direction));
                result.assign(vec4(open, clamp(airAt(far, 3).r, 0, 1)));
            });
            // The cable it passed on the way, dark against what lies behind it, and the lamp on it.
            If(at.cable.y.greaterThan(0), () => {
                const distance = at.cable.x.add(start);
                const point = cameraPosition.add(direction.mul(distance)).toVar();
                const haze = airAt(point.xz, 0).toVar();
                const clear = clearThrough(shared, distance, point.y, haze.a);
                const lamp = at.cable.z.mul(clearThrough(shared, distance, point.y, haze.a.mul(passing.carry)));
                const strand = haze.rgb.mul(mix(1, 0.12, clear)).add(lampLight.mul(lamp).mul(2.2));
                result.rgb.assign(mix(result.rgb, strand, at.cable.y.mul(select(at.hit.x.lessThan(at.cable.x), 0, 1))));
            });
        });
        return result;
    })();
