import { type AxisFrame, axisFrame } from '../../design/archetypes/recipes';
import {
    isLampLit,
    type Span,
    spansNear,
    type ViaductPlace,
    viaductConfig,
    viaductPlaceAt,
    viaductRooms,
    viaductWay,
} from '../../design/viaductLines';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect, rectContains, rectCorners, rectsOverlap, subtractRects } from '../../shared/rect';
import type { ChunkInfo } from '../../types/chunk';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { openSpanOf } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';

/**
 * The roads of the viaducts as solid things, for the room that is walked in (`design/archetypes/viaduct.ts`) and for the same room
 * seen from too far off to build: its decks and what carries them, and the roads out of reach over and under them.
 */

const size = worldConfig.chunkSize;

const originOf = ({ coordinates }: ChunkInfo): Vec2 => [coordinates.x * size, coordinates.z * size];

/** How deep the deck of a road is and of a gangway, and how far down whatever carries them is drawn, in metres. */
const deckDepth = { road: 1.25, gangway: 0.16 } as const;
const legDepth = 52;
export const deckConcrete: MaterialKey = 'panelConcrete';

/** Whether a closed side of the room is only air, with the next road beyond it. */
export const isAir = (info: ChunkInfo, side: Side): boolean => {
    const { shape, neighbor } = info.edges[side];
    return shape.kind === 'wall' && neighbor.zone === 'viaduct' && viaductRooms.includes(neighbor.archetype);
};

/**
 * Whether a road runs on through a side of the room into the next length of it. Where two stretches of roads meet, each ruled its
 * own way, nothing runs on: both have a deck all along that side. A road across joins two that the walk needed joined.
 */
export const runsOn = (info: ChunkInfo, side: Side): boolean => {
    const { shape, neighbor } = info.edges[side];
    const isRoad = shape.kind === 'open' && neighbor.zone === 'viaduct' && viaductRooms.includes(neighbor.archetype);
    return isRoad && viaductWay(info.worldSeed, [info.coordinates, neighborOf(info.coordinates, side)]) !== undefined;
};

/** The roads of a room as they lie in it. */
export type Roads = {
    place: ViaductPlace;
    frame: AxisFrame;
    half: number;
    decks: Rect[];
    /** Whether it is only a gangway, with no road crossing it. */
    isGangway: boolean;
    /** The ends of the road that stop in the air, by how far along the room they do. */
    broken: { along: number; towards: 1 | -1 }[];
};

/** How far in from the side of the room a road that was never finished stops. */
const brokenIn = 3.4;

/** `widened` is another piece of deck the room lays beside its road, in its frame: along, and across from the middle. */
export const roadsOf = (info: ChunkInfo, widened?: [Vec2, Vec2]): Roads => {
    const place = viaductPlaceAt(info.worldSeed, info.coordinates);
    const frame = axisFrame(place.axis);
    const middle = size / 2;
    const half = viaductConfig.half[place.row];
    const ends = [
        { side: frame.startSide, along: 0, towards: -1 },
        { side: frame.endSide, along: size, towards: 1 },
    ] as const;
    const broken = ends
        .filter(({ side }) => isAir(info, side))
        .map(({ along, towards }) => ({ along: along - towards * brokenIn, towards }));
    const [from, to] = ends.map(({ along, towards }) => broken.find((end) => end.towards === towards)?.along ?? along);
    const decks = [frame.rect([from, to], [middle - half, middle + half])];
    const crossed = viaductConfig.crossings.half;
    for (const side of sides) {
        const span = openSpanOf(info.edges[side].shape);
        if (!span) continue;

        const isAcross = frame.acrossSides.includes(side);
        const isFar = side === frame.endSide || side === frame.acrossSides[1];
        if (isAcross) {
            const along: Vec2 = runsOn(info, side)
                ? [middle - crossed, middle + crossed]
                : [span[0] - 0.5, span[1] + 0.5];
            decks.push(
                frame.rect(
                    along.map((at) => Math.min(size, Math.max(0, at))) as Vec2,
                    isFar ? [middle, size] : [0, middle],
                ),
            );
        } else if (!runsOn(info, side)) {
            const across: Vec2 = [
                Math.max(0, Math.min(span[0] - 0.5, middle - half)),
                Math.min(size, Math.max(span[1] + 0.5, middle + half)),
            ];
            decks.push(frame.rect(isFar ? [size - 3, size] : [0, 3], across));
        }
        // A hall that stands open all along this side would let anyone walk off its floor.
        if (info.edges[side].shape.kind === 'open' && !runsOn(info, side)) {
            const whole: Vec2 = [0, size];
            const strip: Vec2 = isFar ? [size - 2, size] : [0, 2];
            decks.push(isAcross ? frame.rect(whole, strip) : frame.rect(strip, whole));
        }
    }
    if (widened) {
        const [along, across] = widened;
        decks.push(frame.rect(along, [middle + across[0], middle + across[1]]));
    }
    return { place, frame, half, decks, isGangway: place.row === 'gangway' && !place.isCrossing, broken };
};

