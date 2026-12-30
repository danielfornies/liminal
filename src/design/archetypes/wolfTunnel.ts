import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { type Crags, raiseCrags } from '../../construction/elements/crags';
import { addLimb } from '../../construction/elements/nature';
import { type Landform, shapeGround } from '../../construction/elements/relief';
import { rectKeepout, trailKeepouts } from '../../construction/elements/rock';
import { addAnimalSkull } from '../../construction/props/rockProps';
import { landWater } from '../../construction/terrain';
import { closestOnSegment, distanceBetween } from '../../shared/geometry';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { rectAround, rectOf } from '../../shared/rect';
import type { Lair } from '../../types/chunk';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import { lurkingConfig } from '../lurkingWolf';
import { onlyWayConfig } from '../onceOnly';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { askew, layTrails, randomTurns, type Trail } from './recipes';
import { standTrees } from './swamp';

/**
 * How the bank and the way under it lie, in metres in from the side it leads out by:
 *
 * - how `deep` the bank is, and how far its face `leans` back;
 * - where the tunnel `bends`, which keeps that light out of sight of whoever looks in, and where the wolf has its `lair`;
 * - how far `aside` of the way out the mouth is, and how far `clear` of the sides of the room;
 * - how wide and high the tunnel is, the hollow the wolf has made itself in it, and its far end;
 * - how high the bank stands, and how it rises further back.
 */
const bank = {
    deep: 9.2,
    leans: 0.9,
    bends: [2.2, 2.2] as Vec2,
    lair: 4.5,
    aside: 3.4,
    clear: 6.2,
    tunnel: { half: 0.92, roof: 1.5 },
    hollow: { half: 1.25, roof: 1.62 },
    end: { half: 1.2, roof: 1.85 },
    heights: [2.7, 4.8] as Vec2,
    rise: 0.75,
} as const;

/** The ground trodden dry before the mouth: how far out its middle lies, how far it reaches, and how high over the water. */
const trodden = { out: 2.4, reach: 2.3, slopes: 1.9, over: 0.14 } as const;

/**
 * Where the wolf lies once it is dead, clear of the way in: how far out from the mouth and to one side of it its middle is, how
 * far round from the way out it is turned, and the ground kept free for it, half as wide and as long as it is.
 */
const fallen = { out: 2.7, aside: 3, turned: 0.15, wide: 1.2, long: 2.5 } as const;

/**
 * Where a preview of this room alone begins (`?archetype=wolfTunnel`), looking at the mouth: how far out from it, and how far to
 * one side, the best first.
 */
const begins = { out: 6, aside: [0, 1.4, -1.4, 2.8, -2.8] } as const;

/** The way `u` metres along the side `side` and `v` metres in from it. */
const from =
    (side: Side) =>
    ([u, v]: Vec2): Vec2 => {
        const [x, , z] = wallFacePoint(side, u, 0, v - worldConfig.wallHalfThickness);
        return [x, z];
    };

/** The side the way on leaves by: as the walk has it, or, where there is no walk, the first that is open. */
const wayOut = ({ info }: ChunkContext): Side =>
    info.onward ?? sides.find((side) => info.edges[side].shape.kind !== 'wall') ?? 'n';

/** Where everything lies, in chunk coordinates: `path` runs from the way out, round the bend, past the lair and out of the mouth. */
type Lie = { side: Side; path: Vec2[]; lair: Vec2; back: Vec2; mouth: Vec2; before: Vec2; out: Vec2; open: Rect };

/** How far a point lies from `path`, and how far along the path from its start the place nearest it is, in metres. */
const alongside = (path: readonly Vec2[], point: Vec2): { off: number; along: number } => {
    let [off, along, walked] = [Number.POSITIVE_INFINITY, 0, 0];
    for (const [index, to] of path.slice(1).entries()) {
        const from = path[index];
        const nearest = closestOnSegment(point, from, to);
        const away = distanceBetween(point, nearest);
        if (away < off) [off, along] = [away, walked + distanceBetween(from, nearest)];
        walked += distanceBetween(from, to);
    }
    return { off, along };
};

/**
 * Treads the floor of the tunnel and the ground before its mouth: level from out there as far in as the wolf lies, over
 * whatever water stands there, and from there up or down to where the land lies at the far end.
 */
