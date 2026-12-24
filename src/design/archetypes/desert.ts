import type { ChunkContext } from '../../construction/ChunkContext';
import {
    addCaravanserai,
    addHypostyleHall,
    addShrine,
    addTempleGate,
    templeGateSize,
} from '../../construction/elements/desertBuildings';
import { addSunkenFloor } from '../../construction/elements/platforms';
import { addRockPool, ragged } from '../../construction/elements/rock';
import { addFlight } from '../../construction/elements/stairs';
import { addArcade } from '../../construction/elements/vaults';
import { signedArea } from '../../construction/MeshBatcher';
import { addBrazier, addGranaryJar, addWellHead } from '../../construction/props/amberProps';
import { addCar, addStrayCar, carPaints } from '../../construction/props/car';
import { addStreetLamp } from '../../construction/props/cityProps';
import {
    addCactus,
    addMotelBlock,
    addMotelSign,
    addObelisk,
    addPalm,
    addPetrolPump,
    addRibcage,
    addSaltHeap,
    addWaterTower,
} from '../../construction/props/desertProps';
import { addHangingLantern } from '../../construction/props/forestProps';
import { addRug } from '../../construction/props/homeFurniture';
import {
    addBentSign,
    addColumnStump,
    addDrum,
    addLoneDoorframe,
    addLotChair,
    addParkBench,
    addPicnicTable,
    addSlabPile,
    addSwingSet,
    addTrolley,
    addTyres,
    addWallFragment,
} from '../../construction/props/outdoorProps';
import {
    addAnimalSkull,
    addBalancedRock,
    addBoulder,
    addHoodoo,
    addRowBoat,
    addSandDrift,
    addTumbleweed,
} from '../../construction/props/rockProps';
import { addLounger } from '../../construction/props/spaProps';
import { addReeds } from '../../construction/props/woodlandProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { boundsOf } from '../../shared/geometry';
import { expandRect, rectAround, subtractRects } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { solidForms, stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { beastAmong } from './cave';
import { freeSpot } from './openLand';
import {
    anyWay,
    askew,
    axisFrame,
    axisFrameTowards,
    footprintOf,
    layTrails,
    preferredAxis,
    randomTurns,
} from './recipes';

/** Things the sand has half swallowed. Each sinks into the dune it lands on, tilted as it settled. */
const relics = {
    column: (context: ChunkContext, position: Vec2) =>
        addColumnStump(
            context,
            {
                position,
                turns: 0,
                elevation: context.groundHeight(position) - context.random.range(0.2, 0.8),
                pose: askew(context.random, Math.PI, 0.18),
            },
            { height: context.random.range(1, 3.6) },
        ),
    lamp: (context: ChunkContext, position: Vec2) =>
        addStreetLamp(
            context,
            {
                position,
                turns: randomTurns(context.random),
                elevation: context.groundHeight(position) - context.random.range(1.2, 2.2),
                pose: askew(context.random, 0.5, 0.2),
            },
            { state: 'dead' },
        ),
    doorframe: (context: ChunkContext, position: Vec2) => {
        context.flatten(rectAround(position, 1.2));
        addLoneDoorframe(context, {
            position,
            turns: randomTurns(context.random),
            elevation: 0,
            pose: askew(context.random, 0.4, 0.06),
        });
    },
    lounger: (context: ChunkContext, position: Vec2) =>
        addLounger(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.08, 0.25),
            pose: askew(context.random, Math.PI, 0.12),
        }),
    chair: (context: ChunkContext, position: Vec2) =>
        addLotChair(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.05, 0.2),
            pose: askew(context.random, Math.PI, 0.08),
        }),
    bench: (context: ChunkContext, position: Vec2) =>
        addParkBench(
            context,
            {
                position,
                turns: randomTurns(context.random),
                elevation: context.groundHeight(position) - context.random.range(0.05, 0.25),
                pose: askew(context.random, 0.4, 0.08),
            },
            context.random.range(1.4, 2),
        ),
    picnic: (context: ChunkContext, position: Vec2) =>
        addPicnicTable(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.05, 0.3),
            pose: askew(context.random, 0.4, 0.08),
        }),
    slabs: (context: ChunkContext, position: Vec2) =>
        addSlabPile(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.1, 0.4),
            pose: askew(context.random, 0.3, 0.06),
        }),
    swings: (context: ChunkContext, position: Vec2) =>
        addSwingSet(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.1, 0.4),
            pose: askew(context.random, 0.3, 0.05),
        }),
    tyres: (context: ChunkContext, position: Vec2) =>
        addTyres(context, {
            position,
            turns: 0,
            elevation: context.groundHeight(position) - context.random.range(0, 0.12),
            pose: askew(context.random, Math.PI, 0.1),
        }),
    drum: (context: ChunkContext, position: Vec2) =>
        addDrum(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.05, 0.3),
            pose: askew(context.random, Math.PI, 0.1),
        }),
    sign: (context: ChunkContext, position: Vec2) =>
        addBentSign(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.2, 0.8),
            pose: askew(context.random, 0.8, 0.14),
        }),
    trolley: (context: ChunkContext, position: Vec2) =>
        addTrolley(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.05, 0.2),
            pose: askew(context.random, Math.PI, 0.1),
        }),
} as const;

