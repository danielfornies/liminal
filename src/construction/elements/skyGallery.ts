import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';

const { chunkSize: size, wallHalfThickness } = worldConfig;

/**
 * The outside of the player's home where it hangs over the clouds: a long low gallery of the same stone as the ways,
 * blind arches between pilasters, a pitched roof with a gable over its door, and under it all a hull that tapers away
 * into the air. It says nothing of the home but that it is there. Lengths are in metres. Heights are from the floor
 * plane, and `out` is how far something stands out of the home, past the border of its chunk.
 */
const gallery = {
    /** Five to a side, so that a door in the middle of one stands in an arch of its own. */
    bays: 5,
    wall: { out: wallHalfThickness, foot: -0.7, head: 3.1 },
    arcade: { out: 0.32, half: 1.28, springing: 1.95, crown: 2.75 },
    pilaster: { out: 0.44, half: 0.2, flare: 0.06, base: 0.24, capital: 0.16, head: 2.95 },
    /** The course at the floor's level that it all stands on, as `[out, height]` from the hull up. */
    footing: [
        [0.46, -0.7],
        [0.46, -0.34],
        [0.56, -0.26],
        [0.56, -0.03],
        [0.12, -0.03],
    ],
    /** The course under the eaves, from its foot up. */
    cornice: [
        [0.32, 2.95],
        [0.46, 2.95],
        [0.46, 3.14],
        [0.56, 3.2],
        [0.78, 3.32],
        [0.78, 3.46],
    ],
    roof: { out: 0.78, from: 3.46, slope: 0.24, verge: 0.24 },
    /** Ribs up the roof in line with the pilasters. */
    rib: { half: 0.09, height: 0.12 },
    hull: { out: 0.46, from: -0.7, slope: -0.55 },
} as const;

/** How far behind the real gallery its likeness from afar stands, so the two never flicker into each other. */
const farInset = 0.06;

/** What a side of a home's room has beyond it: more of the home, the open air, or anything else. */
type Beyond = 'home' | 'air' | 'place';

type Site = {
    mesh: MeshBatcher;
    beyond: Record<Side, Beyond>;
    material: MaterialKey;
    pointed: boolean;
    /** How far everything that stands out is drawn back, from afar. */
    inset: number;
};

/** The sides at the lower and the upper end of each side, in the edge's own coordinate. */
export const endsOf = (side: Side): [Side, Side] => (side === 'n' || side === 's' ? ['w', 'e'] : ['n', 's']);

/** A point `out` of the home past `side`, `along` it at `height`. */
const pointOf = (side: Side, along: number, out: number, height: number): Vec3 =>
    wallFacePoint(side, along, height, -wallHalfThickness - out);

/** The direction out of the home at `side`, leaning up by `up`. */
const outOf = (side: Side, up = 0): Vec3 => {
    const [x, , z] = wallFaceNormal(side);
    return [-x, up, -z];
};

/**
 * Where something `out` of the wall on `side` ends along it: mitred round the corner to meet its like where the home ends
 * there, or at the border where it runs on.
 */
const reachOf = ({ beyond }: Site, side: Side, out: number): Vec2 => {
    const [low, high] = endsOf(side);
    return [beyond[low] === 'home' ? 0 : -out, beyond[high] === 'home' ? size : size + out];
};

/** The way a stretch of a profile drawn upwards faces, `[out, up]`. */
const facingUpwards = ([out, height]: Vec2, [nextOut, nextHeight]: Vec2): Vec2 => [nextHeight - height, out - nextOut];

/** Runs `profile`, points `[out, height]` from its foot up, along `side`. */
const runCourse = (site: Site, side: Side, profile: readonly Readonly<Vec2>[]): void => {
    const drawn = profile.map(([out, height]): Vec2 => [out - site.inset, height]);
    for (let index = 0; index + 1 < drawn.length; index++) {
        const [from, to] = [drawn[index], drawn[index + 1]];
        const line = ([out, height]: Vec2) =>
            reachOf(site, side, out).map((along) => pointOf(side, along, out, height));
        const [nOut, nUp] = facingUpwards(from, to);
        const [x, , z] = outOf(side);
        site.mesh.strip(site.material, line(from), line(to), [x * nOut, nUp, z * nOut]);
    }
};

