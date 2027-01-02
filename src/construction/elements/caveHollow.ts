import { planDoor } from '../../design/doors';
import { openingConfig, worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { compass } from '../../shared/geometry';
import { clamp, middleOfSpan, smoothstep } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { hashUnit } from '../../shared/random';
import { expandRect, mergeRuns, rectEncloses } from '../../shared/rect';
import { length3, unit } from '../../shared/vectors';
import type { ChunkInfo } from '../../types/chunk';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkRecord, Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import {
    capsule,
    ellipsoid,
    type Field,
    roundBox,
    type Solid,
    smoothMin,
    smoothUnion,
    valueNoise,
} from '../sculpt/sdf';
import { meshField } from '../sculpt/surfaceNets';
import { edgeOpeningHeight } from '../walls';
import type { Keepout } from './rock';
import { type FloorLie, type FloorMouth, layRockFloor } from './rockFloor';
import { type RockGrain, roughen } from './rockRelief';

/**
 * Caves hollowed out of solid rock rather than walled with it. The air of a cave is a distance field:
 * chambers domed over, passages round in section, room kept clear for stairs and pools, chimneys up to
 * the day. The rock round it is meshed as one surface that runs from the floor up the walls and over the
 * roof without a seam, lumpy at every scale. The floor is rock as well, rising and falling (`rockFloor.ts`).
 *
 * Where two such caves meet through an opening, each shapes the mouth from the edge alone, in world space,
 * so the passage runs on from one chunk into the next unbroken. Near the edges a room's chambers and
 * passages give way to the mouths, so the rock stands against the edge walls and hides them.
 */

/** A part of the air of a cave. Heights are metres above the chunk's floor plane. */
export type CaveSpace =
    /** A chamber on an ellipse of floor `radii` across, turned `turn`, its walls curving over to a roof `roof` high. */
    | { kind: 'chamber'; center: Vec2; radii: Vec2; turn: number; roof: number }
    /**
     * A passage along `points`, `half` either side of them at the floor, its roof `roof` over the middle. One
     * tight enough for a bulge of the rock to close has a `core`, as wide and high as a body needs, that the
     * rock never grows into.
     */
    | { kind: 'passage'; points: readonly Vec2[]; half: number; roof: number; core?: { half: number; roof: number } }
    /** Room kept clear up to `roof` where a keepout marks it: for stairs, pools, pits and bridges. */
    | { kind: 'clearing'; keepout: Keepout; roof: number }
    /** A shaft `radius` round from `from` to `to`, up through the roof to the day. */
    | { kind: 'chimney'; from: Vec3; to: Vec3; radius: number }
    /** Rock left standing from floor to roof, `radius` round at its waist and flaring at either end. */
    | { kind: 'pillar'; center: Vec2; radius: number };

export type CaveOptions = {
    spaces: readonly CaveSpace[];
    /** The rock: the first finish over the walls and roof, the last on the wet foot of the walls. */
    materials: readonly MaterialKey[];
    /** Whether the room beyond an edge is hollowed out alike, so that a passage runs on into it. */
    joins: (neighbor: ChunkRecord) => boolean;
    /** How hard the rock overhead bulges and creases in from the seams: 1 as caves are, more for crags and folds. */
    rugged?: number;
    /** What shaped the rock; broken, if not said. */
    grain?: RockGrain;
    /** How its floor lies, if not as caves' do. */
    floor?: FloorLie;
};

/** A spot on the rock: a point on its surface and the unit normal pointing out into the cave. */
export type RockSpot = { position: Vec3; normal: Vec3 };

/** A carved cave, for whatever is hung on its rock afterwards. */
export type Cave = {
    /** How high the rock overhead stands at `point`, if the point is in the open. */
    roofAt: (point: Vec2) => number | undefined;
    /** Up to `count` spots on the walls, between `heights` above the floor, drawn from the room's stream or `from`. */
    wallSpots: (count: number, heights: Vec2, from?: SeededRandom) => RockSpot[];
    /** The rock's surface at `height` straight behind a spot taken from {@link wallSpots}, if it lies there. */
    wallAt: (spot: RockSpot, height: number) => RockSpot | undefined;
};

/**
 * How an edge's seam is meshed: `joined` to a cave carved alike beyond it, `capped` with a face of rock where
 * it opens onto a place built otherwise, or `closed` by the edge wall.
 */
type Seam = 'joined' | 'capped' | 'closed';

/** The opening of a passage at an edge, in the edge's own terms: along it, up from the floor and in from it. */
type Mouth = {
    side: Side;
    along: Vec2;
    heights: Vec2;
    /** How far in from the edge, from beyond it. */
    depth: Vec2;
    radius: number;
    /** The height of the floor it opens onto. */
    floor: number;
    /** Whether it is a gap in the rock rather than a doorway cut in it. */
    wild: boolean;
};

const sides: readonly Side[] = ['n', 's', 'w', 'e'];

/** Metres either side of a chunk border over which a cave's own spaces give way to the mouths alone. */
const seamBand: Vec2 = [0.8, 1.8];

/** How far a point lies along the edge on `side` and in from it. */
const edgeTerms = (side: Side, x: number, z: number, size: number): Vec2 => {
    switch (side) {
        case 'n':
            return [x, z];
        case 's':
            return [x, size - z];
        case 'w':
            return [z, x];
        case 'e':
            return [z, size - x];
    }
};

/** The point `along` the edge on `side` and `depth` in from it. */
const edgePoint = (side: Side, along: number, depth: number, size: number): Vec2 => {
    switch (side) {
        case 'n':
            return [along, depth];
        case 's':
            return [along, size - depth];
        case 'w':
            return [depth, along];
        case 'e':
            return [size - depth, along];
    }
};

/** How far above the floor of a mouth its roof begins to hang down ragged, and does so in full: over anyone's head. */
const ragged: Vec2 = [2.3, 3.1];

/**
 * A box of air with rounded edges, as a mouth is, its roof ragged: negative inside. Where the point lies no nearer than
 * `open`, what it gives is no less than that either, and may leave out how ragged the roof is.
 */
const mouthField = (
    mouth: Mouth,
    size: number,
    [shiftX, shiftY, shiftZ]: Vec3,
): ((x: number, y: number, z: number, open: number) => number) => {
    const { side, radius, floor } = mouth;
    const [alongAt, heightAt, depthAt] = [mouth.along, mouth.heights, mouth.depth].map(
        ([low, high]) => (low + high) / 2,
    );
    const [alongHalf, heightHalf, depthHalf] = [mouth.along, mouth.heights, mouth.depth].map(
        ([low, high]) => (high - low) / 2 - radius,
    );
    const alongX = side === 'n' || side === 's';
    const hang = mouth.wild ? 1 : 0.4;
    // Every point of a cave asks this of every mouth, so it builds no arrays.
    return (x, y, z, open) => {
        const along = alongX ? x : z;
        const depth = side === 'n' ? z : side === 's' ? size - z : side === 'w' ? x : size - x;
        const qx = Math.abs(along - alongAt) - alongHalf;
        const qy = Math.abs(y - heightAt) - heightHalf;
        const qz = Math.abs(depth - depthAt) - depthHalf;
        const box =
            length3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - radius;
        if (box >= open) return box;

        const over = smoothstep(ragged[0], ragged[1], y - floor);
        if (over <= 0) return box;

        // In world space from the edge's own floor, so the rock on either side of a border hangs down alike.
        const swell = valueNoise((x + shiftX) * 1.3, (y + shiftY) * 0.6, (z + shiftZ) * 1.3);
        return box + over * (0.3 + 0.3 * swell) * hang;
    };
};

/** How far from a corner the rock stands back from a door hung in the wall, if that leaves the door's way open. */
const cornerRock = 1.6;

/** How much of a hung door's opening the rock of a corner leaves open at least, for a body to pass. */
const leafWay = 1.1;

/** Where along an open side the rock leaves its mouth, the same from the chunks either side of it. */
export const openMouthAt = ({ worldSeed, edges }: ChunkInfo, side: Side): number =>
    4.6 + hashUnit(worldSeed, edges[side].key, 'caveMouth', 0) * 6.8;

/**
 * The mouths of a chunk's openings and how each edge's seam is meshed. A mouth joined to a cave beyond is
 * shaped from the edge alone and stays inside the opening, so the edge wall is lost in the rock. Where a
 * door hangs or a built place lies beyond, the rock stands back round the opening, and the wall it is set in
 * shows with room for the leaves to swing.
 */
const mouthsOf = (context: ChunkContext, joins: CaveOptions['joins']) => {
    const { size, info } = context;
    const mouths: Mouth[] = [];
    const seams = { n: 'closed', s: 'closed', w: 'closed', e: 'closed' } as Record<Side, Seam>;
    for (const side of sides) {
        const edge = info.edges[side];
        const { shape } = edge;
        if (shape.kind === 'wall' || edge.level < -0.05) continue;

        const roll = (draw: number) => hashUnit(info.worldSeed, edge.key, 'caveMouth', draw);
        const floor = edge.level;
        const beyond = joins(edge.neighbor);
        if (shape.kind === 'open') {
            const [middle, half] = [openMouthAt(info, side), 2.2 + roll(1) * 1.2];
            mouths.push({
                side,
                along: [middle - half, middle + half],
                heights: [floor - 0.6, floor + 3 + roll(2) * 1.2],
                depth: [-1.5, 3.4],
                radius: 1.2,
                floor,
                wild: true,
            });
            seams[side] = beyond ? 'joined' : 'capped';
            continue;
        }
        const { kind } = shape;
        const span: Vec2 = [shape.start, shape.end];
        const leaf = kind === 'door' && !!planDoor(info.worldSeed, edge.key, info.record.zone, edge.neighbor.zone);
        if (beyond && !leaf) {
            const inset = kind === 'door' ? 0.12 : 0.2;
            mouths.push({
                side,
                along: [span[0] + inset, span[1] - inset],
                heights: [floor - 0.6, floor + openingConfig[kind].height - 0.12],
                depth: [-1.5, 3.4],
                radius: kind === 'door' ? 0.45 : 1.1,
                floor,
                wild: false,
            });
            seams[side] = 'joined';
            continue;
        }
        const top = floor + edgeOpeningHeight(context, side);
        const width = span[1] - span[0];
        mouths.push(
            {
                side,
                along: [
                    Math.max(Math.min(cornerRock, span[1] - leafWay), span[0] - 1),
                    Math.min(Math.max(size - cornerRock, span[0] + leafWay), span[1] + 1),
                ],
                heights: [floor - 0.6, top + 0.9],
                depth: [0.25, Math.max(3, width + 0.7)],
                radius: 0.9,
                floor,
                wild: false,
            },
            {
                side,
                along: [span[0] - 0.15, span[1] + 0.15],
                heights: [floor - 0.6, top + 0.15],
                depth: [-1.5, 0.8],
                radius: 0.05,
                floor,
                wild: false,
            },
        );
    }
    return { mouths, seams };
};

/**
 * The way through a doorway the rock lets a body by: `half` either side of its middle, four columns of the grid
 * that stops bodies, and `depth` in from the seam, where the passage behind the mouth has widened.
 */
const doorwayFloor = { half: 0.5, depth: 2.25 };

/**
 * The floor of each doorway onto a cave carved alike. The rock of a narrow one leaves a body just room to
 * pass, and the grid that stops bodies at the rock, coarser than the rock itself, may not.
 */
const doorwaysOf = ({ info, size }: ChunkContext, seams: Record<Side, Seam>): Rect[] =>
    sides.flatMap((side) => {
        const { shape, level } = info.edges[side];
        if (shape.kind !== 'door' || seams[side] !== 'joined' || Math.abs(level) > 0.05) return [];

        const middle = (shape.start + shape.end) / 2;
        const [ax, az] = edgePoint(side, middle - doorwayFloor.half, 0, size);
        const [bx, bz] = edgePoint(side, middle + doorwayFloor.half, doorwayFloor.depth, size);
        return [{ x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz) }];
    });

