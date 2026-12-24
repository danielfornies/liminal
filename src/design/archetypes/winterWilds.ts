import type { ChunkContext } from '../../construction/ChunkContext';
import { type Crags, type CrownPlanting, plantCrags, raiseCrags, type Stack } from '../../construction/elements/crags';
import { addFrozenRiver, addIcefall, addIcicles } from '../../construction/elements/ice';
import {
    banksAlong,
    type Landform,
    mound,
    rollGround,
    shapeGround,
    sunkAlong,
} from '../../construction/elements/relief';
import { addFissure, discKeepout, trailKeepouts } from '../../construction/elements/rock';
import { addFallenLog, addHangingLantern } from '../../construction/props/forestProps';
import { addCutWolf } from '../../construction/props/frozenBeasts';
import { addBonePile, addFirePit } from '../../construction/props/hellProps';
import { addMineRails, addMineTimber, addPlankBridge } from '../../construction/props/rockProps';
import { addSled, addSnowshoes } from '../../construction/props/winterProps';
import { boundsOf } from '../../shared/geometry';
import { hash, hashUnit } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { type ChunkRecord, type Side } from '../../types/world';
import { edgeKey } from '../../world/chunkKeys';
import type { Archetype } from './archetype';
import { clearestAngle } from './canyon';
import { crackPlace, waysToBridge } from './cave';
import { besideTrail } from './forest';
import { caveInto } from './forestWilds';
import { leaveLoneLight } from './loneLights';
import { scatterTrees } from './openLand';
import { anyWay, askew, crossingOf, layTrails, type Trail } from './recipes';
import { bootPrints, windfall } from './winter';

/** The barren winter's rock and rivers: canyons with ice for a floor, icefalls, dens, mines, crevasses and ridges. */

const rimWood = { trees: 12, height: [4.5, 9] } satisfies CrownPlanting;
const thinWood = { trees: 5, height: [3.5, 7] } satisfies CrownPlanting;

const polar = ([x, z]: Vec2, angle: number, reach: number): Vec2 => [
    x + Math.cos(angle) * reach,
    z + Math.sin(angle) * reach,
];

const nearMiddle = ({ random, size }: ChunkContext, wander: number): Vec2 => [
    size / 2 + random.range(-wander, wander),
    size / 2 + random.range(-wander, wander),
];

/** The rooms a frozen river runs through, from one to the next. */
const riverRooms: ReadonlySet<string> = new Set(['frozenCanyon', 'icefall']);
const isOnRiver = ({ archetype }: ChunkRecord): boolean => riverRooms.has(archetype);

/** Whether the river crosses a side: always into another of its rooms, and otherwise now and then, out under the snow. */
const riverCrosses = ({ info }: ChunkContext, side: Side): boolean => {
    const { shape, neighbor } = info.edges[side];
    if (shape.kind === 'wall') return false;

    return isOnRiver(neighbor) || hashUnit(hash(info.worldSeed, 'river', edgeKey(info.coordinates, side)), 3) < 0.35;
};

/** The line of the river down each trail it follows, stopped short of a side beyond which there is no river. */
const riverAlong = (context: ChunkContext, trails: readonly Trail[]): Vec2[][] =>
    trails
        .filter(({ side }) => riverCrosses(context, side))
        .map(({ side, points }) => (isOnRiver(context.info.edges[side].neighbor) ? points : points.slice(7)));

/** Icicles off the roofs of the ways under the rock, wherever it hangs low enough to drip. */
const hangIce = (context: ChunkContext, crags: Crags, paths: readonly (readonly Vec2[])[], odds: number): void => {
    const { random } = context;
    for (const path of paths)
        for (let index = 1; index < path.length; index++) {
            const at: Vec2 = [path[index][0] + random.range(-0.9, 0.9), path[index][1] + random.range(-0.9, 0.9)];
            const roof = random.chance(odds) ? crags.roofAt(at) : undefined;
            if (!roof || roof < 1.7) continue;

            const y = context.groundHeight(at) + roof + 0.06;
            const [dx, dz] = [random.range(-0.35, 0.35), random.range(-0.35, 0.35)];
            addIcicles(
                context,
                [at[0] - dx, y, at[1] - dz],
                [at[0] + dx, y, at[1] + dz],
                Math.min(0.75, roof - 1.5),
                9,
            );
        }
};

