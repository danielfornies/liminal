import {
    abs,
    atan,
    Break,
    bool,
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
    sin,
    smoothstep,
    sqrt,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { hash13 } from '../materials/volumeMaterial';
import { band, boxHit, nearer, walkCells } from './rayStructure';
import { type AirAt, clearThrough } from './skyAir';
import { boltIn } from './weather/bolts';
import { lightningColor, towardStrike } from './weather/weatherAir';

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
 * - A `mast` stands straight out of some towers over the drop, thick where it leaves the wall and a needle from there, and
 *   over the drop it ends in an upright `aerial` with a red light at its tip, which is what lightning strikes (`structureStrikes.ts`).
 * - `cable`s hang over the canyons, each bundle from the tower on one side to the tower on the other.
 *
 * **All of it is indoors.** A `lid` closes it over, so high that the haze nearly hides it, and the great banks of lamps in the lid, over
 * every canyon, are its daylight: they warm, dim and go out as the hours pass. Under some beams a `trough` of lamps burns at any hour.
 * Whatever is lit there is lit by one of these, and only where it faces one.
 *
 * The column of bays the eye looks out from holds none of it, so there is always a well to look up and down. A ray crosses
 * at most `cells` bays.
 */
export const structureBeyondConfig = {
    span: 48,
    storey: 36,
    tower: { canyons: 0.17, breadth: [25, 39], off: 2.4, walls: 0.34, wallDepth: [18, 30] },
    deck: { chance: 0.16, thickness: 3, reach: [1.5, 4] },
    beam: { chance: 0.13, half: [3.5, 9], depth: [5, 15], height: [4, 20] },
    mast: { chance: 0.34, height: [6, 32], thick: 0.95, needle: 0.34, reach: [7, 24], strays: 16 },
    aerial: { up: 15, under: 2.6, thick: 0.14, tip: 0.05 },
    /**
     * The bundles of cable over a canyon: the share of its storeys that has one, how high it is made fast, how deep it hangs in the
     * middle, how much deeper each `strand` of it, how thick they are, and how many bays off one is still drawn.
     */
    cable: { chance: 0.5, height: [17, 34], sag: [5, 13], strands: [1, 1.24, 1.62], half: [0.09, 0.3], bays: 4 },
    /**
     * The courses a face is laid in, `height` apart: the share of them that are rounded ribs, like a stack of slabs, or rows of
     * small windows, or milky glass from joint to joint, the rest plain cast between its joints.
     */
    course: { height: 3.4, ribs: 0.3, windows: 0.34, glass: 0.06 },
    /**
     * The windows of a course: how far apart, how wide, and the share still lit in the `busyChance` of rows where any is, by day
     * and at `night`.
     */
    window: { spacing: 2.3, width: 1.15, busy: 0.36, busyChance: 0.2, night: 0.42 },
    /** The great recesses cut into a face: how far apart they may stand, across and up, and the share of places that have one. */
    recess: { across: 15, up: 29, chance: 0.16 },
    /** How many beams and decks carry a seam of cold light under their lip. */
    seamChance: 0.16,
    /** How far apart the ribs under a deck or a beam run, and how wide they are. */
    rib: { spacing: 4, width: 1.1 },
    /** How far down from whatever stands out over it a face lies in its shadow, and how dark it is right under it. */
    overhang: { reach: 9, dark: 0.5 },
    /**
     * How the haze lies on it: its concrete is hidden by only `veil` of the haze that hides a wall, so there is mass behind
     * mass as far as can be made out, and its lights are dimmed by only `carry` of it, and spread over `spread` metres by the
     * time the concrete is gone. Of what a fog or a storm adds over `thins` a metre only `kept` lies on it, or none of it would ever be
     * seen in one.
     */
    haze: { veil: 0.44, carry: 0.34, spread: 1.2, thins: 0.02, kept: 0.4 },
    /**
     * **It is uncovered little by little** (`u_vastness`): how many times as thick that haze lies where the place begins and in its heart, and
     * what share of `shownTo` is looked through where it begins.
     */
    uncovered: { thick: [4.6, 0.92], shown: 0.42 },
    /**
     * **The light comes up out of the depths**: the haze burns `glow` times brighter by the time it lies `deep` metres under the
     * eye, and is down to `dim` of its light `high` metres over it. Mass stands against it nearly black.
     */
    abyss: { deep: 210, glow: 5.5, high: 170, dim: 0.28 },
    /** What of that light is the structure's own, and burns on through the night, as light in the haze `deep` metres down. */
    nightGlow: [0.013, 0.021, 0.025],
    /** How far the light of a strike reaches along the faces round it, in metres, and how strong it is on them and in the haze. */
    struck: { reach: 46, faces: 3.2, haze: 0.11 },
    /**
     * The lid, at world height `height`: its ribs and the lamps in it, in metres, how bright they burn, and how much light they shed on
     * what faces up and on the walls of the canyons, down to `deepest` of it `reach` metres under them.
     */
    lid: {
        height: 429,
        rib: 5,
        coffer: 12,
        bank: 15,
        burns: 2.6,
        onTops: 0.42,
        onWalls: 0.13,
        reach: 430,
        deepest: 0.3,
    },
    /** The lamps under a beam: the share of beams with any, half their width, how bright they are, and how much light they shed. */
    trough: { chance: 0.7, half: 0.55, burns: 3.2, sheds: 2.6, along: 20, cold: 0.6 },
    /**
     * The sheets of rain out over the drop, each so many metres `off` and of so many streaks round the eye: how fast it falls, how far apart
     * and how long the streaks of one line are, in metres, and how much brighter than the haze.
     */
    rain: {
        sheets: [
            { off: 17, streaks: 760 },
            { off: 48, streaks: 1250 },
        ],
        speed: 21,
        apart: [7, 15],
        long: 0.16,
        bright: 0.55,
    },
    /** How far off anything of it is looked for, in metres: ahead, and so much further straight up. */
    shownTo: { ahead: 400, overhead: 80 },
    cells: 24,
} as const;

/** The cold light of the structure's windows and seams, and the lamplight of the few who live in it. */
const coldLight = vec3(0.78, 0.88, 1);
const lampLight = vec3(1, 0.7, 0.4);

/** The light of a window whose roll is `roll`: cold for nearly all. */
const lightOf = (roll: Node<'float'>) => select(roll.lessThan(0.86), coldLight, lampLight);

/** The red light at the tip of an aerial. */
const beaconLight = vec3(1, 0.035, 0.015);

/** How much of the light on it bare concrete gives back. */
const concrete = 0.3;

/** What a ray met. */
const parts = { deck: 0, tower: 1, beam: 2, beamAlongZ: 2.5, mast: 3 } as const;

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

/**
 * The roll of the beam along one row of towers in one storey, which has one where it is under `beam.chance`: none along a canyon, where no
 * tower would hold it up.
 */
const beamRoll = (row: Node<'float'>, level: Node<'float'>, alongX: Node<'bool'>) =>
    select(
        fract(row.mul(0.381966).add(select(alongX, 0.57, 0.13))).greaterThan(structureBeyondConfig.tower.canyons),
        hash13(vec3(row, level.mul(2.3), select(alongX, 51.3, 67.9))),
        float(1),
    );

/** The trough of lamps under that beam: how high over the foot of its storey it hangs, and its light, black where there is none. */
const troughOf = (row: Node<'float'>, level: Node<'float'>, alongX: Node<'bool'>) => {
    const { beam, trough } = structureBeyondConfig;
    const first = beamRoll(row, level, alongX).div(beam.chance).toVar();
    const tone = select(fract(first.mul(23.7)).lessThan(trough.cold), coldLight, lampLight);
    return {
        low: mix(beam.height[0], beam.height[1], rollsOf(first).z),
        light: select(first.lessThan(trough.chance), tone, vec3(0)),
    };
};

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
        const roll = beamRoll(row, bay.y, bool(alongX)).toVar();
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
                alongX ? parts.beam : parts.beamAlongZ,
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
            const line = mastLine(alongX ? bay.z : bay.x, alongX);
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

/** Where across its bay a mast runs, in the structure's frame: all of one tower's that point the same way stand in one line over each other. */
const mastLine = (row: Node<'float'>, alongX: boolean) =>
    fract(row.mul(0.618034).add(alongX ? 0.31 : 0.74))
        .sub(0.5)
        .mul(structureBeyondConfig.mast.strays)
        .add(row.add(0.5).mul(structureBeyondConfig.span));

/** What hangs over the canyons before whatever stands behind it: how far along the ray, how much of a pixel it covers, and its red light. */
type Wires = { distance: Node<'float'>; cover: Node<'float'>; light: Node<'float'> };

/**
 * The cables and the aerials over the two canyons a room looks out along. Each bay of a canyon has one upright plane they all hang in, across
 * it, so a ray need only be tried where it passes through the nearest few of those planes. `until` is where the ray ends.
 */
const wiresBefore = (
    { origin, ray, started, well }: Record<'origin' | 'ray' | 'well', Node<'vec3'>> & { started: Node<'float'> },
    until: Node<'float'>,
    seconds: Node<'float'>,
): Wires => {
    const { span, storey, cable, mast, aerial } = structureBeyondConfig;
    const found = { distance: float(1e9).toVar(), cover: float(0).toVar(), light: float(0).toVar() };
    const tryPlane = (alongX: boolean, bays: number) => {
        const [ahead, column, row] = alongX ? [ray.z, well.y, well.x] : [ray.x, well.x, well.y];
        const way = select(ahead.greaterThan(0), 1, -1);
        const canyon = column.add(way.mul(bays)).toVar();
        const distance = mastLine(canyon, alongX)
            .sub(alongX ? origin.z : origin.x)
            .div(ahead)
            .toVar();
        const at = origin.add(ray.mul(distance)).toVar();
        // Across the canyon, from the middle of the towers on one side, at 0, to the middle of those on the other, at 1.
        const beside = (alongX ? at.x : at.z).toVar();
        const share = beside.div(span).sub(row).add(0.5).div(2).toVar();
        const isBefore = distance.lessThan(until).and(found.cover.lessThan(0.5));
        If(isBefore.and(share.greaterThan(0.12)).and(share.lessThan(0.88)), () => {
            const level = floor(at.y.div(storey)).toVar();
            const over = at.y.sub(level.mul(storey)).toVar();
            const pixel = distance.add(started).mul(1.45).div(screenSize.y).max(0.01).toVar();
            const coverOf = (off: Node<'float'>, half: Node<'float'>) =>
                clamp(half.sub(off).div(pixel).add(0.5), 0, 1).mul(min(half.mul(2).div(pixel), 1));
            const columnOf = (place: Node<'float'>) => (alongX ? vec2(place, canyon) : vec2(canyon, place));
            const [isLeft, isRight] = [-1, 1].map((side) => hasTower(columnOf(row.add(side)), well).toVar());
            const cover = float(0).toVar();
            const roll = hash13(vec3(canyon, level.mul(2.7).add(alongX ? 5.1 : 71.7), row)).toVar();
            If(roll.lessThan(cable.chance).and(isLeft).and(isRight), () => {
                const rolls = rollsOf(roll.div(cable.chance)).toVar();
                const hangs = share.mul(share.oneMinus()).mul(4).toVar();
                const sag = mix(cable.sag[0], cable.sag[1], rolls.y).toVar();
                const fast = mix(cable.height[0], cable.height[1], rolls.z).sub(over).toVar();
                const half = mix(cable.half[0], cable.half[1], rolls.w);
                const slope = share.mul(-2).add(1).mul(sag).mul(2).div(span);
                const steep = sqrt(slope.mul(slope).add(1)).toVar();
                for (const deeper of cable.strands)
                    cover.assign(max(cover, coverOf(abs(fast.sub(hangs.mul(sag).mul(deeper))).div(steep), half)));
            });
            // The mast of the tower on the one side or the other that points out here, and the aerial at the end of it.
            const points = fract(canyon.mul(0.5)).greaterThan(0.25).select(1, -1).toVar();
            const root = columnOf(row.sub(points)).toVar();
            const rooted = hash13(vec3(root.x, level.mul(3.1).add(alongX ? 17.9 : 33.1), root.y)).toVar();
            If(rooted.lessThan(mast.chance).and(select(points.greaterThan(0), isLeft, isRight)), () => {
                const rolls = rollsOf(rooted.div(mast.chance)).toVar();
                const side = select(points.greaterThan(0), row, row.add(1)).mul(span);
                const aside = beside.sub(side.add(points.mul(mix(mast.reach[0], mast.reach[1], rolls.y)))).toVar();
                const foot = mix(mast.height[0], mast.height[1], rolls.z).toVar();
                const top = min(foot.add(aerial.up), storey - 1);
                const isUpright = over.greaterThan(foot.sub(aerial.under)).and(over.lessThan(top));
                cover.assign(max(cover, select(isUpright, coverOf(abs(aside), float(aerial.thick)), float(0))));
                const off = aside.mul(aside).add(over.sub(top).mul(over.sub(top)));
                const pulse = sin(seconds.mul(1.9).add(rolls.w.mul(6.3)))
                    .mul(3)
                    .add(0.6)
                    .clamp(0.05, 1);
                found.light.addAssign(
                    float(aerial.tip)
                        .div(off.add(pixel.mul(pixel)).add(0.03))
                        .mul(pulse),
                );
            });
            found.distance.assign(select(cover.greaterThan(found.cover), distance, found.distance));
            found.cover.assign(max(cover, found.cover));
        });
    };
    If(well.z.greaterThan(0.5), () => {
        for (const alongX of [true, false])
            for (let bays = 1; bays <= structureBeyondConfig.cable.bays; bays++) tryPlane(alongX, bays);
    });
    return found;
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
    /** How far along the ray the lid closes it. */
    lid: Node<'float'>;
    /** How much of the whole reach is looked through, from 0 to 1. */
    shown: Node<'float'>;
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
    const ends = min(
        max(ray.y, 0).mul(shownTo.overhead).add(shownTo.ahead).mul(way.shown).div(squarely).sub(way.started),
        way.lid,
    ).toVar();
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

/** How a face is seen: how wide a pixel is on it and its light by the time it is through the haze, in metres, and how far it is night. */
type SeenFrom = { footprint: Node<'float'>; spread: Node<'float'>; night: Node<'float'> };

/**
 * An upright face at `point`, `across` it, laid in courses: plain cast between its joints, rounded ribs like a stack of slabs,
 * and rows of small windows, a few of them strung with light; and here and there a recess as tall as a building. Returns how
 * much of the haze's light it gives back and the light it gives off, `spread` metres wide by the time it is through the haze.
 */
const castFace = (
    point: Node<'vec3'>,
    across: Node<'float'>,
    column: Node<'float'>,
    { footprint, spread, night }: SeenFrom,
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
    const isBusy = hash13(vec3(row, column, 5.5)).lessThan(mix(window.busyChance, window.night, night));
    const isLit = isWindows.and(isBusy).and(roll.lessThan(window.busy));
    const strength = fract(roll.mul(97)).mul(0.9).add(0.35);
    const tone = mix(0.82, 1.12, hash13(vec3(floor(row.div(10)), column, 2.2)));
    const relief = select(isRibbed, ribs, select(isWindows, paneOf(footprint).mul(-0.45).add(1), float(1)));
    const wall = tone.mul(relief).mul(joints.mul(-0.16).add(1));
    // Milky glass, lit from far behind, each pane as bright as whatever burns there.
    const isGlass = kind.greaterThan(1 - course.glass);
    const glass = vec3(0).toVar();
    If(isGlass, () => {
        const pane = hash13(vec3(floor(across.div(7.5)), row, column.add(4.4)));
        const bar = max(joints, band(fract(across.div(1.875)).mul(1.875), 0, 0.12, footprint));
        glass.assign(coldLight.mul(pane.mul(0.03).add(0.05)).mul(bar.oneMinus()));
    });
    return {
        shade: mix(wall, tone.mul(0.34), cut),
        glow: lightOf(hash13(vec3(floor(row.div(6)), column, 3.7)))
            .mul(select(isLit, paneOf(max(footprint, spread)).mul(strength), float(0)))
            .mul(1.5)
            .add(glass)
            .mul(cut.oneMinus()),
    };
};

/**
 * The face of the structure at `point`: how much of the haze's light its concrete gives back (`shade`) and the light it
 * gives off (`glow`). The light comes from under it, and a little from one side, so its tops are the darkest of it.
 */
const faceOf = (point: Node<'vec3'>, normal: Node<'vec3'>, at: StructureHit, seen: SeenFrom) => {
    const { storey, deck, seamChance, rib, overhang } = structureBeyondConfig;
    const { part, bay } = at;
    const { footprint } = seen;
    const level = abs(normal.y).greaterThan(0.5);
    const across = select(abs(normal.x).greaterThan(0.5), point.z, point.x).toVar();
    const column = bay.x.add(bay.z.mul(17)).add(part.mul(5.3)).toVar();
    const cast = castFace(point, across, column, seen);
    const height = point.y.add(deck.thickness).sub(bay.y.mul(storey)).toVar();
    const onMast = part.greaterThanEqual(parts.mast);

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
        /** How much of a lamp's light it gives back, against plain concrete. */
        relief: select(level.or(onMast), float(0.8), cast.shade),
        shade: light.mul(select(onMast, float(0.5), select(level, levelShade, upRight))),
        glow: select(level.or(onMast), vec3(0), cast.glow.add(coldLight.mul(seam.mul(1.5)))),
    };
};

/**
 * How brightly the haze burns at `height`, against its own light at the eye, as far as it is `day`: see `abyss`. The great lamps light it from
 * over the eye while they burn.
 */
const burnsAt = (height: Node<'float'>, day: Node<'float'>) => {
    const { deep, glow, high, dim } = structureBeyondConfig.abyss;
    const over = height.sub(cameraPosition.y).toVar();
    const depth = clamp(over.div(-deep), 0, 1);
    return mix(1, glow, depth.mul(depth).mul(depth.mul(-2).add(3))).mul(
        mix(1, mix(dim, 0.8, day), clamp(over.div(high), 0, 1)),
    );
};

/** The light of the great lamps as the hour has it, and as much of it as the weather under them lets down. */
const lampsOverhead = (shared: SharedUniforms) =>
    coldLight.mul(mix(shared.u_hourSun, vec3(dot(shared.u_hourSun, vec3(0.3, 0.55, 0.15))), 0.3));
const lampsLetDown = (shared: SharedUniforms) =>
    lampsOverhead(shared).mul(mix(1, clamp(shared.u_weatherAir.y, 0, 1), 0.75));

/** The lid at `point`: its ribs and coffers, as how much of the haze's light they give back, and the banks of lamps over the canyons. */
const lidOver = (shared: SharedUniforms, point: Node<'vec3'>, well: Node<'vec3'>, footprint: Node<'float'>) => {
    const { span, lid } = structureBeyondConfig;
    const bay = floor(point.xz.div(span)).toVar();
    const inside = fract(point.xz.div(span)).mul(span).toVar();
    const ribAcross = (at: Node<'float'>, every: number, wide: number) =>
        band(fract(at.div(every)).mul(every), 0, wide, footprint);
    const great = max(ribAcross(inside.x, span, lid.rib), ribAcross(inside.y, span, lid.rib));
    const small = max(ribAcross(inside.x, lid.coffer, 1.2), ribAcross(inside.y, lid.coffer, 1.2));
    const off = abs(inside.sub((span + lid.rib) / 2)).toVar();
    // A bank is rows of tubes, each in a tray of its own.
    const bank = band(off.x, 0, lid.bank, footprint).mul(band(off.y, 0, lid.bank, footprint));
    const tubes = band(fract(point.x.div(3)).mul(3), 0, 1.7, footprint);
    const isOpen = hasTower(bay, well).not();
    return {
        shade: max(great.mul(0.5), small.mul(0.2)).add(0.1),
        glow: select(isOpen, lampsOverhead(shared).mul(bank.mul(tubes).mul(lid.burns)), vec3(0)),
    };
};

/**
 * The lamplight on a face at `point`, from where it can be seen to come: from the lid, on what faces up and on walls that stand on a canyon;
 * and from the troughs under the beams that run into that very wall, in a pool under each.
 */
const lampsOn = (
    shared: SharedUniforms,
    point: Node<'vec3'>,
    normal: Node<'vec3'>,
    { bay, well }: { bay: Node<'vec3'>; well: Node<'vec3'> },
) => {
    const { span, storey, lid, trough, deck } = structureBeyondConfig;
    const light = vec3(0).toVar();
    const under = clamp(float(lid.height).sub(point.y).div(lid.reach), 0, 1);
    const fallen = lampsLetDown(shared)
        .mul(mix(1, lid.deepest, under))
        .toVar();
    If(normal.y.greaterThan(0.5), () => {
        light.assign(fallen.mul(lid.onTops));
    }).ElseIf(normal.y.greaterThan(-0.5), () => {
        const facesX = abs(normal.x).greaterThan(0.5);
        const before = floor(point.xz.add(normal.xz.mul(span * 0.45)).div(span));
        light.assign(select(hasTower(before, well), vec3(0), fallen.mul(lid.onWalls)));
        const beside = select(facesX, point.z, point.x).toVar();
        const row = select(facesX, bay.z, bay.x).toVar();
        const aside = beside.sub(row.add(0.5).mul(span)).toVar();
        const isPast = abs(row.sub(select(facesX, well.y, well.x))).greaterThan(well.z.add(0.5));
        for (const storeysUp of [0, 1]) {
            const level = bay.y.add(storeysUp);
            const { low, light: tone } = troughOf(row, level, facesX);
            const drop = level.mul(storey).add(low).sub(deck.thickness).sub(point.y).toVar();
            const far = sqrt(aside.mul(aside).add(drop.mul(drop)))
                .max(1.2)
                .toVar();
            // A line of light that runs straight out of the wall, as much of it as spans the gap before it.
            const shed = float(1)
                .div(far)
                .sub(float(1).div(sqrt(far.mul(far).add(trough.along ** 2))));
            const lit = select(drop.greaterThan(0).and(isPast), shed.mul(trough.sheds), float(0));
            light.addAssign(tone.mul(lit));
        }
    });
    return light;
};

/** The lamps themselves, on the underside of the beam of `bay` that runs along x or along z, at `point`. */
const troughUnder = (point: Node<'vec3'>, bay: Node<'vec3'>, alongX: Node<'bool'>, footprint: Node<'float'>) => {
    const { span, trough } = structureBeyondConfig;
    const inside = abs(point.xz.sub(bay.xz.add(0.5).mul(span)));
    const { light } = troughOf(select(alongX, bay.z, bay.x), bay.y, alongX);
    return light.mul(band(select(alongX, inside.y, inside.x), 0, trough.half, footprint).mul(trough.burns));
};

/** The light of the haze at `height` from what burns in the depths whatever the hour, as far as it is `night`. */
const ownLightAt = (height: Node<'float'>, night: Node<'float'>) => {
    const { nightGlow, abyss } = structureBeyondConfig;
    const depth = clamp(cameraPosition.y.sub(height).div(abyss.deep).add(0.22), 0, 1);
    return vec3(...nightGlow)
        .mul(depth.mul(depth).mul(5).add(0.12))
        .mul(night);
};

/**
 * What a strike of lightning lights along `direction`, where the structure stands `seen` metres off, `air` its haze before that: the faces
 * turned to it, the haze round it, and its bolt, before whatever stands behind it. Nothing between strikes.
 */
const struckLight = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    { point, normal, seen, clear }: Record<'point' | 'normal', Node<'vec3'>> & Record<'seen' | 'clear', Node<'float'>>,
) => {
    const { reach, faces, haze } = structureBeyondConfig.struck;
    const { u_weatherFlash, u_struck } = shared;
    const light = vec3(0).toVar();
    If(u_weatherFlash.w.greaterThan(0.004), () => {
        // By night the eye is open wide, and would be blinded.
        const flash = lightningColor
            .mul(u_weatherFlash.w)
            .mul(mix(0.3, 1, clamp(shared.u_hourFill.g, 0, 1)))
            .toVar();
        const toward = towardStrike(shared, direction).toVar();
        const round = toward.mul(toward).toVar();
        light.assign(flash.mul(round.mul(round).add(0.14)).mul(clear.oneMinus()).mul(haze));
        If(u_struck.w.greaterThan(0), () => {
            const away = u_struck.xyz.sub(point).toVar();
            const far = dot(away, away).toVar();
            const facing = max(dot(normal, away.div(sqrt(far.add(1)))), 0);
            light.addAssign(
                flash
                    .mul(facing.add(0.08))
                    .mul(faces)
                    .div(far.div(reach * reach).add(1))
                    .mul(0.12)
                    .mul(clear),
            );
            // It shows before what stands further off than it, and behind what stands nearer.
            const across = seen.mul(sqrt(dot(direction.xz, direction.xz)));
            light.addAssign(
                lightningColor
                    .mul(boltIn(shared, direction))
                    .mul(smoothstep(-2, 0, across.sub(u_struck.w)))
                    .mul(exp(u_struck.w.mul(-0.004)))
                    .mul(0.35),
            );
        });
    });
    return light;
};

