import type { MaterialKey } from '../materials/materialCatalog';
import { clamp, smoothstep } from '../shared/math';
import { hashUnit, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ShoreStyle } from './shores';

/**
 * The floor of the sea off each kind of shore: what the place ashore was, run on down under the water. Everything here
 * is a function of the place in the world, so neighbouring chunks lay the same floor wherever they touch.
 */

/** A place on the bed: its world point, how far `out` from the waterline it lies, and how `deep` before any relief. */
type BedPoint = { x: number; z: number; out: number; deep: number };

/** What the bed is there: how far it rises over or sinks under its even slope, in metres, and what it is of, if asked. */
type Bed = { lift: number; soil: () => MaterialKey };

/** Where the shapes of the bed grow out of the even slope of the surf, and how far short of the lip they start to die away. */
const shaped = { from: 3, full: 15, beforeLip: 7 } as const;

/** Metres out from the waterline over which what the place ashore was gives way to the bed of the deep. */
const deepens = { from: 88, full: 136 } as const;

/** The most of its depth a shape of the bed may rise through, so none comes near the surface. */
const mostOfDepth = 0.55;

/** Noise from -1 to 1, about `meters` across; each `layer` is another, and turned another way. */
const noise = ({ x, z }: Pick<BedPoint, 'x' | 'z'>, meters: number, layer: number): number => {
    const [cos, sin] = [Math.cos(layer * 1.9), Math.sin(layer * 1.9)];
    return valueNoise((x * cos - z * sin) / meters, (x * sin + z * cos) / meters, 4100 + layer);
};

/** Sharp, winding crests in `[0, 1]`, about `meters` apart. */
const crests = (at: BedPoint, meters: number, layer: number): number =>
    1 - Math.abs(noise(at, meters, layer) * 0.68 + noise(at, meters * 0.55, layer + 0.5) * 0.42);

/** A bank from 0 at its foot to 1 at its crest as `phase` goes round: a long back, and a short steep face. */
const bank = (phase: number, back = 0.72): number => {
    const t = phase - Math.floor(phase);
    return t < back ? smoothstep(0, back, t) : 1 - smoothstep(back, 1, t);
};

/** How far a bed falling away evenly must be lifted to fall in treads `rise` high instead, each ending in a riser. */
const terraced = (deep: number, rise: number, riser = 0.16): number => {
    const steps = deep / rise;
    const tread = Math.floor(steps);
    return deep - (tread + smoothstep(1 - riser, 1, steps - tread)) * rise;
};

/** How far a coordinate lies from the nearest line of a grid `every` metres wide. */
const fromLine = (at: number, every: number): number => Math.abs(at - Math.round(at / every) * every);

/** Mud settles over whatever is there: more of it, and closer together, the deeper it lies. */
const silted = (at: BedPoint, layer: number, share = 0): boolean =>
    noise(at, 11, layer) * 0.7 + noise(at, 3.1, layer + 1) * 0.3 > 0.42 - share - smoothstep(20, 85, at.out) * 0.5;

const strand = (at: BedPoint): Bed => {
    const phase = (at.out + noise(at, 34, 0) * 9) / 16;
    const broken = smoothstep(-0.7, 0.3, noise(at, 27, 1));
    // The ways the water takes back out, cut down through the bars.
    const rip = smoothstep(0.16, 0, Math.abs(noise(at, 44, 2)));
    const crest = bank(phase) * broken * (1 - rip);
    return {
        lift: crest * 1.15 - rip * 0.75,
        soil: () => (crest < 0.16 && noise(at, 6, 3) > -0.1 ? 'seaShingle' : silted(at, 4) ? 'seaSilt' : 'seaRipples'),
    };
};

const dunes = (at: BedPoint): Bed => {
    const phase = (at.out * 0.9 + at.x * 0.18 + noise(at, 38, 10) * 15) / 23;
    const height = 0.5 + 0.5 * noise(at, 31, 11);
    const dune = bank(phase, 0.7) * height;
    // Between the dunes the wind had already bared the rock, in ledges.
    const bared = smoothstep(0.2, 0.05, dune);
    const ledge = terraced(3 + noise(at, 9, 12) * 1.4, 0.42, 0.3) * -1;
    return {
        lift: dune * 3 + bared * ledge * 0.8,
        soil: () => (dune < 0.13 ? 'canyonRockPale' : 'sand'),
    };
};