/**
 * A canyon with a frozen river for its floor: walls as high as anything out here, dead trees along both rims, and the
 * ice running on from one of these to the next without a break.
 */
const frozenCanyon: Archetype = {
    zone: 'winter',
    label: 'Frozen river canyon',
    weight: 3.4,
    relief: 'own',
    winds: true,
    build: (context) => {
        const { random } = context;
        const hub = nearMiddle(context, 2.5);
        const trails = layTrails(context, hub, 0.9, 0.4, true);
        const width = random.range(1.8, 2.7);
        const river = riverAlong(context, trails);
        shapeGround(context, [
            mound(hub, 6, random.range(-1.3, 0.4)),
            banksAlong(river.length ? river : [[hub, hub]], random.range(1, 1.5), random.range(0.35, 0.7), 1.2),
        ]);
        const crags = raiseCrags(context, {
            mass: {
                ways: [...trailKeepouts(trails, width), discKeepout(hub, random.range(2.4, 3.6))],
                heights: [random.range(5, 8), random.range(13, 19)],
                rise: random.range(2.4, 4),
                joins: isOnRiver,
                crossing: (side) => crossingOf(context, side),
            },
        });
        addFrozenRiver(context, river.length ? river : [[hub, hub]], random.range(1, 1.45));
        if (random.chance(0.55)) {
            const angle = clearestAngle(context, hub, trails);
            fallAgainst(context, crags, hub, angle, random.range(1.6, 2.6), random.range(5, 9));
        }
        if (random.chance(0.35)) {
            const trail = random.pick(trails.length ? trails : [{ side: 'n' as const, points: [hub, hub] }]);
            const at = besideTrail(trail, Math.floor(trail.points.length * 0.6), random.pick([-1.2, 1.2]));
            if (at)
                random.chance(0.5) ? addSled(context, anyWay(random, at)) : addSnowshoes(context, anyWay(random, at));
        }
        windfall(context, { rocks: random.integer(3, 7), wood: random.integer(1, 3), grass: 4 });
        plantCrags(context, crags, rimWood);
    },
};

/** An icefall down the rock that stands `angle` from `hub`, where the wall there is. */
const fallAgainst = (
    context: ChunkContext,
    crags: Crags,
    hub: Vec2,
    angle: number,
    width: number,
    most: number,
): Vec2 | undefined => {
    let reach = 0.8;
    while (reach < 6 && !crags.blocksAt(polar(hub, angle, reach))) reach += 0.15;
    if (reach >= 6) return undefined;

    const foot = polar(hub, angle, reach);
    const height = addIcefall(context, crags, { foot, out: [-Math.cos(angle), -Math.sin(angle)], width, most });
    if (height === undefined) return undefined;

    context.placement.reserve(rectAround(foot, width * 0.55));
    context.addSight(foot, width, 'wondrous');
    return foot;
};

/** A court at the end of a gorge, closed by a waterfall frozen as it fell, its pool frozen under it. */
const icefall: Archetype = {
    zone: 'winter',
    label: 'Icefall',
    weight: 1.7,
    relief: 'own',
    build: (context) => {
        const { random } = context;
        const hub = nearMiddle(context, 1.2);
        const trails = layTrails(context, hub, 0.9, 0.4, true);
        const court = random.range(3.1, 3.9);
        shapeGround(context, [mound(hub, 6, -random.range(0.5, 1.1))]);
        const crags = raiseCrags(context, {
            mass: {
                ways: [...trailKeepouts(trails, 1.7), discKeepout(hub, court)],
                heights: [random.range(7, 9), random.range(12, 17)],
                rise: 3,
                joins: isOnRiver,
                crossing: (side) => crossingOf(context, side),
            },
        });
        const first = clearestAngle(context, hub, trails);
        const foot = fallAgainst(context, crags, hub, first, random.range(3.4, 4.6), random.range(8, 12));
        if (random.chance(0.6))
            fallAgainst(
                context,
                crags,
                hub,
                clearestAngle(context, hub, trails, [first]),
                random.range(1.4, 2.4),
                random.range(5, 9),
            );
        const river = riverAlong(context, trails);
        addFrozenRiver(context, [...river, ...(foot ? [[foot, hub]] : [[hub, hub]])], random.range(1.2, 1.7));
        if (foot)
            // The light that is always in old ice.
            context.addLight(
                [
                    foot[0] + (hub[0] - foot[0]) * 0.25,
                    context.groundHeight(foot) + 2.2,
                    foot[1] + (hub[1] - foot[1]) * 0.25,
                ],
                {
                    color: 0x6fc8ff,
                    candela: 7,
                    behavior: { kind: 'pulse', periodSeconds: 14, minimum: 0.6 },
                },
            );
        windfall(context, { rocks: random.integer(2, 5), wood: 1, grass: 0 });
        plantCrags(context, crags, rimWood);
    },
};

