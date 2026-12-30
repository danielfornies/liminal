import { crossingOf } from '../../design/archetypes/recipes';
import { isSkyway } from '../../design/skyLines';
import { skySlideConfig } from '../../design/skySlides';
import type { MaterialKey } from '../../materials/materialCatalog';
import { closestOnSegment, cubicPath, distanceBetween, headingTo, shareWithin } from '../../shared/geometry';
import { clamp, lerp } from '../../shared/math';
import { hash, SeededRandom, valueNoise } from '../../shared/random';
import type { SkySlide } from '../../types/chunk';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type ArchwaySize, skyGlows } from '../props/heavenProps';
import { wallFrame } from './levels';
import { polar } from './organic';
import { type BridgeRun, skyBridges } from './skyBridges';
import type { SlideOptions } from './slides';
import type { WayField } from './sweep';

/**
 * The lines the ways over the clouds run along (`design/archetypes/skyway.ts`), what they are made of, and the slide out of the
 * sky: all that follows from a room's plan alone. The room and its likeness from afar (`farWays.ts`) both lay their ways
 * by these, so a way keeps its line as it comes nearer.
 */

/** What of a room its ways are laid by. */
export type SkyRoom = Pick<ChunkContext, 'info' | 'size'>;

/** Whether the room is of hell on earth. */
export const isFallen = ({ info }: SkyRoom): boolean => info.record.zone === 'fallenSky';

/** Half the width of a way over the clouds. */
export const wayHalf = 1.1;

/** The round terrace where three ways or more meet, unless the room asks for a larger one. */
export const hubRadius = 2.2;

export const slabThickness = 0.5;

/** How far past a mouth a way's line runs on, so it crosses the border square. */
export const runOn = 1.2;

/**
 * How far the ways swing from side to side of the rooms they run through, and over what length a swing
 * runs, in metres: a way runs on through a line of rooms in curves several rooms long.
 */
const swing = { amplitude: 4.2, wavelength: 60 } as const;

/** How far to either side of a way its bridge may reach, over the deck. */
export const besideWay = 1.7;

/** How many rooms across a stretch of ways carried by one kind of bridge is. */
const bridgeStretch = 5;

/** The glass of the ways, fair and fallen; and how many rooms across a stretch of one colour is. */
const glassTints = {
    fair: ['skyGlass', 'skyGlassRose', 'skyGlassAmber', 'skyGlassViolet'],
    fallen: ['skyGlassRuby', 'skyGlassSmoke'],
    stretch: 4,
} as const;

/** An opening at the floor, where across it the way meets it, and the way the way runs there, heading out. */
export type Mouth = { side: Side; along: number; half: number; heading: number };

/**
 * Where a way ends at the floor, the way it runs on there and its half width: out over the border at a
 * mouth, or up the flight whose foot it `stops` square at.
 */
export type WayEnd = { point: Vec2; heading: number; half: number; stops: boolean };

/** A way across the air: its middle line, its half width at its two ends, and the lines it stops square at. */
export type Ribbon = { path: Vec2[]; halves: Vec2; cuts: { point: Vec2; heading: number }[] };

/** The colour of the room's glass, one for a stretch of rooms at a time. */
export const glassOf = (room: SkyRoom): MaterialKey => {
    const { worldSeed, coordinates } = room.info;
    const tints = glassTints[isFallen(room) ? 'fallen' : 'fair'];
    const [x, z] = [coordinates.x, coordinates.z].map((value) => Math.floor(value / glassTints.stretch));
    return tints[hash(worldSeed, 'sky glass', x, z) % tints.length];
};

/** The kind of bridge that carries the room's ways, one for a long stretch of rooms at a time. */
export const bridgeOf = (room: SkyRoom) => {
    const { worldSeed, coordinates } = room.info;
    const kinds = skyBridges[isFallen(room) ? 'fallen' : 'fair'];
    const [x, z] = [coordinates.x, coordinates.z].map((value) => Math.floor(value / bridgeStretch));
    return kinds[hash(worldSeed, 'sky bridge', x, z) % kinds.length];
};

/** The way out of the room at `side`, as an angle on the floor plane. */
export const outwardOf = (side: Side): number => wallFrame(side).heading + Math.PI;

/**
 * Where the way between two rooms over the clouds crosses their border, and the way it runs there heading
 * out, on a slow swing from side to side that every room along one line of the world shares: so the way
 * runs on from room to room in long curves. Both rooms find the same.
 */