type Relic = keyof typeof relics;

/** The room a relic of each kind wants clear round it. */
const relicRoom: Record<Relic, number> = {
    column: 0.9,
    lamp: 0.9,
    doorframe: 0.9,
    lounger: 1.1,
    chair: 0.7,
    bench: 1.2,
    picnic: 1.7,
    slabs: 1.8,
    swings: 2,
    tyres: 0.6,
    drum: 0.6,
    sign: 0.5,
    trolley: 0.9,
};

/** Leaves up to `count` relics of `kinds` in free sand. */
export const scatterRelics = (context: ChunkContext, count: number, kinds: readonly Relic[]): void => {
    for (let relic = 0; relic < count; relic++) {
        const kind = context.random.pick(kinds);
        const position = freeSpot(context, relicRoom[kind]);
        if (position) relics[kind](context, position);
    }
};

const dunes: Archetype = {
    zone: 'desert',
    label: 'Open dunes',
    weight: 4,
    build: (context) => {
        const { random } = context;
        scatterRelics(context, random.integer(0, 4), [
            'column',
            'column',
            'lamp',
            'doorframe',
            'lounger',
            'chair',
            'bench',
            'picnic',
            'slabs',
            'swings',
            'tyres',
            'drum',
            'sign',
            'trolley',
        ]);
    },
};