/** The shortest distance from `[x, z]` to the path through `points`. */
export const distanceToPath = (points: readonly Vec2[], x: number, z: number): number => {
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[Math.min(i + 1, points.length - 1)];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const length = dx * dx + dz * dz;
        const t = length > 1e-9 ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / length, 0, 1) : 0;
        const offX = x - a[0] - dx * t;
        const offZ = z - a[1] - dz * t;
        best = Math.min(best, offX * offX + offZ * offZ);
    }
    return Math.sqrt(best);
};

/** How much wider a passage is at its widest, in metres: water and lava never cut a way as wide here as there. */
const passageWidens = 0.45;

/**
 * A passage, round in section, its floor `half` either side of the path and its crown at `roof`, and here and there up to
 * `widens` wider.
 */
const passageSolid = (points: readonly Vec2[], half: number, roof: number, widens = 0): Solid => {
    const path = points.filter((_, index) => index % 2 === 0 || index === points.length - 1);
    const middle = Math.min(0.8, roof * 0.3);
    const rise = roof - middle;
    const across = half / Math.sqrt(1 - (middle / rise) ** 2);
    const scale = Math.min(across, rise);
    const xs = path.map(([x]) => x);
    const zs = path.map(([, z]) => z);
    return {
        field: (x, y, z) => {
            const away = distanceToPath(path, x, z);
            const wider =
                widens > 0 && away > across * 0.6 && away < across + 1.6
                    ? widens * Math.max(0, valueNoise(x * 0.5, 2.3, z * 0.5))
                    : 0;
            const d = away / (across + wider * 1.6);
            const h = (y - middle) / rise;
            return (Math.sqrt(d * d + h * h) - 1) * scale;
        },
        bounds: [
            [Math.min(...xs) - across - widens, middle - rise, Math.min(...zs) - across - widens],
            [Math.max(...xs) + across + widens, roof, Math.max(...zs) + across + widens],
        ],
    };
};

