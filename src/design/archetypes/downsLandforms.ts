import type { ChunkContext } from '../../construction/ChunkContext';
import { type Landform, mound, shapeGround } from '../../construction/elements/relief';
import { labyrinthWay } from '../../shared/labyrinth';
import { smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { downlandSoil } from '../downland';
import type { Archetype } from './archetype';
import { layEarth } from './recipes';

/**
 * What was once done to the downs, and has been turf ever since: a barrow, a ring, a chalk pit, a bowl, a pond dug
 * on a crest, a maze. Each is the land and nothing else, and nothing is set down on any of them. Where the
 * brook comes too near, the hills roll on without.
 */

/** Metres in from the border over which a landform comes back to the hills. */
const settle: Vec2 = [0.2, 1.5];

/** Everything anyone dug here faces one way, as if toward one sunrise: the angle of it, the same over a whole world. */
const facingOf = (context: ChunkContext): number =>
    hashUnit(hash(context.info.worldSeed, 'downs', 'facing')) * Math.PI * 2;

/**
 * The middle for something reaching `reach` round it: as near the room's own middle as it lies clear of the brook, and of the
 * paths too where it is not `crossed` by them. None where the brook has the room.
 */
const drySpot = (context: ChunkContext, reach: number, crossed = false): Vec2 | undefined => {
    const { size, origin, info } = context;
    const spare = size / 2 - reach;
    const isDry = (center: Vec2): boolean =>
        [0, 0.55, 1].every((share) =>
            Array.from({ length: 16 }, (_, index) => {
                const angle = (index / 16) * Math.PI * 2;
                const [x, z] = [
                    center[0] + Math.cos(angle) * reach * share,
                    center[1] + Math.sin(angle) * reach * share,
                ];
                return downlandSoil(info.worldSeed, [x + origin[0], z + origin[1]]);
            }).every((soil) => !soil || (crossed && soil === 'downsPath')),
        );
    const steps = [0, -0.5, 0.5, -1, 1];
    return steps
        .flatMap((i) => steps.map((j): Vec2 => [size / 2 + i * spare, size / 2 + j * spare]))
        .sort((a, b) => Math.hypot(a[0] - 8, a[1] - 8) - Math.hypot(b[0] - 8, b[1] - 8))
        .find(isDry);
};

/** A ring of ground `radius` metres from `center`, raised by `lift` along its crest, or sunk, and level again `half` metres either side. */
const ringOf =
    (center: Vec2, radius: number, half: number, lift: number): Landform =>
    ([x, z]) =>
        lift * (1 - smoothstep(0, half, Math.abs(Math.hypot(x - center[0], z - center[1]) - radius)));

/** A barrow's own shape: a dome `height` high and `radius` to its foot, rounder on top than a hill ever wears. */
const dome =
    (center: Vec2, radius: number, height: number): Landform =>
    ([x, z]) =>
        height * Math.max(0, 1 - ((x - center[0]) ** 2 + (z - center[1]) ** 2) / radius ** 2) ** 1.2;

/** A round barrow: a green mound over nobody known, a shallow ditch about its foot where the earth was dug from. */
const barrow: Archetype = {
    zone: 'downs',
    label: 'The barrow',
    weight: 0.35,
    holdsOddities: false,
    build: (context) => {
        const center = drySpot(context, 6.2, true);
        if (!center) return;

        const height = context.random.range(1.9, 2.5);
        shapeGround(context, [dome(center, 5.8, height), ringOf(center, 6.1, 1.2, -0.5)], settle);
        context.addSight(center, height, 'sombre');
    },
};

/** The ring: a bank round a level green, its ditch on the inside, and one way in. */
const ring = { bank: 5.6, bankHalf: 1.9, height: 1.7, ditch: 3.4, ditchHalf: 1.4, deep: 0.9, gap: 1.5 } as const;

/** A ring in the turf: a bank with its ditch on the wrong side to keep anyone out, and one way into the green inside. */
const earthRing: Archetype = {
    zone: 'downs',
    label: 'The ring in the turf',
    weight: 0.25,
    holdsOddities: false,
    build: (context) => {
        const center = drySpot(context, ring.bank + ring.bankHalf * 0.6);
        if (!center) return;

        const facing = facingOf(context);
        const [bank, ditch] = [
            ringOf(center, ring.bank, ring.bankHalf, ring.height),
            ringOf(center, ring.ditch, ring.ditchHalf, -ring.deep),
        ];
        const form: Landform = ([x, z]) => {
            const [dx, dz] = [x - center[0], z - center[1]];
            const out = dx * Math.cos(facing) + dz * Math.sin(facing);
            const off = Math.abs(dz * Math.cos(facing) - dx * Math.sin(facing));
            const shut = out > 0 ? smoothstep(ring.gap * 0.5, ring.gap * 1.4, off) : 1;
            return (bank([x, z]) + ditch([x, z])) * shut;
        };
        shapeGround(context, [form], settle);
        context.addSight(center, 0.5, 'sombre');
    },
};

/**
 * The chalk pit, in metres: how far from its middle its face begins and ends, how far out its floor comes up in front, its
 * depth, and how far round the face goes either side of its back, in radians.
 */
const pit = { face: [3.3, 4.7], front: 7, deep: 2.5, round: 1.35 } as const;

/** Which way the hill rises at `center`, as an angle. */
const uphillAt = (context: ChunkContext, [x, z]: Vec2): number => {
    const reach = 4;
    const rise = (dx: number, dz: number) =>
        context.groundHeight([x + dx, z + dz]) - context.groundHeight([x - dx, z - dz]);
    return Math.atan2(rise(0, reach), rise(reach, 0));
};

/** A chalk pit: a bite out of the hillside where the turf is gone and the hill shows white, its floor long grown over. */
const chalkPit: Archetype = {
    zone: 'downs',
    label: 'The chalk pit',
    weight: 0.3,
    holdsOddities: false,
    build: (context) => {
        const center = drySpot(context, pit.front - 0.6);
        if (!center) return;

        const uphill = uphillAt(context, center);
        const dug: Landform = ([x, z]) => {
            const [dx, dz] = [x - center[0], z - center[1]];
            const distance = Math.hypot(dx, dz);
            const back = smoothstep(
                -0.1,
                0.4,
                (dx * Math.cos(uphill) + dz * Math.sin(uphill)) / Math.max(distance, 0.1),
            );
            const [face, front] = [1 - smoothstep(...pit.face, distance), 1 - smoothstep(0.5, pit.front, distance)];
            return -pit.deep * (front + (face - front) * back);
        };
        shapeGround(context, [dug], settle);
        // A crescent of chalk, as broad as the face at its back and run out to nothing where the bank does.
        const arc = (side: number): Vec2[] =>
            Array.from({ length: 25 }, (_, step): Vec2 => {
                const round = step / 12 - 1;
                const [middle, half] = [(pit.face[0] + pit.face[1]) / 2, (pit.face[1] - pit.face[0]) * 0.62];
                const out = middle + side * half * Math.sqrt(1 - round ** 2);
                const angle = uphill + round * pit.round;
                return [center[0] + Math.cos(angle) * out, center[1] + Math.sin(angle) * out];
            });
        context.bareGround({ soil: 'downsPath', outline: [...arc(1), ...arc(-1).reverse()] });
        context.addSight(center, 1, 'sombre');
    },
};

/** A bowl in the hills, deep enough that from its floor there is only grass, all round, and the sky. */
const greenBowl: Archetype = {
    zone: 'downs',
    label: 'The bowl',
    weight: 0.35,
    holdsOddities: false,
    build: (context) => {
        const center = drySpot(context, 7, true);
        if (!center) return;

        shapeGround(context, [mound(center, 7.6, -context.random.range(2.5, 3))], [0.1, 1.2]);
    },
};

/** The pond: how far its water reaches, how far out the hill comes back to itself, its depth, and the rim of trodden chalk. */
const pond = { radius: [2.7, 3.6], banks: 3, deep: 0.55, rim: 0.32 } as const;

/** A dew pond: a round of still water dug high on the hill, where no stream could reach it, with all of the sky in it. */
const dewPond: Archetype = {
    zone: 'downs',
    label: 'The dew pond',
    weight: 0.18,
    holdsOddities: false,
    build: (context) => {
        const radius = context.random.range(...pond.radius);
        const reach = radius + pond.banks;
        const center = drySpot(context, reach);
        if (!center) return;

        const surface = context.groundHeight(center) - 0.12;
        const lie: Landform = (point) => {
            const distance = Math.hypot(point[0] - center[0], point[1] - center[1]);
            const bed = surface - pond.deep * (1 - (distance / radius) ** 2);
            const wanted = distance < radius ? bed : surface + 0.1 * smoothstep(0, 0.6, distance - radius);
            return (wanted - context.groundHeight(point)) * (1 - smoothstep(radius + 0.6, reach, distance));
        };
        shapeGround(context, [lie], settle);
        context.fillHollow({ center, radius: radius + 0.6, surface });
        const shore = Array.from({ length: 49 }, (_, step): Vec2 => {
            const angle = (step / 48) * Math.PI * 2;
            return [center[0] + Math.cos(angle) * (radius + 0.2), center[1] + Math.sin(angle) * (radius + 0.2)];
        });
        layEarth(context, 'downsPath', shore, pond.rim);
        context.keptClear.push(rectAround(center, radius * 0.75));
        for (const point of shore) context.keptClear.push(rectAround(point, pond.rim + 0.15));
        context.addSight(center, 0.3, 'tender');
    },
};

/** The maze cut in the turf, in metres, with half the breadth of its way. */
const maze = { radius: 6.4, pitch: 0.76, heart: 1.1, half: 0.17 } as const;

/** A turf maze: one narrow way cut down to the chalk, seven times round to a green heart, on a hill with nobody to walk it. */
const turfMaze: Archetype = {
    zone: 'downs',
    label: 'The turf maze',
    weight: 0.18,
    holdsOddities: false,
    build: (context) => {
        const center = drySpot(context, maze.radius + 0.3);
        if (!center) return;

        const facing = facingOf(context);
        const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
        const way = labyrinthWay(maze).map(
            ([off, out]): Vec2 => [center[0] + out * cos - off * sin, center[1] + out * sin + off * cos],
        );
        layEarth(context, 'downsPath', way, maze.half);
        // Kept short, or the grass would hide the way.
        for (const point of way) context.keptClear.push(rectAround(point, maze.pitch * 0.45));
        context.addSight(center, 0.2, 'sombre');
    },
};

export const downsLandformArchetypes = {
    barrow,
    earthRing,
    chalkPit,
    greenBowl,
    dewPond,
    turfMaze,
} satisfies Record<string, Archetype>;