/** A length of the edge of the decks with nothing beside it: its ends, and the way out over the air. */
export type Brink = { from: Vec2; to: Vec2; outward: Vec2 };

/** Where a parapet `inset` in from a brink runs, meeting the next one round the corner whichever way the corner turns. */
export const parapetLine = ({ from, to, outward }: Brink, decks: readonly Rect[], inset: number): [Vec2, Vec2] => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const end = ([x, z]: Vec2, sign: 1 | -1): Vec2 => {
        const round: Vec2 = [x + sign * dx * 0.05 + outward[0] * 0.05, z + sign * dz * 0.05 + outward[1] * 0.05];
        const isBorder = [x + sign * dx * 0.05, z + sign * dz * 0.05].some((at) => at < 0 || at > size);
        const reach = isBorder ? 0 : decks.some((deck) => rectContains(deck, round)) ? inset : -inset;
        return [x + sign * dx * reach - outward[0] * inset, z + sign * dz * reach - outward[1] * inset];
    };
    return [end(from, -1), end(to, 1)];
};

/** What is left of `whole` once every one of `taken` is cut from it. */
const leftOf = (whole: Vec2, taken: readonly Vec2[]): Vec2[] => {
    let left: Vec2[] = [whole];
    for (const [a, b] of taken)
        left = left.flatMap(([from, to]): Vec2[] => {
            const pieces: Vec2[] = [
                [from, Math.min(to, a)],
                [Math.max(from, b), to],
            ];
            return b <= from || a >= to ? [[from, to]] : pieces.filter(([start, end]) => end - start > 0.02);
        });
    return left;
};

export const brinksOf = (decks: readonly Rect[]): Brink[] =>
    decks.flatMap((deck) =>
        (
            [
                ['x', deck.z0, -1],
                ['x', deck.z1, 1],
                ['z', deck.x0, -1],
                ['z', deck.x1, 1],
            ] as const
        ).flatMap(([axis, at, sign]): Brink[] => {
            if (at < 0.02 || at > size - 0.02) return [];

            const isX = axis === 'x';
            const beyond = at + sign * 0.03;
            const taken = decks
                .filter((other) => other !== deck)
                .filter((other) =>
                    isX ? other.z0 < beyond && other.z1 > beyond : other.x0 < beyond && other.x1 > beyond,
                )
                .map((other): Vec2 => (isX ? [other.x0, other.x1] : [other.z0, other.z1]));
            return leftOf(isX ? [deck.x0, deck.x1] : [deck.z0, deck.z1], taken).map(([a, b]) => ({
                from: isX ? [a, at] : [at, a],
                to: isX ? [b, at] : [at, b],
                outward: isX ? [0, sign] : [sign, 0],
            }));
        }),
    );