/** A chamber: an ellipsoid of air sat low on the floor, its crown pressed flat into a roof that curves down at its edges. */
const chamberSolid = (center: Vec2, [rx, rz]: Vec2, turn: number, roof: number): Solid => {
    const middle = 0.6;
    const rise = (roof - middle) * 1.3;
    const widen = 1 / Math.sqrt(1 - (middle / rise) ** 2);
    const dome = ellipsoid([center[0], middle, center[1]], [rx * widen, rise, rz * widen], [0, 1, 0], turn);
    return { field: (x, y, z) => -smoothMin(-dome.field(x, y, z), roof - y, 1.6), bounds: dome.bounds };
};

const clearingSolid = (keepout: Keepout, roof: number): Solid => {
    if (keepout.kind === 'disc') {
        const radius = Math.min(keepout.radius, roof);
        const [x, z] = keepout.center;
        const top = Math.max(-0.6, roof - radius);
        // An upright capsule, plainly: a room lays dozens of these along the lips of a chasm.
        return {
            field: (px, py, pz) => {
                const [dx, dy, dz] = [px - x, py - Math.max(-0.6, Math.min(top, py)), pz - z];
                return Math.sqrt(dx * dx + dy * dy + dz * dz) - radius;
            },
            bounds: [
                [x - radius, -0.6 - radius, z - radius],
                [x + radius, top + radius, z + radius],
            ],
        };
    }
    const { x0, z0, x1, z1 } = keepout.rect;
    const half: Vec3 = [(x1 - x0) / 2 + keepout.margin, (roof + 0.6) / 2, (z1 - z0) / 2 + keepout.margin];
    return roundBox([(x0 + x1) / 2, (roof - 0.6) / 2, (z0 + z1) / 2], half, Math.min(0.8, ...half));
};