/** A block standing out of the arcade, `along` the wall and up from `bottom` to `top`, mitred where it stands on a corner. */
const addBlock = (site: Site, side: Side, [start, end]: Vec2, out: number, [bottom, top]: Vec2): void => {
    const back = gallery.arcade.out;
    const [low, high] = reachOf(site, side, 0);
    const [lowReach, highReach] = reachOf(site, side, out);
    const [isLow, isHigh] = [start <= low, end >= high];
    const [from, to] = [isLow ? lowReach : start, isHigh ? highReach : end];
    const [backLow, backHigh] = reachOf(site, side, back);
    const [fromBack, toBack] = [isLow ? backLow : start, isHigh ? backHigh : end];
    const at = (along: number, depth: number, height: number) => pointOf(side, along, depth, height);
    const { mesh, material } = site;
    mesh.quad(
        material,
        [at(from, out, bottom), at(to, out, bottom), at(to, out, top), at(from, out, top)],
        outOf(side),
    );
    for (const [height, up] of [
        [top, 1],
        [bottom, -1],
    ] as const)
        mesh.quad(
            material,
            [at(from, out, height), at(to, out, height), at(toBack, back, height), at(fromBack, back, height)],
            [0, up, 0],
        );
    const [lowSide, highSide] = endsOf(side);
    for (const [along, facing, isCorner] of [
        [start, lowSide, isLow],
        [end, highSide, isHigh],
    ] as const)
        if (!isCorner)
            mesh.quad(
                material,
                [at(along, back, bottom), at(along, out, bottom), at(along, out, top), at(along, back, top)],
                outOf(facing),
            );
};

/** The pilasters between the bays of a side, the ones at its ends halved with those next to them. */
const raisePilasters = (site: Site, side: Side): void => {
    const { bays, pilaster } = gallery;
    const { out, half, flare, base, capital, head } = pilaster;
    for (let index = 0; index <= bays; index++) {
        const middle = (index * size) / bays;
        const span = (reach: number): Vec2 => [Math.max(0, middle - reach), Math.min(size, middle + reach)];
        addBlock(site, side, span(half + flare), out + flare, [-0.03, base]);
        addBlock(site, side, span(half), out, [base, head - capital]);
        addBlock(site, side, span(half + flare), out + flare, [head - capital, head]);
    }
};

/** The curve of an arch from one springing over to the other, `[from its middle, height]`: round, or pointed. */
const archLine = (pointed: boolean): Vec2[] => {
    const { half, springing, crown } = gallery.arcade;
    const steps = 12;
    return Array.from({ length: steps + 1 }, (_, index): Vec2 => {
        const share = (index * 2) / steps - 1;
        const rise = pointed ? (1 - Math.abs(share)) ** 0.8 : Math.sqrt(1 - share * share);
        return [share * half, lerp(springing, crown, rise)];
    });
};