const wood = (at: BedPoint): Bed => {
    // A stream that ran down to the shore, and its bed that runs on.
    const stream = Math.abs(noise(at, 58, 20) + noise(at, 13, 21) * 0.12);
    const gully = smoothstep(0.17, 0.05, stream);
    const hummocks = crests(at, 6.5, 22) ** 2 * 0.65 + crests(at, 2.6, 23) ** 3 * 0.22;
    const rise = noise(at, 26, 24) * 0.8;
    return {
        lift: (hummocks + rise) * (1 - gully) - gully * 1.7,
        soil: () => (gully > 0.75 ? 'seaShingle' : gully > 0.2 || silted(at, 25) ? 'seaSilt' : 'forestFloor'),
    };
};

const ice = (at: BedPoint): Bed => {
    // Ridges of rubble where the ice stood, and furrows its keels ploughed as it went.
    const ridge = crests({ ...at, z: at.z * 0.45 + at.out }, 25, 30) ** 5 * 2.6;
    const across = at.x * 0.86 + at.z * 0.5 + noise(at, 40, 31) * 7;
    const furrow = Math.abs(across - Math.round(across / 19) * 19);
    const ploughed = smoothstep(-0.2, 0.2, noise(at, 33, 32)) * (1 - smoothstep(0.8, 1.6, ridge));
    const cut = smoothstep(2.4, 0.7, furrow) * ploughed;
    const levee = smoothstep(1.3, 0, Math.abs(furrow - 3.1)) * ploughed;
    const rough = noise(at, 2.3, 33) * 0.16;
    return {
        lift: ridge + rough * smoothstep(0.3, 1.2, ridge) * 2 - cut * 1.05 + levee * 0.45,
        soil: () =>
            ridge > 1.5 && rough > -0.02
                ? 'frostRockBlack'
                : ridge > 0.45 || levee > 0.5
                  ? 'seaShingle'
                  : cut > 0.4 || silted(at, 34, -0.1)
                    ? 'seaSilt'
                    : 'blackSand',
    };
};

/** The blocks of a drowned city: how far apart its streets run each way, how wide they are, and their pavements. */
export const blocks = { x: 40, z: 32, street: 3.8, pavement: 2.6, kerb: 0.17 } as const;

const city = (at: BedPoint): Bed => {
    const { x, z } = at;
    const toStreet = Math.min(fromLine(x, blocks.x), fromLine(z, blocks.z));
    const sag = noise(at, 26, 40) * 0.6;
    const half = blocks.x / 2;
    // The road has broken along its length, and one side of the break has gone down.
    const fault = smoothstep(-0.03, 0.03, noise(at, 47, 41)) * 0.55;
    const kerb = smoothstep(blocks.street, blocks.street + 0.3, toStreet) * blocks.kerb;
    const inside = Math.min(toStreet - blocks.street - blocks.pavement, fromLine(x, half) - 0.3);
    const plot = hashUnit(4142, Math.floor(x / half), Math.floor(z / blocks.z));
    // What stood on a plot: a cellar open to the sea, a slab, or the heap it came down in.
    const stood =
        plot < 0.35
            ? -1.5 * smoothstep(0.3, 1.7, inside)
            : plot < 0.6
              ? 0.45 * smoothstep(0.3, 0.7, inside)
              : (0.5 + crests(at, 5, 43) ** 3 * 1.5 + noise(at, 1.9, 44) * 0.2) * smoothstep(0, 3.5, inside);
    const drift = smoothstep(0.1, 0.7, noise(at, 11, 45)) * 0.18;
    const ground =
        toStreet < blocks.street + 0.15
            ? 'drownedAsphalt'
            : toStreet < blocks.street + blocks.pavement + 0.4
              ? 'drownedPaving'
              : undefined;
    return {
        lift: sag + fault + kerb + stood + drift,
        soil: () => (silted(at, 45, -0.08) ? 'seaSilt' : (ground ?? (plot < 0.6 ? 'seaConcrete' : 'seaShingle'))),
    };
};

