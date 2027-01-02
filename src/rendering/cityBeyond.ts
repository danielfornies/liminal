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
    normalize,
    screenSize,
    select,
    sin,
    smoothstep,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { hash13 } from '../materials/volumeMaterial';
import { band, boxHit, lumps, nearer, walkCells } from './rayStructure';
import { clearThrough, skyAir } from './skyAir';

/**
 * The city without end that stands over the neon rain's roofs, in metres. The world is cut into lots `span` square and,
 * from `foot` over the land up, into tiers `tier` high, so nothing of it ever comes down to where someone walks. Further
 * off than `near`, past the last block that is built, its towers go down to the ground too. A ray crosses at most `cells`
 * lots.
 */
const cityBeyondConfig = {
    span: 58,
    tier: 62,
    foot: 46,
    near: 128,
    cells: 24,
    /**
     * The share of lots with a tower, how wide a tier of one is, the share that never end, and how many tiers the rest
     * have. Every tier is a width of its own a little off the last one's axis, so a tower looks stacked, not drawn up.
     */
    tower: { chance: 0.74, width: [26, 51], sway: 0.4, endless: 0.5, tiers: [1, 6], canyons: 0.22 },
    /**
     * Megablocks: the share of districts of `lots` by `lots` with one over them, how many tiers up it may lie, and the
     * share of its lots left open as wells. Under one, fewer lots have a tower, and those are its legs.
     */
    megablock: { chance: 0.42, lots: 3, tiers: [1, 2], well: 0.2, legs: 0.42, podChance: 0.5 },
    /** Skyways, boxes slung through a run of `run` lots at one height, tower to tower. */
    skyway: { chance: 0.3, run: 3, high: 5, wide: 7 },
    storey: 2.9,
    /** How far apart windows are, the share lit on most floors, the share on a floor still at work and how many of those there are, and the share of towers whose windows are cold. */
    window: { pitch: 1.7, lit: 0.055, busy: 0.82, busyChance: 0.1, cold: 0.68 },
    /** Signs of characters in no alphabet up a tower's face, and pictures as big as houses, and the share of faces with each. */
    script: { chance: 0.27, wide: 6.2, pitch: 7.2 },
    picture: { chance: 0.2, wide: [18, 40], tall: [22, 50], shines: 1.25 },
    /** What those pictures are made of: lamps `dot` apart, in panels `panel` across with a dark joint between. */
    screen: { dot: 0.62, panel: 5, joint: 0.22 },
    /** The share of tiers edged with a line of neon at their corners, and under their foot. */
    edges: { corner: 0.08, rim: 0.12 },
    /** Under a megablock: how far apart its ribs lie, the share of the lines along them lit, and of its bays with a light in. */
    belly: { rib: 7.5, lineChance: 0.1, bayChance: 0.012, pictureLot: 74, pictureChance: 0.4 },
    /** What share of the haze veils the concrete, and what share the lights, which carry further and spread as they go. */
    haze: { body: 0.4, lights: 0.24, spread: 1.1, aura: 0.2 },
    /**
     * **The air is lit from the streets**: it burns `low` times the haze's own light down among the towers and is gone `high` metres up, paler or dimmer
     * from quarter to quarter, `quarter` metres across, and the concrete has sunk into it `sinks` metres off, hardly at all near by.
     */
    glow: { low: 2.1, high: 250, over: 0.2, quarter: 210, sinks: 330 },
    /** Searchlights that sweep the haze: how far apart they stand, the share of places with one, how wide a beam is, and how bright. */
    beams: { apart: 190, chance: 0.6, half: 3.4, opens: 0.035, bright: 0.09, reach: 620 },
} as const;

/** How far off the air is taken to end where nothing stands, in metres. */
const nowhere = 700;

const lamplight = vec3(1, 0.62, 0.3);
const officeLight = vec3(0.66, 0.86, 1);

/** One of the city's neons, by a roll from 0 to 1. */
export const neonOf = (roll: Node<'float'>): Node<'vec3'> =>
    select(
        roll.lessThan(0.27),
        vec3(1, 0.1, 0.42),
        select(
            roll.lessThan(0.54),
            vec3(0.06, 0.78, 1),
            select(
                roll.lessThan(0.7),
                vec3(1, 0.42, 0.08),
                select(
                    roll.lessThan(0.84),
                    vec3(0.5, 0.16, 1),
                    select(roll.lessThan(0.93), vec3(1, 0.07, 0.05), vec3(0.12, 1, 0.42)),
                ),
            ),
        ),
    );

/** The district a lot lies in, and in which tier a megablock lies over it: -9 where none does. */
const megablockOver = (lot: Node<'vec3'>) => {
    const { chance, lots, tiers } = cityBeyondConfig.megablock;
    const district = floor(vec2(lot.x, lot.z).div(lots));
    const roll = hash13(vec3(district, 5.7)).toVar();
    return select(
        roll.lessThan(chance),
        select(roll.lessThan(chance * 0.6), float(tiers[0]), float(tiers[1])),
        float(-9),
    );
};

/** What a ray met: how far along it and the face's normal, the lot, and the corners of the box. */
type CityHit = {
    hit: Node<'vec4'>;
    lot: Node<'vec3'>;
    low: Node<'vec3'>;
    high: Node<'vec3'>;
};

