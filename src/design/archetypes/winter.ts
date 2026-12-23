import type { ChunkContext } from '../../construction/ChunkContext';
import { addBurntCabin, addCabin, type CabinState, cabinSize } from '../../construction/elements/cabin';
import { addFrozenLake, addIceWindow } from '../../construction/elements/ice';
import { addLimb, addLump, wanderingPath } from '../../construction/elements/nature';
import { addRockPool, ragged } from '../../construction/elements/rock';
import { addSnowdrift } from '../../construction/elements/snowpack';
import { addBoughs, addFallenLog, addStones, addStump, addWaymarker } from '../../construction/props/forestProps';
import { addFirePit } from '../../construction/props/hellProps';
import { addSuitcases } from '../../construction/props/homeProps';
import { addLotChair, addUtilityPole, addWires } from '../../construction/props/outdoorProps';
import { addAnimalSkull } from '../../construction/props/rockProps';
import {
    addCarcass,
    addCrow,
    addFishingHut,
    addFrozenBlock,
    addIceHole,
    addLogDeck,
    addPlaneWreck,
    addSled,
    addSnowPerson,
    addSnowshoes,
    addWatchtower,
    addWolf,
    frozenThings,
} from '../../construction/props/winterProps';
import { addForestTent, addReeds, addWoodpile } from '../../construction/props/woodlandProps';
import { clamp } from '../../shared/math';
import { expandRect, rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { besideTrail } from './forest';
import { leaveLoneLight } from './loneLights';
import { freeSpot, scatterTrees } from './openLand';
import {
    anyWay,
    askew,
    axisFrame,
    footprintOf,
    layTrails,
    preferredAxis,
    randomTurns,
    type Trail,
    turnsToward,
} from './recipes';

/**
 * The barren winter in the open: snowfields and dead woods, frozen lakes, and what little people brought out here and
 * left. The rivers and the rock are in `winterWilds.ts`.
 */

/** A rock standing out of the snow, `radius` across, of the stone the crags here are of. */
const addFrostBoulder = (context: ChunkContext, position: Vec2, radius: number): void => {
    const { random } = context;
    const [x, z] = position;
    const radii: Vec3 = [
        radius * random.range(0.8, 1.15),
        radius * random.range(0.55, 0.95),
        radius * random.range(0.8, 1.1),
    ];
    addLump(context, context.info.zone.materials.wallLower, [x, context.groundHeight(position) + radii[1] * 0.35, z], {
        radii,
        facets: 7,
        cut: 0.4,
        roughness: 0.2,
        spin: random.range(0, 6),
    });
    if (radius > 0.35) context.addCircleCollider(position, radius * 0.85);
};

/** What sticks up out of the snow in open country: rocks, stumps, windfall, dead grass. */
export const windfall = (context: ChunkContext, amount: { rocks: number; wood: number; grass: number }): void => {
    const { random, size, placement } = context;
    const spot = (inset = 1): Vec2 => [random.range(inset, size - inset), random.range(inset, size - inset)];
    for (let rock = amount.rocks; rock > 0; rock--) {
        const [position, radius] = [spot(), random.range(0.2, 1.05) ** 1.3];
        if (placement.claim(rectAround(position, radius + 0.15))) addFrostBoulder(context, position, radius);
    }
    for (let log = amount.wood; log > 0; log--) {
        const [position, length] = [spot(2.4), random.range(1.8, 4)];
        const reach = length / 2 + 0.2;
        if (random.chance(0.5)) {
            if (placement.claim(rectAround(position, 0.5)))
                addStump(context, { position, turns: 0, pose: askew(random, Math.PI, 0.05) }, random.range(0.2, 0.4));
        } else if (placement.claim(rectAround(position, reach, 0.45)))
            addFallenLog(context, { position, turns: 0, pose: askew(random, 0.12) }, length, random.range(0.14, 0.3));
    }
    for (let boughs = random.integer(0, amount.wood); boughs > 0; boughs--) {
        const position = spot();
        if (placement.isFree(rectAround(position, 0.8)))
            addBoughs(context, { position, turns: 0, pose: askew(random, Math.PI) });
    }
    for (let stones = random.integer(0, 2); stones > 0; stones--) {
        const position = spot();
        if (placement.isFree(rectAround(position, 0.45)))
            addStones(context, { position, turns: 0, pose: askew(random, Math.PI) });
    }
    for (let grass = amount.grass; grass > 0; grass--) {
        const position = spot();
        if (placement.isFree(rectAround(position, 0.35))) deadGrass(context, position);
    }
};

/** A tuft of last summer's grass, bleached, bent one way by the wind. */
const deadGrass = (context: ChunkContext, [x, z]: Vec2): void =>
    context.withDetail(`deadGrass:${x.toFixed(2)}:${z.toFixed(2)}`, () => {
        const { mesh, random } = context;
        const ground = context.groundHeight([x, z]);
        for (let blade = 0; blade < 9; blade++) {
            const angle = random.range(0, Math.PI * 2);
            const reach = random.range(0.02, 0.14);
            const root: Vec3 = [x + Math.cos(angle) * reach, ground - 0.02, z + Math.sin(angle) * reach];
            const height = random.range(0.18, 0.46);
            const tip: Vec3 = [
                root[0] + height * random.range(0.2, 0.55),
                root[1] + height,
                root[2] + height * random.range(0.05, 0.4),
            ];
            mesh.taperedTube('bleachedWood', root, tip, [0.006, 0.0015], 3);
        }
    });

/** Prints someone left in the snow along a trail, one foot and then the other, half filled since. */
export const bootPrints = (context: ChunkContext, trail: Trail | undefined): void => {
    if (!trail) return;

    context.withDetail(`bootPrints:${trail.side}`, () => {
        const { mesh } = context;
        for (let index = 2; index + 2 < trail.points.length; index += 2) {
            const at = besideTrail(trail, index, index % 4 ? 0.13 : -0.13);
            if (!at) continue;

            const [ahead, here] = [trail.points[index + 1], trail.points[index]];
            const yaw = Math.atan2(ahead[0] - here[0], ahead[1] - here[1]);
            const ground = context.groundHeight(at);
            for (const [along, radii] of [
                [0.06, [0.052, 0.012, 0.085]],
                [-0.085, [0.04, 0.012, 0.045]],
            ] as const)
                mesh.ellipsoid(
                    'snowShade',
                    [at[0] + Math.sin(yaw) * along, ground + 0.004, at[1] + Math.cos(yaw) * along],
                    [...radii],
                    [0, 1, 0],
                    yaw,
                    8,
                );
        }
    });
};

/** Drifts the wind left lying, all running out the same way. */
const drifts = (context: ChunkContext, count: number): void => {
    const { random, size, placement } = context;
    for (let drift = 0; drift < count; drift++) {
        const position: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
        const width = random.range(1.1, 2.2);
        if (placement.isFree(rectAround(position, width * 0.7)))
            addSnowdrift(context, position, {
                width,
                reach: width * random.range(1.1, 1.7),
                height: random.range(0.25, 0.5),
                yaw: 1.05 + random.range(-0.25, 0.25),
            });
    }
};

/** Crows on the ground round `center`, as many as find room, all minding the same thing. */
const crowsRound = (context: ChunkContext, center: Vec2, count: number, reach: Vec2): void => {
    const { random, size } = context;
    for (let crow = 0; crow < count; crow++) {
        const [angle, out] = [random.range(0, Math.PI * 2), random.range(reach[0], reach[1])];
        const position: Vec2 = [center[0] + Math.cos(angle) * out, center[1] + Math.sin(angle) * out];
        if (Math.min(...position, size - position[0], size - position[1]) < 0.4) continue;

        const yaw = Math.atan2(center[0] - position[0], center[1] - position[1]) + random.range(-0.5, 0.5);
        addCrow(context, { position, turns: 0, pose: { yaw } }, random.chance(0.35) ? 'pecking' : 'perched');
    }
};

/** With `odds`, a wolf or two standing off among whatever is here, looking at the way through. */
const wolvesWatching = (context: ChunkContext, odds: number, most = 2): void => {
    const { random, size } = context;
    if (!random.chance(odds)) return;

    for (let wolf = random.integer(1, most); wolf > 0; wolf--) {
        const at = freeSpot(context, 0.8, 1.6);
        if (!at) continue;

        const yaw = Math.atan2(size / 2 - at[0], size / 2 - at[1]) + random.range(-0.5, 0.5);
        addWolf(
            context,
            { position: at, turns: 0, pose: { yaw } },
            random.pick(['standing', 'standing', 'sitting', 'calling'] as const),
        );
    }
};

const middleOf = ({ random, size }: ChunkContext, wander: number): Vec2 => [
    size / 2 + random.range(-wander, wander),
    size / 2 + random.range(-wander, wander),
];

/** A dead tree or two and nothing else: poles marking a way across, prints that stop, or one thing lit in all of it. */
const snowfield: Archetype = {
    zone: 'winter',
    label: 'Snowfield',
    weight: 2.2,
    build: (context) => {
        const { random, placement } = context;
        const hub = middleOf(context, 3);
        const scene = random.weighted({ poles: 3, light: 1.6, chair: 1, camp: 1.4, nothing: 1.5 });
        if (scene === 'light') context.flatten(rectAround(hub, 2.1));
        const trails = layTrails(context, hub, 0.8);
        placement.reserve(rectAround(hub, scene === 'light' ? 2.3 : 1.2));
        if (scene === 'poles')
            for (const trail of trails)
                for (let index = 4; index < trail.points.length - 2; index += 9) {
                    const position = besideTrail(trail, index, 0.95);
                    if (position)
                        addWaymarker(
                            context,
                            { position, turns: randomTurns(random), pose: askew(random, 0.3, 0.09) },
                            'fairRed',
                        );
                }
        else if (scene === 'light') leaveLoneLight(context, hub);
        else if (scene === 'chair') {
            addLotChair(context, { position: hub, turns: randomTurns(random), pose: askew(random, 0.6) });
            addSnowshoes(context, { position: [hub[0] + 0.8, hub[1] + 0.3], turns: randomTurns(random) });
        } else if (scene === 'camp') {
            addFirePit(context, { position: hub, turns: 0 }, 0.34);
            const tent: Vec2 = [hub[0] + 2.3, hub[1] + random.range(-0.6, 0.6)];
            if (placement.claim(rectAround(tent, 1.1)))
                addForestTent(context, {
                    position: tent,
                    turns: turnsToward([hub[0] - tent[0], hub[1] - tent[1]]),
                    pose: askew(random, 0.2),
                });
        }
        if (random.chance(0.6)) bootPrints(context, trails[0]);
        scatterTrees(context, {
            attempts: random.integer(3, 14),
            kinds: { dead: 3, birch: 1.5 },
            height: [4, 8.5],
            spacing: 1.4,
        });
        drifts(context, random.integer(2, 5));
        windfall(context, { rocks: random.integer(1, 5), wood: random.integer(0, 2), grass: random.integer(6, 16) });
        wolvesWatching(context, 0.18);
    },
};

/** A wood that died standing: grey trunks stripped of their bark, close and leaning, crows in it. */
const deadWood: Archetype = {
    zone: 'winter',
    label: 'Dead wood',
    weight: 2.6,
    build: (context) => {
        const { random } = context;
        const hub = middleOf(context, 3);
        const trails = layTrails(context, hub, 0.8);
        bootPrints(context, random.chance(0.4) ? trails[0] : undefined);
        scatterTrees(context, {
            attempts: 85,
            kinds: { dead: 5, conifer: 0.5, birch: 0.6 },
            height: [5.5, 12],
            spacing: 0.45,
        });
        drifts(context, random.integer(1, 4));
        windfall(context, { rocks: random.integer(1, 4), wood: random.integer(3, 6), grass: random.integer(3, 9) });
        if (random.chance(0.5)) crowsRound(context, hub, random.integer(3, 6), [0.4, 2.2]);
        wolvesWatching(context, 0.25);
    },
};

/** Birches bare to the last twig, white on white, their black eyes at every height. */
const winterBirches: Archetype = {
    zone: 'winter',
    label: 'Winter birches',
    weight: 2.2,
    build: (context) => {
        const { random } = context;
        const hub = middleOf(context, 3);
        const trails = layTrails(context, hub, 0.8);
        bootPrints(context, random.chance(0.5) ? trails[0] : undefined);
        scatterTrees(context, { attempts: 78, kinds: { birch: 7, dead: 0.5 }, height: [7, 12.5], spacing: 0.4 });
        drifts(context, random.integer(1, 3));
        windfall(context, { rocks: random.integer(0, 3), wood: random.integer(0, 3), grass: random.integer(4, 12) });
        wolvesWatching(context, 0.18);
    },
};

/** Spruces bowed under their snow, so close that the wind stops and a lantern or a camp shows from a long way in. */
const snowySpruces: Archetype = {
    zone: 'winter',
    label: 'Spruces under snow',
    weight: 2,
    build: (context) => {
        const { random, placement } = context;
        const hub = middleOf(context, 2.5);
        layTrails(context, hub, 0.85);
        placement.reserve(rectAround(hub, 1.3));
        if (random.chance(0.4)) {
            addFirePit(context, { position: hub, turns: 0 }, 0.34);
            const log: Vec2 = [hub[0], hub[1] + 1.35];
            if (context.isClear(rectAround(log, 1.1, 0.3)))
                addFallenLog(context, { position: log, turns: 0 }, 1.8, 0.2);
        }
        scatterTrees(context, { attempts: 60, kinds: { conifer: 6, dead: 0.8 }, height: [6, 13], spacing: 0.55 });
        windfall(context, { rocks: random.integer(0, 3), wood: random.integer(1, 4), grass: 0 });
        wolvesWatching(context, 0.15, 1);
    },
};

/** A cabin alone in the snow, to walk into: warm still, or left in a hurry, or given up to the winter years ago. */
const trapperCabin: Archetype = {
    zone: 'winter',
    label: "Trapper's cabin",
    weight: 2.4,
    build: (context) => {
        const { random, size, placement } = context;
        const centre: Vec2 = [size / 2 + random.range(-0.8, 0.8), size / 2 + random.range(-0.8, 0.8)];
        const placed = { position: centre, turns: randomTurns(random) };
        const footprint = footprintOf(placed, cabinSize);
        context.flatten(expandRect(footprint, 1.3));
        const ahead: Vec2 = [
            [0, 1],
            [1, 0],
            [0, -1],
            [-1, 0],
        ][placed.turns] as Vec2;
        const across: Vec2 = [ahead[1], -ahead[0]];
        // The ways meet on the step before its door, which stands left of the middle of its front.
        const step: Vec2 = [
            centre[0] + ahead[0] * (cabinSize[1] / 2 + 1.5) - across[0] * 0.45,
            centre[1] + ahead[1] * (cabinSize[1] / 2 + 1.5) - across[1] * 0.45,
        ];
        placement.reserve(expandRect(footprint, 0.4));
        placement.reserve(rectAround(step, 1.1));
        const trails = layRound(context, step, expandRect(footprint, 1.1));
        const state = random.weighted<CabinState>({ kept: 3, empty: 1.4, lost: 1.8 });
        addCabin(context, placed, state);
        bootPrints(context, state === 'kept' ? trails[0] : undefined);
        for (const [radius, odds, draw] of [
            [1.3, 0.85, (at: Vec2) => addWoodpile(context, anyWay(random, at), random.range(1.6, 2.4))],
            [1.1, 0.6, (at: Vec2) => addSled(context, anyWay(random, at), random.chance(0.5))],
            [0.7, 0.4, (at: Vec2) => addSnowshoes(context, anyWay(random, at))],
            [0.6, 0.35, (at: Vec2) => addAnimalSkull(context, anyWay(random, at))],
        ] as const) {
            const at = random.chance(odds) && freeSpot(context, radius, 1 + radius);
            if (at) draw(at);
        }
        scatterTrees(context, {
            attempts: 26,
            kinds: { conifer: 2, dead: 2, birch: 1 },
            height: [6, 12],
            spacing: 0.6,
        });
        windfall(context, { rocks: random.integer(0, 3), wood: random.integer(1, 3), grass: 5 });
        if (state === 'lost') wolvesWatching(context, 0.3);
    },
};

/** Ways from every opening to `hub` that go round `block` rather than through it: along the ground outside its corners. */
const layRound = (
    context: ChunkContext,
    hub: Vec2,
    block: { x0: number; z0: number; x1: number; z1: number },
): Trail[] => {
    const { size, placement } = context;
    const corners: Vec2[] = [
        [block.x0, block.z0],
        [block.x1, block.z0],
        [block.x1, block.z1],
        [block.x0, block.z1],
    ];
    const trails = layTrails(context, hub, 0.5);
    // A ring just outside the walls is kept free, so that whichever way a trail meets the cabin it gets round.
    corners.forEach((from, index) => {
        const to = corners[(index + 1) % 4];
        for (let t = 0; t < 1; t += 0.06)
            placement.reserve(
                rectAround(
                    [
                        clamp(from[0] + (to[0] - from[0]) * t, 0.8, size - 0.8),
                        clamp(from[1] + (to[1] - from[1]) * t, 0.8, size - 0.8),
                    ],
                    0.55,
                ),
            );
    });
    return trails;
};

/** A cabin burnt down to its bottom logs, the chimney left standing over what was in it. */
const burntHomestead: Archetype = {
    zone: 'winter',
    label: 'Burnt homestead',
    weight: 1.1,
    build: (context) => {
        const { random, size, placement } = context;
        const centre: Vec2 = [size / 2 + random.range(-0.6, 0.6), size / 2 + random.range(-0.6, 0.6)];
        const placed = { position: centre, turns: randomTurns(random) };
        const footprint = footprintOf(placed, cabinSize);
        context.flatten(expandRect(footprint, 1));
        placement.reserve(expandRect(footprint, 0.3));
        layRound(context, centre, expandRect(footprint, 1));
        addBurntCabin(context, placed);
        const suitcases = random.chance(0.6) && freeSpot(context, 0.7, 1.8);
        if (suitcases) addSuitcases(context, anyWay(random, suitcases));
        scatterTrees(context, { attempts: 40, kinds: { dead: 5, birch: 0.6 }, height: [5, 11], spacing: 0.6 });
        windfall(context, { rocks: random.integer(0, 2), wood: random.integer(2, 4), grass: 6 });
        crowsRound(context, centre, random.integer(2, 5), [3.6, 5.5]);
    },
};

/** A lake frozen to the middle: black ice, a hut dragged out on it, holes cut, and now and then something under it. */
const frozenLake: Archetype = {
    zone: 'winter',
    label: 'Frozen lake',
    weight: 1.9,
    build: (context) => {
        const { random, size, placement } = context;
        const centre: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(-0.5, 0.5)];
        const radii: Vec2 = [random.range(6, 7.1), random.range(6, 7.1)];
        context.flatten(rectAround(centre, radii[0] - 0.4, radii[1] - 0.4));
        layTrails(context, centre, 0.8);
        const under = random.weighted({ nothing: 1.4, lamp: 1, people: 1, door: 0.8 });
        const window: Vec2 = [centre[0] + random.range(-1, 1), centre[1] + random.range(-1, 1)];
        addFrozenLake(context, centre, radii, random.pick(['blackIce', 'blackIce', 'riverIce'] as const));
        if (under !== 'nothing') {
            const outline = ragged(context, window, [random.range(1.4, 1.8), random.range(1.2, 1.5)], {
                rough: 0.12,
                corners: 14,
            });
            const depth = 2.7;
            addIceWindow(context, outline, depth, () => {
                const [x, z] = window;
                if (under === 'lamp') {
                    context.mesh.tube('stoveIron', [x, -depth, z], [x, -0.9, z], 0.03, 6);
                    context.mesh.sphere('lampWindow', [x, -0.75, z], 0.16, 12);
                    context.addLight([x, -0.75, z], {
                        color: 0xffb35c,
                        candela: 9,
                        behavior: { kind: 'pulse', periodSeconds: 9, minimum: 0.35 },
                    });
                } else if (under === 'people')
                    for (const [dx, dz] of [
                        [-0.6, 0.1],
                        [0.35, -0.35],
                        [0.5, 0.5],
                    ])
                        addSnowPerson(
                            context,
                            { position: [x + dx, z + dz], turns: randomTurns(random), elevation: -depth + 0.3 },
                            'reaching',
                        );
                else {
                    context.mesh.withFrame(
                        { position: [x, z], turns: 0, pose: { yaw: random.range(0, 6) } },
                        () => {
                            context.mesh.box('woolRed', [-0.45, 0, -0.03], [0.45, 2.05, 0.03]);
                            context.mesh.sphere('brass', [0.36, 1, 0.06], 0.035, 8);
                        },
                        -depth,
                    );
                    context.addLight([x + 0.7, -1.4, z + 0.7], {
                        color: 0x7fd0ff,
                        candela: 5,
                        behavior: { kind: 'steady' },
                    });
                }
            });
            placement.reserve(rectAround(window, 1.9));
        }
        const hut = random.chance(0.7) && freeSpot(context, 1.7, 3.6);
        if (hut)
            addFishingHut(
                context,
                { position: hut, turns: randomTurns(random), pose: askew(random, 0.3) },
                random.chance(0.6),
            );
        for (let hole = random.integer(1, 3); hole > 0; hole--) {
            const at = freeSpot(context, 0.6, 4);
            if (at) addIceHole(context, anyWay(random, at));
        }
        const sled = random.chance(0.4) && freeSpot(context, 1.1, 3);
        if (sled) addSled(context, anyWay(random, sled), true);
        for (let reeds = random.integer(4, 9); reeds > 0; reeds--) {
            const angle = random.range(0, Math.PI * 2);
            const at: Vec2 = [
                centre[0] + Math.cos(angle) * radii[0] * 0.97,
                centre[1] + Math.sin(angle) * radii[1] * 0.97,
            ];
            if (placement.isFree(rectAround(at, 0.4))) addReeds(context, { position: at, turns: 0 });
        }
        wolvesWatching(context, 0.2);
    },
};