/** A pillar's distance field: a column waisted in the middle, flaring into the floor and the roof. */
const pillarField = ([cx, cz]: Vec2, radius: number, height: number): Field => {
    const waist = height * 0.45;
    return (x, y, z) => {
        const flare = (y - waist) / waist;
        return Math.hypot(x - cx, z - cz) - radius * (1 + 0.9 * flare * flare);
    };
};

/**
 * A passage that sets off from an opening begins at that opening's mouth, wherever along the edge its own
 * path met it: an open side's mouth is placed by the edge, not by the room.
 */
const fromTheMouths = (points: readonly Vec2[], mouths: readonly Mouth[], size: number): Vec2[] => {
    const [start] = points;
    const mouth = mouths.find(({ side }) => edgeTerms(side, start[0], start[1], size)[1] < 0.5);
    if (!mouth) return [...points];

    const inner = edgePoint(mouth.side, middleOfSpan(mouth.along), 3, size);
    return [inner, ...points.filter(([x, z]) => edgeTerms(mouth.side, x, z, size)[1] > 3.2)];
};

/** The room under raised openings that a stair or balcony climbs to, which the rock leaves open. */
const stairRoof = (context: ChunkContext): number =>
    Math.max(
        3.4,
        ...sides
            .map((side) => context.info.edges[side])
            .filter((edge) => edge.shape.kind !== 'wall' && edge.level > 0.05)
            .map((edge) => edge.level + 3.6),
    );

/** How far past its chunk a cave's fields are asked, in metres: a cell of its rock and a bit. */
const asked = 2;

/**
 * The nearest of `solids` to a point, skipping those whose bounds lie well away from it. A room lays hundreds of them, so
 * they are looked up by the square metre of floor they stand over.
 */
const nearestOf = (solids: readonly Solid[]): Field => {
    if (!solids.length) return () => 4;

    const across = worldConfig.chunkSize + asked * 2;
    const squares = Array.from({ length: across * across }, (): number[] => []);
    const square = (at: number) => clamp(Math.floor(at + asked), 0, across - 1);
    for (const [index, { bounds }] of solids.entries()) {
        const [low, high] = bounds;
        for (let j = square(low[2] - 1); j <= square(high[2] + 1); j++)
            for (let i = square(low[0] - 1); i <= square(high[0] + 1); i++) squares[j * across + i].push(index);
    }
    const fields = solids.map(({ field }) => field);
    const reaches = Float64Array.from(
        solids.flatMap(({ bounds: [low, high] }) => [...low.map((end) => end - 1), ...high.map((end) => end + 1)]),
    );
    return (x, y, z) => {
        let nearest = 4;
        const near = squares[square(z) * across + square(x)];
        for (let each = 0; each < near.length; each++) {
            const index = near[each];
            const at = index * 6;
            if (
                x < reaches[at] ||
                y < reaches[at + 1] ||
                z < reaches[at + 2] ||
                x > reaches[at + 3] ||
                y > reaches[at + 4] ||
                z > reaches[at + 5]
            )
                continue;
            nearest = Math.min(nearest, fields[index](x, y, z));
        }
        return nearest;
    };
};