/** The arches of a side: the face they are cut in, and their reveals back to the wall. */
const cutArches = (site: Site, side: Side): void => {
    const { bays, arcade, wall, pilaster } = gallery;
    const { mesh, material } = site;
    const { out, half, springing } = arcade;
    const [bottom, top] = [-0.03, pilaster.head];
    const [low, high] = reachOf(site, side, out);
    const at = (along: number, depth: number, height: number) => pointOf(side, along, depth, height);
    const curve = archLine(site.pointed);
    const middles = Array.from({ length: bays }, (_, bay) => ((bay + 0.5) * size) / bays);
    for (let pier = 0; pier <= bays; pier++) {
        const from = pier === 0 ? low : middles[pier - 1] + half;
        const to = pier === bays ? high : middles[pier] - half;
        mesh.quad(
            material,
            [at(from, out, bottom), at(to, out, bottom), at(to, out, top), at(from, out, top)],
            outOf(side),
        );
    }
    const [lowSide, highSide] = endsOf(side);
    for (const middle of middles) {
        const line = (depth: number) => curve.map(([across, height]) => at(middle + across, depth, height));
        mesh.strip(
            material,
            line(out),
            curve.map(([across]) => at(middle + across, out, top)),
            outOf(side),
        );
        mesh.strip(material, line(out), line(wall.out), [0, -1, 0]);
        for (const [along, facing] of [
            [middle - half, highSide],
            [middle + half, lowSide],
        ] as const)
            mesh.quad(
                material,
                [
                    at(along, out, bottom),
                    at(along, wall.out, bottom),
                    at(along, wall.out, springing),
                    at(along, out, springing),
                ],
                outOf(facing),
            );
    }
};

/** How far in a point of the chunk lies from the sides a slope falls to, by which roof and hull rise and sink. */
const depthField =
    (falls: (side: Side) => boolean, beyond: Site['beyond']) =>
    ([x, z]: Vec2): number => {
        const from: Record<Side, number> = { n: z, s: size - z, w: x, e: size - x };
        const slopes = sides.filter(falls).map((side) => from[side]);
        // Where the home turns, the slopes of its two arms meet over the corner between them.
        const corners = (['n', 's'] as const).flatMap((a) =>
            (['w', 'e'] as const)
                .filter((b) => beyond[a] === 'home' && beyond[b] === 'home')
                .map((b) => Math.max(from[a], from[b])),
        );
        return Math.min(size / 2, ...slopes, ...corners);
    };

/** A slope over the whole room, folded only along its diagonals and its middle lines, where every hip and valley lies. */
const layFolded = (
    { mesh, material, beyond, inset }: Site,
    { out, from, slope }: { out: number; from: number; slope: number },
    depth: (point: Vec2) => number,
): void => {
    const stretch = (side: Side) => (beyond[side] === 'home' ? 0 : out - inset);
    const [x0, x1] = [-stretch('w'), size + stretch('e')];
    const [z0, z1] = [-stretch('n'), size + stretch('s')];
    const half = size / 2;
    const at = (x: number, z: number): Vec3 => [x, from + slope * (depth([x, z]) + out), z];
    const middle = at(half, half);
    for (const x of [x0, x1])
        for (const z of [z0, z1])
            for (const beside of [at(half, z), at(x, half)]) {
                const corner = at(x, z);
                const [ax, ay, az] = middle.map((value, axis) => corner[axis] - value);
                const [bx, by, bz] = middle.map((value, axis) => beside[axis] - value);
                const normal: Vec3 = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
                const length = Math.hypot(...normal) * (normal[1] * slope < 0 ? -1 : 1);
                mesh.triangle(material, [corner, beside, middle], normal.map((value) => value / length) as Vec3);
            }
};

/**
 * Closes a slope's end over `side`, `out` from the border, between the level it falls to and the slope itself: the gable
 * over a door, or the inside of the roof and hull where the home beside may have none.
 */
const closeEnd = (
    { mesh, material }: Site,
    side: Side,
    out: number,
    { out: eaves, from, slope }: { out: number; from: number; slope: number },
): void => {
    const height = (across: number) => from + slope * across;
    mesh.triangle(
        material,
        [
            pointOf(side, -eaves, out, height(0)),
            pointOf(side, size + eaves, out, height(0)),
            pointOf(side, size / 2, out, height(size / 2 + eaves)),
        ],
        outOf(side),
    );
};