/** A camp that felled everything it could reach: stumps, stacked trunks, a sled still laden. */
const loggingCamp: Archetype = {
    zone: 'winter',
    label: 'Logging camp',
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        const hub = middleOf(context, 2);
        layTrails(context, hub, 0.95);
        for (let deck = random.integer(1, 3); deck > 0; deck--) {
            const length = random.range(3.4, 5);
            const turned = random.chance(0.5);
            const position: Vec2 = [random.range(3.4, size - 3.4), random.range(3.4, size - 3.4)];
            const footprint = turned
                ? rectAround(position, 1.4, length / 2 + 0.3)
                : rectAround(position, length / 2 + 0.3, 1.4);
            if (!context.placement.claim(footprint)) continue;

            context.flatten(footprint);
            addLogDeck(context, { position, turns: turned ? 1 : 0 }, length, random.integer(2, 4));
        }
        const sled = freeSpot(context, 1.1, 2);
        if (sled) addSled(context, anyWay(random, sled), true);
        for (let stump = 0; stump < 22; stump++) {
            const position: Vec2 = [random.range(0.8, size - 0.8), random.range(0.8, size - 0.8)];
            if (context.placement.claim(rectAround(position, 0.45)))
                addStump(context, { position, turns: 0, pose: askew(random, Math.PI, 0.04) }, random.range(0.2, 0.42));
        }
        scatterTrees(context, { attempts: 10, kinds: { conifer: 3, dead: 1 }, height: [7, 12], spacing: 0.8 });
        windfall(context, { rocks: 1, wood: 3, grass: 4 });
    },
};

