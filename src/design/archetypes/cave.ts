import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addBareBulb } from '../../construction/elements/lighting';
import { addSunShaft } from '../../construction/elements/lightVolumes';
import { addPathGuard, addSlab } from '../../construction/elements/organic';
import {
    addFissure,
    addRockMass,
    addRockPool,
    discKeepout,
    fillWithRock,
    type Keepout,
    pickWallSpots,
    type RockFoot,
    type RockTier,
    ragged,
    rectKeepout,
    trailKeepouts,
} from '../../construction/elements/rock';
import { addFlight, addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addFern } from '../../construction/props/forestProps';
import {
    addBatRoost,
    addBoulder,
    addCrystalCluster,
    addDripstoneColumn,
    addFlowstoneDrape,
    addGuanoMound,
    addHungLamp,
    addLampPost,
    addLeaningTools,
    addMineCart,
    addMineRails,
    addMineTimber,
    addMossPatch,
    addPlankBridge,
    addRimstonePool,
    addRockBlob,
    addRowBoat,
    addSodaStraws,
    addStalactite,
    addStalagmite,
    addSteppingSlab,
    type CartLoad,
    type CrystalKind,
    type TimberState,
} from '../../construction/props/rockProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { expandRect, rectAround, rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { pieceOf, placePiece } from '../artworks';
import { stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { climbToTheRest, raisedCeiling, raisedOpeningWithin } from './levels';
import {
    type AxisFrame,
    alongHeading,
    askew,
    axisFrame,
    axisFrameTowards,
    fixtureState,
    layTrails,
    preferredAxis,
    type Trail,
} from './recipes';

/**
 * The finishes of a cave's rock, in turn: the zone's upper wall, and the lower wall where it is another,
 * the stone with water running on it. A wing done out in limestone is cut from limestone throughout.
 */
const stoneOf = (context: ChunkContext): MaterialKey[] => {
    const { wallUpper, wallLower } = context.info.zone.materials;
    return wallUpper === wallLower ? [wallUpper] : [wallUpper, wallLower];
};

/** The cave's dry rock, the wet rock, and the floor of the zone as it is finished here. */
const dryOf = (context: ChunkContext): MaterialKey => stoneOf(context)[0];
const wetOf = (context: ChunkContext): MaterialKey => stoneOf(context).at(-1) ?? 'caveRockWet';
const floorOf = (context: ChunkContext): MaterialKey => context.info.zone.materials.floor;

/** A work lamp's state: most of those left in a cave have long since failed. */
const lampState = (context: ChunkContext, at: Vec2) =>
    fixtureState(context.random, { flickering: 0.22, dead: 0.35 }, context.blackoutAt(at));

/** The stairs and balconies built to climb to raised openings, as places the rock keeps clear of. */
const stairwellKeepouts = (context: ChunkContext): Keepout[] =>
    context.stairwells.map((rect) => rectKeepout(rect, 1.3));

/**
 * The tiers of one mass of cave wall: a foot a man's height or so, a belly that bulges out over it, and a
 * shoulder that draws back and runs into the roof.
 */
const caveTiers = (context: ChunkContext, foot: [number, number] = [2.2, 4.5]): RockTier[] => {
    const { random, ceilingHeight } = context;
    return [
        { top: random.range(foot[0], foot[1]) },
        {
            top: ceilingHeight * random.range(0.45, 0.62),
            give: random.range(0.55, 0.8),
            scale: random.range(1, 1.08),
            sheer: random.chance(0.5),
            shift: [random.range(-0.3, 0.3), random.range(-0.3, 0.3)],
        },
        {
            top: ceilingHeight + 0.6,
            give: random.range(0.9, 1.2),
            scale: random.range(0.85, 1),
            back: random.range(0.2, 0.8),
            sheer: random.chance(0.6),
            shift: [random.range(-0.3, 0.3), random.range(-0.3, 0.3)],
        },
    ];
};

/** Patches of glow moss on the walls of the masses, between `heights` up: the only light that grows here. */
const mossOn = (context: ChunkContext, feet: readonly RockFoot[], count: number, [low, high]: Vec2): void => {
    for (const { point, normal } of pickWallSpots(context, feet, count))
        addMossPatch(
            context,
            [point[0] + normal[0] * 0.03, context.random.range(low, high), point[1] + normal[1] * 0.03],
            [normal[0], 0, normal[1]],
            context.random.range(0.5, 1.1),
        );
};

/** Dripstone on a cave floor and roof: stalagmites in the free floor, stalactites over everything. */
const dripstone = (
    context: ChunkContext,
    { floor, roof, columns }: { floor: number; roof: number; columns: number },
): void => {
    const { random, size, placement, ceilingHeight } = context;
    for (let column = 0; column < columns; column++) {
        const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        const radius = random.range(0.3, 0.5);
        if (placement.claim(rectAround(at, radius * 1.8 + 0.4))) addDripstoneColumn(context, at, ceilingHeight, radius);
    }
    for (let spike = 0; spike < floor; spike++) {
        const at: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const radius = random.range(0.12, 0.38);
        if (placement.claim(rectAround(at, radius + 0.35)))
            addStalagmite(context, at, random.range(0.4, 1) + radius * random.range(3, 7), radius);
    }
    for (let spike = 0; spike < roof; spike++)
        addStalactite(
            context,
            [random.range(1, size - 1), random.range(1, size - 1)],
            ceilingHeight,
            random.range(0.8, 4.5),
            random.range(0.1, 0.4),
        );
};

/** A black pool in a free patch of floor, if there is one: its rect as a keepout for the rock. */
const blackPool = (context: ChunkContext, radii: Vec2): Keepout[] => {
    const { random, size, placement } = context;
    for (let attempt = 0; attempt < 8; attempt++) {
        const reach = Math.max(...radii) + 0.5;
        const center: Vec2 = [random.range(4.5, size - 4.5), random.range(4.5, size - 4.5)];
        if (!placement.claim(rectAround(center, reach))) continue;

        const outline = ragged(context, center, radii, { turn: random.range(0, Math.PI) });
        addRockPool(context, outline, { depth: 0.4, rim: wetOf(context), water: 'caveWater', bed: floorOf(context) });
        return [rectKeepout(boundsOf(outline), 0.7)];
    }
    return [];
};

/** A work lamp on its pole beside one of the trails, where someone once set one down to see by. */
const lampBeside = (context: ChunkContext, trails: readonly Trail[]): void => {
    const { random, placement } = context;
    const trail = trails.length ? random.pick(trails) : undefined;
    if (!trail || trail.points.length < 14) return;

    const index = random.integer(6, trail.points.length - 5);
    const [a, b] = [trail.points[index - 1], trail.points[index + 1]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const side = random.chance(0.5) ? 1 : -1;
    const at: Vec2 = [
        trail.points[index][0] - ((b[1] - a[1]) / length) * 1.15 * side,
        trail.points[index][1] + ((b[0] - a[0]) / length) * 1.15 * side,
    ];
    if (placement.claim(rectAround(at, 0.3))) addLampPost(context, at, lampState(context, at));
};

/**
 * A cavern: one great chamber under a roof lost in the dark, its walls bellying out in rock the glow of
 * moss barely reaches, stalagmites rising to meet the stalactites hung over them and here and there
 * joined into pillars, a pool of black water that does not stir, and a lamp left on its pole.
 */
const cavern: Archetype = {
    zone: 'cave',
    label: 'Cavern',
    weight: 4,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(random.range(14, 20));
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, 0.9);
        const keepouts = [
            ...trailKeepouts(trails, 1.35),
            discKeepout(hub, 1.35, true),
            ...stairwellKeepouts(context),
            ...blackPool(context, [random.range(1.8, 3), random.range(1.3, 2.2)]),
        ];
        const band = random.range(3.2, 4.6);
        const feet = fillWithRock(context, {
            keepouts,
            cell: 2,
            sides: 16,
            undercut: 0.3,
            where: ([x, z]) => Math.min(x, z, size - x, size - z) < band + random.range(-0.7, 0.7),
            plan: () => caveTiers(context),
            materials: stoneOf(context),
            roofed: true,
        });
        for (let pillar = random.integer(1, 3); pillar > 0; pillar--) {
            const center: Vec2 = [random.range(5, size - 5), random.range(5, size - 5)];
            if (!placement.isFree(rectAround(center, 2.6))) continue;

            feet.push(
                addRockMass(context, {
                    center,
                    radius: random.range(1.1, 1.7),
                    base: -1,
                    tiers: caveTiers(context, [3, 5]),
                    keepouts,
                    materials: stoneOf(context),
                    roofed: true,
                }),
            );
        }
        dripstone(context, {
            floor: random.integer(6, 11),
            roof: random.integer(10, 18),
            columns: random.integer(1, 2),
        });
        mossOn(context, feet, random.integer(3, 5), [0.4, 2]);
        for (let lamp = random.integer(1, 2); lamp > 0; lamp--) lampBeside(context, trails);
    },
};