const tread = (context: ChunkContext, { path, lair, mouth, before }: Lie): void => {
    const { terrain } = context;
    const level = Math.max(
        ...[mouth, before].map((point) =>
            Math.max(
                context.groundHeight(point) - 0.1,
                (landWater(terrain, point) ?? Number.NEGATIVE_INFINITY) + trodden.over,
            ),
        ),
    );
    const { half } = bank.hollow;
    const end = context.groundHeight(path[0]);
    const levels = alongside(path, lair).along - half;
    const way: Landform = (point) => {
        const { off, along } = alongside(path, point);
        const share = Math.max(
            1 - smoothstep(half, half + 1.4, off),
            1 - smoothstep(trodden.reach, trodden.reach + trodden.slopes, distanceBetween(point, before)),
        );
        return share * (lerp(end, level, clamp(along / levels, 0, 1)) - context.groundHeight(point));
    };
    shapeGround(context, [way], [0, 1.4]);
};

/** Roots hanging over the mouth of the tunnel, like something's teeth, and one or two that feel their way down beside it. */
const hangRoots = (
    context: ChunkContext,
    mouth: Vec2,
    out: Vec2,
    roofAt: (point: Vec2) => number | undefined,
): void => {
    const { random } = context;
    const across: Vec2 = [-out[1], out[0]];
    for (let root = 0; root < 11; root++) {
        const aside = lerp(-1.25, 1.25, (root + random.range(0.2, 0.8)) / 11);
        const at = (outwards: number, slide = 0): Vec2 => [
            mouth[0] + out[0] * outwards + across[0] * (aside + slide),
            mouth[1] + out[1] * outwards + across[1] * (aside + slide),
        ];
        const start = at(-0.35);
        const ground = context.groundHeight(start);
        const roof = roofAt(start) ?? 1.7;
        const isBeside = Math.abs(aside) > 0.8;
        // Over the way in they end above the head of whoever crouches.
        const ends = isBeside ? random.range(-0.1, 0.5) : random.range(1.24, 1.36);
        const top = ground + Math.max(roof, 1.5) + random.range(0.1, 0.4);
        const [low, end] = [
            at(random.range(0.05, 0.2), random.range(-0.1, 0.1)),
            at(random.range(0, 0.18), random.range(-0.15, 0.15)),
        ];
        const line: Vec3[] = [
            [start[0], top, start[1]],
            [low[0], lerp(top, ground + ends, 0.45), low[1]],
            [end[0], ground + ends, end[1]],
        ];
        addLimb(context, 'mireBark', line, {
            radii: [random.range(0.025, 0.06), 0.006],
            sides: 5,
            rings: 7,
            gnarl: 0.09,
        });
    }
};

const layOut = (context: ChunkContext): Lie => {
    const { random, size, info } = context;
    const side = wayOut(context);
    const { shape } = info.edges[side];
    const [start, end] =
        shape.kind === 'open' ? [0, random.pick(onlyWayConfig.ways) * 2] : (openSpanOf(shape) ?? [0, size]);
    const exit = (start + end) / 2;
    const hand = Math.abs(exit - size / 2) > 1 ? Math.sign(size / 2 - exit) : random.pick([-1, 1]);
    const along = clamp(exit + hand * bank.aside, bank.clear, size - bank.clear);
    const at = from(side);
    const [bend, straight] = bank.bends;
    const [mouth, lair] = [at([along, bank.deep]), at([along, bank.lair])];
    const long = bank.deep - bank.lair;
    return {
        side,
        path: [at([exit, -0.8]), at([exit, bend]), at([along, straight]), lair, mouth, at([along, bank.deep + 1.2])],
        lair,
        back: at([along, bank.lair - 0.5]),
        mouth,
        before: at([along, bank.deep + trodden.out]),
        out: [Math.round((mouth[0] - lair[0]) / long), Math.round((mouth[1] - lair[1]) / long)],
        open: rectOf(...at([-2, bank.deep]), ...at([size + 2, size + 2])),
    };
};

/** How far along an open side `each` the way comes in: clear of the bank before the side `out` leads by. */
const comesIn = (out: Side, each: Side): number => {
    const size = worldConfig.chunkSize;
    if (each === out || each === oppositeSide[out]) return size / 2;

    const clear = (bank.deep + size) / 2;
    return out === 'n' || out === 'w' ? clear : size - clear;
};