/** A bush plane down in the snow, and the flare someone lit beside it. */
const planeWreck: Archetype = {
    zone: 'winter',
    label: 'Plane wreck',
    weight: 1,
    build: (context) => {
        const { random, size, placement } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const turns = randomTurns(random);
        const body = footprintOf({ position: centre, turns }, [10.4, 9.4]);
        context.flatten(expandRect(body, 0.4));
        placement.reserve(body);
        // The wreck lies across the middle, so the ways run round outside it.
        layRound(context, [2.2, 2.2], expandRect(body, 1.2));
        addPlaneWreck(context, { position: centre, turns }, random.chance(0.75));
        const suitcases = freeSpot(context, 0.7, 1.4);
        if (suitcases) addSuitcases(context, anyWay(random, suitcases));
        scatterTrees(context, { attempts: 22, kinds: { conifer: 2, dead: 2 }, height: [5, 10], spacing: 0.5 });
        windfall(context, { rocks: 2, wood: 2, grass: 4 });
        crowsRound(context, centre, 3, [5.5, 6.5]);
    },
};

/** Things the ice closed over, standing about in the snow in blocks as clear as a shop window. */
const iceGarden: Archetype = {
    zone: 'winter',
    label: 'Ice garden',
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        const hub = middleOf(context, 1.5);
        const trails = layTrails(context, hub, 0.95);
        const start = random.integer(0, frozenThings.length - 1);
        let set = 0;
        for (let attempt = 0; attempt < 70 && set < 7; attempt++) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            if (!context.placement.claim(rectAround(position, 1.35), { borderMargin: 0.5 })) continue;

            const toHub = Math.atan2(hub[0] - position[0], hub[1] - position[1]);
            addFrozenBlock(
                context,
                {
                    position,
                    turns: 0,
                    pose: {
                        yaw: toHub + random.range(-0.35, 0.35),
                        roll: random.range(-0.05, 0.05),
                        pitch: random.range(-0.05, 0.05),
                    },
                },
                frozenThings[(start + set) % frozenThings.length],
            );
            set++;
        }
        bootPrints(context, trails[0]);
        scatterTrees(context, { attempts: 12, kinds: { dead: 2, birch: 1 }, height: [4, 8], spacing: 0.8 });
        windfall(context, { rocks: 1, wood: 0, grass: 6 });
    },
};