const drainedPool: Archetype = {
    zone: 'desert',
    label: 'Drained pool',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const pit = frame.rect([middle - 4.6, middle + 4.6], [middle - 2.4, middle + 2.4]);
        context.flatten(expandRect(pit, 3));
        addSunkenFloor(context, pit, { depth: 1.7, floor: 'poolTile', wall: 'poolTile', stairs: [frame.startSide] });
        for (const strip of subtractRects(expandRect(pit, 0.4), [pit])) context.mesh.level('coping', strip, 0.03);
        const [lx, lz] = frame.point(middle + 3, middle + 2.4);
        for (const offset of [-0.25, 0.25]) {
            const [x, z] = frame.axis === 'x' ? [lx + offset, lz] : [lx, lz + offset];
            const inward = frame.axis === 'x' ? [0, -0.16] : [-0.16, 0];
            context.mesh.tube(
                'chrome',
                [x + inward[0], -1.2, z + inward[1]],
                [x + inward[0], 0.85, z + inward[1]],
                0.022,
            );
            context.mesh.tube(
                'chrome',
                [x + inward[0], 0.85, z + inward[1]],
                [x - inward[0] * 2, 0.85, z - inward[1] * 2],
                0.022,
            );
            context.mesh.tube(
                'chrome',
                [x - inward[0] * 2, 0.03, z - inward[1] * 2],
                [x - inward[0] * 2, 0.85, z - inward[1] * 2],
                0.022,
            );
        }
        for (const along of [middle - 3, middle, middle + 3]) {
            const position = frame.point(along, middle - 4.2);
            if (random.chance(0.65) && context.placement.claim(rectAround(position, 1.3)))
                addLounger(context, {
                    position: [position[0] + random.range(-0.3, 0.3), position[1] + random.range(-0.3, 0.3)],
                    turns: frame.facingAcross(1),
                    elevation: 0,
                    pose: askew(random, 0.3),
                });
        }
        // A bench or chairs on the far deck, facing the pit, drifted over with sand.
        const far = frame.point(random.range(middle - 3, middle + 3), middle + 4.3);
        if (random.chance(0.6) && context.placement.claim(rectAround(far, 1.2, 0.8)))
            addParkBench(
                context,
                { position: far, turns: frame.facingAcross(-1), elevation: 0, pose: askew(random, 0.1) },
                random.range(1.5, 2),
            );
        const chair = frame.point(random.range(middle - 4, middle + 4), middle - random.range(3.4, 3.8));
        if (random.chance(0.4) && context.placement.claim(rectAround(chair, 0.5)))
            addLotChair(context, {
                position: chair,
                turns: randomTurns(random),
                elevation: 0,
                pose: askew(random, 0.6),
            });
        // Whatever was left in the deep end when the water went.
        const deep = frame.point(middle + random.range(1.5, 3.4), middle + random.range(-1.2, 1.2));
        if (random.chance(0.6) && context.placement.claim(rectAround(deep, 0.6)))
            (random.chance(0.5) ? addTyres : addDrum)(context, {
                position: deep,
                turns: randomTurns(random),
                elevation: -1.7,
                pose: askew(random, Math.PI),
            });
    },
};

const sandRuins: Archetype = {
    zone: 'desert',
    label: 'Ruined colonnade',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(5.5, 10.5);
        const [start, end] = [3, size - 3];
        context.flatten(frame.rect([start - 1, end + 1], [across - 2, across + 2]));
        addArcade(context, frame.point(start, across), frame.point(end, across), {
            bays: 3,
            springHeight: 2.6,
            top: random.range(4.4, 5.2),
            thickness: 0.7,
            material: 'sandstone',
        });
        context.placement.reserve(frame.rect([start, end], [across - 0.6, across + 0.6]));
        const fragmentAcross = across > 8 ? across - 4 : across + 4;
        const fragmentStart = random.range(3, 7);
        context.flatten(
            frame.rect([fragmentStart - 1, fragmentStart + 5], [fragmentAcross - 1.5, fragmentAcross + 1.5]),
        );
        addWallFragment(
            context,
            frame.point(fragmentStart, fragmentAcross),
            frame.point(fragmentStart + random.range(2.5, 4), fragmentAcross),
            {
                height: random.range(1.5, 3),
            },
        );
        context.placement.reserve(
            frame.rect([fragmentStart, fragmentStart + 4], [fragmentAcross - 0.5, fragmentAcross + 0.5]),
        );
        scatterRelics(context, random.integer(1, 4), [
            'column',
            'column',
            'column',
            'sign',
            'tyres',
            'drum',
            'bench',
            'slabs',
            'chair',
        ]);
    },
};

const outlineOf = ({ x0, z0, x1, z1 }: Rect): Vec2[] => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
];

/** One drop of a stepwell: the wall round `rim` from `floor` up to `top`, stopping those below from walking through it. */
const stepwellWall = (context: ChunkContext, rim: Rect, [floor, top]: Vec2): void => {
    const outline = outlineOf(rim);
    context.mesh.wall('sandstone', outline, [floor, top], signedArea(outline) > 0 ? 1 : -1, { closed: true });
    const inner = outlineOf(expandRect(rim, -0.06));
    for (let i = 0; i < 4; i++)
        context.addSegmentCollider(inner[i], inner[(i + 1) % 4], 0.06, { bottom: floor - 1, top: top - 0.02 });
};