/** The tier `lot.y` of the tower on a lot: its lowest corner and its highest. */
const tierOf = (lot: Node<'vec3'>, corner: Node<'vec3'>) => {
    const { span, tier, tower } = cityBeyondConfig;
    const wide = vec2(hash13(lot.add(vec3(0.3, 7.1, 2.9))), hash13(lot.add(vec3(6.2, 1.4, 0.8))));
    const width = mix(vec2(tower.width[0]), vec2(tower.width[1]), wide).toVar();
    const off = vec2(hash13(lot.add(vec3(3.7, 0.9, 5.1))), hash13(lot.add(vec3(8.8, 4.6, 1.7))))
        .sub(0.5)
        .mul(vec2(span).sub(width))
        .mul(tower.sway);
    const from = vec2(span).sub(width).mul(0.5).add(off).toVar();
    const low = corner.add(vec3(from.x, 0, from.y));
    return { low, high: low.add(vec3(width.x, tier, width.y)) };
};

/**
 * What else a lot holds at the tier `lot.y`: a pod hung from the megablock that lies `over` that tier, or a stretch of a
 * skyway that runs on through a few lots at one height.
 */
const slungIn = (lot: Node<'vec3'>, corner: Node<'vec3'>, over: Node<'float'>) => {
    const { span, tier, megablock, skyway } = cityBeyondConfig;
    const hangs = lot.y.equal(over.sub(1)).and(hash13(lot.add(2.6)).lessThan(megablock.podChance));
    const line = vec3(floor(lot.x.div(skyway.run)), lot.y.add(0.37), lot.z);
    const runs = lot.y.greaterThanEqual(0).and(lot.y.notEqual(over)).and(hash13(line).lessThan(skyway.chance));
    const at = vec2(hash13(line.add(4.4)), hash13(line.add(7.9)));
    const podLow = vec3(
        at.x.mul(0.4).add(0.1).mul(span),
        mix(tier * 0.58, tier * 0.86, at.y),
        at.y.mul(0.35).add(0.12).mul(span),
    );
    const podHigh = podLow.add(vec3(mix(9, 22, at.y), tier, mix(9, 20, at.x)));
    const wayLow = vec3(0, mix(tier * 0.12, tier * 0.8, at.x), mix(span * 0.38, span * 0.52, at.y));
    const wayHigh = wayLow.add(vec3(span, skyway.high, skyway.wide));
    const otherLow = corner.add(select(hangs, podLow, wayLow)).toVar();
    const otherHigh = corner.add(select(hangs, vec3(podHigh.x, tier, podHigh.z), wayHigh)).toVar();
    return { low: otherLow, high: otherHigh, there: hangs.or(runs) };
};

/**
 * Walks a ray through the lots and stops at the first face of a tower, a megablock or a skyway. `begin` is how far along
 * it the city starts, and `origin` the eye in the city's frame, whose height 0 is the foot of its lowest tier.
 */
const crossLots = (origin: Node<'vec3'>, ray: Node<'vec3'>, begin: Node<'float'>): CityHit => {
    const { span, tier, cells, near, tower, megablock } = cityBeyondConfig;
    const start = origin.add(ray.mul(begin)).toVar();
    const found: CityHit = {
        hit: vec4(1e9, 0, 0, 0).toVar(),
        lot: vec3(0).toVar(),
        low: vec3(0).toVar(),
        high: vec3(0).toVar(),
    };
    walkCells({ origin: start, ray, size: vec3(span, tier, span), cells }, (lot, corner, inverse, leaves) => {
        const over = megablockOver(lot).toVar();
        const column = hash13(vec3(lot.x, 3.3, lot.z)).toVar();
        const built = hash13(vec3(lot.z, 9.1, lot.x)).toVar();
        const tiers = mix(tower.tiers[0], tower.tiers[1] + 1, fract(built.mul(19.7)));
        const isLeg = lot.y.lessThan(over);
        // Whole rows stand empty from end to end, in steps of the golden ratio, so there is always somewhere the eye goes on between them.
        const rows = fract(lot.xz.mul(0.381966).add(vec2(0.29, 0.71)));
        const isCanyon = min(rows.x, rows.y).lessThan(tower.canyons);
        const stands = select(isLeg, column.lessThan(megablock.legs), column.lessThan(tower.chance))
            .and(built.lessThan(tower.endless).or(lot.y.lessThan(floor(tiers))))
            .and(lot.y.greaterThanEqual(0).or(leaves.add(begin).greaterThan(near)))
            .and(isCanyon.not());
        const isMegablock = lot.y
            .equal(over)
            .and(hash13(vec3(lot.x, 6.4, lot.z)).greaterThan(megablock.well))
            .and(isCanyon.not())
            .toVar();
        const own = tierOf(lot, corner);
        const low = select(isMegablock, corner, own.low).toVar();
        const high = select(isMegablock, corner.add(vec3(span, tier, span)), own.high).toVar();
        const body = boxHit(start, inverse, low, high).toVar();
        body.x.assign(select(isMegablock.or(stands), body.x, float(1e9)));

        const slung = slungIn(lot, corner, over);
        const other = boxHit(start, inverse, slung.low, slung.high).toVar();
        other.x.assign(select(slung.there, other.x, float(1e9)));

        const nearest = nearer(body, other).toVar();
        If(nearest.x.lessThanEqual(leaves.add(0.01)), () => {
            const isBody = body.x.lessThan(other.x);
            found.hit.assign(vec4(max(nearest.x, 0).add(begin), nearest.yzw));
            found.lot.assign(select(isBody, lot, lot.add(vec3(0.5, 0.25, 0.5))));
            found.low.assign(select(isBody, low, slung.low));
            found.high.assign(select(isBody, high, slung.high));
            Break();
        });
    });
    return found;
};