/** Caves right through a crag that meet at a court open to the sky, ice hanging in every one, and a fire someone made. */
const iceDen: Archetype = {
    zone: 'winter',
    label: 'Den in the ice',
    weight: 1.6,
    relief: 'own',
    build: (context) => {
        const { random, placement } = context;
        const hub = nearMiddle(context, 1);
        const court = random.range(2.2, 3);
        const trails = layTrails(context, hub, 0.8);
        shapeGround(context, [mound(hub, 6.5, -random.range(0.4, 1.2))]);
        const paths = trails.map(({ side, points }) =>
            points.filter(
                (_, index) =>
                    (index % 3 === 0 && (index > 5 || context.info.edges[side].shape.kind !== 'open')) ||
                    index === points.length - 1,
            ),
        );
        const crags = raiseCrags(context, {
            mass: { ways: [discKeepout(hub, court)], heights: [5, random.range(8, 13)], rise: 2.4 },
            tunnels: paths.map((points) => ({ points, half: random.range(1.3, 1.8), roof: random.range(2.8, 3.8) })),
        });
        hangIce(context, crags, paths, 0.75);
        for (const trail of trails) {
            const point = besideTrail(trail, Math.floor(trail.points.length * 0.45), random.pick([-1, 1]) * 0.9);
            const roof = point && crags.roofAt(point);
            if (point && roof && random.chance(0.55))
                addHangingLantern(
                    context,
                    [point[0], context.groundHeight(point) + roof - 0.05, point[1]],
                    random.chance(0.75),
                );
        }
        const fire = polar(hub, clearestAngle(context, hub, trails), court - 0.8);
        if (placement.isFree(rectAround(fire, 0.4))) {
            if (random.chance(0.6)) addFirePit(context, { position: fire, turns: 0 }, 0.35);
            else addBonePile(context, { position: fire, turns: 0 }, 0.5);
        }
        windfall(context, { rocks: 2, wood: 1, grass: 0 });
        plantCrags(context, crags, rimWood);
    },
};

/** An old working in the side of a hill: rails out of the snow and in under the rock, timbers, a lamp still burning. */
const mineMouth: Archetype = {
    zone: 'winter',
    label: 'Mine mouth',
    weight: 1.3,
    relief: 'own',
    build: (context) => {
        const { random, size } = context;
        const hub = nearMiddle(context, 0.8);
        const trails = layTrails(context, hub, 0.9);
        const radius = random.range(2.8, 3.4);
        const headings: number[] = [];
        const adits = Array.from({ length: random.integer(1, 2) }, () => {
            const angle = clearestAngle(context, hub, trails, headings);
            headings.push(angle);
            return { angle, points: caveInto(context, hub, angle, radius) };
        }).filter(({ points }) => points.length > 0);
        shapeGround(
            context,
            [sunkAlong([[hub, hub], ...adits.map(({ points }) => points)], radius * 0.6, 0.9, size / 2 - 1.6)],
            [0.6, 3.2],
        );
        const crags = raiseCrags(context, {
            mass: {
                ways: [...trailKeepouts(trails, 1.6), discKeepout(hub, radius)],
                heights: [random.range(3.4, 4.6), random.range(7, 11)],
                rise: 2,
            },
            tunnels: adits.map(({ points }) => ({ points, half: 1.25, roof: 2.7 })),
        });
        for (const { angle, points } of adits) {
            const [mouth, end] = points;
            const ground = context.groundHeight(end);
            context.mesh.withFrame(
                { position: [0, 0], turns: 0 },
                () => addMineRails(context, [polar(hub, angle, 0.3), mouth, end]),
                context.groundHeight(mouth) + 0.02,
            );
            const set = polar(hub, angle, radius + 0.25);
            addMineTimber(
                context,
                { position: set, turns: 0, pose: { yaw: Math.PI / 2 - angle } },
                1.9,
                2.25,
                random.pick(['sound', 'sound', 'leaning'] as const),
            );
            addHangingLantern(context, [end[0], ground + 2.2, end[1]], random.chance(0.8));
        }
        hangIce(
            context,
            crags,
            adits.map(({ points }) => points),
            0.8,
        );
        bootPrints(context, trails[0]);
        windfall(context, { rocks: 4, wood: 3, grass: 2 });
        plantCrags(context, crags, thinWood);
    },
};

