import type { ChunkContext } from '../../construction/ChunkContext';
import { buildSweep, type Swept, type WayField } from '../../construction/elements/sweep';
import { addVaultLamp } from '../../construction/props/buriedProps';
import {
    addArcosolium,
    addCandleLedge,
    addLoculiBank,
    addSarcophagus,
    addSkullShelf,
} from '../../construction/props/catacombProps';
import { reposes } from '../../construction/props/recumbent';
import { distanceToSegment } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { wingRandom } from '../moods';
import { facingAlong } from '../seating';
import { candleBurns } from './catacombKit';
import {
    add,
    bays,
    claimAgainst,
    discField,
    flatSpots,
    keepWayClear,
    keptIn,
    type Mouth,
    mitredField,
    mouthsOf,
    perpendicular,
    sharpestTurn,
    slabField,
    turnsOf,
    unionOf,
    unit,
    type WallSpot,
} from './sweeps';

/**
 * How a catacomb lays its galleries: the width they are cut to, and how many branches, burial chambers and
 * loculi they have.
 */
export type GalleryStyle = {
    /** Half the width of a gallery, in metres: a body and a half across at the widest. */
    half: Vec2;
    /** Dead-end branches off the galleries that join the openings. */
    branches: Vec2;
    /** Cubicula opening off the sides of galleries. */
    chambers: Vec2;
    /** The odds that a branch ends in a cubiculum rather than blind. */
    endChamber: number;
    /** Extra bends in each gallery from an opening, so it wanders. */
    bends: Vec2;
    /** The odds that a wall's stretch is stacked with loculi, rather than hung with a candle ledge or shelf. */
    loculi: number;
};

/** A square burial chamber cut off a gallery, entered by `entry` and facing `heading`, with no door. */
type Chamber = { entry: Vec2; heading: Vec2 };

const chamberHalf = 1.5;

const centreOf = ({ entry, heading }: Chamber): Vec2 => add(entry, heading, chamberHalf);

/** Where the galleries of the chunk run: their centre lines, their chambers and the air they cut. */
type Galleries = { field: WayField; paths: Vec2[][]; chambers: Chamber[]; half: number; hub: Vec2 };

/** Whether a chamber fits in the chunk and keeps its distance from every gallery in `others` and every chamber. */
const chamberFits = (
    chamber: Chamber,
    others: readonly Vec2[][],
    chambers: readonly Chamber[],
    half: number,
    size: number,
) => {
    const centre = centreOf(chamber);
    const across = perpendicular(chamber.heading);
    const spots: Vec2[] = [centre];
    for (const [u, v] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
    ])
        spots.push(add(add(centre, chamber.heading, u * (chamberHalf + 0.1)), across, v * (chamberHalf + 0.1)));
    const inside = spots.every((spot) => spot.every((value) => value > 1 && value < size - 1));
    const clear = spots.every((spot) =>
        others.every((path) =>
            path.every((point, index) => index === 0 || distanceToSegment(spot, path[index - 1], point) > half + 0.35),
        ),
    );
    const apart = chambers.every((other) => Math.hypot(...add(centreOf(other), centre, -1)) > chamberHalf * 2.4);
    return inside && clear && apart;
};

/** A gallery in from an opening: a knee, perhaps some bends the rock turned it round, and on to the junction. */
const legFrom = (context: ChunkContext, mouth: Mouth, hub: Vec2, half: number, bends: Vec2): Vec2[] => {
    const { random, size } = context;
    const outside = add(mouth.entry, mouth.inward, -0.6);
    for (let attempt = 0; attempt < 6; attempt++) {
        const knee = add(mouth.entry, mouth.inward, Math.max(half + 0.7, random.range(1.4, 3.2)));
        const points = [outside, knee];
        const count = random.integer(...bends);
        for (let bend = 1; bend <= count; bend++) {
            const along = bend / (count + 1);
            const base: Vec2 = [lerp(knee[0], hub[0], along), lerp(knee[1], hub[1], along)];
            points.push(keptIn(add(base, perpendicular(mouth.inward), random.range(-2.4, 2.4)), half));
        }
        points.push(hub);
        const inside = points.slice(1).every(([x, z]) => x > 1 && x < size - 1 && z > 1 && z < size - 1);
        if (inside && turnsOf(points).every((turn) => turn <= sharpestTurn)) return points;
    }
    return [outside, hub];
};

/** The galleries being laid: what is cut so far, from which later cuts keep their distance. */
type Layout = { half: number; hub: Vec2; paths: Vec2[][]; chambers: Chamber[]; fixed: number };