/** How far `point` lies outside a rectangle about the origin reaching `half` either way: 0 within it. */
const outside = (point: Node<'vec2'>, half: Node<'vec2'>) => length(max(abs(point).sub(half), 0));

/** Whether a sign with this `roll` burns now: most hold, a few blink and a few stutter. */
const burning = (shared: SharedUniforms, roll: Node<'float'>): Node<'float'> => {
    const time = shared.u_time;
    const blinks = select(fract(time.mul(0.42).add(roll.mul(7))).lessThan(0.62), 1, 0.06);
    const stutters = select(hash13(vec3(floor(time.mul(9)), roll.mul(91), 0.5)).lessThan(0.2), 0.12, 1);
    return select(roll.lessThan(0.2), blinks, select(roll.greaterThan(0.93), stutters, float(1)));
};

/**
 * How much of a character in no alphabet covers `at`, a point from 0 to 1 across and up its cell: bars laid on a lattice
 * three wide and five high, whichever `key` picks. Too far off to read it is a block of even light.
 */
const character = (at: Node<'vec2'>, key: Node<'vec3'>, footprint: Node<'float'>): Node<'float'> => {
    const across = at.x.mul(5).sub(1).toVar();
    const up = at.y.mul(7).sub(1).toVar();
    const [column, row] = [floor(across).toVar(), floor(up).toVar()];
    const inside = across.greaterThan(0).and(across.lessThan(3)).and(up.greaterThan(0)).and(up.lessThan(5));
    const level = fract(row.mul(0.5))
        .lessThan(0.25)
        .and(hash13(key.add(vec3(0, row, 3.1))).lessThan(0.68));
    const upright = column
        .notEqual(1)
        .and(hash13(key.add(vec3(column.mul(2.3), floor(row.div(3)), 7.7))).lessThan(0.6));
    const drawn = select(inside.and(level.or(upright)), float(1), float(0));
    const block = select(inside, float(0.5), float(0));
    return mix(drawn, block, smoothstep(0.7, 2.4, footprint));
};

/** An eye, `at` from -1 to 1 across and up it, as how much of it is lit: it looks here and there, and blinks. */
const eyeArt = (time: Node<'float'>, at: Node<'vec2'>, roll: Node<'float'>, soft: Node<'float'>): Node<'float'> => {
    const beat = time.mul(0.11).add(roll.mul(31)).toVar();
    // Shut for a moment now and then, and never for long.
    const open = smoothstep(0, 0.02, abs(fract(beat).sub(0.5)))
        .mul(0.97)
        .add(0.03);
    const lid = at.x.mul(at.x).oneMinus().max(0).mul(0.52).mul(open).toVar();
    const off = abs(at.y);
    const white = smoothstep(soft.negate(), soft, lid.sub(off));
    const rim = smoothstep(soft.add(0.05), 0, abs(lid.sub(off))).mul(smoothstep(1.02, 0.97, abs(at.x)));
    // It looks at one thing and then at another.
    const look = floor(beat.mul(2.6));
    const [from, to] = [look, look.add(1)].map((when) =>
        hash13(vec3(when, roll.mul(40), 1.1))
            .sub(0.5)
            .mul(0.7),
    );
    const aside = mix(from, to, smoothstep(0, 0.06, fract(beat.mul(2.6))));
    const out = length(at.sub(vec2(aside, 0))).toVar();
    const iris = smoothstep(0.37, 0.37 - 0.06, out).mul(sin(out.mul(70)).mul(0.2).add(0.8));
    const pupil = smoothstep(0.17, 0.17 - 0.05, out);
    return rim.add(white.mul(iris.mul(0.9).add(0.1)).mul(pupil.oneMinus()));
};

/**
 * A picture as big as a house, `at` from -1 to 1 across and up it: an eye, rings that spread, a sun set in bars, levels that rise
 * and fall, or waves, in two neons, and never a word of anything.
 */