/**
 * Where the sand round a stepwell's rim lies above the floor plane, as it may on a slope, the masonry rises
 * to meet it, so the cut never shows; underfoot the rim stays at the plane.
 */
const stepwellLip = (context: ChunkContext, rim: Rect, center: Vec2): void => {
    const corners = outlineOf(rim);
    const steps = 8;
    corners.forEach(([x0, z0], index) => {
        const [x1, z1] = corners[(index + 1) % 4];
        const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        const inward = Math.hypot(center[0] - mx, center[1] - mz);
        const normal: Vec3 = [(center[0] - mx) / inward, 0, (center[1] - mz) / inward];
        for (let step = 0; step < steps; step++) {
            const at = (t: number): Vec2 => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
            const [a, b] = [at(step / steps), at((step + 1) / steps)];
            const [ha, hb] = [a, b].map((point) => context.groundHeight(point) + 0.04);
            if (ha <= 0.05 && hb <= 0.05) continue;
            context.mesh.quad(
                'sandstone',
                [
                    [a[0], 0, a[1]],
                    [b[0], 0, b[1]],
                    [b[0], Math.max(0, hb), b[1]],
                    [a[0], Math.max(0, ha), a[1]],
                ],
                normal,
            );
        }
    });
};

/**
 * A square stepwell sunk in the sand: terraces narrowing as they fall to a dry floor, a short stair
 * from each to the next, turning a quarter round the well each time.
 */
const stepwell: Archetype = {
    zone: 'desert',
    label: 'Stepwell',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const center: Vec2 = [size / 2, size / 2];
        const rims = [6.4, 4.2, 2].map((half) => rectAround(center, half));
        const drop = 1.08;
        context.flatten(expandRect(rims[0], 2));
        context.floorHoles.push(rims[0]);
        context.placement.reserve(expandRect(rims[0], 0.4));
        // The way in leaves from the side where the sand lies nearest the rim's height.
        const rimGround = (side: number) => {
            const heading = (side * Math.PI) / 2 + Math.PI / 2;
            const reach = rims[0].x1 - center[0] + 0.3;
            return context.groundHeight([center[0] - Math.cos(heading) * reach, center[1] - Math.sin(heading) * reach]);
        };
        const firstSide = [0, 1, 2, 3]
            .map((side) => ({ side, ground: Math.abs(rimGround(side)) + random.range(0, 0.15) }))
            .sort((a, b) => a.ground - b.ground)[0].side;
        stepwellLip(context, rims[0], center);
        rims.forEach((rim, level) => {
            const [top, floor] = [-level * drop, -(level + 1) * drop];
            stepwellWall(context, rim, [floor, top]);
            const inner = rims[level + 1];
            context.mesh.polygon('sandstone', outlineOf(rim), floor, 'up', inner ? [outlineOf(inner)] : []);
            for (const rect of inner ? subtractRects(rim, [inner]) : [rim]) context.addFloorRegion(rect, floor);
            const side = (firstSide + level) % 4;
            const heading = (side * Math.PI) / 2 + Math.PI / 2;
            const half = (rim.x1 - rim.x0) / 2;
            const along = random.range(-half * 0.4, half * 0.4);
            const start: Vec2 = [
                center[0] - Math.cos(heading) * half - Math.sin(heading) * along,
                center[1] - Math.sin(heading) * half + Math.cos(heading) * along,
            ];
            // The first flight leaves from the sand at the rim, within a step of where the slope has it.
            const outside: Vec2 = [start[0] - Math.cos(heading) * 0.3, start[1] - Math.sin(heading) * 0.3];
            const sand = Math.min(context.groundHeight(outside), 0.4);
            addFlight(context, {
                start,
                heading,
                width: 1.4,
                from: level === 0 ? Math.max(top, sand) : top,
                to: floor,
                ...stairOf(stairLookFor(context, { allowed: solidForms })),
                left: false,
                right: false,
            });
        });
        for (const [dx, dz] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]) {
            if (random.chance(0.6)) {
                const position: Vec2 = [center[0] + dx * 7.2, center[1] + dz * 7.2];
                addColumnStump(
                    context,
                    {
                        position,
                        turns: randomTurns(random),
                        elevation: context.groundHeight(position) - random.range(0, 0.3),
                        pose: askew(random, Math.PI, 0.1),
                    },
                    { height: random.range(0.6, 3.4) },
                );
            }
        }
    },
};