/** The spaces of a cave gathered into fields: what its chambers and passages open, what is kept clear. */
type CaveShape = { local: Field; kept: Field; pillars: Field[]; chimneys: Solid[]; cores: Solid[] };

const shapeOf = (context: ChunkContext, spaces: readonly CaveSpace[], mouths: readonly Mouth[]): CaveShape => {
    const { size } = context;
    const solids: Solid[] = [];
    const clearings: Solid[] = [];
    const pillars: Field[] = [];
    const chimneys: Solid[] = [];
    const cores: Solid[] = [];
    for (const space of spaces) {
        if (space.kind === 'chamber') solids.push(chamberSolid(space.center, space.radii, space.turn, space.roof));
        else if (space.kind === 'passage') {
            const points = fromTheMouths(space.points, mouths, size);
            solids.push(passageSolid(points, space.half, space.roof, passageWidens));
            if (space.core) cores.push(passageSolid(points, space.core.half, space.core.roof));
        } else if (space.kind === 'clearing') clearings.push(clearingSolid(space.keepout, space.roof));
        else if (space.kind === 'chimney') chimneys.push(capsule(space.from, space.to, space.radius));
        else pillars.push(pillarField(space.center, space.radius, context.ceilingHeight));
    }
    const stairs = stairRoof(context);
    for (const stairwell of context.stairwells.filter((rect) => !context.hewn.stairwells.includes(rect)))
        clearings.push(clearingSolid({ kind: 'rect', rect: stairwell, margin: 0.6, soft: false }, stairs));
    return {
        local: solids.length ? smoothUnion(1.4, ...solids).field : () => 4,
        kept: nearestOf(clearings),
        pillars,
        chimneys,
        cores,
    };
};

/** How far the rock stands back from where bodies walk on hewn stairs before it is roughened, in metres. */
const hewnSlack = 0.45;

/** How wide the fillet between hewn rock and the walls round it is, and the most its lumps stand out, in metres. */
const meldWidth = 0.5;
const mostLumps = 0.32;

/**
 * The rock a room hewed and the air over its steps (see `hewn.ts`), as fields. Neither reaches the seams,
 * where the mouths alone decide, and a skin of rock is left over the edge walls a stair climbs against.
 */
const hewnFieldsOf = (context: ChunkContext) => {
    const { size } = context;
    const air = nearestOf(context.hewn.air);
    const rock = nearestOf(context.hewn.rock);
    const skin = worldConfig.wallHalfThickness;
    const hasRock = context.hewn.rock.length > 0;
    return {
        any: context.hewn.air.length + context.hewn.rock.length > 0,
        /** How far a point lies in from the edge walls' skin of rock, from 0 at it to 1 clear of it. */
        reach: (x: number, z: number) => smoothstep(skin + 0.12, skin + 0.42, Math.min(x, z, size - x, size - z)),
        air,
        /**
         * `open` with the hewn rock melded into it, lumpy as rock is cut and filleted into the walls round
         * it, at a point in world space `world`.
         */
        meld: (open: number, [x, y, z]: Vec3, [wx, wy, wz]: Vec3, reach: number): number => {
            if (!hasRock) return open;

            const hewn = rock(x, y, z);
            // Further off than its lumps and the fillet reach, it changes nothing.
            if (mostLumps - hewn - (1 - reach) * 2 + meldWidth < open) return open;

            const lumps =
                0.2 * valueNoise(wx * 0.8 + 5.3, wy * 0.9, wz * 0.8) +
                0.08 * valueNoise(wx * 2.2, wy * 2.2 + 3.1, wz * 2.2) +
                0.03 * valueNoise(wx * 5, wy * 5, wz * 5);
            const solid = -(hewn + lumps) - (1 - reach) * 2;
            return -smoothMin(-open, -solid, meldWidth);
        },
    };
};

/**
 * The air of a cave: negative in the open, positive in the rock. `melded`, the rock it hewed for stairs and
 * lips is in it; left out, the rest of the rock, which alone stops bodies, the hewn rock having colliders of
 * its own.
 */