/** A crowd made of snow, all of them facing the same empty place. */
const snowCrowd: Archetype = {
    zone: 'winter',
    label: 'Snow people',
    weight: 0.9,
    build: (context) => {
        const { random, size } = context;
        const hub = middleOf(context, 2);
        layTrails(context, hub, 0.95);
        context.placement.reserve(rectAround(hub, 1.7));
        const pose = random.pick(['standing', 'standing', 'mourning', 'coveringEyes', 'reaching'] as const);
        let standing = 0;
        for (let attempt = 0; attempt < 120 && standing < 7; attempt++) {
            const position: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
            if (!context.placement.claim(rectAround(position, 0.6), { borderMargin: 0.4 })) continue;

            const yaw = Math.atan2(hub[0] - position[0], hub[1] - position[1]) + random.range(-0.12, 0.12);
            addSnowPerson(context, { position, turns: 0, pose: { yaw, scale: random.range(0.86, 1.05) } }, pose);
            standing++;
        }
        const found = random.weighted({ chair: 2, crow: 2, shoes: 1.4, fire: 1 });
        if (found === 'chair') addLotChair(context, { position: hub, turns: randomTurns(random) });
        else if (found === 'crow') addCrow(context, { position: hub, turns: randomTurns(random) });
        else if (found === 'shoes') addSnowshoes(context, { position: hub, turns: randomTurns(random) });
        else addFirePit(context, { position: hub, turns: 0 }, 0.34);
        windfall(context, { rocks: 1, wood: 0, grass: 5 });
    },
};