/** Plants at the edge of a spring, or things the wind brought: tumbleweed and the odd cactus in free sand. */
export const dryScrub = (context: ChunkContext, count: number): void => {
    const { random } = context;
    for (let each = 0; each < count; each++) {
        const at = freeSpot(context, 0.8, 2);
        if (!at) continue;

        const ground = context.groundHeight(at);
        if (random.chance(0.6)) addCactus(context, { position: at, turns: randomTurns(random), elevation: ground });
        else addTumbleweed(context, { position: at, turns: 0, elevation: ground }, random.range(0.25, 0.5));
    }
};

/**
 * An oasis: a still green pool sunk in the sand, palms leaning over it, reeds at its lip, a lounger or two left
 * on the bank. The only green for a long way, and not quite real.
 */
const oasis: Archetype = {
    zone: 'desert',
    label: 'Oasis',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        const radii: Vec2 = [random.range(2.4, 3.4), random.range(1.8, 2.6)];
        layTrails(context, centre, 0.9);
        addRockPool(context, ragged(context, centre, radii, { turn: random.range(0, Math.PI) }), {
            depth: 0.5,
            rim: 'sandstone',
            water: 'oasisWater',
            bed: 'sand',
        });
        const palms = random.integer(4, 8);
        for (let palm = 0; palm < palms; palm++) {
            const angle = (palm / palms) * Math.PI * 2 + random.range(-0.3, 0.3);
            const reach = Math.max(...radii) + random.range(1.1, 2.4);
            const position: Vec2 = [centre[0] + Math.cos(angle) * reach, centre[1] + Math.sin(angle) * reach];
            if (
                position[0] > 1.5 &&
                position[1] > 1.5 &&
                position[0] < size - 1.5 &&
                position[1] < size - 1.5 &&
                context.placement.claim(rectAround(position, 0.6))
            )
                addPalm(
                    context,
                    { position, turns: randomTurns(random), pose: askew(random, Math.PI, 0.05) },
                    random.range(4.5, 7),
                );
        }
        for (let reeds = random.integer(3, 6); reeds > 0; reeds--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = Math.max(...radii) + 0.7;
            const position: Vec2 = [centre[0] + Math.cos(angle) * reach, centre[1] + Math.sin(angle) * reach];
            if (context.placement.isFree(rectAround(position, 0.4))) addReeds(context, { position, turns: 0 });
        }
        for (let each = random.integer(0, 2); each > 0; each--) {
            const at = freeSpot(context, 1.1, 2.5);
            if (at) addLounger(context, { position: at, turns: randomTurns(random), pose: askew(random, 0.3) });
        }
        dryScrub(context, random.integer(0, 3));
        beastAmong(context, 0.3);
    },
};

/**
 * A salt pan: a white crust broken into plates over the flat between two dunes, shards heaped, a rowing boat
 * left a long way from any water, a lone chair set facing the shine.
 */