const swingAt = (room: SkyRoom, side: Side): { along: number; heading: number } => {
    const { crossing } = room.info.edges[side];
    if (crossing) {
        // The lane runs one way through both rooms: here it is turned to run out of this one.
        const heading = Math.atan2(crossing.heading[1], crossing.heading[0]);
        const goesOut = Math.cos(heading - outwardOf(side)) >= 0;
        return { along: crossing.along, heading: goesOut ? heading : heading + Math.PI };
    }
    const { size } = room;
    const { worldSeed, coordinates } = room.info;
    // A way across the north and south sides runs along z, down a column of rooms; across the others, a row.
    const lengthwise = side === 'n' || side === 's';
    const outward = side === 'n' || side === 'w' ? -1 : 1;
    const own = lengthwise ? coordinates.z : coordinates.x;
    const at = (own + (outward > 0 ? 1 : 0)) * size;
    const seed = hash(
        worldSeed,
        'sky swing',
        lengthwise ? 'column' : 'row',
        lengthwise ? coordinates.x : coordinates.z,
    );
    const offset = (t: number) => swing.amplitude * valueNoise(t / swing.wavelength, 0.5, seed);
    const along = clamp(size / 2 + offset(at), 3, size - 3);
    const slope = offset(at + 0.5) - offset(at - 0.5);
    const [dx, dz] = lengthwise ? [slope * outward, outward] : [outward, slope * outward];
    return { along, heading: Math.atan2(dz, dx) };
};

/** Where across an opening the way meets it, and the way it runs there heading out. */
export const crossingAt = (room: SkyRoom, side: Side, span: Vec2): { along: number; heading: number } => {
    const edge = room.info.edges[side];
    if (edge.shape.kind !== 'open') return { along: (span[0] + span[1]) / 2, heading: outwardOf(side) };
    if (isSkyway(edge.neighbor.zone)) return swingAt(room, side);
    return { along: crossingOf(room, side), heading: outwardOf(side) };
};

/** The openings at the floor, not above it or sunk below it, each with the way's half width as far as the opening allows. */
export const mouthsOf = (room: SkyRoom): Mouth[] =>
    sides.flatMap((side) => {
        const edge = room.info.edges[side];
        const span = openSpanOf(edge.shape);
        if (!span || Math.abs(edge.level) > 0.05) return [];
        const half = edge.shape.kind === 'open' ? wayHalf : Math.min(wayHalf, (span[1] - span[0]) / 2 - 0.05);
        return [{ side, half, ...crossingAt(room, side, span) }];
    });

/** The point on the chunk's border `along` the side `side`. */
export const borderPoint = (size: number, side: Side, along: number): Vec2 => {
    const points: Record<Side, Vec2> = { n: [along, 0], s: [along, size], w: [0, along], e: [size, along] };
    return points[side];
};

/** Where the way from `mouth` crosses the border, heading out. */
export const mouthEnd = (room: SkyRoom, { side, along, half, heading }: Mouth): WayEnd => {
    return { point: borderPoint(room.size, side, along), heading, half, stops: false };
};

/** The way from `end` back into the room, and on past it where it crosses the border. */
const endOf = (end: WayEnd, bend: number) => ({
    inside: polar(end.point, end.heading + Math.PI, bend),
    beyond: end.stops ? [] : [polar(end.point, end.heading, runOn)],
    cuts: end.stops ? [{ point: end.point, heading: end.heading }] : [],
});

/** A way from `start`, on a terrace, sweeping out to `end`. */
export const wayOut = (start: Vec2, end: WayEnd): Ribbon => {
    const bend = distanceBetween(start, end.point) * 0.45;
    const { inside, beyond, cuts } = endOf(end, bend);
    const leaving = polar(start, headingTo(start, inside), bend * 0.5);
    // A way in by a narrow door widens as it comes to the terrace.
    const halves: Vec2 = [Math.max(end.half, wayHalf), end.half];
    return { path: [...cubicPath(start, leaving, inside, end.point), ...beyond], halves, cuts };
};

/** One way from `a` to `b`: straight where they face each other, else a long sweeping curve. */
export const wayAcross = (a: WayEnd, b: WayEnd): Ribbon => {
    const bend = distanceBetween(a.point, b.point) * 0.4;
    const [from, to] = [endOf(a, bend), endOf(b, bend)];
    return {
        path: [...from.beyond, ...cubicPath(a.point, from.inside, to.inside, b.point), ...to.beyond],
        halves: [a.half, b.half],
        cuts: [...from.cuts, ...to.cuts],
    };
};