/** The dark of the tunnel: a box round both its legs, whole but for the ends of it, whose light it lets in. */
const darkOf = (context: ChunkContext, { path: [exit], mouth, out }: Lie): Lair['dark'] => {
    // The face of the bank stands back from its foot, so the dark begins a little way in.
    const long = bank.deep - bank.leans;
    const middle = bank.leans + long / 2;
    const across = Math.abs((mouth[0] - exit[0]) * out[1] - (mouth[1] - exit[1]) * out[0]);
    return {
        middle: [mouth[0] - out[0] * middle, mouth[1] - out[1] * middle],
        outward: out,
        across: across + bank.hollow.half + 0.2,
        along: long / 2,
        top: context.groundHeight(mouth) + bank.hollow.roof + lurkingConfig.dark.over,
        rise: Math.max(0, context.groundHeight(exit) - context.groundHeight(mouth)) / long,
    };
};

/** Raises the bank from one closed side of the room to the other, and bores the tunnel through it. */
const raiseBank = (context: ChunkContext, { side, path, lair, back, open }: Lie, trails: readonly Trail[]): Crags => {
    // A way in through a gap in the bank's own stretch of a side is cut through it.
    const ways = trails.filter((trail) => context.info.edges[trail.side].shape.kind !== 'open');
    return raiseCrags(context, {
        mass: {
            ways: [rectKeepout(open, 0), ...trailKeepouts(ways, 1.4)],
            heights: bank.heights,
            rise: bank.rise,
            against: sides,
        },
        tunnels: [
            { points: path, ...bank.tunnel, low: true },
            { points: [lair, back], ...bank.hollow, low: true },
            { points: path.slice(0, 2), ...bank.end, low: true },
        ],
        across: 54,
    });
};

/**
 * The end of the swamp: a bank of earth and roots too high to climb from one side to the other, and one way through, a hole
 * no higher than a table that turns before any light comes down it. Something has been lying in there
 * (`design/lurkingWolf.ts`). A world holds it once, and nothing else leads on (`world/onlyWay.ts`).
 */
const wolfTunnel: Archetype = {
    zone: 'swamp',
    label: "The wolf's tunnel",
    weight: 0,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const lie = layOut(context);
        const { side, lair, mouth, before, out } = lie;
        tread(context, lie);
        const trails = layTrails(context, before, 0.9, 0.4, (each) => comesIn(side, each)).filter(
            (trail) => trail.side !== side,
        );
        const { roofAt } = raiseBank(context, lie, trails);
        context.placement.reserve(rectAround(before, trodden.reach));
        hangRoots(context, mouth, out, roofAt);

        const hand = random.pick([-1, 1] as const);
        const standing = (point: Vec2): Vec3 => [point[0], context.groundHeight(point), point[1]];
        /** On the ground before the mouth, so far out from it and to one side. */
        const beside = (outwards: number, aside: number): Vec3 =>
            standing([
                mouth[0] + out[0] * outwards - out[1] * aside * hand,
                mouth[1] + out[1] * outwards + out[0] * aside * hand,
            ]);
        context.lair = {
            lies: standing(lair),
            mouth: standing(mouth),
            outward: out,
            half: bank.tunnel.half,
            roof: bank.tunnel.roof,
            dead: {
                feet: beside(fallen.out, fallen.aside),
                turn: Math.atan2(out[0], out[1]) + hand * fallen.turned,
            },
            wakes: beside(2.7, -0.95),
            dark: darkOf(context, lie),
        };
        for (let skull = random.integer(2, 3); skull > 0; skull--) {
            const [x, y, z] = beside(random.range(0.4, 2.6), random.pick([-1, 1]) * random.range(1.7, 2.6));
            const placement = { position: [x, z] as Vec2, turns: randomTurns(random), pose: askew(random, 0.5) };
            addAnimalSkull(context, { ...placement, elevation: y - 0.07 });
        }
        const [nearX, , nearZ] = beside(fallen.out - fallen.long, fallen.aside - fallen.wide);
        const [farX, , farZ] = beside(fallen.out + fallen.long, fallen.aside + fallen.wide);
        context.placement.reserve(rectOf(nearX, nearZ, farX, farZ));
        standTrees(context, 3, [4, 7], 0.8);
        const starts = begins.aside.map((aside): Vec2 => {
            const [x, , z] = beside(begins.out, aside);
            return [x, z];
        });
        const start = starts.find((point) => context.placement.isFree(rectAround(point, 0.4))) ?? before;
        context.setSpawn(start, Math.atan2(out[0], out[1]));
        context.addSight(mouth, 1.6, 'dreadful');
    },
};

export const wolfTunnelArchetypes = { wolfTunnel } satisfies Record<string, Archetype>;