/** How far a split stops short of the border, where the ground must rise or fall to meet the land next door. */
const splitInset = 3.6;

/** The outline of a split in the ice, gaping in the middle and closing to a seam short of either side of the chunk. */
const splitInIce = (
    { random, size }: ChunkContext,
    point: (along: number, across: number) => Vec2,
    across: number,
    width: number,
): Vec2[] => {
    const steps = 14;
    const line = Array.from({ length: steps + 1 }, (_, step) => ({
        at: splitInset + (step / steps) * (size - splitInset * 2),
        gape: (Math.max(0.05, Math.sin((step / steps) * Math.PI) ** 0.45) * width) / 2,
        stray: random.range(-0.28, 0.28),
    }));
    const bank = (side: -1 | 1) =>
        line.map(({ at, gape, stray }) => point(at, across + width / 2 + stray + side * gape * random.range(0.85, 1)));
    return [...bank(-1), ...bank(1).reverse()];
};

/** A crack through the snow with walls of blue ice, too deep to see the bottom of, and one bad way over it. */
const crevasse: Archetype = {
    zone: 'winter',
    label: 'Crevasse',
    weight: 1.5,
    relief: 'own',
    build: (context) => {
        const { random, size } = context;
        const width = random.range(2.2, 3.4);
        const { frame, across } = crackPlace(context, width);
        const bridgeAt = random.range(5.5, size - 5.5);
        const trails = layTrails(context, frame.point(bridgeAt, across + width / 2), 0.8);
        const outline = splitInIce(context, frame.point, across, width);
        rollGround(context, 0.7);
        context.flatten(boundsOf([frame.point(1, across - 2.8), frame.point(size - 1, across + width + 2.8)]));
        addFissure(context, outline, {
            depth: random.range(9, 15),
            wall: 'crevasseIce',
            bed: 'fallIceDeep',
            water: 'streamWater',
            surface: -8.6,
        });
        const [from, to] = [frame.point(bridgeAt, across - 1.2), frame.point(bridgeAt, across + width + 1.2)];
        addPlankBridge(context, from, to, 1.2, random.pick(['rope', 'planks'] as const));
        waysToBridge(context, frame, { across, width, bridgeAt }, trails);
        for (let glow = 0; glow < 3; glow++) {
            const [x, z] = frame.point(random.range(3, size - 3), across + width / 2);
            context.addLight([x, -random.range(2.2, 4.5), z], {
                color: 0x4fb8ff,
                candela: 8,
                behavior: { kind: 'pulse', periodSeconds: 12 + glow * 3, minimum: 0.55 },
            });
        }
        const crags = raiseCrags(context);
        if (random.chance(0.5)) {
            const along = bridgeAt + (bridgeAt < size / 2 ? 1 : -1) * random.range(3, 4.2);
            addFallenLog(
                context,
                {
                    position: frame.point(along, across + width / 2),
                    turns: frame.facingAcross(1),
                    pose: askew(random, 0.3),
                },
                width + 1.6,
                0.24,
            );
        }
        scatterTrees(context, {
            attempts: 40,
            kinds: { dead: 3, conifer: 1.5, birch: 1 },
            height: [5, 10],
            spacing: 0.7,
        });
        windfall(context, { rocks: random.integer(2, 5), wood: 2, grass: 4 });
        plantCrags(context, crags, thinWood);
    },
};