const pictureArt = (
    shared: SharedUniforms,
    at: Node<'vec2'>,
    roll: Node<'float'>,
    blur: Node<'float'>,
): Node<'vec3'> => {
    const time = shared.u_time;
    const [first, second] = [neonOf(fract(roll.mul(13.7))), neonOf(fract(roll.mul(29.3)))];
    const kind = fract(roll.mul(5.1));
    const out = length(at).toVar();
    const soft = max(blur, 0.06);
    const rings = smoothstep(soft.negate(), soft, sin(out.mul(15).sub(time.mul(0.9)))).mul(smoothstep(0.95, 0.85, out));
    const sunBars = smoothstep(
        soft.negate(),
        soft,
        sin(at.y.mul(at.y.add(1.6)).mul(11).add(time.mul(0.3)))
            .add(at.y.mul(1.4))
            .add(0.6),
    );
    const sun = smoothstep(0.74, 0.7, length(at.sub(vec2(0, 0.08)))).mul(sunBars);
    const bar = floor(at.x.mul(5));
    const high = sin(
        time
            .mul(
                hash13(vec3(bar, roll, 2))
                    .mul(1.6)
                    .add(0.5),
            )
            .add(bar.mul(2.1)),
    )
        .mul(0.55)
        .add(0.1);
    const levels = select(at.y.lessThan(high), smoothstep(0.1, 0.2, fract(at.x.mul(5))), float(0));
    const waves = smoothstep(
        0.1,
        soft.add(0.12),
        abs(sin(at.y.mul(8).add(sin(at.x.mul(4).add(time.mul(0.5))).mul(1.4)))),
    ).oneMinus();
    const drawn = select(
        kind.lessThan(0.3),
        eyeArt(time, at, roll, soft),
        select(
            kind.lessThan(0.46),
            rings,
            select(kind.lessThan(0.68), sun, select(kind.lessThan(0.87), levels, waves)),
        ),
    );
    const ground = second.mul(at.y.mul(0.5).add(0.5).mul(0.16).add(0.05));
    return mix(ground, mix(first, vec3(1), 0.12), drawn);
};

/** How a spot of the city looks: how much of the haze's light it gives back, the light it gives off, and the glow about its signs. */
type CityFace = { shade: Node<'float'>; glow: Node<'vec3'>; aura: Node<'vec3'> };

type Seen = { footprint: Node<'float'>; spread: Node<'float'> };

/** What a sign puts on a face: whether the point lies on it, its light there, and the glow it throws round it. */
type Sign = { on: Node<'bool'>; glow: Node<'vec3'>; aura: Node<'vec3'> };

/** How much of a picture's light comes through at `on`, in metres across its wall: round lamps in square panels, which run together from far off. */
const lampsOfScreen = (on: Node<'vec2'>, blur: Node<'float'>): Node<'float'> => {
    const { dot: pitch, panel, joint } = cityBeyondConfig.screen;
    const lamp = length(fract(on.div(pitch)).sub(0.5));
    const lamps = smoothstep(0.5, 0.3, lamp).mul(1.9);
    const inPanel = fract(on.div(panel)).mul(panel).toVar();
    const joints = max(band(inPanel.x, 0, joint, blur), band(inPanel.y, 0, joint, blur));
    return mix(lamps, 1, smoothstep(pitch * 0.25, pitch * 0.8, blur)).mul(joints.mul(-0.85).add(1));
};

/** A picture reaching `half` either way about a point `on` away, drawn by its `art` roll. */
const pictureSign = (
    shared: SharedUniforms,
    on: Node<'vec2'>,
    half: Node<'vec2'>,
    art: Node<'float'>,
    soft: Node<'float'>,
): Sign => {
    const away = outside(on, half).toVar();
    const burns = burning(shared, fract(art.mul(61))).toVar();
    const glow = vec3(0).toVar();
    If(away.lessThanEqual(0), () => {
        glow.assign(
            pictureArt(shared, on.div(half), art, soft.div(half.x).mul(4))
                .mul(lampsOfScreen(on.add(half), soft))
                .mul(burns)
                .mul(cityBeyondConfig.picture.shines),
        );
    });
    const aura = neonOf(fract(art.mul(13.7)))
        .mul(exp(away.mul(-0.22)))
        .mul(burns);
    return { on: away.lessThanEqual(0), glow, aura };
};

/** A wall of a tier: `at` metres along it and up from its foot, `size` wide and high, `key` naming it. */
export type Wall = { at: Node<'vec2'>; size: Node<'vec2'>; key: Node<'vec3'>; seen: Seen };

/** The roll a wall makes for whatever `salt` names. */
const rollOf = ({ key }: Wall, salt: number) => hash13(key.add(vec3(salt, salt * 1.7, salt * 0.6)));

/**
 * A wall's storeys: a slab edge to each and windows between fins, in panels of a shade each, with a dark recess for its
 * machines every few storeys. Most windows are dark, whole quarters of them empty, and a few floors are still at work.
 */