/** Where along a broken way its slabs have come apart, from its start to its end, and the furthest one lies to one side, in metres. */
const broken = { at: [0.24, 0.4, 0.58, 0.76], aside: [0.7, 1.5] } as const;

/**
 * `ribbon` as hell on earth has it: the same way in long straight slabs that have slewed to one side and the other, with a
 * corner wherever two of them meet. It sets off and arrives as it was, so it still meets the next room's.
 */
export const brokenWay = ({ info }: SkyRoom, ribbon: Ribbon): Ribbon => {
    const { path } = ribbon;
    const [first, last] = [path[0], path[path.length - 1]];
    const random = new SeededRandom(hash(info.worldSeed, 'broken way', ...first, ...last));
    const hand = random.chance(0.5) ? 1 : -1;
    const slips = broken.at.map((_, index) =>
        index === 0 || index === broken.at.length - 1 ? 0 : hand * (index % 2 ? 1 : -1) * random.range(...broken.aside),
    );
    const asideAt = (share: number): number => {
        const next = broken.at.findIndex((at) => at >= share);
        if (next <= 0) return 0;

        const [from, to] = [broken.at[next - 1], broken.at[next]];
        return lerp(slips[next - 1], slips[next], (share - from) / (to - from));
    };
    return {
        ...ribbon,
        path: path.map((point, index): Vec2 => {
            const [a, b] = [path[Math.max(0, index - 1)], path[Math.min(path.length - 1, index + 1)]];
            return polar(point, headingTo(a, b) + Math.PI / 2, asideAt(index / (path.length - 1)));
        }),
    };
};

/** Whether the ways of a room lie broken: those of hell on earth, but for rooms built before any did. */
export const hasBrokenWays = (room: SkyRoom): boolean => isFallen(room) && room.info.record.shaped === true;

/** The signed distance from the side of `ribbon`, negative on it. */
export const ribbonField =
    ({ path, halves, cuts }: Ribbon): WayField =>
    (point) => {
        let nearest = Number.POSITIVE_INFINITY;
        for (let i = 0; i < path.length - 1; i++) {
            const closest = closestOnSegment(point, path[i], path[i + 1]);
            const along = distanceBetween(path[i], closest) / (distanceBetween(path[i], path[i + 1]) || 1);
            const t = (i + along) / (path.length - 1);
            nearest = Math.min(nearest, distanceBetween(point, closest) - (halves[0] + (halves[1] - halves[0]) * t));
        }
        for (const { point: at, heading } of cuts)
            nearest = Math.max(
                nearest,
                (point[0] - at[0]) * Math.cos(heading) + (point[1] - at[1]) * Math.sin(heading),
            );
        return nearest;
    };

/** A stretch of the one straight slide out of the sky in the room's own frame, and the way it runs down. */
export type StraightSlide = SkySlide & { heading: number };

/** The slides out of the sky across the room. */
export const straightSlides = ({ info, size }: SkyRoom): StraightSlide[] =>
    (info.skySlides ?? []).map(({ from, top, foot, zone }) => {
        const [x, z] = [info.coordinates.x * size, info.coordinates.z * size];
        const here = ([px, py, pz]: Vec3): Vec3 => [px - x, py - info.elevation, pz - z];
        return {
            from: [from[0] - x, from[1] - z],
            top: here(top),
            foot: here(foot),
            zone,
            heading: Math.atan2(foot[2] - top[2], foot[0] - top[0]),
        };
    });

/** How a spine runs under the slide out of the sky: how far under its bed, and how far apart its struts stand. */
export const slideSpine = { under: 0.75, every: 3 } as const;

/** What a slide out of the sky is made of, the same in every room it crosses. */
export const straightLooks = {
    skyway: { bed: 'skyGlassAmber', metal: 'heavenWhite', glow: skyGlows.fair.material },
    fallenSky: { bed: 'skyGlassRuby', metal: 'hellBasalt', glow: skyGlows.fallen.material },
} as const satisfies Record<SkySlide['zone'], Record<'bed' | 'metal' | 'glow', MaterialKey>>;

/** The round piece of terrace several ways meet on. */
export type Disc = { center: Vec2; radius: number };