/** One great dead tree, every limb of it black with crows, and under it what they came for. */
const crowTree: Archetype = {
    zone: 'winter',
    label: 'Crow tree',
    weight: 1.2,
    build: (context) => {
        const { random, mesh, placement } = context;
        const hub = middleOf(context, 1.2);
        placement.reserve(rectAround(hub, 1.2));
        const beside: Vec2 = [hub[0] + random.pick([-1, 1]) * 2.4, hub[1] + random.pick([-1, 1]) * 2.4];
        layTrails(context, beside, 0.9);
        const ground = context.groundHeight(hub);
        const height = random.range(8, 10);
        const trunk = wanderingPath(
            context,
            [hub[0], ground - 0.3, hub[1]],
            [hub[0] + random.range(-1, 1), ground + height, hub[1] + random.range(-1, 1)],
            { steps: 7, wander: 0.13 },
        );
        const wood = random.pick(['bark', 'deadwood'] as const);
        addLimb(context, wood, trunk, {
            radii: [0.44, 0.07],
            sides: 12,
            rings: 18,
            gnarl: 0.22,
            flare: 0.9,
            caps: { end: true },
        });
        context.addCircleCollider(hub, 0.55);
        const perches: Vec3[] = [trunk[trunk.length - 1]];
        const reachOf = (from: Vec3, reach: number, angle: number, rise: number): Vec3 => [
            from[0] + Math.cos(angle) * reach,
            from[1] + rise,
            from[2] + Math.sin(angle) * reach,
        ];
        for (let limb = 0; limb < 17; limb++) {
            const storey = limb % 5;
            const angle = limb * 2.4 + random.range(-0.4, 0.4);
            const reach = random.range(2, 4.4) * (1 - storey * 0.14);
            const from = trunk[2 + storey];
            const bough = wanderingPath(context, from, reachOf(from, reach, angle, random.range(0.2, 2)), {
                steps: 5,
                wander: 0.2,
                rise: 0.15,
            });
            addLimb(context, wood, bough, { radii: [0.15 - storey * 0.018, 0.02], sides: 6, rings: 10, gnarl: 0.18 });
            perches.push(bough[2], bough[4]);
            for (let fork = 0; fork < 5; fork++) {
                const root = bough[1 + (fork % 5)];
                const turn = angle + (fork % 2 ? 1 : -1) * random.range(0.4, 1.1);
                const branch = wanderingPath(
                    context,
                    root,
                    reachOf(root, random.range(0.6, 1.5), turn, random.range(0.1, 0.9)),
                    { steps: 3, wander: 0.22 },
                );
                addLimb(context, wood, branch, { radii: [0.032, 0.007], sides: 4, rings: 5 });
                for (const at of [1, 2]) {
                    const twig = reachOf(
                        branch[at],
                        random.range(0.25, 0.6),
                        turn + random.range(-1.2, 1.2),
                        random.range(0.05, 0.4),
                    );
                    context.mesh.taperedTube(wood, branch[at], twig, [0.01, 0.003], 3);
                }
            }
        }
        context.outOfReach(() => {
            for (const [x, y, z] of perches)
                if (random.chance(0.8))
                    addCrow(
                        context,
                        { position: [x, z], turns: 0, elevation: y + 0.03, pose: { yaw: random.range(-3, 3) } },
                        random.chance(0.15) ? 'landing' : 'perched',
                    );
        });
        const carcass = freeSpot(context, 1, 3);
        if (carcass) {
            addCarcass(context, anyWay(random, carcass));
            crowsRound(context, carcass, random.integer(3, 6), [0.7, 1.7]);
        }
        mesh.ellipsoid('winterSnow', [hub[0], ground, hub[1]], [1.1, 0.22, 1]);
        drifts(context, 3);
        windfall(context, { rocks: 2, wood: 2, grass: 9 });
        wolvesWatching(context, 0.35, 1);
    },
};