/** The height of a crawlway's roof over `at`: low, and never quite level. */
const roofAt = (context: ChunkContext, [x, z]: Vec2): number => {
    const wave = Math.sin(x * 0.9 + context.info.worldSeed) * Math.cos(z * 0.7 + x * 0.3);
    return 2.55 + wave * 0.25;
};

/**
 * Rock over the whole chunk at roof height, pocked and uneven: the weight that the crawlway's walls hold up.
 */
const lowRoof = (context: ChunkContext): void => {
    const { random, size, ceilingHeight } = context;
    const none: Keepout[] = [];
    const count = Math.ceil(size / 2.4);
    const step = size / count;
    context.mesh.level(dryOf(context), { x0: 0, z0: 0, x1: size, z1: size }, 3.1, 'down');
    for (let i = 0; i < count; i++) {
        for (let j = 0; j < count; j++) {
            const center: Vec2 = [
                (i + 0.5) * step + random.range(-0.3, 0.3),
                (j + 0.5) * step + random.range(-0.3, 0.3),
            ];
            addRockMass(context, {
                center,
                radius: step * 0.85,
                base: roofAt(context, center),
                tiers: [{ top: ceilingHeight + 0.6 }],
                keepouts: none,
                materials: stoneOf(context),
                roofed: true,
                solid: false,
                reserve: false,
                showBottom: true,
            });
        }
    }
};

/** A cable along a trail under the roof with lamps hung on it, `spacing` points apart, most dead. */
const lampString = (context: ChunkContext, trail: Trail, spacing: number): void => {
    const { random, mesh } = context;
    const points = trail.points.filter((_, index) => index % 3 === 0);
    const height = (point: Vec2) => roofAt(context, point) - 0.28;
    for (let index = 0; index + 1 < points.length; index++) {
        const [a, b] = [points[index], points[index + 1]];
        mesh.tube('cable', [a[0], height(a), a[1]], [b[0], height(b) - 0.04, b[1]], 0.018, 4);
    }
    for (let index = 2; index < points.length - 1; index += spacing) {
        const [a, b] = [points[index - 1], points[index + 1]];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const side = random.chance(0.5) ? 0.35 : -0.35;
        const at: Vec2 = [
            points[index][0] - ((b[1] - a[1]) / length) * side,
            points[index][1] + ((b[0] - a[0]) / length) * side,
        ];
        addHungLamp(context, [at[0], height(at) - 0.3, at[1]], lampState(context, at));
    }
};

/**
 * A crawlway: the rock closing in until the passage is a body's width or two and the roof a hand above
 * your head, winding on between walls that lean in, a cable stapled along it with a string of work lamps
 * on it, the ones that still light only making the dark between them longer.
 */