/** A bare hill scoured by the wind, a broken crown of rock on it, and wolves along the skyline. */
const wolfRidge: Archetype = {
    zone: 'winter',
    label: 'Wolf ridge',
    weight: 1.6,
    relief: 'own',
    build: (context) => {
        const { random } = context;
        const hub = nearMiddle(context, 0.8);
        const trails = layTrails(context, hub, 0.9);
        const height = random.range(2.3, 3.3);
        const spine = random.range(0, Math.PI);
        const humps = [-1, 0, 1].map((step) =>
            mound(
                polar(hub, spine + random.range(-0.3, 0.3), step * 2.6),
                random.range(6.2, 7.4),
                height * (step ? random.range(0.6, 0.85) : 1),
            ),
        );
        const top: Landform = (point) => Math.max(...humps.map((hump) => hump(point)));
        shapeGround(context, [top], [0.6, 3]);
        const start = random.range(0, Math.PI * 2);
        const count = random.integer(3, 6);
        const clear = ([x, z]: Vec2, room: number) =>
            trails.every(({ points }) => points.every((point) => Math.hypot(point[0] - x, point[1] - z) > room));
        /** A place `away` from the hub, `room` clear of the trails, its floor claimed `half` each way; none where none is. */
        const stand = (away: Vec2, room: number, half: number): Vec2 | undefined => {
            for (let attempt = 0; attempt < 30; attempt++) {
                const at = polar(hub, random.range(0, Math.PI * 2), random.range(...away));
                if (clear(at, room) && context.placement.claim(rectAround(at, half))) return at;
            }
            return undefined;
        };
        // The wolves have the hill before the rock does: the great one, twice the size of any, then its pack.
        const summit = stand([2.6, 4.2], 1.5, 1);
        const pack = Array.from({ length: random.integer(2, 5) }, () => stand([2.4, 5.2], 1.2, 0.6)).filter(
            (at) => at !== undefined,
        );
        const stacks = Array.from({ length: count }, (_, index): Stack => {
            const angle = start + ((index + random.range(-0.25, 0.25)) / count) * Math.PI * 2;
            return {
                center: polar(hub, angle, random.range(3.6, 5)),
                radius: random.range(0.7, 1.5),
                height: random.range(2, 8),
            };
        }).filter(
            ({ center, radius }) =>
                clear(center, radius * 1.3 + 1.1) &&
                [...(summit ? [summit] : []), ...pack].every(
                    (at) => Math.hypot(at[0] - center[0], at[1] - center[1]) > radius * 1.3 + 1.3,
                ),
        );
        const crags = raiseCrags(context, { stacks });
        if (random.chance(0.3)) leaveLoneLight(context, hub);
        // Every one of them is turned to the way over the hill.
        const facing = (at: Vec2) => Math.atan2(hub[0] - at[0], hub[1] - at[1]);
        if (summit) {
            addCutWolf(
                context,
                { position: summit, turns: 0, pose: { yaw: facing(summit), scale: 1.9 } },
                { pose: random.pick(['howling', 'snarling'] as const), slip: 1, eyes: 'red' },
            );
            context.callCrows([summit[0], context.groundHeight(summit), summit[1]]);
        }
        for (const at of pack)
            addCutWolf(context, { position: at, turns: 0, pose: { yaw: facing(at) + random.range(-0.4, 0.4) } });
        scatterTrees(context, { attempts: 18, kinds: { dead: 3, birch: 0.6 }, height: [3.5, 7], spacing: 0.8 });
        windfall(context, { rocks: random.integer(4, 9), wood: 1, grass: 10 });
        plantCrags(context, crags, thinWood);
    },
};

export const winterWildArchetypes = {
    frozenCanyon,
    icefall,
    iceDen,
    mineMouth,
    crevasse,
    wolfRidge,
} satisfies Record<string, Archetype>;