const airOf = (
    context: ChunkContext,
    shape: CaveShape,
    mouths: readonly Mouth[],
    seams: Record<Side, Seam>,
    { rugged, grain, melded }: { rugged: number; grain: RockGrain; melded: boolean },
): Field => {
    const { size, info } = context;
    const [ox, oz] = context.origin;
    const shift = (info.worldSeed % 997) * 3.17;
    const ceiling = context.ceilingHeight;
    const mouthFields = mouths.map((mouth) => mouthField(mouth, size, [ox + shift, info.elevation, oz]));
    const cores = nearestOf(shape.cores);
    // The pits, shafts and fissures already cut in the floor.
    const holes = [...context.floorHoles];
    const hewn = hewnFieldsOf(context);
    const overHole = (x: number, z: number): boolean => holes.some((hole) => rectEncloses(hole, [x, z]));
    const beyondSide = (x: number, z: number): Side | undefined =>
        x < 0 ? 'w' : x > size ? 'e' : z < 0 ? 'n' : z > size ? 's' : undefined;
    return (x, y, z) => {
        const beyond = beyondSide(x, z);
        if (beyond && seams[beyond] === 'capped') return -1;
        if (beyond && seams[beyond] === 'closed') return 1;

        let open = 4;
        for (const field of mouthFields) open = Math.min(open, field(x, y, z, open));
        const inward = Math.min(x, z, size - x, size - z);
        // Clearings reach the edge walls, for the stairs and landings against them; only on the seam itself
        // does the mouth alone decide.
        const reach = smoothstep(0, 0.4, inward);
        if (reach > 0) open += (Math.min(open, shape.kept(x, y, z)) - open) * reach;
        const blend = smoothstep(seamBand[0], seamBand[1], inward);
        if (blend > 0) {
            let inner = smoothMin(open, shape.local(x, y, z), 1.4);
            for (const pillar of shape.pillars) inner = -smoothMin(-inner, pillar(x, y, z), 0.9);
            open += (inner - open) * blend;
        }
        const walked = hewn.any ? hewn.air(x, y, z) + (1 - hewn.reach(x, z)) * 2 : 4;
        open = Math.min(open, walked + hewnSlack);
        open = Math.max(open, y - (ceiling - 0.3));
        for (const chimney of shape.chimneys) open = Math.min(open, chimney.field(x, y, z));
        if (overHole(x, z)) open = Math.min(open, y * 3 - 0.8);
        const world: Vec3 = [x + ox + shift, y + info.elevation, z + oz];
        open = roughen(open, world, y, blend, { rugged, grain });
        open += (Math.min(open, cores(x, y, z)) - open) * blend;
        if (!hewn.any) return open;

        // Blended rather than cut, so the rock rounds off into the air kept over steps instead of meeting it square.
        return smoothMin(melded ? hewn.meld(open, [x, y, z], world, hewn.reach(x, z)) : open, walked, 0.35);
    };
};

/** How far round the foot of a stair the floor is level, in metres. */
const stairMargin = 0.3;

/** Where the floor runs on over an edge: wherever a cave carved alike lies level beyond it with no doorway between them. */
const floorMouthsOf = ({ info }: ChunkContext, mouths: readonly Mouth[], seams: Record<Side, Seam>): FloorMouth[] =>
    mouths.flatMap(({ side, along }) => {
        const { shape, level } = info.edges[side];
        if (seams[side] !== 'joined' || shape.kind === 'door' || Math.abs(level) > 0.05) return [];

        return [{ side, middle: middleOfSpan(along), half: (along[1] - along[0]) / 2 }];
    });

/** The height of the roof over `[x, z]`, found by climbing out of the air and closing in on the rock. */
const roofOver = (air: Field, ceiling: number, [x, z]: Vec2): number | undefined => {
    if (air(x, 1, z) >= 0) return undefined;

    let [low, high] = [1, 1];
    while (high < ceiling + 1 && air(x, high, z) < 0) [low, high] = [high, high + 0.3];
    for (let refine = 0; refine < 6; refine++) {
        const middle = (low + high) / 2;
        if (air(x, middle, z) < 0) low = middle;
        else high = middle;
    }
    return (low + high) / 2;
};

/**
 * Hollows the chunk out of rock as `options` says: meshes the rock round the air, stops the player at it,
 * and reserves the floor it stands on. Call it once the room's own clearings are known and before anything
 * is hung on the rock.
 */