const crawlway: Archetype = {
    zone: 'cave',
    label: 'Crawlway',
    weight: 2.2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(0.5, 0.95);
        const reach = half + 0.5;
        const hub: Vec2 = [size / 2 + random.range(-3, 3), size / 2 + random.range(-3, 3)];
        const trails = layTrails(context, hub, half);
        const feet = fillWithRock(context, {
            keepouts: [...trailKeepouts(trails, reach), discKeepout(hub, reach, true)],
            cell: 2,
            sides: 16,
            undercut: 0.3,
            plan: () => [
                { top: random.range(1.1, 1.9) },
                { top: 3.6, give: random.range(0.7, 0.9), scale: random.range(1, 1.06) },
            ],
            materials: stoneOf(context),
        });
        lowRoof(context);
        const long = trails.reduce<Trail | undefined>(
            (best, trail) => (!best || trail.points.length > best.points.length ? trail : best),
            undefined,
        );
        if (long) lampString(context, long, random.integer(7, 10));
        for (let spike = random.integer(5, 9); spike > 0; spike--) {
            const at: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
            addStalactite(context, at, roofAt(context, at) + 0.1, random.range(0.2, 0.5), random.range(0.05, 0.12));
        }
        mossOn(context, feet, random.integer(2, 4), [0.3, 1.2]);
    },
};

/** Where the openings of the chunk meet the floor: points in from each, for rock to keep clear. */
const gateways = (context: ChunkContext, depth: number): Vec2[][] => {
    const { size } = context;
    const sides: Side[] = ['n', 's', 'w', 'e'];
    return sides.flatMap((side) => {
        const span = openSpanOf(context.info.edges[side].shape);
        if (!span) return [];

        const along = side === 'n' || side === 's' ? (span[0] + span[1]) / 2 : (span[0] + span[1]) / 2;
        const inward = side === 'n' || side === 'w' ? 1 : -1;
        const points: Vec2[] = [];
        for (let step = 0; step <= depth; step += 0.8) {
            const edge = side === 'n' || side === 'w' ? 0 : size;
            points.push(side === 'n' || side === 's' ? [along, edge + inward * step] : [edge + inward * step, along]);
        }
        return [points];
    });
};

/** The edges of a rect, going round from its north-west corner, as a closed outline. */
const outlineOf = ({ x0, z0, x1, z1 }: Rect): Vec2[] => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
];

/** Work lamps down a shaft's corners every few metres of its `depth`, the nearest ones mostly still alight. */
const shaftLamps = (context: ChunkContext, pit: Rect, depth: number): void => {
    const corners: Vec2[] = [
        [pit.x1 - 0.5, pit.z0 + 0.5],
        [pit.x1 - 0.5, pit.z1 - 0.5],
        [pit.x0 + 0.5, pit.z1 - 0.5],
        [pit.x0 + 0.5, pit.z0 + 0.5],
    ];
    for (let level = 1; level * 4.5 < depth; level++) {
        const [x, z] = corners[(level - 1) % 4];
        addBareBulb(context, [x, -level * 4.5 + 2.2, z], {
            material: 'workLamp',
            candela: 9,
            state: lampState(context, [x, z]),
        });
    }
};

/**
 * A sinkhole: the floor gives way to a pit that falls to the level below, its walls dark with wet,
 * a stair cut round them going down past old work lamps; with no level beneath it, to a floor of its own.
 */
const sinkhole: Archetype = {
    zone: 'cave',
    label: 'Sinkhole',
    weight: 1.6,
    takesStairs: false,
    descender: { weight: 3, drops: [4.5, 27] },
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([14, 18]));
        const inset = random.range(3.3, 3.8);
        const pit: Rect = { x0: inset, z0: inset, x1: size - inset, z1: size - inset };
        const ring: Vec2 = [size / 2, inset / 2];
        const trails = layTrails(context, ring, 0.9);
        const stairWidth = 1.4;
        const stair = {
            width: stairWidth,
            ...stairOf(stairLookFor(context)),
            guard: { style: 'railing', material: 'rope', height: 0.95 },
        } as const;
        const { depth, firstWall } = addDescendingShaft(context, pit, {
            fallback: random.pick([12, 18]),
            wall: wetOf(context),
            floor: floorOf(context),
            stair,
        });
        addWellStair(context, pit, { ...stair, from: 0, to: -depth, firstWall });
        addPathGuard(context, outlineOf(pit), 0, {
            closed: true,
            style: 'railing',
            material: 'rope',
            height: 0.95,
            gaps: [wellStairEntry(pit, firstWall, stairWidth)],
        });
        shaftLamps(context, pit, depth);
        const feet = fillWithRock(context, {
            keepouts: [
                ...trailKeepouts(trails, 1.35),
                ...gateways(context, 3.4).flatMap((path) => path.map((at) => discKeepout(at, 1.35, true))),
                rectKeepout(pit, 1.3, true),
                ...stairwellKeepouts(context),
            ],
            cell: 2,
            sides: 16,
            undercut: 0.3,
            plan: () => caveTiers(context),
            materials: stoneOf(context),
            roofed: true,
        });
        for (let spike = random.integer(6, 10); spike > 0; spike--)
            addStalactite(
                context,
                [random.range(inset + 0.5, size - inset - 0.5), random.range(inset + 0.5, size - inset - 0.5)],
                context.ceilingHeight,
                random.range(1.5, 5),
                random.range(0.15, 0.45),
            );
        mossOn(context, feet, random.integer(2, 4), [0.4, 2]);
        for (let moss = random.integer(1, 3); moss > 0; moss--) {
            const along = random.range(pit.x0 + 1, pit.x1 - 1);
            addMossPatch(context, [along, -random.range(1.5, Math.min(depth - 1, 10)), pit.z0 + 0.03], [0, 0, 1], 0.8);
        }
    },
};

/** The edge of a rect's outline facing each side, as {@link addSlab} counts its open edges. */
const edgeFacing: Record<Side, number> = { n: 0, e: 1, s: 2, w: 3 };

/**
 * A rockfall: a roof fallen long ago, the rubble of it heaped into a slope of broken stairs climbing to
 * a ledge in the wall where the cave goes on, boulders the size of rooms flanking it. Where the way on is
 * higher than a heap can climb, a ladder of bolted stairs goes up the wall beside the rubble.
 */