const storeysOf = (wall: Wall) => {
    const { storey, window } = cityBeyondConfig;
    const { at, key, seen } = wall;
    const floorOf = floor(at.y.div(storey)).toVar();
    const inStorey = at.y.sub(floorOf.mul(storey)).toVar();
    const slot = floor(at.x.div(window.pitch)).toVar();
    const inSlot = at.x.sub(slot.mul(window.pitch)).toVar();
    const ribbon = rollOf(wall, 1.1).lessThan(0.4);
    const paneIn = (width: Node<'float'>) =>
        band(inStorey, 0.9, 2.2, width).mul(select(ribbon, float(1), band(inSlot, 0.35, 1.35, width)));
    const busy = hash13(vec3(floorOf, key.x.add(key.z.mul(3)), 2.2)).lessThan(window.busyChance);
    const lively = smoothstep(0.35, 0.8, lumps(at.div(15), key.x.mul(1.3).add(key.y)))
        .mul(2)
        .add(0.1);
    const share = select(busy, float(window.busy), lively.mul(window.lit));
    const pane = hash13(vec3(slot, floorOf, key.x.add(key.y.mul(7)).add(key.z.mul(13)))).toVar();
    const strength = fract(pane.mul(71)).mul(0.7).add(0.12);
    const machines = fract(floorOf.add(floor(rollOf(wall, 2.3).mul(9))).div(9)).lessThan(0.1);
    const lit = paneIn(max(seen.footprint, seen.spread)).mul(strength);
    const homely = fract(pane.mul(137)).toVar();
    const light = select(
        homely.greaterThan(0.94),
        neonOf(fract(pane.mul(311))),
        // One tower is offices and the next is homes, and in either a few windows are not.
        select(
            select(rollOf(wall, 2.9).lessThan(window.cold), homely.lessThan(0.86), homely.lessThan(0.16)),
            officeLight,
            lamplight,
        ),
    );

    const plate = hash13(vec3(floor(at.x.div(6.8)), floor(floorOf.div(3)), key.y.add(key.x)));
    const fins = band(fract(at.x.div(6.8)).mul(6.8), 0, 0.7, seen.footprint);
    const edge = band(inStorey, 0, 0.35, seen.footprint);
    const shade = mix(0.45, 1.35, plate)
        .mul(paneIn(seen.footprint).mul(-0.5).add(1))
        .mul(fins.mul(0.7).add(1))
        .mul(edge.mul(0.5).add(1))
        .mul(select(machines, float(0.45), float(1)));
    return { shade, glow: light.mul(select(pane.lessThan(share).and(machines.not()), lit, float(0))) };
};

/** The sign of characters down a wall that has one, framed in a neon of its own. */
const scriptSign = (shared: SharedUniforms, wall: Wall, frameColor: Node<'vec3'>): Sign => {
    const { script } = cityBeyondConfig;
    const { at, size, key, seen } = wall;
    const color = neonOf(rollOf(wall, 5.3)).toVar();
    const count = floor(mix(3, size.y.sub(6).div(script.pitch), rollOf(wall, 6.7))).toVar();
    const tall = count.mul(script.pitch).toVar();
    const foot = mix(2, max(size.y.sub(tall).sub(2), 2), rollOf(wall, 7.3)).toVar();
    const middle = mix(5, max(size.x.sub(5), 5), rollOf(wall, 6.1));
    const on = vec2(at.x.sub(middle), at.y.sub(foot.add(tall.mul(0.5)))).toVar();
    const half = vec2(script.wide * 0.5, tall.mul(0.5)).toVar();
    const away = outside(on, half).toVar();
    const burns = burning(shared, rollOf(wall, 7.9)).toVar();
    const cell = at.y.sub(foot).div(script.pitch).toVar();
    const within = vec2(on.x.div(script.wide).add(0.5), fract(cell));
    const mark = character(within, key.add(vec3(floor(cell).mul(5.1), 1.9, 0)), max(seen.footprint, seen.spread));
    const rim = min(half.x.sub(abs(on.x)), half.y.sub(abs(on.y)));
    const frame = band(rim, 0.05, 0.35, max(seen.footprint, seen.spread.mul(0.4)));
    return {
        on: away.lessThanEqual(0),
        glow: color.mul(mark.mul(3.2).add(0.03)).add(frameColor.mul(frame).mul(1.5)).mul(burns),
        aura: color.mul(exp(away.mul(-0.3))).mul(burns),
    };
};

/** What signs hang on a wall, framed in `edging`: characters down it, or a picture as big as a house. */
const signsOn = (shared: SharedUniforms, wall: Wall, edging: Node<'vec3'>): Sign => {
    const { script, picture } = cityBeyondConfig;
    const { at, size, seen } = wall;
    const isOn = float(0).toVar();
    const glow = vec3(0).toVar();
    const aura = vec3(0).toVar();
    const hang = ({ on, glow: light, aura: around }: Sign) => {
        isOn.assign(select(on, float(1), isOn));
        glow.assign(select(on, light, glow));
        aura.addAssign(around);
    };
    If(rollOf(wall, 5.9).lessThan(script.chance).and(size.y.greaterThan(30)), () => {
        hang(scriptSign(shared, wall, edging));
    });
    const art = rollOf(wall, 8.1).div(picture.chance).toVar();
    If(art.lessThan(1).and(size.x.greaterThan(18)).and(size.y.greaterThan(30)), () => {
        const wide = min(mix(picture.wide[0], picture.wide[1], rollOf(wall, 8.6)), size.x.sub(5));
        const tall = min(mix(picture.tall[0], picture.tall[1], rollOf(wall, 9.2)), size.y.sub(6));
        const half = vec2(wide, tall).mul(0.5).toVar();
        const middle = mix(half.add(2), size.sub(half).sub(2), vec2(rollOf(wall, 9.7), rollOf(wall, 10.3)));
        hang(pictureSign(shared, at.sub(middle).toVar(), half, art, max(seen.footprint, seen.spread)));
    });
    return { on: isOn.greaterThan(0.5), glow, aura };
};