const saltPan: Archetype = {
    zone: 'desert',
    label: 'Salt pan',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        const outline = ragged(context, centre, [random.range(5.2, 6.4), random.range(4.2, 5.4)], {
            turn: random.range(0, Math.PI),
            rough: 0.2,
            corners: 20,
        });
        context.flatten(boundsOf(outline));
        context.mesh.polygon('saltCrust', outline, 0.012, 'up');
        layTrails(context, centre, 0.9);
        for (let heap = random.integer(3, 7); heap > 0; heap--) {
            const at = freeSpot(context, 0.7, 3);
            if (at) addSaltHeap(context, { position: at, turns: randomTurns(random) });
        }
        const boat = freeSpot(context, 1.4, 4);
        if (boat && random.chance(0.5))
            addRowBoat(context, { position: boat, turns: randomTurns(random), pose: askew(random, 0.4, 0.05) });
        const chair = freeSpot(context, 0.6, 3);
        if (chair && random.chance(0.6)) addLotChair(context, anyWay(random, chair));
        for (let each = random.integer(0, 3); each > 0; each--) {
            const at = freeSpot(context, 0.8, 2);
            if (at) addAnimalSkull(context, { position: at, turns: randomTurns(random), pose: askew(random, 1) });
        }
        beastAmong(context, 0.2);
    },
};

/** A rusted water tower on its legs over a shed and a pump, drums left under it, the ladder missing its first rungs. */
const waterTowerYard: Archetype = {
    zone: 'desert',
    label: 'Water tower',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        layTrails(context, centre, 0.9);
        context.flatten(rectAround(centre, 3));
        context.placement.reserve(rectAround(centre, 2.2));
        addWaterTower(
            context,
            { position: centre, turns: randomTurns(random), pose: askew(random, 0.05, 0.015) },
            random.range(7, 11),
        );
        for (let drum = random.integer(2, 6); drum > 0; drum--) {
            const at = freeSpot(context, 0.6, 2);
            if (at) addDrum(context, anyWay(random, at));
        }
        const pump = freeSpot(context, 1, 2.5);
        if (pump) addPetrolPump(context, anyWay(random, pump));
        dryScrub(context, random.integer(1, 4));
        scatterRelics(context, random.integer(0, 2), ['sign', 'tyres', 'trolley', 'chair']);
        beastAmong(context, 0.12);
    },
};

/**
 * A motel in the sand: a row of numbered doors under a veranda, a tall sign over the road that spells nothing, a
 * petrol pump, a car left in front of one door. Now and then a window glows, the sun behind its glass.
 */
const motel: Archetype = {
    zone: 'desert',
    label: 'Motel',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const rooms = random.integer(3, 4);
        const long = rooms * 3.3 + 0.4;
        const across = random.range(3.5, 5);
        const position = frame.point(size / 2 + random.range(-1, 1), across + 1.5);
        const placement = { position, turns: frame.facingAcross(1) };
        const footprint = footprintOf(placement, [long, 6]);
        context.flatten(footprint);
        context.placement.reserve({
            x0: footprint.x0 - 0.2,
            z0: footprint.z0 - 0.2,
            x1: footprint.x1 + 0.2,
            z1: footprint.z1 + 0.2,
        });
        layTrails(context, frame.point(size / 2, across + 5.2), 0.9);
        addMotelBlock(
            context,
            placement,
            rooms,
            random.chance(0.55)
                ? random.pick(['backlitLouvre', 'backlitPanesWarm', 'backlitReeded'] as const)
                : undefined,
        );
        const sign = frame.point(random.range(2.5, size - 2.5), size - 2.4);
        if (context.placement.claim(rectAround(sign, 0.8)))
            addMotelSign(
                context,
                { position: sign, turns: frame.facingAcross(-1), pose: askew(random, 0.05, 0.02) },
                false,
            );
        const pump = frame.point(random.range(2, size - 2), across + 6.8);
        if (random.chance(0.6) && context.placement.claim(rectAround(pump, 0.9)))
            addPetrolPump(context, anyWay(random, pump));
        const car = frame.point(random.range(4, size - 4), across + 4.2);
        if (random.chance(0.6) && context.placement.claim(rectAround(car, 1.5, 2.4)))
            addStrayCar(
                context,
                { position: car, turns: frame.facingAcross(random.chance(0.5) ? 1 : -1), pose: askew(random, 0.15) },
                random,
            );
        dryScrub(context, random.integer(1, 3));
        beastAmong(context, 0.1);
    },
};