const seawall = (at: BedPoint): Bed => {
    // The apron the wall stands on goes down in steps too tall for anyone, whole here and broken there.
    const whole = smoothstep(-0.35, -0.1, noise(at, 24, 50));
    const slab = hashUnit(4151, Math.floor(at.x / 6.5), Math.floor(at.deep / 0.8));
    const sunk = slab > 0.72 ? -0.4 * smoothstep(0, 0.5, fromLine(at.x, 6.5)) : 0;
    const rubble = crests(at, 4.5, 51) ** 3 * 1.1 + noise(at, 1.8, 52) * 0.2;
    return {
        lift: (terraced(at.deep, 0.8, 0.12) + sunk) * whole + (rubble - 0.6) * (1 - whole),
        soil: () => (silted(at, 53, -0.05) ? 'seaSilt' : whole > 0.5 ? 'seaConcrete' : 'seaShingle'),
    };
};

/** The pools let into a resort's terraces, one to a plot at most: half their length and
 * breadth, how far from the middle of the plot they stray, and their depth. */
const pools = { plot: 34, half: [5.5, 3.4], strays: 9, deep: 1.35, coping: 0.9 } as const;

const resort = (at: BedPoint): Bed => {
    const [column, row] = [Math.floor(at.x / pools.plot), Math.floor(at.z / pools.plot)];
    const [from, to] = [column, row].map(
        (cell, axis) => (cell + 0.5) * pools.plot + (hashUnit(4162 + axis, column, row) * 2 - 1) * pools.strays,
    );
    const edge = Math.max(Math.abs(at.x - from) - pools.half[0], Math.abs(at.z - to) - pools.half[1]);
    const pool = hashUnit(4161, column, row) < 0.6;
    const basin = pool ? smoothstep(0.1, -0.7, edge) : 0;
    const rim = pool ? smoothstep(pools.coping + 0.3, pools.coping, edge) * (1 - basin) : 0;
    const laid = smoothstep(-0.3, 0, noise(at, 29, 60));
    // The terraces run in and out in broad curves, some of them wide enough for a row of beds.
    const terraces = terraced(at.deep + noise(at, 21, 64) * 0.7 + noise(at, 48, 65) * 1.2, 0.5, 0.14) * laid;
    const sand = (noise(at, 9, 62) * 0.35 + 0.1) * (1 - laid);
    return {
        lift: terraces + sand + rim * 0.14 - basin * pools.deep,
        soil: () =>
            basin < 0.5 && silted(at, 61, 0.1)
                ? 'seaRipples'
                : basin > 0.3 && noise(at, 4, 63) < 0.45
                  ? 'drownedTile'
                  : rim > 0.5 || laid > 0.5
                    ? 'drownedPaving'
                    : 'seaRipples',
    };
};

/** The rows of piles a pier stood on, running out to sea: how far apart, and how wide the scour under each is. */
const piers = { every: 56, half: 4.5 } as const;

/** The world `x` a drowned pier runs out along nearest to a world point: it wavers, as its piles gave. */
export const pierBy = ([x, z]: Vec2): number => {
    const strays = noise({ x: 0, z }, 60, 70) * 3;
    return Math.round((x + strays) / piers.every) * piers.every - strays;
};

const pier = (at: BedPoint): Bed => {
    const under = Math.abs(at.x - pierBy([at.x, at.z]));
    const scoured = smoothstep(piers.half, piers.half * 0.45, under);
    const thrown = smoothstep(2.6, 0, Math.abs(under - piers.half - 1.6));
    const hollows = crests(at, 4.2, 71) ** 4 * 0.4;
    const bars = bank((at.out + noise(at, 30, 72) * 8) / 19) * smoothstep(-0.5, 0.4, noise(at, 25, 73));
    return {
        lift: bars * 0.8 * (1 - scoured) + thrown * 0.5 - scoured * (0.8 + hollows),
        soil: () =>
            scoured > 0.4
                ? noise(at, 5, 74) > 0
                    ? 'fairGround'
                    : 'seaShingle'
                : silted(at, 75)
                  ? 'seaSilt'
                  : 'seaRipples',
    };
};

/** The rows of a drowned graveyard: how far apart its graves lie, and half of what each mound covers. */
const plots = { across: 2.6, along: 3.8, half: [0.55, 1.15] } as const;

