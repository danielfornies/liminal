import {
    abs,
    Break,
    cameraPosition,
    clamp,
    dot,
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
    smoothstep,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { hash13 } from '../materials/volumeMaterial';
import { band, boxHit, nearer, walkCells } from './rayStructure';
import { type AirAt, clearThrough } from './skyAir';

/**
 * The endless structure that stands where a place's sky would be, in metres: a city of cast concrete built on over itself
 * long after there was anyone to build it for. The world is cut into bays `span` square and a `storey` high, and **nothing in
 * it hangs in the air**: all of it is a tower, or is carried by one.
 *
 * - A tower stands in the middle of nearly every column of bays, rising through every storey, each storey of it its own breadth
 *   and depth between `tower`'s bounds, so it steps in and overhangs as it climbs. Some are `walls`, as broad as their bay.
 * - A `deck` runs round a tower at the foot of some storeys, held on ribs, and in the storey at the ground its top lies at
 *   the floor.
 * - A `beam` is a building that runs along a whole row, through one tower after another and over every canyon between.
 * - A `mast` stands straight out of some towers over the drop, thick where it leaves the wall and a needle from there.
 *
 * The column of bays the eye looks out from holds none of it, so there is always a well to look up and down. A ray crosses
 * at most `cells` bays.
 */
const structureBeyondConfig = {
    span: 48,
    storey: 36,
    tower: { canyons: 0.17, breadth: [25, 39], off: 2.4, walls: 0.34, wallDepth: [18, 30] },
    deck: { chance: 0.16, thickness: 3, reach: [1.5, 4] },
    beam: { chance: 0.13, half: [3.5, 9], depth: [5, 15], height: [4, 20] },
    mast: { chance: 0.34, height: [6, 32], thick: 0.95, needle: 0.34, reach: [7, 24] },
    /**
     * The courses a face is laid in, `height` apart: the share of them that are rounded ribs, like a stack of slabs, or rows of
     * small windows, the rest plain cast between its joints.
     */
    course: { height: 3.4, ribs: 0.3, windows: 0.34 },
    /** The windows of a course: how far apart, how wide, and the share still lit in the `busyChance` of rows where any is. */
    window: { spacing: 2.3, width: 1.15, busy: 0.36, busyChance: 0.2 },
    /** The great recesses cut into a face: how far apart they may stand, across and up, and the share of places that have one. */
    recess: { across: 15, up: 29, chance: 0.16 },
    /** How many beams and decks carry a seam of cold light under their lip. */
    seamChance: 0.05,
    /** How far apart the ribs under a deck or a beam run, and how wide they are. */
    rib: { spacing: 4, width: 1.1 },
    /** How far down from whatever stands out over it a face lies in its shadow, and how dark it is right under it. */
    overhang: { reach: 9, dark: 0.5 },
    /**
     * How the haze lies on it: its concrete is hidden by only `veil` of the haze that hides a wall, so there is mass behind
     * mass as far as can be made out, and its lights are dimmed by only `carry` of it, and spread over `spread` metres by the
     * time the concrete is gone.
     */
    haze: { veil: 0.44, carry: 0.34, spread: 1.2 },
    /**
     * **The light comes up out of the depths**: the haze burns `glow` times brighter by the time it lies `deep` metres under the
     * eye, and is down to `dim` of its light `high` metres over it. Mass stands against it nearly black.
     */
    abyss: { deep: 210, glow: 5.5, high: 170, dim: 0.28 },
    /** How far off anything of it is looked for, in metres: ahead, and so much further straight up. */
    shownTo: { ahead: 400, overhead: 80 },
    cells: 24,
} as const;

/** The cold light of the structure's windows and seams, and the lamplight of the few who live in it. */
const coldLight = vec3(0.78, 0.88, 1);
const lampLight = vec3(1, 0.7, 0.4);

/** The light of a window whose roll is `roll`: cold for nearly all. */
const lightOf = (roll: Node<'float'>) => select(roll.lessThan(0.86), coldLight, lampLight);

/** What a ray met. */
const parts = { deck: 0, tower: 1, beam: 2, mast: 3 } as const;

/** Where along a ray the structure is first met: see {@link crossBays}. */
type StructureHit = {
    /** x the distance from where the ray set out, yzw the normal of the face met; x is far off on a miss. */
    hit: Node<'vec4'>;
    /** Which of {@link parts} the face belongs to. */
    part: Node<'float'>;
    /** The bay the face belongs to, in the structure's frame. */
    bay: Node<'vec3'>;
};

/**
 * Whether the column of bays at `column` holds a tower: all do, but the well the eye looks out from, and whole rows that
 * stand empty from end to end as canyons, where the eye goes on between the towers for ever. A wide well lies where two cross.
 */
const hasTower = (column: Node<'vec2'>, well: Node<'vec3'>) => {
    // Steps of the golden ratio fall evenly but never in a beat, so canyons come every few rows and no two side by side.
    const canyons = fract(column.mul(0.381966).add(vec2(0.13, 0.57)));
    const off = abs(column.sub(well.xy));
    const isClear = select(well.z.greaterThan(0.5), min(off.x, off.y), max(off.x, off.y)).lessThan(0.5);
    return min(canyons.x, canyons.y).greaterThan(structureBeyondConfig.tower.canyons).and(isClear.not());
};

/** More rolls out of one: `roll` itself and as many more as asked for, each as good as its own for what is this coarse. */
const rollsOf = (roll: Node<'float'>) => fract(vec4(roll, roll.mul(57.31), roll.mul(131.7), roll.mul(311.9)));

/** What a whole column of bays shares: where the axis of its tower stands, and which way it is a wall. */
type Column = { axis: Node<'vec2'>; kind: Node<'float'> };

const columnAt = (column: Node<'vec2'>): Column => {
    const { span, tower } = structureBeyondConfig;
    const rolls = rollsOf(hash13(vec3(column.x, 3.17, column.y))).toVar();
    return {
        axis: rolls.xy
            .sub(0.5)
            .mul(2 * tower.off)
            .add(span / 2)
            .toVar(),
        kind: rolls.z,
    };
};

/** Half the breadth and the depth of the tower of a column in one storey, by the storey's `rolls`. */
const halfOf = (kind: Node<'float'>, rolls: Node<'vec4'>): Node<'vec2'> => {
    const { span, tower } = structureBeyondConfig;
    const own = mix(vec2(tower.breadth[0]), vec2(tower.breadth[1]), rolls.xy);
    const depth = mix(tower.wallDepth[0], tower.wallDepth[1], rolls.z);
    const wide = span - 2 * tower.off - 0.4;
    return select(
        kind.lessThan(tower.walls / 2),
        vec2(wide, depth),
        select(kind.lessThan(tower.walls), vec2(depth, wide), own),
    ).mul(0.5);
};

const storeyRolls = (bay: Node<'vec3'>) => rollsOf(hash13(vec3(bay.z, bay.y.mul(1.7).add(3.7), bay.x)));

/** What stands in one bay, as the nearest hit of it and which of {@link parts} that is. */
const bayHit = (
    origin: Node<'vec3'>,
    inverse: Node<'vec3'>,
    bay: Node<'vec3'>,
    corner: Node<'vec3'>,
    well: Node<'vec3'>,
) => {
    const { storey, span, deck, beam, mast } = structureBeyondConfig;
    const nearest = vec4(1e9, 0, 0, 0).toVar();
    const part = float(parts.tower).toVar();
    const keep = (hit: Node<'vec4'>, kind: number) => {
        const met = hit.toVar();
        part.assign(select(met.x.lessThan(nearest.x), float(kind), part));
        nearest.assign(nearer(met, nearest));
    };
    // A building laid along a whole row of towers, through one after another and over every canyon between, but never
    // over those before a room that looks out. All towers stand astride the middle line of their bays, so it runs into each.
    const layBeam = (alongX: boolean) => {
        const row = alongX ? bay.z : bay.x;
        const off = abs(row.sub(alongX ? well.y : well.x));
        const roll = hash13(vec3(row, bay.y.mul(2.3), alongX ? 51.3 : 67.9)).toVar();
        If(roll.lessThan(beam.chance).and(off.greaterThan(well.z.add(0.5))), () => {
            const rolls = rollsOf(roll.div(beam.chance)).toVar();
            const wide = mix(beam.half[0], beam.half[1], rolls.y);
            const low = corner.y.add(mix(beam.height[0], beam.height[1], rolls.z));
            const high = low.add(mix(beam.depth[0], beam.depth[1], rolls.w));
            const line = (alongX ? corner.z : corner.x).add(span / 2);
            const [start, end] = alongX ? [corner.x, corner.x.add(span)] : [corner.z, corner.z.add(span)];
            keep(
                alongX
                    ? boxHit(origin, inverse, vec3(start, low, line.sub(wide)), vec3(end, high, line.add(wide)))
                    : boxHit(origin, inverse, vec3(line.sub(wide), low, start), vec3(line.add(wide), high, end)),
                parts.beam,
            );
        });
    };
    layBeam(true);
    layBeam(false);
    If(hasTower(bay.xz, well), () => {
        const { axis, kind } = columnAt(bay.xz);
        const middle = axis.add(corner.xz).toVar();
        const boxOf = (reach: Node<'vec2'>, from: Node<'float'>, to: Node<'float'>) =>
            boxHit(
                origin,
                inverse,
                vec3(middle.x.sub(reach.x), from, middle.y.sub(reach.y)),
                vec3(middle.x.add(reach.x), to, middle.y.add(reach.y)),
            );
        const rolls = storeyRolls(bay).toVar();
        const half = halfOf(kind, rolls).toVar();
        keep(boxOf(half, corner.y.sub(0.5), corner.y.add(storey + 0.5)), parts.tower);

        If(rolls.w.lessThan(deck.chance), () => {
            // It reaches out past both the storey it stands in and the one below, which holds it up.
            const below = halfOf(kind, storeyRolls(bay.sub(vec3(0, 1, 0))));
            const out = mix(deck.reach[0], deck.reach[1], rolls.w.div(deck.chance));
            const ledge = max(half, below)
                .add(out)
                .min(span / 2 - structureBeyondConfig.tower.off);
            keep(boxOf(ledge, corner.y, corner.y.add(deck.thickness)), parts.deck);
        });
    });
    const isWell = max(abs(bay.x.sub(well.x)), abs(bay.z.sub(well.y))).lessThan(0.5);
    // A mast sets out from the middle of its tower, across the rest of that bay and, where the next lies empty, on over the drop.
    // Those of one row point one way along x, those of the next the other, and likewise along z.
    for (const alongX of [true, false]) {
        const way = (alongX ? bay.z : bay.x).mul(0.5).fract().greaterThan(0.25).select(1, -1).toVar();
        const isRooted = hasTower(bay.xz, well);
        const behind = alongX ? vec2(bay.x.sub(way), bay.z) : vec2(bay.x, bay.z.sub(way));
        const root = select(isRooted, bay.xz, behind).toVar();
        const roll = hash13(vec3(root.x, bay.y.mul(3.1).add(alongX ? 17.9 : 33.1), root.y)).toVar();
        If(roll.lessThan(mast.chance).and(hasTower(root, well)).and(isWell.not()), () => {
            const rolls = rollsOf(roll.div(mast.chance)).toVar();
            const thick = select(isRooted, float(mast.thick), float(mast.needle));
            const reached = select(isRooted, float(span / 2), mix(mast.reach[0], mast.reach[1], rolls.y));
            const from = select(isRooted, float(span / 2), select(way.greaterThan(0), float(0), float(span)));
            const to = from.add(way.mul(reached));
            const height = corner.y.add(mix(mast.height[0], mast.height[1], rolls.z));
            const line = (alongX ? corner.z : corner.x).add(span / 2).add(rolls.w.sub(0.5).mul(16));
            const base = alongX ? corner.x : corner.z;
            const [low, high] = [base.add(min(from, to)), base.add(max(from, to))];
            const [under, over] = [height.sub(thick), height.add(thick)];
            keep(
                alongX
                    ? boxHit(origin, inverse, vec3(low, under, line.sub(thick)), vec3(high, over, line.add(thick)))
                    : boxHit(origin, inverse, vec3(line.sub(thick), under, low), vec3(line.add(thick), over, high)),
                parts.mast,
            );
        });
    }
    return { nearest, part };
};

/**
 * Walks a ray from `origin` along `ray` through the structure's bays, one at a time, and stops at the first
 * face it meets.
 */
const crossBays = (way: {
    origin: Node<'vec3'>;
    ray: Node<'vec3'>;
    started: Node<'float'>;
    well: Node<'vec3'>;
}): StructureHit => {
    const { span, storey, cells, shownTo } = structureBeyondConfig;
    const { origin, ray, well } = way;
    const size = vec3(span, storey, span);
    const hit = vec4(1e9, 0, 0, 0).toVar();
    const part = float(0).toVar();
    const hitBay = vec3(0).toVar();
    // No look goes on past where the haze has closed, which overhead, where it thins, is further off. It is counted square
    // to the bays, so whatever runs on past it ends straight, at a bay's edge, and not in an arc.
    const squarely = max(max(abs(ray.x), abs(ray.z)), abs(ray.y));
    const ends = max(ray.y, 0).mul(shownTo.overhead).add(shownTo.ahead).div(squarely).sub(way.started).toVar();
    // How far along the ray this bay begins.
    const begins = float(0).toVar();
    walkCells({ origin, ray, size, cells }, (bay, corner, inverse, leaves) => {
        If(begins.greaterThan(ends), () => {
            Break();
        });
        const met = bayHit(origin, inverse, bay, corner, well);
        If(met.nearest.x.lessThanEqual(leaves.add(0.01)), () => {
            hit.assign(vec4(max(met.nearest.x, 0), met.nearest.yzw));
            part.assign(met.part);
            hitBay.assign(bay);
            Break();
        });
        begins.assign(leaves);
    });
    return { hit, part, bay: hitBay };
};

/**
 * An upright face at `point`, `across` it, laid in courses: plain cast between its joints, rounded ribs like a stack of slabs,
 * and rows of small windows, a few of them strung with light; and here and there a recess as tall as a building. Returns how
 * much of the haze's light it gives back and the light it gives off, `spread` metres wide by the time it is through the haze.
 */
const castFace = (
    point: Node<'vec3'>,
    across: Node<'float'>,
    column: Node<'float'>,
    { footprint, spread }: { footprint: Node<'float'>; spread: Node<'float'> },
) => {
    const { course, window, recess } = structureBeyondConfig;
    const row = floor(point.y.div(course.height)).toVar();
    const inRow = fract(point.y.div(course.height)).mul(course.height).toVar();
    // Courses go in runs of five, so a face reads as a few great orders and not as stripes.
    const kind = hash13(vec3(floor(row.add(column).div(5)), column, 1.3)).toVar();
    const isRibbed = kind.lessThan(course.ribs);
    const isWindows = kind.greaterThanEqual(course.ribs).and(kind.lessThan(course.ribs + course.windows));

    // A rib is round: pale along its belly, where the light from below reaches it, and lost in shadow over that.
    const rib = mix(0.5, 1.12, smoothstep(course.height, 0.3, inRow));
    const ribs = mix(rib, 0.8, clamp(footprint.mul(0.5), 0, 1));
    const inWindow = fract(across.div(window.spacing)).mul(window.spacing);
    const paneOf = (width: Node<'float'>) =>
        band(inWindow, 0.5, 0.5 + window.width, width).mul(band(inRow, 1.5, 2.2, width));
    const joints = max(band(inRow, 0, 0.09, footprint), band(fract(across.div(7.5)).mul(7.5), 0, 0.09, footprint));

    const place = vec2(across.div(recess.across), point.y.div(recess.up)).toVar();
    const where = floor(place).toVar();
    const inside = fract(place).mul(vec2(recess.across, recess.up)).toVar();
    const deep = hash13(vec3(where.x, where.y, column.add(9.4)));
    const tall = mix(9, recess.up - 2, fract(deep.mul(61)));
    const broad = mix(3, recess.across - 2, fract(deep.mul(37)));
    const within = (at: Node<'float'>, to: Node<'float'>) =>
        clamp(min(at.sub(1), to.add(1).sub(at)).div(footprint).add(0.5), 0, 1);
    const cut = select(
        deep.lessThan(recess.chance),
        within(inside.x, broad).mul(within(inside.y, tall)),
        float(0),
    ).toVar();

    const roll = hash13(vec3(floor(across.div(window.spacing)), row, column)).toVar();
    const isBusy = hash13(vec3(row, column, 5.5)).lessThan(window.busyChance);
    const isLit = isWindows.and(isBusy).and(roll.lessThan(window.busy));
    const strength = fract(roll.mul(97)).mul(0.9).add(0.35);
    const tone = mix(0.82, 1.12, hash13(vec3(floor(row.div(10)), column, 2.2)));
    const relief = select(isRibbed, ribs, select(isWindows, paneOf(footprint).mul(-0.45).add(1), float(1)));
    const wall = tone.mul(relief).mul(joints.mul(-0.16).add(1));
    return {
        shade: mix(wall, tone.mul(0.34), cut),
        glow: lightOf(hash13(vec3(floor(row.div(6)), column, 3.7)))
            .mul(select(isLit, paneOf(max(footprint, spread)).mul(strength), float(0)))
            .mul(cut.oneMinus())
            .mul(1.5),
    };
};

/**
 * The face of the structure at `point`: how much of the haze's light its concrete gives back (`shade`) and the light it
 * gives off (`glow`). The light comes from under it, and a little from one side, so its tops are the darkest of it.
 */
const faceOf = (
    point: Node<'vec3'>,
    normal: Node<'vec3'>,
    at: StructureHit,
    seen: { footprint: Node<'float'>; spread: Node<'float'> },
) => {
    const { storey, deck, seamChance, rib, overhang } = structureBeyondConfig;
    const { part, bay } = at;
    const { footprint } = seen;
    const level = abs(normal.y).greaterThan(0.5);
    const across = select(abs(normal.x).greaterThan(0.5), point.z, point.x).toVar();
    const column = bay.x.add(bay.z.mul(17)).add(part.mul(5.3)).toVar();
    const cast = castFace(point, across, column, seen);
    const height = point.y.add(deck.thickness).sub(bay.y.mul(storey)).toVar();
    const onMast = part.equal(parts.mast);

    const ribs = max(
        band(fract(point.x.div(rib.spacing)).mul(rib.spacing), 0, rib.width, footprint),
        band(fract(point.z.div(rib.spacing)).mul(rib.spacing), 0, rib.width, footprint),
    );
    const seam = select(
        hash13(bay.add(vec3(0.5, 9.1, 2.3)))
            .lessThan(seamChance)
            .and(part.equal(parts.deck)),
        band(height, 0.25, 0.5, max(footprint, seen.spread.mul(0.5))),
        float(0),
    );
    const upright = select(
        abs(normal.x).greaterThan(0.5),
        select(normal.x.lessThan(0), 0.2, 0.045),
        select(normal.z.greaterThan(0), 0.125, 0.07),
    );
    const light = select(level, select(normal.y.greaterThan(0), float(0.05), float(0.22)), upright);
    const levelShade = select(normal.y.lessThan(0), ribs.mul(0.5).add(0.6), float(1));
    // The storey over a face stands out over it as often as not.
    const shadowed = mix(overhang.dark, 1, smoothstep(storey, storey - overhang.reach, height));
    const onTower = part.equal(parts.tower);
    const upRight = cast.shade.mul(select(onTower, shadowed, float(1)));
    return {
        shade: light.mul(select(onMast, float(0.5), select(level, levelShade, upRight))),
        glow: select(level.or(onMast), vec3(0), cast.glow.add(coldLight.mul(seam.mul(1.5)))),
    };
};

/** How brightly the haze burns at `height`, against its own light at the eye: see `abyss`. */
const burnsAt = (height: Node<'float'>) => {
    const { deep, glow, high, dim } = structureBeyondConfig.abyss;
    const over = height.sub(cameraPosition.y).toVar();
    const depth = clamp(over.div(-deep), 0, 1);
    return mix(1, glow, depth.mul(depth).mul(depth.mul(-2).add(3))).mul(mix(1, dim, clamp(over.div(high), 0, 1)));
};

/** What the haze's own colour turns to between the towers: a little greener, as light come a long way through dust. */
const hazeTint = vec3(0.9, 1.04, 1);

/** Where a look onto the structure sets out from: how far along it, and the well it looks out of, which is kept clear (`wellAt`). */
export type LookingOut = { started: Node<'float'>; well: Node<'vec3'> };

/**
 * The well over `position`: the column of bays it lies in. For a room that looks out on the structure (`isWide`, 1 or 0) the
 * rows through it are canyons too, so straight out from any side of it there is no end.
 */
export const wellAt = (position: Node<'vec2'>, isWide: Node<'float'>): Node<'vec3'> =>
    vec3(floor(position.div(structureBeyondConfig.span)), isWide);

/**
 * The endless structure one way from the eye, already hazed: rgb its colour, a how much of it shows. Its concrete is the
 * haze's own colour, darker, so it stands out of the haze near by and melts into it far off, and paler the higher it
 * climbs. Its lights carry further than it does. It costs next to nothing where no place near has any (`Atmosphere.beyond`).
 */
export const structureBeyond = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    airAt: AirAt,
    { started, well }: LookingOut,
): Node<'vec4'> =>
    Fn(() => {
        const { deck, shownTo, haze: passing } = structureBeyondConfig;
        const result = vec4(0).toVar();
        If(airAt(cameraPosition.xz.add(direction.xz.mul(60)), 3).r.greaterThan(0.002), () => {
            const begun = started.toVar();
            // The structure's own frame, lifted so that the deck of the ground storey tops out at the floor.
            const origin = cameraPosition
                .add(direction.mul(begun))
                .add(vec3(0, deck.thickness, 0))
                .toVar();
            const at = crossBays({ origin, ray: direction.add(1e-6).toVar(), started: begun, well: well.toVar() });
            If(at.hit.x.lessThan(1e8), () => {
                const distance = at.hit.x.add(begun).toVar();
                const normal = at.hit.yzw.toVar();
                const point = cameraPosition.add(direction.mul(distance)).toVar();
                const haze = airAt(point.xz, 0).toVar();
                // How wide a pixel is where the ray lands, so far detail blurs into a glimmer, not a flicker.
                const slant = max(abs(dot(normal, direction)), 0.2);
                const footprint = distance.mul(1.45).div(screenSize.y).div(slant);
                const clear = clearThrough(shared, distance, point.y, haze.a.mul(passing.veil)).toVar();
                const carried = clearThrough(shared, distance, point.y, haze.a.mul(passing.carry)).toVar();
                const veiled = clear.oneMinus().toVar();
                const { shade, glow } = faceOf(point, normal, at, {
                    footprint,
                    spread: veiled.mul(passing.spread),
                });
                const air = haze.rgb.mul(hazeTint).mul(burnsAt(point.y)).toVar();
                // Concrete takes only some of the light that burns far under it.
                const lit = haze.rgb
                    .mul(hazeTint)
                    .mul(mix(1, burnsAt(point.y), 0.5))
                    .mul(shade);
                const colour = lit.mul(clear).add(air.mul(veiled)).add(glow.mul(carried));
                result.assign(vec4(colour, clamp(airAt(point.xz, 3).r, 0, 1)));
            }).Else(() => {
                const far = cameraPosition.add(direction.mul(shownTo.ahead)).toVar();
                const air = airAt(far.xz, 0).rgb.mul(hazeTint).mul(burnsAt(far.y));
                result.assign(vec4(air, clamp(airAt(far.xz, 3).r, 0, 1)));
            });
        });
        return result;
    })();