/** A car the dune has nearly finished with: nose down in the drift, roof and one mirror showing, lamp and signs beside it. */
const buriedCar: Archetype = {
    zone: 'desert',
    label: 'Buried car',
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        // Claimed ahead of the trails, which cross where the car lies.
        const room = rectAround(centre, 2.4);
        if (context.placement.claim(room)) {
            const sink = random.range(0.3, 0.55);
            addCar(
                context,
                {
                    position: centre,
                    turns: randomTurns(random),
                    elevation: context.groundHeight(centre) - sink,
                    pose: {
                        yaw: random.range(-0.5, 0.5),
                        pitch: random.range(0.08, 0.2),
                        roll: random.range(-0.18, 0.18),
                    },
                },
                random.pick(carPaints),
                { model: random.chance(0.4) ? 'estate' : 'saloon', worn: true },
            );
            addSandDrift(
                context,
                [centre[0] + 1.6, centre[1]],
                random.range(1.6, 2.6),
                random.range(0, Math.PI),
                'sand',
            );
        }
        scatterRelics(context, random.integer(1, 3), ['sign', 'lamp', 'tyres', 'drum', 'chair']);
        dryScrub(context, random.integer(0, 2));
        beastAmong(context, 0.12);
    },
};

/** A garden of hoodoos: thin spires carrying caps too big for them, balanced boulders, a ribcage half sunk, bones. */
const desertHoodooGarden: Archetype = {
    zone: 'desert',
    label: 'Hoodoo garden',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2, size / 2];
        layTrails(context, centre, 0.9);
        const stone = random.pick(['canyonRock', 'canyonRockPale'] as const);
        for (let spire = random.integer(6, 11); spire > 0; spire--) {
            const height = random.range(2.2, 6.5);
            const radius = random.range(0.4, 0.8);
            const at = freeSpot(context, radius * 1.8 + 0.4, 2.2);
            if (!at) continue;

            const placement = {
                position: at,
                turns: randomTurns(random),
                elevation: context.groundHeight(at) - 0.2,
                pose: askew(random, Math.PI, 0.03),
            };
            if (random.chance(0.18)) addBalancedRock(context, placement, height, stone);
            else addHoodoo(context, placement, height, radius, stone);
        }
        const ribs = freeSpot(context, 1.8, 3);
        if (ribs && random.chance(0.6))
            addRibcage(context, {
                position: ribs,
                turns: randomTurns(random),
                elevation: context.groundHeight(ribs) - 0.1,
            });
        for (let boulder = random.integer(1, 4); boulder > 0; boulder--) {
            const at = freeSpot(context, 1, 2);
            if (at) addBoulder(context, at, random.range(0.4, 0.9), stone);
        }
        beastAmong(context, 0.2);
    },
};

/**
 * A temple the sand has half forgotten: obelisks along the way to it, every one a little further gone than
 * the last, a pylon gate with its signs cut in rows, and through it a hall of papyrus columns with the
 * shrine at the end. The signs spell nothing.
 */