/** What carries the road: a pier under its middle with a head across it, or thin legs under a gangway. */
export const standOnLegs = (mesh: MeshBatcher, { frame, half, place, isGangway }: Roads): void => {
    const middle = size / 2;
    if (isGangway) {
        for (const aside of [-0.75, 0.75]) {
            const [x, z] = frame.point(middle, middle + aside);
            mesh.tube('metalRust', [x, -0.1, z], [x, -legDepth, z], 0.09, 8);
        }
        return;
    }
    const wide = place.isCrossing ? Math.max(half, viaductConfig.crossings.half) : half;
    const head = frame.rect([middle - 1, middle + 1], [middle - wide + 0.6, middle + wide - 0.6]);
    const shaft = frame.rect([middle - 0.8, middle + 0.8], [middle - 1.7, middle + 1.7]);
    const top = -deckDepth.road;
    mesh.box(deckConcrete, [head.x0, top - 1.1, head.z0], [head.x1, top, head.z1], ['top']);
    mesh.box(deckConcrete, [shaft.x0, -legDepth, shaft.z0], [shaft.x1, top - 1.1, shaft.z1], ['top', 'bottom']);
};

/** The part of a convex `outline` where `inside` is not negative. */
const cutTo = (outline: readonly Vec2[], inside: (point: Vec2) => number): Vec2[] =>
    outline.flatMap((a, index): Vec2[] => {
        const b = outline[(index + 1) % outline.length];
        const [da, db] = [inside(a), inside(b)];
        const kept: Vec2[] = da >= 0 ? [a] : [];
        if (da > 0 === db > 0 || da === db) return kept;

        const share = da / (da - db);
        return [...kept, [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]];
    });

/** How far apart the lamps and the legs of a road out of reach stand along it, in metres. */
const spanEvery = { lamps: 23, legs: 34 } as const;

/** A road out of reach as far as it passes through the room: its deck, its parapets, the lamps along it and its legs, clear of `decks`. */
const raiseSpan = (
    mesh: MeshBatcher,
    info: ChunkInfo,
    span: Span,
    { decks, isFar }: { decks: readonly Rect[]; isFar: boolean },
): void => {
    const origin = originOf(info);
    const { normal, half } = span;
    const [nx, nz] = normal;
    const at = span.at - (nx * origin[0] + nz * origin[1]);
    const height = span.height - info.elevation;
    const whole = rectCorners({ x0: 0, z0: 0, x1: size, z1: size });
    const strip = (from: number, to: number): Vec2[] => {
        const across = ([x, z]: Vec2) => x * nx + z * nz - at;
        return cutTo(
            cutTo(whole, (point) => across(point) - from),
            (point) => to - across(point),
        );
    };
    for (const [from, to, bottom, top] of [
        [-half, half, height - 1, height],
        [-half * 0.55, half * 0.55, height - 2.2, height - 1],
        [-half, -half + 0.28, height, height + 0.9],
        [half - 0.28, half, height, height + 0.9],
    ]) {
        const outline = strip(from, to);
        if (outline.length > 2) mesh.prism(deckConcrete, outline, [bottom, top]);
    }
    const along = -nz * origin[0] + nx * origin[1];
    /** The spots `every` metres along the span that lie in this room, `aside` from its middle. */
    const spots = (every: number, aside: number): { at: Vec2; index: number }[] => {
        const spot = (index: number): Vec2 => {
            const s = index * every - along;
            return [nx * (at + aside) - nz * s, nz * (at + aside) + nx * s];
        };
        const nearest = Math.round((along + (nx - nz) * (size / 2)) / every);
        return [-1, 0, 1]
            .map((step) => ({ at: spot(nearest + step), index: nearest + step }))
            .filter(({ at: [x, z] }) => x > 0.9 && z > 0.9 && x < size - 0.9 && z < size - 0.9);
    };
    for (const {
        at: [x, z],
        index,
    } of spots(spanEvery.lamps, half - 0.5)) {
        const head: Vec3 = [x - nx * 1.3, height + 6.5, z - nz * 1.3];
        const isLit = isLampLit(info.worldSeed, span, index);
        // Too far off to light anything but itself.
        if (isLit || !isFar) mesh.sphere(isLit ? 'sodium' : 'screen', head, 0.2, isFar ? 5 : 7);
        if (isFar) continue;

        mesh.tube('metalDark', [x, height, z], [x, height + 6.4, z], 0.07, 6);
        mesh.tube('metalDark', [x, height + 6.4, z], head, 0.05, 6);
    }
    for (const { at: leg } of spots(spanEvery.legs, 0)) {
        const foot: Rect = { x0: leg[0] - 0.85, z0: leg[1] - 0.85, x1: leg[0] + 0.85, z1: leg[1] + 0.85 };
        if (height > 0 && decks.some((deck) => rectsOverlap(expandRect(deck, 0.3), foot))) continue;

        mesh.cylinder(deckConcrete, leg, 0.8, [-legDepth, height - 2.1], { segments: isFar ? 7 : 16 });
    }
};