/** Whether `point` lies in the chunk and further than `distance` from every gallery in `paths`. */
const clearOfPaths = ([x, z]: Vec2, paths: readonly Vec2[][], distance: number, size: number): boolean =>
    x > 1.4 &&
    x < size - 1.4 &&
    z > 1.4 &&
    z < size - 1.4 &&
    paths.every((path) =>
        path.every((point, index) => index === 0 || distanceToSegment([x, z], path[index - 1], point) > distance),
    );

/** Cuts a dead-end branch off a gallery, on the slant, ending in a chamber now and then. */
const cutBranch = (context: ChunkContext, style: GalleryStyle, layout: Layout): void => {
    const { random, size } = context;
    const { half, hub, paths, chambers } = layout;
    for (let attempt = 0; attempt < 8; attempt++) {
        const host = random.pick(paths.length ? paths : [[hub, add(hub, [1, 0], 1)]]);
        const segment = random.integer(0, host.length - 2);
        const [from, to] = [host[segment], host[segment + 1]];
        const along = unit(add(to, from, -1));
        const start = add(from, add(to, from, -1), random.range(0.3, 0.7));
        const swing = random.range(-0.5, 0.5);
        const handed = random.chance(0.5) ? 1 : -1;
        const sideways = perpendicular(along);
        const heading = unit([
            (sideways[0] * Math.cos(swing) + along[0] * Math.sin(swing)) * handed,
            (sideways[1] * Math.cos(swing) + along[1] * Math.sin(swing)) * handed,
        ]);
        const end = add(start, heading, random.range(3, 6));
        const reaches = [0.5, 0.75, 1].map((t) => add(start, add(end, start, -1), t));
        if (!reaches.every((reach) => clearOfPaths(reach, paths, half + 1.2, size))) continue;

        const chamber: Chamber = { entry: end, heading };
        const hasChamber = random.chance(style.endChamber) && chamberFits(chamber, paths, chambers, half, size);
        paths.push([start, end]);
        if (hasChamber) chambers.push(chamber);
        return;
    }
};

/** Cuts a chamber off the side of a gallery, through a doorless opening as wide as the gallery. */
const cutChamber = (context: ChunkContext, layout: Layout): void => {
    const { random, size } = context;
    const { half, paths, chambers, fixed } = layout;
    for (let attempt = 0; attempt < 8 && paths.length; attempt++) {
        const hostIndex = random.integer(0, paths.length - 1);
        const host = paths[hostIndex];
        const segment = random.integer(hostIndex < fixed && host.length > 2 ? 1 : 0, host.length - 2);
        const [from, to] = [host[segment], host[segment + 1]];
        if (Math.hypot(...add(to, from, -1)) < 3.2) continue;

        const side = random.chance(0.5) ? 1 : -1;
        const [px, pz] = perpendicular(unit(add(to, from, -1)));
        const heading: Vec2 = [px * side, pz * side];
        const centre = add(from, add(to, from, -1), random.range(0.35, 0.65));
        const chamber: Chamber = { entry: add(centre, heading, half + 0.7), heading };
        const others = paths.filter((_, index) => index !== hostIndex);
        if (!chamberFits(chamber, others, chambers, half, size)) continue;

        paths.push([centre, chamber.entry]);
        chambers.push(chamber);
        return;
    }
};

/** The galleries of a chunk: legs from each opening to a junction, dead-end branches, and chambers off them. */
const layGalleries = (context: ChunkContext, style: GalleryStyle): Galleries => {
    const { random, size } = context;
    const mouths = mouthsOf(context);
    const half = random.range(...style.half);
    const hub = keptIn([random.range(5, size - 5), random.range(5, size - 5)], 2.4);
    const paths = mouths.map((mouth) => legFrom(context, mouth, hub, half, style.bends));
    const layout: Layout = { half, hub, paths, chambers: [], fixed: paths.length };
    for (let branch = random.integer(...style.branches); branch > 0; branch--) cutBranch(context, style, layout);
    for (let wanted = random.integer(...style.chambers); wanted > 0; wanted--) cutChamber(context, layout);
    const { chambers } = layout;
    const field = unionOf([
        ...paths.map((path) => mitredField(path, half)),
        discField(hub, half * 1.5),
        ...bays(mouths),
        ...chambers.map((chamber) => slabField(centreOf(chamber), chamber.heading, [chamberHalf, chamberHalf])),
    ]);
    return { field, paths, chambers, half, hub };
};