/** How much brighter the rain falling over the drop makes the air along `direction`, before what stands `seen` metres off. */
const rainOver = (shared: SharedUniforms, direction: Node<'vec3'>, seen: Node<'float'>) => {
    const { sheets, speed, apart, long, bright } = structureBeyondConfig.rain;
    const light = float(0).toVar();
    If(shared.u_weather.z.greaterThan(0.01), () => {
        const level = max(sqrt(dot(direction.xz, direction.xz)), 0.05).toVar();
        const round = atan(direction.x, direction.z)
            .div(2 * Math.PI)
            .add(0.5)
            .toVar();
        for (const { off, streaks } of sheets) {
            const line = round.mul(streaks).toVar();
            const roll = hash13(vec3(floor(line), off, 7.7)).toVar();
            const gap = mix(apart[0], apart[1], roll);
            const fall = direction.y.div(level).mul(off).add(shared.u_time.mul(speed)).add(roll.mul(911)).div(gap);
            const streak = smoothstep(long, 0, fract(fall)).mul(fract(roll.mul(37.3)));
            const thin = abs(fract(line).sub(0.5)).mul(-2).add(1);
            light.addAssign(streak.mul(thin).mul(seen.mul(level).greaterThan(off).select(1, 0)));
        }
        // Straight up and down the lines would all run together.
        light.mulAssign(shared.u_weather.z.mul(bright).mul(smoothstep(0.1, 0.45, level)));
    });
    return light;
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
        const { deck, shownTo, haze: passing, uncovered } = structureBeyondConfig;
        const result = vec4(0).toVar();
        If(airAt(cameraPosition.xz.add(direction.xz.mul(60)), 3).r.greaterThan(0.002), () => {
            const begun = started.toVar();
            const night = clamp(shared.u_hourFill.g.oneMinus(), 0, 1).toVar();
            const vastness = shared.u_vastness;
            const day = max(shared.u_openSun.g, 0).min(1).toVar();
            // The structure's own frame, lifted so that the deck of the ground storey tops out at the floor.
            const origin = cameraPosition
                .add(direction.mul(begun))
                .add(vec3(0, deck.thickness, 0))
                .toVar();
            const from = well.toVar();
            const lid = select(
                direction.y.greaterThan(0.01),
                float(structureBeyondConfig.lid.height).sub(cameraPosition.y).div(max(direction.y, 0.01)),
                float(1e9),
            ).toVar();
            const at = crossBays({
                origin,
                ray: direction.add(1e-6).toVar(),
                started: begun,
                well: from,
                lid: lid.sub(begun),
                shown: mix(uncovered.shown, 1, vastness),
            });
            const met = at.hit.x.add(begun).toVar();
            const isLid = lid
                .lessThan(met)
                .and(lid.lessThan(shownTo.ahead * 1.9))
                .toVar();
            const isMet = at.hit.x.lessThan(1e8).or(isLid).toVar();
            const distance = select(isLid, lid, select(isMet, met, float(shownTo.ahead))).toVar();
            const point = cameraPosition.add(direction.mul(distance)).toVar();
            const normal = select(isLid, vec3(0, -1, 0), at.hit.yzw).toVar();
            const thick = airAt(point.xz, 0).toVar();
            const lying = min(thick.a, passing.thins).add(max(thick.a.sub(passing.thins), 0).mul(passing.kept));
            const haze = vec4(thick.rgb, lying.mul(mix(...uncovered.thick, vastness))).toVar();
            const open = haze.rgb.mul(hazeTint).toVar();
            const airOver = (height: Node<'float'>) => open.mul(burnsAt(height, day)).add(ownLightAt(height, night));
            const air = airOver(point.y).toVar();
            const colour = air.toVar();
            const clear = float(0).toVar();
            If(isMet, () => {
                // How wide a pixel is where the ray lands, so far detail blurs into a glimmer, not a flicker.
                const slant = max(abs(dot(normal, direction)), 0.2);
                const footprint = distance.mul(1.45).div(screenSize.y).div(slant);
                clear.assign(clearThrough(shared, distance, point.y, haze.a.mul(passing.veil)));
                const carried = clearThrough(shared, distance, point.y, haze.a.mul(passing.carry)).toVar();
                const veiled = clear.oneMinus().toVar();
                const spread = veiled.mul(passing.spread);
                const shade = float(0).toVar();
                const glow = vec3(0).toVar();
                const lamps = vec3(0).toVar();
                If(isLid, () => {
                    const over = lidOver(shared, point, from, max(footprint, spread));
                    shade.assign(over.shade);
                    glow.assign(over.glow);
                }).Else(() => {
                    const face = faceOf(point, normal, at, { footprint, spread, night });
                    shade.assign(face.shade);
                    glow.assign(face.glow);
                    lamps.assign(lampsOn(shared, point, normal, { bay: at.bay, well: from }).mul(face.relief));
                    const isBeam = at.part.greaterThan(1.5).and(at.part.lessThan(2.75));
                    If(normal.y.lessThan(-0.5).and(isBeam), () => {
                        glow.addAssign(troughUnder(point, at.bay, at.part.lessThan(2.25), max(footprint, spread)));
                    });
                });
                // Concrete takes only some of the light that burns far under it.
                const lit = open
                    .mul(mix(1, burnsAt(point.y, day), 0.5))
                    .add(ownLightAt(point.y, night))
                    .mul(shade)
                    .add(lamps.mul(concrete));
                colour.assign(lit.mul(clear).add(air.mul(veiled)).add(glow.mul(carried)));
            });
            colour.addAssign(struckLight(shared, direction, { point, normal, seen: distance, clear }));
            colour.addAssign(air.mul(rainOver(shared, direction, distance)));
            const wires = wiresBefore(
                { origin, ray: direction, started: begun, well: from },
                distance.sub(begun),
                shared.u_time,
            );
            If(wires.cover.add(wires.light).greaterThan(0.001), () => {
                const hung = min(wires.distance, distance).add(begun).toVar();
                const height = cameraPosition.y.add(direction.y.mul(hung)).toVar();
                const veiled = clearThrough(shared, hung, height, haze.a.mul(passing.veil)).oneMinus();
                colour.assign(mix(colour, airOver(height).mul(veiled.mul(0.96).add(0.02)), wires.cover));
                colour.addAssign(beaconLight.mul(min(wires.light, 3)));
            });
            result.assign(vec4(colour, clamp(airAt(point.xz, 3).r, 0, 1)));
        });
        return result;
    })();