/** The roads out of reach as far as they pass through a room, and the dark far below that the fog closes over. */
export const raiseSpans = (mesh: MeshBatcher, info: ChunkInfo, decks: readonly Rect[], isFar = false): void => {
    const [x, z] = originOf(info);
    for (const span of spansNear(info.worldSeed, [x + size / 2, z + size / 2], info.elevation, size * Math.SQRT1_2))
        raiseSpan(mesh, info, span, { decks, isFar });
    mesh.level('tunnelDark', { x0: 0, z0: 0, x1: size, z1: size }, -legDepth);
};

/** The undersides of the decks and their faces over the air, `depth` deep. */
export const drawDecks = (mesh: MeshBatcher, { decks, isGangway }: Roads): { depth: number; material: MaterialKey } => {
    const depth = isGangway ? deckDepth.gangway : deckDepth.road;
    const material: MaterialKey = isGangway ? 'metalRust' : deckConcrete;
    let laid: Rect[] = [];
    for (const deck of decks) {
        for (const piece of subtractRects(deck, laid)) mesh.level(material, piece, -depth, 'down');
        laid = [...laid, deck];
    }
    const face = ([x, z]: Vec2, y: number): Vec3 => [x, y, z];
    for (const { from, to, outward } of brinksOf(decks))
        mesh.quad(
            material,
            [face(from, -depth), face(to, -depth), face(to, 0), face(from, 0)],
            [outward[0], 0, outward[1]],
        );
    return { depth, material };
};

/** A room of the viaducts from too far off to build: its roads, with a plain parapet, and those out of reach. */
export const drawFarViaduct = (info: ChunkInfo, mesh: MeshBatcher): void => {
    const roads = roadsOf(info);
    const { material } = drawDecks(mesh, roads);
    let laid: Rect[] = [];
    for (const deck of roads.decks) {
        for (const piece of subtractRects(deck, laid)) mesh.level(roads.isGangway ? 'grating' : 'wetAsphalt', piece, 0);
        laid = [...laid, deck];
    }
    if (!roads.isGangway)
        for (const { from, to, outward } of brinksOf(roads.decks)) {
            const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])];
            const [z0, z1] = [Math.min(from[1], to[1]), Math.max(from[1], to[1])];
            const [inX, inZ] = [Math.abs(outward[0]) * 0.28, Math.abs(outward[1]) * 0.28];
            mesh.box(
                material,
                [x0 - (outward[0] > 0 ? inX : 0), 0, z0 - (outward[1] > 0 ? inZ : 0)],
                [x1 + (outward[0] < 0 ? inX : 0), 0.92, z1 + (outward[1] < 0 ? inZ : 0)],
                ['bottom'],
            );
        }
    standOnLegs(mesh, roads);
    raiseSpans(mesh, info, roads.decks, true);
};