const rockfall: Archetype = {
    zone: 'cave',
    label: 'Rockfall',
    weight: 0,
    connector: 2,
    build: (context) => {
        const { random, size, placement } = context;
        const target = raisedOpeningWithin(context, [3.6, 5.4]);
        context.raiseCeiling(Math.max(random.range(13, 17), raisedCeiling(context, 4)));
        const keepouts: Keepout[] = [];
        let hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        if (target) {
            const frame = axisFrameTowards(target.side);
            const [width, height] = [random.range(2.6, 3.4), target.level];
            const middle = Math.min(
                size - width / 2 - 1.6,
                Math.max(width / 2 + 1.6, (target.span[0] + target.span[1]) / 2),
            );
            const across: Vec2 = [
                Math.max(0.4, Math.min(middle - width / 2 - 1.2, target.span[0] - 0.3)),
                Math.min(size - 0.4, Math.max(middle + width / 2 + 1.2, target.span[1] + 0.3)),
            ];
            const start = 2.6;
            const zone = frame.rect([start - 0.8, size], across);
            placement.reserve(zone);
            climbToTheRest(context, [target]);
            const flight = addFlight(context, {
                start: frame.point(start, middle),
                heading: alongHeading(frame),
                width,
                from: 0,
                to: height,
                sideMaterial: wetOf(context),
                ...stairOf(stairLookFor(context)),
                support: { kind: 'solid', base: 0 },
                left: false,
                right: false,
            });
            const arrival = start + flight.length;
            const landing = frame.rect([arrival, size - worldConfig.wallHalfThickness], across);
            addSlab(context, outlineOf(landing), height, {
                thickness: 0.8,
                material: dryOf(context),
                sideMaterial: wetOf(context),
                guard: false,
                openEdges: [edgeFacing[frame.startSide], edgeFacing[frame.endSide]],
            });
            keepouts.push(rectKeepout(zone, 0.15));
            const [lx, lz] = frame.point(size - 2.2, middle);
            addBareBulb(context, [lx, height + 2.6, lz], {
                material: 'workLamp',
                candela: 9,
                state: lampState(context, [lx, lz]),
                cableTop: context.ceilingHeight,
            });
            hub = frame.point(start - 0.2, middle);
        } else {
            climbToTheRest(context, []);
        }
        const trails = layTrails(context, hub, 0.9);
        keepouts.push(...trailKeepouts(trails, 1.35), ...stairwellKeepouts(context));
        const feet = fillWithRock(context, {
            keepouts,
            cell: 2,
            sides: 16,
            undercut: 0.3,
            plan: () => caveTiers(context, [2.8, 5.5]),
            materials: stoneOf(context),
            roofed: true,
        });
        for (let boulder = random.integer(3, 6); boulder > 0; boulder--) {
            const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            const radius = random.range(0.4, 1.1);
            if (placement.claim(rectAround(at, radius + 0.4)))
                addBoulder(context, at, radius, random.pick(stoneOf(context)));
        }
        dripstone(context, { floor: random.integer(2, 5), roof: random.integer(6, 12), columns: 0 });
        mossOn(context, feet, random.integer(2, 4), [0.4, 2]);
        if (!target) lampBeside(context, trails);
    },
};

/** The outline of a long crack: its two sides wandering as they run along `frame`, `width` apart at `across`. */
export const crackOutline = (
    context: ChunkContext,
    point: (along: number, across: number) => Vec2,
    across: number,
    width: number,
    inset: number,
): Vec2[] => {
    const { random, size } = context;
    const along = Array.from({ length: 11 }, (_, step) => inset + (step / 10) * (size - inset * 2));
    const [left, right] = [0, width].map((offset) =>
        along.map((at, step) => {
            const end = step === 0 || step === along.length - 1;
            return point(at, across + offset + (end ? 0 : random.range(-0.3, 0.3)));
        }),
    );
    return [...left, ...right.reverse()];
};

/** Where a crack of `width` can run clear across a chamber without cutting any of its openings, if anywhere. */
export const crackPlace = (
    context: ChunkContext,
    width: number,
): { frame: ReturnType<typeof axisFrame>; across: number } | undefined => {
    const { random, size } = context;
    const preferred = preferredAxis(context);
    for (const axis of random.chance(0.5)
        ? [preferred, preferred === 'x' ? 'z' : 'x']
        : [preferred === 'x' ? 'z' : 'x', preferred]) {
        const frame = axisFrame(axis as 'x' | 'z');
        const ends = [frame.startSide, frame.endSide];
        const spans = ends.flatMap((side) => {
            const span = openSpanOf(context.info.edges[side].shape);
            return span ? [span] : [];
        });
        const tried = Array.from({ length: 12 }, () => random.range(4, size - 4 - width));
        const across = tried.find((at) => spans.every(([from, to]) => at + width < from - 0.6 || at > to + 0.6));
        if (across !== undefined) return { frame, across };
    }
    return undefined;
};

/**
 * What the rock keeps clear round a crack of `width` at `across` in `frame`: where it stops short of the
 * walls (`short`), a lip at each end and a bank along each side to walk round by.
 */
export const chasmLips = (frame: AxisFrame, size: number, across: number, width: number, short: boolean): Keepout[] =>
    short
        ? [
              ...[1.2, size - 1.2].flatMap((along) =>
                  Array.from({ length: 17 }, (_, step) =>
                      discKeepout(frame.point(along, 1.5 + step * 0.8), 1.35, true),
                  ),
              ),
              ...[across - 1.3, across + width + 1.3].flatMap((bank) =>
                  Array.from({ length: 17 }, (_, step) => discKeepout(frame.point(1.5 + step * 0.8, bank), 1.35, true)),
              ),
          ]
        : [];

/**
 * A chasm: a fissure running the whole width of the chamber, so deep that no light finds its bottom, a
 * bridge of old planks and rope laid across it with a lamp at either end, and rock leaning out over the void.
 */