/** A wall lived on, wherever it stands: windows, and the signs hung on it. */
export const livedOn = (shared: SharedUniforms, wall: Wall) => {
    const { shade, glow: windows } = storeysOf(wall);
    const { on, glow, aura } = signsOn(shared, wall, neonOf(rollOf(wall, 3.1)));
    return { shade, glow: select(on, glow, windows), aura };
};

/** A wall of the city: its storeys, neon up its corners and under its foot, and the signs hung on it. */
const wallFace = (shared: SharedUniforms, wall: Wall): CityFace => {
    const { edges } = cityBeyondConfig;
    const { at, size, seen } = wall;
    const { shade, glow: windows } = storeysOf(wall);
    const edging = neonOf(rollOf(wall, 3.1)).toVar();
    const line = max(seen.footprint, seen.spread.mul(0.4)).toVar();
    const corners = band(min(at.x, size.x.sub(at.x)), 0.3, 0.7, line);
    const rim = band(at.y, 0.4, 0.85, line);
    const lines = max(
        select(rollOf(wall, 3.9).lessThan(edges.corner), corners, float(0)),
        select(rollOf(wall, 4.7).lessThan(edges.rim), rim, float(0)),
    );
    const { on, glow, aura } = signsOn(shared, wall, edging);
    return { shade, glow: select(on, glow, windows.add(edging.mul(2.4).mul(lines))), aura };
};

/** The lines of light run along a ceiling's ribs, each broken here and there, one neon to a stretch of it. */
const ribLines = (plan: Node<'vec2'>, bay: Node<'vec2'>, within: Node<'vec2'>, line: Node<'float'>): Node<'vec3'> => {
    const { rib, lineChance } = cityBeyondConfig.belly;
    const stretch = floor(plan.div(rib * 14)).toVar();
    const hue = hash13(vec3(stretch, 1.4)).toVar();
    const broken = (salt: number) => hash13(vec3(bay, salt)).lessThan(0.78);
    const alongX = hash13(vec3(bay.y, stretch.x, 2.7))
        .lessThan(lineChance)
        .and(broken(8.3));
    const alongZ = hash13(vec3(bay.x, stretch.y, 6.9))
        .lessThan(lineChance * 0.6)
        .and(broken(3.6));
    return neonOf(hue)
        .mul(select(alongX, band(within.y, 0.4, 0.7, line), float(0)))
        .add(neonOf(fract(hue.mul(7.3))).mul(select(alongZ, band(within.x, 0.4, 0.7, line), float(0))))
        .mul(2.4);
};

/**
 * The underside of a tier or of a megablock, at a point of the world's floor plan: a ceiling of ribs and sunk bays, small
 * windows in some of them, neon along the ribs, red lamps beating where ribs cross, and pictures lying face down.
 */
const bellyFace = (shared: SharedUniforms, plan: Node<'vec2'>, key: Node<'vec3'>, seen: Seen): CityFace => {
    const { rib, bayChance, pictureLot, pictureChance } = cityBeyondConfig.belly;
    const { footprint, spread } = seen;
    const soft = max(footprint, spread).toVar();
    const grid = plan.div(rib).toVar();
    const bay = floor(grid).toVar();
    const within = fract(grid).mul(rib).toVar();
    const between = band(within.x, 1.1, rib, footprint)
        .mul(band(within.y, 1.1, rib, footprint))
        .toVar();
    const plate = hash13(vec3(floor(plan.div(rib / 3)), key.y));
    const sunk = hash13(vec3(bay, 4.2)).toVar();
    const shade = between
        .mul(mix(-0.68, -0.25, sunk))
        .add(1.12)
        .mul(mix(0.6, 1.25, plate));

    const glow = ribLines(plan, bay, within, max(footprint, spread.mul(0.4)).toVar()).toVar();
    const pitch = 1.6;
    const inPane = fract(within.sub(1.1).div(pitch)).mul(pitch).toVar();
    const glimmer = hash13(vec3(floor(within.sub(1.1).div(pitch)).add(bay.mul(5)), 5.5)).toVar();
    const inhabited = fract(sunk.mul(17)).lessThan(0.34).and(glimmer.lessThan(0.22));
    const pane = band(inPane.x, 0.4, 1.05, soft).mul(band(inPane.y, 0.4, 1.05, soft));
    const lamp = select(fract(glimmer.mul(91)).lessThan(0.6), lamplight, officeLight);
    glow.addAssign(lamp.mul(select(inhabited, pane.mul(between).mul(0.7), float(0))));
    glow.addAssign(neonOf(fract(sunk.mul(53))).mul(select(sunk.lessThan(bayChance), between.mul(0.6), float(0))));
    const beats = smoothstep(0.2, 0.9, sin(shared.u_time.mul(1.7).add(sunk.mul(40))));
    const crossing = smoothstep(soft.add(0.45), 0, length(within.sub(0.55)));
    glow.addAssign(
        vec3(1, 0.08, 0.05)
            .mul(crossing)
            .mul(select(sunk.greaterThan(0.84), beats.mul(3), float(0))),
    );

    const aura = vec3(0).toVar();
    const art = hash13(vec3(floor(plan.div(pictureLot)), 7.2))
        .div(pictureChance)
        .toVar();
    If(art.lessThan(1), () => {
        const half = vec2(mix(6, 13, fract(art.mul(3.3))), mix(4.5, 12, fract(art.mul(11.9)))).toVar();
        const on = fract(plan.div(pictureLot)).sub(0.5).mul(pictureLot).toVar();
        const sign = pictureSign(shared, on, half, art, soft);
        glow.assign(select(sign.on, sign.glow, glow));
        aura.assign(sign.aura);
    });
    return { shade, glow, aura };
};