/** A watchtower over the snow with a lamp in its windows, and nobody answering. */
const watchtower: Archetype = {
    zone: 'winter',
    label: 'Watchtower',
    weight: 1.1,
    build: (context) => {
        const { random } = context;
        const centre = middleOf(context, 1.2);
        context.flatten(rectAround(centre, 2.4));
        const trails = layTrails(context, [centre[0] + random.pick([-3, 3]), centre[1] + random.range(-1, 1)], 0.85);
        context.placement.reserve(rectAround(centre, 2.3));
        const kept = random.chance(0.7);
        addWatchtower(context, { position: centre, turns: randomTurns(random) }, random.range(7, 9), kept);
        bootPrints(context, kept ? trails[0] : undefined);
        const woodpile = freeSpot(context, 1.3, 2);
        if (woodpile) addWoodpile(context, anyWay(random, woodpile), 2);
        scatterTrees(context, { attempts: 40, kinds: { conifer: 3, dead: 2, birch: 1 }, height: [5, 9], spacing: 0.6 });
        windfall(context, { rocks: 3, wood: 2, grass: 5 });
    },
};

/** Water too warm to freeze, steaming in a ring of wet black rock, someone's clothes left beside it. */
const hotSpring: Archetype = {
    zone: 'winter',
    label: 'Hot spring',
    weight: 1.1,
    build: (context) => {
        const { random } = context;
        const centre = middleOf(context, 0.8);
        const radii: Vec2 = [random.range(2, 2.9), random.range(1.8, 2.5)];
        const outline = ragged(context, centre, radii, { rough: 0.13, corners: 22 });
        addRockPool(context, outline, { depth: 0.8, rim: 'frostRockBlack', water: 'hotSpringWater', bed: 'gravel' });
        layTrails(context, [centre[0] + (radii[0] + 1.3) * random.pick([-1, 1]), centre[1]], 0.85);
        for (let index = 0; index < outline.length; index++) {
            if (random.chance(0.4)) continue;

            const [x, z] = outline[index];
            const radius = random.range(0.16, 0.42);
            const out = 1 + (radius * 0.7) / radii[0];
            addFrostBoulder(
                context,
                [centre[0] + (x - centre[0]) * out, centre[1] + (z - centre[1]) * out],
                Math.min(radius, 0.34),
            );
        }
        context.addLight([centre[0], -0.35, centre[1]], {
            color: 0x58c8c0,
            candela: 5,
            behavior: { kind: 'pulse', periodSeconds: 11, minimum: 0.7 },
        });
        context.addSight(centre, radii[0], 'tender');
        const things = freeSpot(context, 0.6, 2.5);
        if (things) addSuitcases(context, anyWay(random, things));
        scatterTrees(context, {
            attempts: 34,
            kinds: { birch: 2, dead: 1.4, conifer: 1.4 },
            height: [5, 10],
            spacing: 0.6,
        });
        windfall(context, { rocks: 4, wood: 1, grass: 8 });
    },
};