const chasm: Archetype = {
    zone: 'cave',
    label: 'Chasm',
    weight: 1.4,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(random.range(12, 16));
        const width = random.range(3.2, 4.4);
        const place = crackPlace(context, width);
        // Where no crack can run wall to wall without cutting an opening, it stops short and is walked round.
        const frame = place?.frame ?? axisFrame(preferredAxis(context));
        const across = place?.across ?? random.range(4, size - 4 - width);
        const bridgeAt = random.range(5, size - 5);
        const hub = frame.point(bridgeAt, across + width / 2);
        const trails = layTrails(context, hub, 0.9);
        const outline = crackOutline(context, frame.point, across, width, place ? worldConfig.wallHalfThickness : 2.4);
        addFissure(context, outline, {
            depth: random.range(32, 40),
            wall: wetOf(context),
            bed: dryOf(context),
            water: 'caveWater',
        });
        const lips = chasmLips(frame, size, across, width, !place);
        const [from, to] = [frame.point(bridgeAt, across - 1.2), frame.point(bridgeAt, across + width + 1.2)];
        addPlankBridge(context, from, to, 1.3);
        const feet = fillWithRock(context, {
            keepouts: [
                ...trailKeepouts(trails, 1.35),
                ...lips,
                discKeepout(from, 1.7),
                discKeepout(to, 1.7),
                rectKeepout(boundsOf(outline), 0.3, true),
                ...stairwellKeepouts(context),
            ],
            cell: 2,
            sides: 16,
            undercut: 0.3,
            plan: () => caveTiers(context),
            materials: stoneOf(context),
            roofed: true,
        });
        for (const end of [from, to]) {
            const beside = frame.point(bridgeAt + 1.15, end === from ? across - 1.0 : across + width + 1.0);
            if (placement.claim(rectAround(beside, 0.3))) addLampPost(context, beside, lampState(context, beside));
        }
        const rim = boundsOf(outline);
        for (let spike = random.integer(6, 10); spike > 0; spike--)
            addStalactite(
                context,
                [random.range(rim.x0, rim.x1), random.range(rim.z0, rim.z1)],
                context.ceilingHeight,
                random.range(2, 6),
                random.range(0.15, 0.4),
            );
        mossOn(context, feet, random.integer(2, 4), [0.4, 2]);
    },
};

/** Fronds of fern in the light, set in a ring round the heap of fallen stone. */
const fernsAround = (context: ChunkContext, center: Vec2, [inner, outer]: Vec2, count: number): void => {
    const { random, placement } = context;
    for (let fern = 0; fern < count; fern++) {
        const angle = random.range(0, Math.PI * 2);
        const reach = random.range(inner, outer);
        const at: Vec2 = [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach];
        if (
            at[0] > 1 &&
            at[0] < context.size - 1 &&
            at[1] > 1 &&
            at[1] < context.size - 1 &&
            placement.isFree(rectAround(at, 0.3))
        )
            addFern(
                context,
                { position: at, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } },
                random.range(0.5, 1.1),
            );
    }
};

/**
 * A fallen roof: the cave's ceiling broken through, a column of day coming down through the hole onto the
 * heap of stone it brought with it, ferns that found the light growing round the foot of it, the only
 * green for a hundred metres of rock.
 */
const fallenRoof: Archetype = {
    zone: 'cave',
    label: 'Fallen roof',
    weight: 0.8,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(random.range(13, 16));
        const ceiling = context.ceilingHeight;
        const [sx, sy, sz] = worldConfig.sunDirection;
        const half = random.range(2, 2.6);
        // The day lands where the sun's slant carries it from the hole; the heap is built there.
        const [slantX, slantZ] = [(sx / sy) * ceiling, (sz / sy) * ceiling];
        const heap = random.range(2, 2.7);
        const hub: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        const trails = layTrails(context, hub, 0.9);
        const candidate = (): Vec2 => [
            random.range(3.5, Math.max(3.6, size - 3.5 - slantX)),
            random.range(3.5, Math.max(3.6, size - 3.5 - slantZ)),
        ];
        // The heap goes where the trails and stairs leave room for it; where they leave none, the day falls on bare floor.
        let landing = candidate();
        let roomForHeap = false;
        for (let attempt = 0; attempt < 24 && !roomForHeap; attempt++) {
            const room = rectAround(landing, heap + 1.4);
            roomForHeap = placement.isFree(room) && context.clearOfStairs(room);
            if (!roomForHeap) landing = candidate();
        }
        const hole: Vec2 = [
            Math.min(size - half - 0.6, landing[0] + slantX),
            Math.min(size - half - 0.6, landing[1] + slantZ),
        ];
        const opening = rectAround(hole, half);
        context.ceilingHoles.push(opening);
        addSunShaft(context, rectAround(hole, half - 0.3), ceiling);
        context.addDaylight(rectAround(landing, 2), 3);
        if (roomForHeap) placement.reserve(rectAround(landing, heap));
        const feet = fillWithRock(context, {
            keepouts: [
                ...trailKeepouts(trails, 1.35),
                discKeepout(hub, 1.35, true),
                ...(roomForHeap ? [discKeepout(landing, heap + 0.6)] : []),
                rectKeepout(opening, 1.2),
                ...stairwellKeepouts(context),
            ],
            cell: 2,
            sides: 16,
            undercut: 0.3,
            where: ([x, z]) => Math.min(x, z, size - x, size - z) < random.range(3, 5),
            plan: () => caveTiers(context),
            materials: stoneOf(context),
            roofed: true,
        });
        for (let rock = roomForHeap ? random.integer(7, 11) : 0; rock > 0; rock--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = Math.sqrt(random.range(0, 1)) * heap * 0.8;
            const radius = random.range(0.45, 0.95) * (1.25 - reach / (heap * 1.1));
            const at: Vec2 = [landing[0] + Math.cos(angle) * reach, landing[1] + Math.sin(angle) * reach];
            addRockBlob(
                context,
                [at[0], radius * 0.45 + (1 - reach / heap) * 0.5, at[1]],
                [radius, radius * 0.75, radius],
                random.pick(stoneOf(context)),
            );
            context.addCircleCollider(at, radius * 0.8);
        }
        fernsAround(context, landing, roomForHeap ? [heap + 0.2, heap + 2.6] : [0.3, 2.6], random.integer(8, 13));
        for (let lump = 0; lump < 10; lump++) {
            const [along, depth] = [random.range(-half, half), random.range(0.5, 1)];
            const edge = lump % 4;
            const at: Vec3 = [
                hole[0] + (edge < 2 ? along : (edge === 2 ? -1 : 1) * half),
                ceiling - 0.2,
                hole[1] + (edge < 2 ? (edge === 0 ? -1 : 1) * half : along),
            ];
            addRockBlob(context, at, [depth, depth * 0.7, depth], wetOf(context));
        }
        mossOn(context, feet, random.integer(1, 3), [0.4, 1.6]);
    },
};