export const carveCave = (context: ChunkContext, options: CaveOptions): Cave => {
    const { size, random } = context;
    const { mouths, seams } = mouthsOf(context, options.joins);
    context.hewn.melded = true;
    const shape = shapeOf(context, options.spaces, mouths);
    const { rugged = 1, grain = 'broken' } = options;
    const air = airOf(context, shape, mouths, seams, { rugged, grain, melded: true });
    layRockFloor(context, air, {
        grain,
        mouths: floorMouthsOf(context, mouths, seams),
        rock: grain === 'molten' ? 'hellFloor' : options.materials[0],
        level: [...context.stairwells, ...context.hewn.ground].map((rect) => expandRect(rect, stairMargin)),
        lie: options.floor ?? {},
    });
    meshRock(context, air, seams, options.materials);
    const blocked = stopAtRock(
        context,
        context.hewn.rock.length ? airOf(context, shape, mouths, seams, { rugged, grain, melded: false }) : air,
        doorwaysOf(context, seams),
    );
    for (const { rect, top } of context.hewn.stops) {
        context.addBoxCollider(rect, { bottom: -0.4, top });
        context.placement.reserve(rect);
    }
    return {
        roofAt: (point) => roofOver(air, context.ceilingHeight, point),
        wallSpots: (count, [low, high], from = random) => {
            const spots: RockSpot[] = [];
            for (let attempt = 0; attempt < count * 8 && spots.length < count && blocked.edges.length; attempt++) {
                const edge = from.pick(blocked.edges);
                const spot = surfaceToward(air, edge.from, edge.toward, from.range(low, high));
                const [x, , z] = spot?.position ?? [-1, 0, -1];
                if (spot && Math.min(x, z, size - x, size - z) > 0.3) spots.push(spot);
            }
            return spots;
        },
        wallAt: ({ position, normal }, height) => {
            const out = Math.hypot(normal[0], normal[2]) || 1;
            const [ux, uz] = [normal[0] / out, normal[2] / out];
            const from: Vec2 = [position[0] + ux * 0.8, position[2] + uz * 0.8];
            return surfaceToward(air, from, [from[0] - ux, from[1] - uz], height);
        },
    };
};

/** The most cells the rock is meshed in across a chunk: fine enough for the joints of broken rock to show. */
const finestAcross = 64;

/** How far under the floor the rock is meshed, in metres: past any slope between two of its points. */
const unseenBelow = 0.32;

/**
 * Meshes the rock round `air` on a lattice set in world space, so that neighbouring caves sample their
 * seams alike, and keeps the faces this chunk owns: its own half of a joined seam, the whole of a capped
 * one, and none in the plane of a closed one, which its wall covers.
 */
const meshRock = (context: ChunkContext, air: Field, seams: Record<Side, Seam>, materials: readonly MaterialKey[]) => {
    const { size, mesh, info } = context;
    const [ox, oz] = context.origin;
    const across = Math.max(24, Math.round(finestAcross * Math.min(1, mesh.detail)));
    const cell = size / across;
    // Down a hole the rock of its brink and of whatever bridges it shows from beneath.
    const deepest = context.floorHoles.length ? -0.9 : -0.65;
    const lowest = Math.floor((deepest + info.elevation) / cell) * cell - info.elevation;
    const layers = Math.ceil((context.ceilingHeight + 0.6 - lowest) / cell) + 1;
    const slack = cell * 0.01;
    const keepsAcross = (start: number, along: boolean, low: Seam, high: Seam): boolean => {
        const from = low === 'capped' ? -cell : 0;
        const lowOk = along || low !== 'closed' ? start > from - slack : start > slack;
        const highOk = along
            ? start < (high === 'capped' ? size + cell : size) - slack
            : start < (high === 'capped' ? size + slack : size - slack);
        return lowOk && highOk;
    };
    const holes = context.floorHoles.map((hole) => expandRect(hole, cell * 2));
    /** Whether rock at a height shows: under the floor nobody sees it but down a hole. */
    const shows = (x: number, y: number, z: number): boolean =>
        y > Math.min(0, context.groundHeight([x, z])) - unseenBelow || holes.some((hole) => rectEncloses(hole, [x, z]));
    const { positions, normals } = meshField((x, y, z) => -air(x, y, z), {
        origin: [-cell, lowest, -cell],
        counts: [across + 3, layers, across + 3],
        cell,
        isRough: true,
        keeps: ([x, y, z], axis) =>
            keepsAcross(x, axis === 0, seams.w, seams.e) &&
            keepsAcross(z, axis === 2, seams.n, seams.s) &&
            shows(x, y, z),
    });
    const [dry, wet] = [materials[0], materials.at(-1) ?? materials[0]];
    for (let v = 0; v < positions.length; v += 9) {
        const corners = [0, 3, 6].map((at): Vec3 => [positions[v + at], positions[v + at + 1], positions[v + at + 2]]);
        const facing = [0, 3, 6].map((at): Vec3 => [normals[v + at], normals[v + at + 1], normals[v + at + 2]]);
        const [cx, cy, cz] = [0, 1, 2].map((axis) => (corners[0][axis] + corners[1][axis] + corners[2][axis]) / 3);
        const tide = 0.9 + 0.7 * valueNoise((cx + ox) * 0.3, 7.7, (cz + oz) * 0.3);
        const projection: Vec3 = [
            facing[0][0] + facing[1][0] + facing[2][0],
            facing[0][1] + facing[1][1] + facing[2][1],
            facing[0][2] + facing[1][2] + facing[2][2],
        ];
        mesh.smoothTriangle(
            cy < tide ? wet : dry,
            [corners[0], corners[1], corners[2]],
            [facing[0], facing[1], facing[2]],
            projection,
        );
    }
};