/** Poles marching over the snow, their wires down or humming, a crow or two on the crossarms. */
const poleLine: Archetype = {
    zone: 'winter',
    label: 'Line across the snow',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(5, 11);
        const hub = frame.point(size / 2, across + (across > 8 ? -2.8 : 2.8));
        const trails = layTrails(context, hub, 0.85);
        bootPrints(context, random.chance(0.6) ? trails[0] : undefined);
        const poles = [2.6, 13.4].map((along) => frame.point(along, across));
        if (poles.every((position) => context.placement.claim(rectAround(position, 0.3)))) {
            const [a, b] = poles.map((position) =>
                addUtilityPole(context, {
                    position,
                    turns: frame.axis === 'x' ? 1 : 0,
                    pose: askew(random, 0.05, 0.07),
                    decay: 'whole',
                }),
            );
            addWires(context, a, b, random.range(0.8, 1.6));
            context.outOfReach(() => {
                for (const [x, y, z] of a.slice(0, 2))
                    if (random.chance(0.6))
                        addCrow(context, { position: [x, z], turns: randomTurns(random), elevation: y + 0.02 });
            });
        }
        scatterTrees(context, { attempts: 16, kinds: { dead: 2, birch: 1, conifer: 1 }, height: [4, 9], spacing: 1 });
        drifts(context, random.integer(2, 5));
        windfall(context, { rocks: random.integer(1, 4), wood: 1, grass: 12 });
        wolvesWatching(context, 0.2);
    },
};

export const winterArchetypes = {
    snowfield,
    deadWood,
    winterBirches,
    snowySpruces,
    trapperCabin,
    burntHomestead,
    frozenLake,
    loggingCamp,
    planeWreck,
    iceGarden,
    snowCrowd,
    crowTree,
    watchtower,
    hotSpring,
    poleLine,
} satisfies Record<string, Archetype>;