/** The rock walling a chamber: masses on a loose grid out to `band` from the chunk's edges, clear of the ways. */
const wallChamber = (
    context: ChunkContext,
    {
        hub,
        trails,
        band = [3.2, 4.6],
        extra = [],
    }: { hub: Vec2; trails: readonly Trail[]; band?: Vec2; extra?: Keepout[] },
): RockFoot[] => {
    const { random, size } = context;
    const reach = random.range(band[0], band[1]);
    return fillWithRock(context, {
        keepouts: [
            ...trailKeepouts(trails, 1.35),
            discKeepout(hub, 1.35, true),
            ...stairwellKeepouts(context),
            ...extra,
        ],
        cell: 2,
        sides: 16,
        undercut: 0.3,
        where: ([x, z]) => Math.min(x, z, size - x, size - z) < reach + random.range(-0.7, 0.7),
        plan: () => caveTiers(context),
        materials: stoneOf(context),
        roofed: true,
    });
};

/** Now and then, with these odds, a sculpted beast stands where the place left room for it. */
export const beastAmong = (context: ChunkContext, odds: number): void => {
    const { random } = context;
    if (!random.chance(odds)) return;

    const piece = pieceOf(context, random, 'animal');
    if (piece) placePiece(context, random, piece, { clearance: 0.8, margin: 0.5 });
};

/** A hub for a chamber's trails, off the middle of the chunk by up to `shift`. */
const hubOf = (context: ChunkContext, shift = 2.5): Vec2 => [
    context.size / 2 + context.random.range(-shift, shift),
    context.size / 2 + context.random.range(-shift, shift),
];

/** The trail with the most points, if any. */
const longestTrail = (trails: readonly Trail[]): Trail | undefined =>
    trails.reduce<Trail | undefined>(
        (best, trail) => (!best || trail.points.length > best.points.length ? trail : best),
        undefined,
    );

/**
 * A crystal grotto: a chamber whose walls and floor have sprouted crystals, blue-white, violet or clear
 * as glass, some of them lit from within and the rest only catching it; a great cluster stands in the middle
 * of the floor. In the dream they melt, twist and swell as statues do.
 */
const crystalGrotto: Archetype = {
    zone: 'cave',
    label: 'Crystal grotto',
    weight: 1.6,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(random.range(10, 14));
        const hub = hubOf(context);
        const trails = layTrails(context, hub, 0.9);
        const pool = random.chance(0.35) ? blackPool(context, [random.range(1.4, 2.2), random.range(1, 1.6)]) : [];
        const feet = wallChamber(context, { hub, trails, extra: pool });
        const palette = random.pick<CrystalKind[]>([
            ['ice'],
            ['violet'],
            ['ice', 'violet', 'quartz'],
            ['quartz', 'ice'],
        ]);
        const dreamy = random.chance(0.22);
        let glowing = 0;
        const grow = (at: Vec2, scale: number) => {
            let kind = random.pick(palette);
            if (kind !== 'quartz' && glowing >= 7) kind = 'quartz';
            if (kind !== 'quartz') glowing++;
            addCrystalCluster(
                context,
                {
                    position: at,
                    turns: 0,
                    pose: askew(random, Math.PI, 0.05),
                    decay: dreamy ? randomPropDecay(random, context.ceilingHeight) : undefined,
                },
                scale,
                kind,
            );
        };
        if (random.chance(0.6))
            for (let attempt = 0; attempt < 10; attempt++) {
                const at: Vec2 = [random.range(4.5, size - 4.5), random.range(4.5, size - 4.5)];
                if (!placement.claim(rectAround(at, 2.1))) continue;

                grow(at, random.range(2.2, 3));
                break;
            }
        for (let attempt = 0, placed = 0, wanted = random.integer(7, 12); attempt < 50 && placed < wanted; attempt++) {
            const scale = random.range(0.5, 1.4);
            const at: Vec2 = [random.range(1.8, size - 1.8), random.range(1.8, size - 1.8)];
            if (!placement.claim(rectAround(at, scale * 0.6 + 0.35))) continue;

            grow(at, scale);
            placed++;
        }
        dripstone(context, { floor: random.integer(2, 5), roof: random.integer(6, 12), columns: random.integer(0, 1) });
        mossOn(context, feet, random.integer(1, 3), [0.4, 2]);
        if (random.chance(0.3)) lampBeside(context, trails);
        beastAmong(context, 0.25);
    },
};

/**
 * A mine gallery: a tunnel as wide as a cart, its roof held up by timbers, one pair snapped and one leaning,
 * rails running down it past a cart with ore still in it, tools propped against the wall and a string of
 * work lamps along the roof. In the dream the cart comes apart.
 */