/** A step from a column in the open towards a neighbour in the rock, for finding the wall between them. */
type WallStep = { from: Vec2; toward: Vec2 };

/**
 * Stops the player wherever the rock stands at body height: columns of a fine grid merged into boxes, the
 * floor under each reserved. It lets bodies through `doorways`, whose floor stays reserved all the same.
 * Returns the steps from open columns into the rock beside them.
 */
const stopAtRock = (context: ChunkContext, air: Field, doorways: readonly Rect[]): { edges: WallStep[] } => {
    const { size } = context;
    const step = 0.25;
    const count = Math.round(size / step);
    const heights = [0.2, 0.7, 1.2, 1.7];
    const { ground } = context.hewn;
    const solid = Array.from({ length: count * count }, (_, index) => {
        const [x, z] = [((index % count) + 0.5) * step, (Math.floor(index / count) + 0.5) * step];
        if (ground.some((rect) => rectEncloses(rect, [x, z]))) return false;
        return heights.some((y) => air(x, y, z) > -0.02);
    });
    const solidAt = (i: number, j: number) => i >= 0 && j >= 0 && i < count && j < count && solid[j * count + i];
    // The rock stops bodies on the floor it was sampled at, not those on stairs and landings above it or in a
    // shaft below; hewn stairs stop them with colliders of their own.
    const inDoorway = (i: number, j: number) => {
        const [x, z] = [(i + 0.5) * step, (j + 0.5) * step];
        return doorways.some((rect) => x >= rect.x0 && x <= rect.x1 && z >= rect.z0 && z <= rect.z1);
    };
    for (const rect of mergeRuns((i, j) => solidAt(i, j) && !inDoorway(i, j), count, step))
        context.addBoxCollider(rect, { bottom: -0.4, top: 2 });
    for (const rect of mergeRuns(solidAt, count, step)) context.placement.reserve(rect);
    const edges: WallStep[] = [];
    for (let j = 1; j < count - 1; j++)
        for (let i = 1; i < count - 1; i++) {
            if (solidAt(i, j)) continue;

            for (const [di, dj] of compass)
                if (solidAt(i + di, j + dj))
                    edges.push({
                        from: [(i + 0.5) * step, (j + 0.5) * step],
                        toward: [(i + di + 0.5) * step, (j + dj + 0.5) * step],
                    });
        }
    return { edges };
};

/** The rock's surface at `height` between an open point and the rock, with its normal, if it lies between. */
const surfaceToward = (air: Field, from: Vec2, toward: Vec2, height: number): RockSpot | undefined => {
    const [dx, dz] = [toward[0] - from[0], toward[1] - from[1]];
    const length = Math.hypot(dx, dz) || 1;
    const [ux, uz] = [dx / length, dz / length];
    if (air(from[0], height, from[1]) >= 0) return undefined;

    let [near, far] = [0, 0];
    while (far < 2.5 && air(from[0] + ux * far, height, from[1] + uz * far) < 0) [near, far] = [far, far + 0.1];
    if (far >= 2.5) return undefined;

    for (let refine = 0; refine < 6; refine++) {
        const middle = (near + far) / 2;
        if (air(from[0] + ux * middle, height, from[1] + uz * middle) < 0) near = middle;
        else far = middle;
    }
    const [x, z] = [from[0] + ux * near, from[1] + uz * near];
    const e = 0.05;
    const gradient: Vec3 = [
        air(x - e, height, z) - air(x + e, height, z),
        air(x, height - e, z) - air(x, height + e, z),
        air(x, height, z - e) - air(x, height, z + e),
    ];
    return { position: [x, height, z], normal: unit(gradient) };
};