/**
 * How much of the city stands over a point: all of what its place has, and under the roofs that stand among its streets, such
 * as a club's, as much as where the eye is, `here`, since the city goes on over them.
 */
const standsOver = (shared: SharedUniforms, point: Node<'vec2'>, here: Node<'float'>): Node<'float'> => {
    const air = skyAir(shared, point, 4).toVar();
    return clamp(air.b.add(here.mul(air.a.oneMinus())), 0, 1);
};

/** The face a ray met, `at` of the lots, at `place` in the city and `plan` on the world's floor: a ceiling or a wall. */
const faceAt = (
    shared: SharedUniforms,
    at: ReturnType<typeof crossLots>,
    place: Node<'vec3'>,
    plan: Node<'vec2'>,
    seen: Seen,
): CityFace => {
    const normal = at.hit.yzw;
    const shade = float(0).toVar();
    const glow = vec3(0).toVar();
    const aura = vec3(0).toVar();
    const take = (face: CityFace, light: number | Node<'float'>) => {
        shade.assign(face.shade.mul(light));
        glow.assign(face.glow);
        aura.assign(face.aura);
    };
    If(abs(normal.y).greaterThan(0.5), () => {
        // Lit from the streets far below.
        take(bellyFace(shared, plan, at.lot, seen), 0.42);
    }).Else(() => {
        const facesX = abs(normal.x).greaterThan(0.5);
        const along = select(facesX, place.z.sub(at.low.z), place.x.sub(at.low.x));
        const wide = select(facesX, at.high.z.sub(at.low.z), at.high.x.sub(at.low.x));
        const key = at.lot.add(vec3(normal.x.mul(0.21), 0.1, normal.z.mul(0.33)));
        const light = normal.x.mul(0.07).sub(normal.z.mul(0.05)).add(0.26);
        const onWall = vec2(along, place.y.sub(at.low.y)).toVar();
        const size = vec2(wide, at.high.y.sub(at.low.y)).toVar();
        take(wallFace(shared, { at: onWall, size, key: key.toVar(), seen }), light);
    });
    return { shade, glow, aura };
};

/** The colours the streets light the air over them in, by a roll from 0 to 1: a cold green-blue for the most part, and here and there rose or sodium. */
const streetLight = (roll: Node<'float'>): Node<'vec3'> =>
    mix(
        mix(vec3(1.9, 0.5, 1.5), vec3(0.34, 1.12, 1.4), smoothstep(0.24, 0.42, roll)),
        vec3(2, 0.84, 0.42),
        smoothstep(0.7, 0.84, roll),
    );

/** The light of the haze at `point`, `height` metres over the city's foot, where its own colour is `haze`. */
const airAt = (point: Node<'vec2'>, height: Node<'float'>, haze: Node<'vec3'>): Node<'vec3'> => {
    const { low, high, over, quarter } = cityBeyondConfig.glow;
    const roll = lumps(point.div(quarter), float(3.1)).toVar();
    const pools = lumps(point.div(quarter * 0.31), float(8.7));
    const up = clamp(height.div(high), 0, 1).toVar();
    return streetLight(roll)
        .mul(dot(haze, vec3(0.3, 0.55, 0.15)))
        .mul(mix(pools.mul(1.5).add(0.25).mul(low), float(over), up.mul(up.mul(-1).add(2))));
};

/**
 * The searchlights along `direction` before whatever stands `until` metres off: each stands at the foot of the city, leans over and sweeps slowly round. Where the
 * look passes one by, the nearest the two come to one another says how much of its light the eye meets.
 */