const mineGallery: Archetype = {
    zone: 'cave',
    label: 'Mine gallery',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(1.1, 1.5);
        const reach = half + 0.5;
        const hub = hubOf(context, 3);
        const trails = layTrails(context, hub, half);
        const feet = fillWithRock(context, {
            keepouts: [...trailKeepouts(trails, reach), discKeepout(hub, reach, true)],
            cell: 2,
            sides: 16,
            undercut: 0.3,
            plan: () => [
                { top: random.range(1.1, 1.9) },
                { top: 3.6, give: random.range(0.7, 0.9), scale: random.range(1, 1.06) },
            ],
            materials: stoneOf(context),
        });
        lowRoof(context);
        const long = longestTrail(trails);
        if (!long) return;

        const points = long.points;
        addMineRails(
            context,
            points.filter((_, index) => index % 2 === 0 || index === points.length - 1),
        );
        const heading = (index: number): Vec2 => {
            const [a, b] = [points[Math.max(0, index - 1)], points[Math.min(points.length - 1, index + 1)]];
            const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
        };
        const straight = (index: number): boolean => {
            const [a, b] = [heading(index - 4), heading(index + 4)];
            return a[0] * b[0] + a[1] * b[1] > 0.995;
        };
        const alone = (point: Vec2): boolean =>
            Math.min(point[0], point[1], size - point[0], size - point[1]) > 3.4 &&
            Math.hypot(point[0] - hub[0], point[1] - hub[1]) > 4.5 &&
            trails.every(
                (trail) =>
                    trail === long ||
                    trail.points.every((other) => Math.hypot(point[0] - other[0], point[1] - other[1]) > 3.4),
            );
        for (let index = random.integer(5, 8); index < points.length - 4; index += random.integer(8, 12)) {
            const [ux, uz] = heading(index);
            const posts = [-1, 1].map(
                (side): Vec3 => [points[index][0] - uz * side * half, 0, points[index][1] + ux * side * half],
            );
            if (!alone(points[index]) || !straight(index) || posts.some((post) => context.isSolidNear(post, 1)))
                continue;

            addMineTimber(
                context,
                { position: points[index], turns: 0, pose: { yaw: Math.atan2(-ux, -uz) } },
                half * 2,
                2.2,
                random.weighted<TimberState>({ sound: 3, leaning: 1, broken: 1 }),
            );
        }
        const dreamy = random.chance(0.2);
        for (let cart = random.integer(1, 2); cart > 0 && points.length > 16; cart--) {
            const index = random.integer(7, points.length - 8);
            const [ux, uz] = heading(index);
            if (
                !alone(points[index]) ||
                !straight(index) ||
                context.isSolidNear([points[index][0], 0, points[index][1]], 1.3)
            )
                continue;

            addMineCart(
                context,
                {
                    position: points[index],
                    turns: 0,
                    pose: { yaw: Math.atan2(ux, uz) + random.range(-0.08, 0.08) },
                    decay: dreamy ? randomPropDecay(random, context.ceilingHeight) : undefined,
                },
                random.weighted<CartLoad>({ ore: 3, empty: 2, spoil: 1 }),
            );
        }
        for (let tool = random.integer(1, 2); tool > 0; tool--) {
            const index = random.integer(4, points.length - 5);
            const [ux, uz] = heading(index);
            const side = random.chance(0.5) ? 1 : -1;
            const at: Vec2 = [points[index][0] - uz * side * (half - 0.2), points[index][1] + ux * side * (half - 0.2)];
            if (context.placement.claim(rectAround(at, 0.4)))
                addLeaningTools(context, { position: at, turns: 0, pose: { yaw: Math.atan2(-uz * side, ux * side) } });
        }
        lampString(context, long, random.integer(6, 9));
        for (let spike = random.integer(3, 6); spike > 0; spike--) {
            const at: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
            addStalactite(context, at, roofAt(context, at) + 0.1, random.range(0.2, 0.5), random.range(0.05, 0.12));
        }
        mossOn(context, feet, random.integer(1, 3), [0.3, 1.2]);
    },
};

/**
 * A lake shore: a still black lake across half the chamber, pale sand along its edge, a line of flat stones
 * to step across it, and a rowing boat drawn up on the sand with no one to row it.
 */
const lakeShore: Archetype = {
    zone: 'cave',
    label: 'Lake shore',
    weight: 1.6,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(random.range(12, 16));
        const hub = hubOf(context, 2);
        const trails = layTrails(context, hub, 0.9);
        const radii: Vec2 = [random.range(3.6, 4.6), random.range(2.4, 3.2)];
        const extra: Keepout[] = [];
        const turn = random.range(0, Math.PI);
        let center: Vec2 | undefined;
        for (let attempt = 0; attempt < 16 && !center; attempt++) {
            const at: Vec2 = [random.range(5.5, size - 5.5), random.range(5.5, size - 5.5)];
            if (placement.claim(rectAround(at, radii[0] + 1.3))) center = at;
        }
        if (center) {
            const outline = ragged(context, center, radii, { turn });
            const shore = ragged(context, center, [radii[0] * 1.4, radii[1] * 1.5], { turn, rough: 0.08 });
            addRockPool(context, outline, { depth: 0.4, rim: wetOf(context), water: 'caveWater', bed: 'caveSand' });
            context.mesh.polygon('caveSand', shore, 0.014, 'up', [outline]);
            extra.push(rectKeepout(boundsOf(shore), 0.4));
            const [ux, uz] = [Math.cos(turn), Math.sin(turn)];
            for (let step = -3; step <= 3; step++)
                addSteppingSlab(
                    context,
                    [center[0] + ux * step * radii[0] * 0.3, center[1] + uz * step * radii[0] * 0.3],
                    0.3,
                );
            if (random.chance(0.55)) {
                const side = random.chance(0.5) ? 1 : -1;
                const at: Vec2 = [center[0] - uz * side * (radii[1] * 1.15), center[1] + ux * side * (radii[1] * 1.15)];
                addRowBoat(context, { position: at, turns: 0, pose: { yaw: Math.atan2(-uz * side, ux * side) } });
            }
        }
        const feet = wallChamber(context, { hub, trails, extra });
        for (let straws = random.integer(2, 4); straws > 0; straws--)
            addSodaStraws(
                context,
                [random.range(2, size - 2), random.range(2, size - 2)],
                context.ceilingHeight,
                random.integer(6, 12),
            );
        for (let spike = random.integer(5, 9); spike > 0; spike--)
            addStalactite(
                context,
                [random.range(1, size - 1), random.range(1, size - 1)],
                context.ceilingHeight,
                random.range(1.5, 5),
                random.range(0.12, 0.4),
            );
        mossOn(context, feet, random.integer(2, 4), [0.4, 2]);
        lampBeside(context, trails);
        beastAmong(context, 0.3);
    },
};

/**
 * A bat roost: a high dome of a chamber, long stalactites hung with bats in their hundreds, the floor
 * under each heaped with droppings and the small bones of what fell.
 */