/** How far the rows of graves have been bent at a point by the ground they were dug in. */
const bentRows = (at: Pick<BedPoint, 'x' | 'z'>): Vec2 => [noise(at, 17, 84) * 2.2, noise(at, 14, 85) * 2];

/** What became of a grave of the drowned yard: heaped as it was left, fallen in, or never dug. */
const graveAt = (column: number, row: number): 'heaped' | 'fallen' | 'none' => {
    const kind = hashUnit(4181, column, row);
    return kind < 0.55 ? 'heaped' : kind < 0.68 ? 'fallen' : 'none';
};

/** Whether graves were dug at a point of the bed, from 0 on the flagged paths between the yards to 1 among them. */
const yardAt = (at: Pick<BedPoint, 'x' | 'z'>): number => smoothstep(-0.1, 0.15, noise(at, 24, 80));

const graves = (at: BedPoint): Bed => {
    const [bentX, bentZ] = bentRows(at);
    const [x, z] = [at.x + bentX, at.z + bentZ];
    const [column, row] = [Math.floor(x / plots.across), Math.floor(z / plots.along)];
    const edge = Math.max(
        Math.abs(x - (column + 0.5) * plots.across) - plots.half[0],
        Math.abs(z - (row + 0.5) * plots.along) - plots.half[1],
    );
    const yard = yardAt(at);
    const grave = smoothstep(0.35, -0.35, edge) * yard * { heaped: 0.42, fallen: -0.65, none: 0 }[graveAt(column, row)];
    // The paths between the yards, flagged, going down by steps.
    const path = 1 - yard;
    const rise = noise(at, 19, 82) * 0.55;
    return {
        lift: grave + rise * yard + terraced(at.deep + noise(at, 16, 86) * 0.6, 0.36, 0.2) * path,
        soil: () =>
            path > 0.6 && noise(at, 7, 81) > -0.35
                ? 'drownedPaving'
                : grave > 0.1 || silted(at, 83)
                  ? 'seaSilt'
                  : 'seaShingle',
    };
};

/** The world points where the headstones of the drowned graves within `reach` metres of a world point stand. */
export const headstonesNear = ([x, z]: Vec2, reach: number): Vec2[] => {
    const heads: Vec2[] = [];
    for (let column = Math.floor((x - reach - 3) / plots.across); column * plots.across < x + reach + 3; column++)
        for (let row = Math.floor((z - reach - 3) / plots.along); row * plots.along < z + reach + 3; row++) {
            if (graveAt(column, row) === 'none') continue;

            const straight: Vec2 = [(column + 0.5) * plots.across, (row + 0.5) * plots.along - plots.half[1] - 0.25];
            let head = straight;
            for (let step = 0; step < 4; step++) {
                const [bentX, bentZ] = bentRows({ x: head[0], z: head[1] });
                head = [straight[0] - bentX, straight[1] - bentZ];
            }
            const near = Math.abs(head[0] - x) < reach && Math.abs(head[1] - z) < reach;
            if (near && yardAt({ x: head[0], z: head[1] }) > 0.8) heads.push(head);
        }
    return heads;
};

const black = (at: BedPoint): Bed => {
    // Flows that ran into the sea and set there, one over another, still hot where they have split.
    const flow = crests(at, 24, 90) ** 3 * 2.3 + crests(at, 8.5, 91) ** 4 * 0.9;
    const lobes = (1 - crests(at, 3.4, 92)) * 0.5;
    const split = Math.abs(noise(at, 19, 93) + noise(at, 5, 94) * 0.1);
    const crack =
        smoothstep(0.1, 0.03, split) * smoothstep(20, 34, at.out) * smoothstep(-0.15, 0.15, noise(at, 37, 96));
    const rock = flow > 0.85;
    return {
        lift: flow + lobes * smoothstep(0.7, 1.1, flow) - crack * 0.9,
        soil: () =>
            crack > 0.6
                ? 'lava'
                : crack > 0.15
                  ? 'hellBasaltHot'
                  : rock
                    ? 'hellBasalt'
                    : silted(at, 95, -0.25)
                      ? 'seaSilt'
                      : 'blackSand',
    };
};