const obeliskCourt: Archetype = {
    zone: 'desert',
    label: 'Desert temple',
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrameTowards(random.chance(0.5) ? 'e' : 's');
        const middle = size / 2;
        const gate: PropPlacement = { position: frame.point(5.2, middle), turns: frame.facingAlong(-1) };
        const [wide, deep] = [7.2, 6];
        const hall: PropPlacement = { position: frame.point(6.7 + deep / 2, middle), turns: frame.facingAlong(-1) };
        const footprints = [footprintOf(gate, templeGateSize), footprintOf(hall, [wide, deep])];
        for (const footprint of footprints) {
            context.flatten(expandRect(footprint, 1));
            context.placement.reserve(expandRect(footprint, 0.4));
        }
        const way = frame.rect([0, 4], [middle - 1.1, middle + 1.1]);
        context.placement.reserve(way);
        addTempleGate(context, gate, random.range(5.8, 7));
        addHypostyleHall(context, hall, [wide, deep]);
        addShrine(context, {
            position: frame.point(6.7 + deep - 0.9, middle),
            turns: frame.facingAlong(-1),
            elevation: 0,
        });

        const decay = randomPropDecay(random, 8);
        let gone = 0;
        for (const [along, side] of [
            [2.4, -1],
            [2.4, 1],
            [13.9, 1],
            [13.9, -1],
        ]) {
            const position = frame.point(along, middle + side * (along < middle ? 2.3 : 5.2));
            if (!context.placement.claim(rectAround(position, 0.75), { ignoreOpenEdges: true })) continue;

            context.flatten(rectAround(position, 1));
            const seed = decay.seed + gone;
            addObelisk(
                context,
                {
                    position,
                    turns: randomTurns(random),
                    pose: askew(random, 0.1, 0.03),
                    decay: gone > 1 ? { ...decay, seed, from: 0.65 - gone * 0.12, to: 1 } : 'whole',
                },
                random.range(3.6, 5),
            );
            gone++;
        }
        dryScrub(context, random.integer(1, 3));
        beastAmong(context, 0.3);
    },
};

/**
 * A caravanserai: mud walls and a tiled gate, and inside the arched galleries where the caravans slept,
 * round a court with its well. Rugs, jars and a cold brazier are laid out as if they were expected.
 */
const caravanserai: Archetype = {
    zone: 'desert',
    label: 'Caravanserai',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const axis = preferredAxis(context);
        const frame = axisFrame(axis);
        const middle = size / 2;
        const outer = rectAround([middle, middle], 5.7);
        context.flatten(expandRect(outer, 1.1));
        context.placement.reserve(expandRect(outer, 0.7));
        addCaravanserai(context, outer, { gates: axis, wall: random.pick(['adobe', 'adobe', 'sandstone'] as const) });

        addWellHead(context, { position: [middle, middle], turns: randomTurns(random), elevation: 0.03 });
        const court = random.pick([-1, 1]);
        addPalm(
            context,
            { position: frame.point(middle + court * 2.2, middle + 2.2), turns: 0, pose: askew(random, Math.PI, 0.03) },
            random.range(5, 6.5),
        );
        // Away from the gates the galleries are for sleeping: a rug, a jar or two, a lantern over them.
        for (const side of [-1, 1]) {
            const back = middle + side * 4.4;
            for (const along of [-2.6, 0, 2.6]) {
                const position = frame.point(middle + along + random.range(-0.2, 0.2), back);
                if (random.chance(0.85))
                    addRug(context, { position, turns: frame.axis === 'x' ? 0 : 1, elevation: 0.03 }, [2, 1.3]);
                if (random.chance(0.35)) addBrazier(context, { position, turns: 0, elevation: 0.03 }, 0.38);
            }
            for (const along of [-4.9, 4.9])
                for (let jar = random.integer(1, 3); jar > 0; jar--)
                    addGranaryJar(
                        context,
                        {
                            position: frame.point(
                                middle + along + random.range(-0.15, 0.15),
                                middle + side * (3.5 + jar * 0.55),
                            ),
                            turns: randomTurns(random),
                            elevation: 0.03,
                        },
                        random.range(0.7, 1.15),
                    );
            const [x, z] = frame.point(middle, middle + side * 4.4);
            addHangingLantern(context, [x, 3.6, z], random.chance(0.6));
        }
        dryScrub(context, random.integer(0, 2));
        beastAmong(context, 0.1);
    },
};

export const desertArchetypes = {
    dunes,
    drainedPool,
    sandRuins,
    stepwell,
    oasis,
    saltPan,
    waterTowerYard,
    motel,
    buriedCar,
    desertHoodooGarden,
    obeliskCourt,
    caravanserai,
} satisfies Record<string, Archetype>;