const batDome: Archetype = {
    zone: 'cave',
    label: 'Bat roost',
    weight: 1.2,
    build: (context) => {
        const { random, size, placement } = context;
        const ceiling = random.range(12, 15);
        context.raiseCeiling(ceiling);
        const hub = hubOf(context, 2);
        const trails = layTrails(context, hub, 0.9);
        const feet = wallChamber(context, { hub, trails, band: [2.4, 3.4] });
        for (let attempt = 0, roosts = 0, wanted = random.integer(4, 7); attempt < 40 && roosts < wanted; attempt++) {
            const at: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
            if (!placement.claim(rectAround(at, 1.1))) continue;

            const length = random.range(3, 6);
            addStalactite(context, at, ceiling, length, random.range(0.25, 0.5));
            addBatRoost(context, [at[0], ceiling - length + 0.7, at[1]], random.integer(10, 22));
            addGuanoMound(context, { position: at, turns: 0, pose: askew(random, Math.PI) }, random.range(0.8, 1.5));
            roosts++;
        }
        for (let patch = random.integer(1, 3); patch > 0; patch--)
            addBatRoost(
                context,
                [random.range(2, size - 2), ceiling - 0.15, random.range(2, size - 2)],
                random.integer(12, 24),
            );
        dripstone(context, { floor: random.integer(2, 4), roof: random.integer(4, 8), columns: 0 });
        mossOn(context, feet, random.integer(1, 2), [0.4, 2]);
        if (random.chance(0.3)) lampBeside(context, trails);
    },
};

/**
 * Flowstone terraces: the floor built up in rank after rank of rimstone pools, each held in by a rounded
 * wall of calcite and a little lower than the one before, flowstone running down the walls above them.
 */
const flowstoneTerraces: Archetype = {
    zone: 'cave',
    label: 'Flowstone terraces',
    weight: 1.4,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(random.range(10, 14));
        const hub = hubOf(context);
        const trails = layTrails(context, hub, 0.9);
        const feet = wallChamber(context, { hub, trails });
        const frame = axisFrame(preferredAxis(context));
        const ranks = random.integer(3, 5);
        for (let rank = 0; rank < ranks; rank++) {
            const along = 3.2 + rank * ((size - 6.4) / Math.max(1, ranks - 1)) + random.range(-0.4, 0.4);
            const rim = 0.52 - (rank / ranks) * 0.3;
            for (let pool = random.integer(2, 3); pool > 0; pool--) {
                const radii: Vec2 = [random.range(0.9, 1.5), random.range(0.7, 1.1)];
                const at = frame.point(along, random.range(3, size - 3));
                if (placement.claim(rectAround(at, Math.max(...radii) + 0.45)))
                    addRimstonePool(context, at, radii, rim, random.range(0, Math.PI));
            }
        }
        for (const { point, normal } of pickWallSpots(context, feet, random.integer(4, 7), 0.8))
            addFlowstoneDrape(
                context,
                [point[0] + normal[0] * 0.05, random.range(2.4, 3.8), point[1] + normal[1] * 0.05],
                [normal[0], 0, normal[1]],
                random.range(0.5, 1),
            );
        dripstone(context, { floor: random.integer(2, 4), roof: random.integer(8, 14), columns: random.integer(0, 2) });
        for (let straws = random.integer(1, 3); straws > 0; straws--)
            addSodaStraws(
                context,
                [random.range(2, size - 2), random.range(2, size - 2)],
                context.ceilingHeight,
                random.integer(6, 12),
            );
        mossOn(context, feet, random.integer(1, 3), [0.4, 2]);
        if (random.chance(0.4)) lampBeside(context, trails);
    },
};

/**
 * A pierced roof: the ceiling of a high hall holed like a colander, a handful of narrow shafts of day coming
 * down through it onto floor of ferns and moss, the rest of the chamber dark. Where the day reaches, no lamp
 * is needed.
 */
const piercedRoof: Archetype = {
    zone: 'cave',
    label: 'Pierced roof',
    weight: 0.9,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(random.range(11, 14));
        const ceiling = context.ceilingHeight;
        const [sx, sy, sz] = worldConfig.sunDirection;
        const [slantX, slantZ] = [(sx / sy) * ceiling, (sz / sy) * ceiling];
        const hub = hubOf(context, 2);
        const trails = layTrails(context, hub, 0.9);
        const openings: Rect[] = [];
        const landings: Vec2[] = [];
        for (let attempt = 0; attempt < 30 && openings.length < random.integer(3, 5); attempt++) {
            const half = random.range(0.7, 1.2);
            const landing: Vec2 = [
                random.range(3.5, Math.max(3.6, size - 3.5 - slantX)),
                random.range(3.5, Math.max(3.6, size - 3.5 - slantZ)),
            ];
            const hole: Vec2 = [
                Math.min(size - half - 0.7, landing[0] + slantX),
                Math.min(size - half - 0.7, landing[1] + slantZ),
            ];
            const opening = rectAround(hole, half);
            const room = rectAround(landing, 1.6);
            if (openings.some((other) => rectsOverlap(expandRect(other, 1.5), opening))) continue;
            if (!placement.isFree(room) || !context.clearOfStairs(room)) continue;

            placement.reserve(rectAround(landing, 1.3));
            context.ceilingHoles.push(opening);
            addSunShaft(context, rectAround(hole, half - 0.2), ceiling);
            context.addDaylight(rectAround(landing, 1.5), 3);
            openings.push(opening);
            landings.push(landing);
        }
        const feet = wallChamber(context, {
            hub,
            trails,
            extra: [
                ...openings.map((opening) => rectKeepout(opening, 1.1)),
                ...landings.map((at) => discKeepout(at, 1.6)),
            ],
        });
        for (const landing of landings) fernsAround(context, landing, [0.4, 2], random.integer(4, 7));
        dripstone(context, { floor: random.integer(2, 5), roof: 0, columns: 0 });
        for (let spike = random.integer(5, 9); spike > 0; spike--) {
            const at: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
            if (openings.some((opening) => rectsOverlap(expandRect(opening, 0.6), rectAround(at, 0.1)))) continue;

            addStalactite(context, at, ceiling, random.range(0.8, 4), random.range(0.1, 0.4));
        }
        mossOn(context, feet, random.integer(1, 3), [0.4, 1.6]);
    },
};

export const caveArchetypes = {
    cavern,
    crawlway,
    sinkhole,
    rockfall,
    chasm,
    fallenRoof,
    crystalGrotto,
    mineGallery,
    lakeShore,
    batDome,
    flowstoneTerraces,
    piercedRoof,
} satisfies Record<string, Archetype>;