/** Ribs up the slope of the roof over `side`, from the eaves to the ridge, or to the hip where the roof turns. */
const raiseRibs = ({ mesh, material, beyond }: Site, side: Side, falls: (side: Side) => boolean): void => {
    const { bays, roof, rib } = gallery;
    const [low, high] = endsOf(side);
    for (let index = beyond[low] === 'home' ? 0 : 1; index < bays; index++) {
        const along = (index * size) / bays;
        const depth = Math.min(size / 2, falls(low) ? along : size, falls(high) ? size - along : size);
        const line = (beside: number, up: number): Vec3[] =>
            [-roof.out, depth].map((inwards) =>
                pointOf(side, along + beside, -inwards, roof.from + roof.slope * (inwards + roof.out) + up),
            );
        const { half, height } = rib;
        mesh.strip(material, line(-half, height), line(half, height), [0, 1, 0]);
        mesh.strip(material, line(-half, 0), line(-half, height), outOf(low));
        mesh.strip(material, line(half, 0), line(half, height), outOf(high));
    }
};

/** The edge of the roof up both slopes of a gable: its face, and the underside back to the gable's wall. */
const trimGable = ({ mesh, material, inset }: Site, side: Side): void => {
    const { out, from, slope, verge } = gallery.roof;
    const line = (depth: number, drop: number): Vec3[] =>
        [-out, size / 2, size + out].map((along, index) =>
            pointOf(side, along, depth, from - drop + (index === 1 ? slope * (size / 2 + out) : 0)),
        );
    mesh.strip(material, line(out - inset, 0), line(out - inset, verge), outOf(side));
    mesh.strip(material, line(out - inset, verge), line(gallery.arcade.out - inset, verge), [0, -1, 0]);
};

/** Whether a room is of the player's home and hangs in the open air, so that its outside is seen. */
export const hangsInTheSky = ({ record, edges }: ChunkInfo): boolean =>
    record.zone === 'bedroom' && sides.some((side) => !!zones[edges[side].neighbor.zone].aloft);

/** Raises the gallery round a room of the home that hangs over the clouds; from afar, only its walls, roof and hull. */
export const raiseSkyGallery = (mesh: MeshBatcher, info: ChunkInfo, isFar = false): void => {
    const { edges } = info;
    const beyondOf = (side: Side): Beyond => {
        const { zone } = edges[side].neighbor;
        if (zone === 'bedroom') return 'home';
        return zones[zone].aloft ? 'air' : 'place';
    };
    const beyond = { n: beyondOf('n'), e: beyondOf('e'), s: beyondOf('s'), w: beyondOf('w') };
    const inAir = sides.filter((side) => beyond[side] === 'air');
    const isFallen = inAir.every((side) => edges[side].neighbor.zone === 'fallenSky');
    const site: Site = {
        mesh,
        beyond,
        material: isFallen ? 'aloftBasalt' : 'aloftWhite',
        pointed: isFallen,
        inset: isFar ? farInset : 0,
    };
    const { wall, arcade, roof, hull, footing, cornice } = gallery;
    for (const side of inAir) {
        // The sky raises the wall a door of its own stands in.
        if (edges[side].shape.kind === 'wall') {
            const face = isFar ? arcade.out : wall.out;
            runCourse(site, side, [
                [face, wall.foot],
                [face, wall.head],
            ]);
        }
        runCourse(site, side, footing);
        runCourse(site, side, cornice);
        if (isFar) continue;

        cutArches(site, side);
        raisePilasters(site, side);
    }
    /** An end of the home, with the air to both sides of it, is a gable. */
    const isGable = (side: Side) => beyond[side] !== 'home' && endsOf(side).every((end) => beyond[end] !== 'home');
    const isOut = (side: Side) => beyond[side] !== 'home';
    const isEaves = (side: Side) => isOut(side) && !isGable(side);
    layFolded(site, roof, depthField(isEaves, beyond));
    layFolded(site, hull, depthField(isOut, beyond));
    for (const side of sides) {
        if (isEaves(side) && !isFar) raiseRibs(site, side, isEaves);
        if (isGable(side)) {
            closeEnd(site, side, arcade.out - site.inset, roof);
            trimGable(site, side);
        } else if (!isOut(side)) for (const slope of [roof, hull]) closeEnd(site, side, 0, slope);
    }
};