/** Stacks of loculi, ledges and shelves along the straight walls of the galleries. */
const dressWalls = (context: ChunkContext, swept: Swept, style: GalleryStyle): void => {
    const { random } = context;
    for (const spot of flatSpots(swept, 1.9, 1.96)) {
        const placement = { position: add(spot.at, spot.normal, 0.01), ...facingAlong(spot.normal) };
        if (random.chance(style.loculi)) {
            addLoculiBank(context, placement, 1.86, { tiers: 4, sealed: 0.55 });
            if (random.chance(0.18))
                addCandleLedge(context, placement, candleBurns(context, spot.at, 0.6), random.range(1.2, 1.6));
        } else if (random.chance(0.45) && claimAgainst(context, spot, spot.at, [1.5, 0.28]))
            addSkullShelf(context, placement, random.range(1.1, 1.5), random.range(1, 1.3));
        else addCandleLedge(context, placement, candleBurns(context, spot.at, 0.6), random.range(1.3, 1.6));
    }
};

/** A wall's middle at the far side of a chamber, as a spot to hang something facing into it. */
const wallOf = (chamber: Chamber, toward: Vec2): WallSpot => {
    const normal: Vec2 = [-toward[0], -toward[1]];
    return { at: add(centreOf(chamber), toward, chamberHalf - 0.01), heading: perpendicular(normal), normal };
};

/** A burial chamber's furnishings: a tomb along one wall and an arcosolium across from it, or arcosolia on three walls. */
const furnishChamber = (context: ChunkContext, chamber: Chamber): void => {
    const { random } = context;
    const across = perpendicular(chamber.heading);
    const [centre, back] = [centreOf(chamber), chamber.heading];
    const tombSide = random.chance(0.5) ? 1 : -1;
    const onWall = (toward: Vec2, width: number) => {
        const spot = wallOf(chamber, toward);
        addArcosolium(context, { position: spot.at, ...facingAlong(spot.normal) }, width);
    };
    if (random.chance(0.55)) {
        const tomb = add(centre, across, tombSide * 0.72);
        const asleep = { position: tomb, ...facingAlong(back) };
        if (
            context.placement.claim(rectAround(tomb, 0.55)) &&
            context.placement.claim(rectAround(add(tomb, back, 0.7), 0.55)) &&
            context.placement.claim(rectAround(add(tomb, back, -0.7), 0.55))
        )
            addSarcophagus(
                context,
                asleep,
                random.chance(0.25) ? 'ajar' : wingRandom(context.info, 'repose').pick([...reposes, 'plain']),
            );
        onWall(add([0, 0], across, -tombSide), 1.5);
        return;
    }
    onWall(back, 1.6);
    onWall(across, 1.6);
    onWall(add([0, 0], across, -1), 1.6);
    const ledge = wallOf(chamber, back);
    const lit = candleBurns(context, ledge.at, 0.6);
    addCandleLedge(
        context,
        { position: add(add(ledge.at, ledge.normal, 0.02), across, 0.95), ...facingAlong(ledge.normal) },
        lit,
        random.range(1.3, 1.6),
    );
};

/** Builds galleries in `style` through the chunk's solid rock, dressed with loculi and cut with chambers. */
export const buildGalleries = (context: ChunkContext, style: GalleryStyle): void => {
    const { materials, wainscotHeight } = context.info.zone;
    const galleries = layGalleries(context, style);
    const finish = { lower: materials.wallLower, upper: materials.wallUpper, wainscot: wainscotHeight };
    const swept = buildSweep(context, galleries.field, finish, context.ceilingHeight);
    keepWayClear(context, { field: galleries.field, spines: galleries.paths });
    // One lamp is kept burning where the galleries meet, or one by each tomb, so there is always a light to make for.
    const kept = wingRandom(context.info, 'kept lamps').chance(0.5) ? galleries.chambers.map(centreOf) : [];
    for (const at of kept.length ? kept : [galleries.hub]) addVaultLamp(context, at, 2.15);
    dressWalls(context, swept, style);
    for (const chamber of galleries.chambers) furnishChamber(context, chamber);
    for (const path of galleries.paths) {
        const end = path[path.length - 1];
        const blind = path.length === 2 && galleries.chambers.every((chamber) => chamber.entry !== end);
        if (!blind || Math.hypot(...add(end, galleries.hub, -1)) < 1) continue;

        const heading = unit(add(end, path[0], -1));
        const bricked = { position: add(end, heading, -0.01), ...facingAlong([-heading[0], -heading[1]]) };
        addLoculiBank(context, bricked, galleries.half * 2 - 0.1, { tiers: 4, sealed: 1 });
    }
};