/** Whether a point is far enough from every slide out of the sky for a bridge: room beside it for the landing one sets off from, and under it for one that passes there. */
const clearOfSlides = (room: SkyRoom): ((point: Vec2) => boolean) => {
    const { pad, width } = skySlideConfig;
    const slides = straightSlides(room);
    return (point) =>
        slides.every(({ top, foot, heading }) => {
            const back = polar([top[0], top[2]], heading, -2 * pad);
            return (
                distanceBetween(point, closestOnSegment(point, back, [foot[0], foot[2]])) > besideWay + width / 2 + 0.2
            );
        });
};

/** The stretch of each of a room's ways that its bridge carries, clear of its terrace, its slides and its other ways. */
export const bridgeRuns = (room: SkyRoom, ribbons: readonly Ribbon[], hub: Disc | undefined): BridgeRun[] => {
    const isClearOfSlides = clearOfSlides(room);
    return ribbons.map((ribbon) => {
        const others = ribbons.filter((other) => other !== ribbon).map(ribbonField);
        return {
            path: ribbon.path.filter((point) => point.every((value) => value > -1e-6 && value < room.size + 1e-6)),
            half: Math.max(...ribbon.halves),
            isFree: (point) =>
                isClearOfSlides(point) &&
                (!hub || distanceBetween(point, hub.center) > hub.radius + 0.6) &&
                others.every((field) => field(point) > besideWay),
        };
    });
};

/** The slide out of the sky as `drawSlide` takes it, but for the rect it is built within. */
export const straightSlideOptions = ({ top, foot, heading, zone }: StraightSlide): SlideOptions => ({
    top: [top[0], top[2]],
    heading,
    length: Math.hypot(foot[0] - top[0], foot[2] - top[2]),
    from: top[1],
    to: foot[1] + 0.02,
    width: skySlideConfig.width,
    material: straightLooks[zone].bed,
    sideMaterial: straightLooks[zone].metal,
});

/** The rims of the slide out of the sky, lined with light, and under it the spine that carries it from end to end through the air. */
export const drawSlideSpine = (mesh: MeshBatcher, { top, foot, heading, zone }: StraightSlide, within: Rect): void => {
    const { width } = skySlideConfig;
    const { glow, metal } = straightLooks[zone];
    const [from, to]: Vec2[] = [
        [top[0], top[2]],
        [foot[0], foot[2]],
    ];
    const length = distanceBetween(from, to);
    const share = shareWithin(from, to, within);
    if (!share) return;

    const at = (along: number, across: number, lift: number): Vec3 => {
        const [x, z] = polar(polar(from, heading, along), heading + Math.PI / 2, across);
        return [x, top[1] + ((foot[1] - top[1]) * along) / length + lift, z];
    };
    const [start, stop] = share.map((each) => each * length);
    for (const across of [1, -1])
        mesh.tube(
            glow,
            at(start, across * (width / 2 + 0.04), 0.44),
            at(stop, across * (width / 2 + 0.04), 0.44),
            0.022,
            5,
        );
    const { under, every } = slideSpine;
    const [first, last] = [Math.max(start, every), Math.min(stop, length - every)];
    if (last <= first) return;

    mesh.tube(metal, at(first, 0, -under), at(last, 0, -under), 0.09, 6);
    for (let along = Math.ceil(first / every) * every; along <= last; along += every)
        for (const across of [1, -1])
            mesh.tube(metal, at(along, 0, -under), at(along, (across * width) / 2, -0.12), 0.035, 4);
};

/** The arch of a gate in the clouds. */
export const gateArch: ArchwaySize = { width: 4.2, height: 4.2, opening: 3, spring: 2.8, thickness: 0.4 };

/** The way the arch of a gate stands, facing the first way in, so it walks straight through. */
export const gateTurns = (first: Ribbon | undefined): QuarterTurns => {
    if (!first) return 0;

    const [from, , to] = first.path;
    return Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) ? 0 : 1;
};

/** The rock an island in the sky stands on: a cone hanging from under a lawn `radius` from its middle. */
export const drawIslandRock = (mesh: MeshBatcher, { center, radius }: Disc): void =>
    mesh.lathe(
        'canyonRockBuff',
        [center[0], -slabThickness, center[1]],
        [
            [radius, 0],
            [radius * 0.8, -1.2],
            [radius * 0.45, -3.4],
            [radius * 0.12, -6],
            [0, -6.6],
        ],
        12,
    );