const beamsBefore = (
    shared: SharedUniforms,
    origin: Node<'vec3'>,
    direction: Node<'vec3'>,
    until: Node<'float'>,
): Node<'vec3'> => {
    const { apart, chance, half, opens, bright, reach } = cityBeyondConfig.beams;
    const lit = vec3(0).toVar();
    const first = floor(origin.xz.div(apart).sub(0.5)).toVar();
    for (const [x, z] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
    ]) {
        const cell = first.add(vec2(x, z)).toVar();
        const roll = hash13(vec3(cell, 4.9)).toVar();
        If(roll.lessThan(chance), () => {
            const at = vec2(fract(roll.mul(57.3)), fract(roll.mul(131.7)))
                .mul(0.5)
                .add(0.25)
                .add(cell)
                .mul(apart);
            const turn = shared.u_time
                .mul(fract(roll.mul(311)).mul(0.05).add(0.03))
                .add(roll.mul(97))
                .toVar();
            const lean = sin(turn.mul(0.63)).mul(0.25).add(0.75);
            const way = normalize(vec3(sin(turn).mul(lean), 1, sin(turn.add(1.57)).mul(lean))).toVar();
            const from = vec3(at.x, 0, at.y).sub(origin).toVar();
            const along = dot(direction, way).toVar();
            const slant = along.mul(along).oneMinus().max(0.004).toVar();
            const [toEye, toBeam] = [dot(from, direction).toVar(), dot(from, way).toVar()];
            const seen = toEye.sub(along.mul(toBeam)).div(slant).toVar();
            const up = along.mul(toEye).sub(toBeam).div(slant).toVar();
            const apartBy = length(from.add(way.mul(up)).sub(direction.mul(seen)));
            const wide = up.mul(opens).add(half).toVar();
            const core = exp(apartBy.div(wide).mul(apartBy.div(wide)).negate());
            const isThere = seen.greaterThan(0).and(up.greaterThan(0)).and(seen.lessThan(until));
            const hue = mix(vec3(0.72, 0.95, 1), neonOf(fract(roll.mul(17.7))), 0.35);
            lit.addAssign(
                select(
                    isThere,
                    hue
                        .mul(core)
                        .mul(exp(up.div(reach * -0.4)))
                        .mul(exp(seen.div(-reach)))
                        .mul(half)
                        .div(wide),
                    vec3(0),
                ),
            );
        });
    }
    return lit.mul(bright);
};

/**
 * The city one way from the eye: rgb its light, already hazed, a how much of the sky it hides. Its concrete is the haze's own
 * colour and darker, so it looms out of it near by and is lost far off, while its lights carry on through. What it leaves
 * free is the sky itself, so clouds and lightning show between its towers.
 */
export const cityBeyond = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'vec4'> =>
    Fn(() => {
        const { foot, near, haze: passing } = cityBeyondConfig;
        const result = vec4(0).toVar();
        const here = skyAir(shared, cameraPosition.xz, 4).b.toVar();
        const ahead = (metres: number) => skyAir(shared, cameraPosition.xz.add(direction.xz.mul(metres)), 4).b;
        If(
            max(here, max(ahead(50), ahead(110)))
                .greaterThan(0.01)
                .and(direction.y.greaterThan(-0.03)),
            () => {
                const below = skyAir(shared, cameraPosition.xz, 3).toVar();
                const origin = cameraPosition.sub(vec3(0, below.b.add(foot), 0)).toVar();
                // Nothing of the city hangs lower than its foot nearer than `near`, so a ray may set out from there.
                const begin = clamp(origin.y.negate().div(max(direction.y, 1e-4)), 0, near).toVar();
                const at = crossLots(origin, direction.add(1e-6), begin);
                const isMet = at.hit.x.lessThan(1e8).toVar();
                const distance = select(isMet, at.hit.x, float(nowhere)).toVar();
                const reached = direction.mul(distance).toVar();
                const point = cameraPosition.add(reached).toVar();
                const place = origin.add(reached).toVar();
                const stands = standsOver(shared, point.xz, here).toVar();
                const haze = skyAir(shared, cameraPosition.xz.add(reached.xz.mul(0.5)), 0).toVar();
                const sinks = distance.div(cityBeyondConfig.glow.sinks);
                const sunk = exp(sinks.mul(sinks).negate()).toVar();
                const clear = clearThrough(shared, distance, point.y, haze.a.mul(passing.body)).mul(sunk).toVar();
                const veiled = clear.oneMinus().toVar();
                // Looked at from half way to what stands there, or the air would change at the edge of every tower.
                const middle = origin.add(reached.mul(0.6)).toVar();
                const air = airAt(cameraPosition.xz.add(reached.xz.mul(0.6)), middle.y, haze.rgb).toVar();
                const colour = air.mul(veiled).toVar();
                If(isMet, () => {
                    const normal = at.hit.yzw.toVar();
                    const carried = clearThrough(shared, distance, point.y, haze.a.mul(passing.lights)).toVar();
                    const slant = max(abs(dot(normal, direction)), 0.2);
                    const seen: Seen = {
                        footprint: distance.mul(1.45).div(screenSize.y).div(slant).toVar(),
                        spread: veiled.mul(passing.spread).toVar(),
                    };
                    const { shade, glow, aura } = faceAt(shared, at, place, point.xz, seen);
                    // Concrete takes little of the colour of the light on it, and stands nearly black before it.
                    const body = mix(haze.rgb, air, 0.3).mul(shade.mul(0.5)).add(aura.mul(0.03));
                    colour.addAssign(body.mul(clear).add(glow.add(aura.mul(veiled).mul(passing.aura)).mul(carried)));
                });
                colour.addAssign(beamsBefore(shared, origin, direction, distance).mul(stands));
                // From over a sea of cloud nothing of what lies beneath it shows.
                const hides = select(isMet, float(1), exp(direction.y.mul(-2)))
                    .mul(smoothstep(-0.03, 0.05, direction.y))
                    .toVar();
                result.assign(vec4(colour.mul(hides), hides).mul(stands).mul(below.g.oneMinus()));
            },
        );
        return result;
    })();