const mudflat = (at: BedPoint): Bed => {
    // Creeks the tide cut going out, each forking on its way into the next.
    const channel = Math.abs(noise(at, 41, 110) + noise(at, 12, 111) * 0.3);
    const creek = smoothstep(0.16, 0.03, channel);
    const banks = smoothstep(0.3, 0.16, channel) * (1 - creek);
    return {
        lift: banks * 0.35 + noise(at, 21, 112) * 0.3 - creek * 1.2,
        soil: () => (creek > 0.45 || silted(at, 113) ? 'seaSilt' : 'swampMud'),
    };
};

const beds = {
    strand,
    dunes,
    wood,
    ice,
    city,
    seawall,
    resort,
    pier,
    graves,
    black,
    mudflat,
    riviera: resort,
} as const satisfies Record<ShoreStyle, (at: BedPoint) => Bed>;

/** How much each shore has to say about a point of the bed; the shares come to 1. */
export type ShoreShares = readonly (readonly [ShoreStyle, number])[];

/**
 * The bed where no daylight comes, alike off every shore: mud that has settled for ever, spines of black rock standing
 * out of it that run down the slope, and gullies between them that the mud slides away by.
 */
const deepBed = (at: BedPoint): Bed => {
    const spine = crests({ ...at, z: at.z * 0.55 }, 41, 100) ** 11 * 5.6;
    const knuckles = crests(at, 7.5, 101) ** 3 * 1.1 * smoothstep(0.5, 2, spine);
    const gully = smoothstep(0.13, 0.02, Math.abs(noise(at, 47, 102))) * (1 - smoothstep(0.4, 1.4, spine));
    const heave = noise(at, 21, 103) * 0.7 + noise(at, 6, 104) * 0.16;
    return {
        lift: spine + knuckles + heave - gully * 1.5,
        soil: () =>
            spine + knuckles + noise(at, 3.3, 107) * 0.35 > 1.7
                ? 'abyssRock'
                : gully > 0.55 || noise(at, 5.5, 105) > 0.5
                  ? 'blackSand'
                  : 'abyssSilt',
    };
};

/** How far what the place ashore was has been lost to the deep at a point of the bed, from 0 to 1. */
const lostToTheDeep = (at: BedPoint): number =>
    smoothstep(deepens.from, deepens.full, at.out + noise(at, 23, 106) * 14);

/** How far the bed off some shores rises over its even slope, or sinks under it, in metres, where the abyss is `lip` out. */
export const bedLift = (shares: ShoreShares, at: BedPoint, lip: number): number => {
    const { from, full, beforeLip } = shaped;
    const held = smoothstep(from, full, at.out) * (1 - smoothstep(lip - beforeLip, lip, at.out));
    if (held <= 0) return 0;

    const lost = lostToTheDeep(at);
    const shore = lost < 1 ? shares.reduce((sum, [style, share]) => sum + beds[style](at).lift * share, 0) : 0;
    const lift = shore * (1 - lost) + (lost > 0 ? deepBed(at).lift * lost : 0);
    return Math.min(lift * held, at.deep * mostOfDepth);
};

/** What the bed off a shore is of, where it is no longer the beach: its edge wanders, a few metres under the water. */
export const bedSoil = (style: ShoreStyle, at: BedPoint): MaterialKey | undefined => {
    if (at.out < 7 + noise(at, 8, 5) * 4) return undefined;
    // Rock runs through the last of it first, and the lava off a black shore burns on all the way down.
    const lost = lostToTheDeep(at);
    if (lost < 0.5) return beds[style](at).soil();

    const deep = deepBed(at).soil();
    if (style !== 'black' || deep === 'abyssRock') return deep;

    const flow = beds.black(at).soil();
    return flow === 'lava' || flow === 'hellBasaltHot' ? flow : deep;
};

/** Blends the shores at the four corners round a point, `u` and `v` of the way between them from 0 to 1. */
export const sharesOf = (corners: readonly ShoreStyle[], u: number, v: number): ShoreShares => {
    if (corners.every((style) => style === corners[0])) return [[corners[0], 1]];

    const [s, t] = [smoothstep(0, 1, clamp(u, 0, 1)), smoothstep(0, 1, clamp(v, 0, 1))];
    const weights = [(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t];
    return corners.map((style, index) => [style, weights[index]] as const).filter(([, share]) => share > 0);
};
