import type { ChunkContext } from '../../construction/ChunkContext';
import { addPuddle } from '../../construction/elements/puddles';
import { addRockPool, ragged } from '../../construction/elements/rock';
import { drawBrokenMachine, heldAs } from '../../construction/props/brokenMachine';
import { addCar } from '../../construction/props/car';
import { addPylon } from '../../construction/props/farmProps';
import { addScrapHeap, wreckPaintOf } from '../../construction/props/junkProps';
import { addGantryCrane } from '../../construction/props/machineProps';
import { addTyres, addWires } from '../../construction/props/outdoorProps';
import { drawPlantMountain, plantMountain } from '../../construction/props/plantMountain';
import {
    addChimney,
    addFlareStack,
    addProcessColumn,
    addPumpjack,
    addStackPier,
    addStorageTank,
    addTransformer,
    addWarTotem,
} from '../../construction/props/yardProps';
import {
    addCoolingShell,
    addFactoryBlock,
    addPipeRack,
    addReactorRuin,
    addScrapGate,
    reactorFootprint,
} from '../../construction/props/yardStructures';
import { expandRect, rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { finishYard, layRingWay, standMachines } from './industryKit';
import { anyWay, askew, axisFrame, footprintOf, frameTowards, layTrails, preferredAxis } from './recipes';

/** The ways across a yard, trodden from every opening to somewhere near its middle. */
const layWays = (context: ChunkContext, stray = 2): void => {
    const { random, size } = context;
    layTrails(
        context,
        [size / 2 + random.range(-stray, stray), size / 2 + random.range(-stray, stray)],
        0.95,
        0.4,
        true,
    );
};

const smokes = ['sootSmoke', 'sootSmoke', 'ashSmoke', 'acidSmoke'] as const;

/** Chimneys of brick and concrete, more of them than anyone could count, over a factory as black as they are. */
const stackField: Archetype = {
    zone: 'gasworks',
    label: 'Field of stacks',
    weight: 1.7,
    build: (context) => {
        const { random } = context;
        layWays(context);
        const anchors = standMachines(context, 1, [6.8, 4.8], (placement) =>
            addFactoryBlock(context, placement, { width: 6, depth: 4, height: random.range(5.4, 7.6) }),
        );
        anchors.push(
            ...standMachines(context, 2, [4.4, 4.4], (placement) => addStackPier(context, placement)),
            ...standMachines(context, 4, [3.4, 3.4], (placement, index) =>
                addChimney(context, placement, {
                    height: random.range(15, 25),
                    radius: random.range(0.95, 1.35),
                    body: random.pick(['brick', 'brick', 'concrete', 'steel'] as const),
                    ...(index < 3 ? { smoke: random.pick(smokes) } : {}),
                }),
            ),
        );
        finishYard(context, anchors, { cables: 12 });
    },
};

/** The gate of whoever holds the wells: towers of welded wrecks, flares bursting over it, totems and burnt-out cars. */
const flareYard: Archetype = {
    zone: 'gasworks',
    label: 'Flare yard',
    weight: 1.6,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = frameTowards(context, ['desert', 'street', 'alley']);
        const gate: PropPlacement = {
            position: frame.point(size / 2 + random.range(-1, 1), size / 2),
            turns: frame.axis === 'x' ? 1 : 0,
        };
        const anchors: Vec3[] = [];
        const towers = [-1, 1].map((side) => {
            const [x, z] = gate.position;
            const across = side * 2.95;
            return rectAround(frame.axis === 'x' ? [x, z + across] : [x + across, z], 1.25);
        });
        if (towers.every((tower) => placement.isFree(tower))) {
            for (const tower of towers) {
                context.flatten(tower);
                placement.reserve(tower);
            }
            anchors.push(...addScrapGate(context, gate, 4));
            placement.reserve(rectAround(gate.position, 1.7));
        }
        layWays(context, 0.6);
        anchors.push(
            ...standMachines(context, 2, [2.6, 2.6], (spot, index) =>
                addFlareStack(context, spot, {
                    height: random.range(10, 14),
                    candela: 260,
                    period: random.range(6, 9),
                    phase: index * 0.45 + random.range(0, 0.2),
                }),
            ),
        );
        standMachines(context, 2, [2.2, 4.9], (spot) =>
            addCar(
                context,
                { ...spot, pose: askew(random, 0.12, 0.05) },
                random.chance(0.75) ? wreckPaintOf(context) : 'sootyIron',
                {
                    model: random.pick(['saloon', 'estate'] as const),
                    state: 'wrecked',
                },
            ),
        );
        standMachines(context, 2, [1.3, 1.3], (spot) => addWarTotem(context, spot, random.range(3, 4.6)));
        standMachines(context, 3, [1, 1], (spot) =>
            context.mesh.withoutRefinement(() => addTyres(context, anyWay(random, spot.position))),
        );
        finishYard(context, anchors, { cables: 8, totems: 0 });
    },
};

/** Pipes over pipes on trestles right across the yard, from columns ringed with galleries, one of them alight. */
const pipeRacks: Archetype = {
    zone: 'gasworks',
    label: 'Pipe racks',
    weight: 1.5,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        layWays(context, 1.4);
        const across = random.range(5, 11);
        const legs = [2, 6, 10, 14].filter((along) => {
            const feet = [-1.1, 1.1].map((side) => rectAround(frame.point(along, across + side), 0.35));
            return feet.every((foot) => placement.isFree(foot));
        });
        for (const along of legs)
            for (const side of [-1.1, 1.1]) placement.reserve(rectAround(frame.point(along, across + side), 0.45));
        context.flatten(frame.rect([1, size - 1], [across - 1.4, across + 1.4]));
        const anchors = addPipeRack(
            context,
            { position: frame.point(size / 2, across), turns: frame.axis === 'x' ? 0 : 3 },
            {
                length: size,
                width: 2.2,
                legs: legs.map((along) => along - size / 2),
                leaks: random.pick(['steam', 'fire'] as const),
            },
        );
        anchors.push(
            ...standMachines(context, 3, [3.2, 3.2], (spot) =>
                addProcessColumn(context, spot, { radius: random.range(0.7, 1), height: random.range(11, 18) }),
            ),
            ...standMachines(context, 1, [2.6, 2.6], (spot) =>
                addFlareStack(context, spot, { height: 15, candela: 240, period: 8, phase: random.next() }),
            ),
            ...standMachines(context, 1, [4.4, 4.4], (spot) =>
                addStorageTank(context, spot, { radius: 1.9, height: 4.6 }),
            ),
        );
        finishYard(context, anchors, { cables: 11 });
    },
};

/** Transformers in rows, humming and spitting, under pylons whose wires go off over every wall. */
const substation: Archetype = {
    zone: 'gasworks',
    label: 'Substation',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        layWays(context);
        const wires: Vec3[][] = [];
        standMachines(context, 2, [4, 4], (spot) => {
            wires.push(addPylon(context, spot, random.range(13, 16)));
        });
        if (wires.length > 1) addWires(context, wires[0], wires[1], 1.1);
        const anchors = standMachines(context, 5, [3.7, 2.5], (spot, index) =>
            addTransformer(context, spot, index < 3),
        );
        for (const [index, tip] of anchors.entries()) {
            const line = wires[index % Math.max(1, wires.length)];
            if (line?.length) addWires(context, [tip], [line[index % line.length]], 0.8);
        }
        anchors.push(...wires.flat());
        addPuddle(context, [random.range(3, size - 3), random.range(3, size - 3)], [1.2, 0.8], {
            material: 'oilSlick',
        });
        finishYard(context, anchors, { cables: 14, heaps: 1, totems: 0.1 });
    },
};

/** A cooling tower to stand inside and look up, the sky a grey coin at the top, steam and ash turning in it. */
const coolingShell: Archetype = {
    zone: 'gasworks',
    label: 'Cooling shell',
    weight: 1.1,
    build: (context) => {
        const { random, size, mesh } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const radius = 6.6;
        context.flatten(rectAround(middle, radius + 0.8));
        const anchors = addCoolingShell(context, middle, radius, random.range(21, 26));
        mesh.disc('worksFloor', middle, [0, radius - 0.4], 0.012);
        for (let leg = 0; leg < 12; leg++) {
            const angle = ((leg + 0.5) / 12) * Math.PI * 2;
            context.placement.reserve(
                rectAround([middle[0] + Math.cos(angle) * 6.85, middle[1] + Math.sin(angle) * 6.85], 0.8),
            );
        }
        layWays(context, 0.4);
        for (let pool = 0; pool < 3; pool++)
            addPuddle(
                context,
                [random.range(4.5, 11.5), random.range(4.5, 11.5)],
                [random.range(0.7, 1.5), random.range(0.5, 1.1)],
                { material: 'oilSlick' },
            );
        finishYard(context, anchors, { cables: 7, heaps: 1, totems: 0.4 });
    },
};

/** Where everything that broke was thrown: hills of scrap, cars on cars, and a crane still going to and fro over it. */
const scrapyard: Archetype = {
    zone: 'gasworks',
    label: 'Scrapyard',
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        layWays(context);
        standMachines(context, 3, [4.6, 4.6], (spot) => addScrapHeap(context, spot, random.range(1.9, 2.3)));
        const anchors: Vec3[] = [];
        standMachines(context, 3, [2.2, 4.9], (spot) => {
            const wreck = random.chance(0.75) ? wreckPaintOf(context) : 'sootyIron';
            addCar(context, { ...spot, pose: askew(random, 0.1, 0.03) }, wreck, { model: 'saloon', state: 'wrecked' });
            if (!random.chance(0.6)) return;

            const above = {
                ...spot,
                elevation: context.groundHeight(spot.position) + 1.22,
                pose: askew(random, 0.25, 0.08),
            };
            addCar(context, above, random.chance(0.6) ? wreckPaintOf(context) : 'rustDeep', {
                model: 'estate',
                state: 'wrecked',
            });
        });
        const height = 7.5;
        const legs: Vec2[] = [
            [1, 1],
            [size - 1, 1],
            [1, size - 1],
            [size - 1, size - 1],
        ];
        for (const [x, z] of legs) {
            const foot = rectAround([x, z], 0.4);
            if (!context.placement.isFree(foot, { ignoreDoorways: true })) continue;

            context.placement.reserve(foot);
            context.mesh.box('rustDeep', [x - 0.2, -0.4, z - 0.2], [x + 0.2, height, z + 0.2], ['bottom']);
            context.addBoxCollider(rectAround([x, z], 0.25));
            anchors.push([x, height, z]);
        }
        for (const x of [1, size - 1])
            context.mesh.box('sootyIron', [x - 0.14, height - 0.4, 0.5], [x + 0.14, height, size - 0.5]);
        addGantryCrane(
            context,
            { position: [size / 2, size / 2], turns: 0 },
            { span: size - 1.6, height, travel: 4.5, tempo: { rate: 0.03, phase: random.next() } },
        );
        standMachines(context, 5, [1, 1], (spot) =>
            context.mesh.withoutRefinement(() => addTyres(context, anyWay(random, spot.position))),
        );
        finishYard(context, anchors, { cables: 7, totems: 0.6 });
    },
};

/** What is left of a reactor, still burning in its broken hall, the striped stack still standing over it. */
const reactorRuin: Archetype = {
    zone: 'gasworks',
    label: 'Reactor ruin',
    weight: 1,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const spot: PropPlacement = {
            position: [size / 2, size / 2],
            turns: frame.facingAcross(random.pick([-1, 1] as const)),
        };
        const footprint = expandRect(footprintOf(spot, reactorFootprint), 0.3);
        layRingWay(context, 1.9);
        context.flatten(footprint);
        placement.reserve(footprint);
        const anchors = addReactorRuin(context, spot);
        for (let pool = 0; pool < 3; pool++)
            addPuddle(
                context,
                [random.range(1, size - 1), random.pick([1.2, size - 1.2])],
                [random.range(0.5, 0.9), 0.5],
                { material: 'oilSlick' },
            );
        finishYard(context, anchors, { cables: 9, heaps: 0, totems: 0 });
    },
};

/** Tanks of something that burns, streaked and leaking, pipes between them and one of them on fire. */
const tankFarm: Archetype = {
    zone: 'gasworks',
    label: 'Tank farm',
    weight: 1.3,
    build: (context) => {
        const { random } = context;
        layWays(context);
        const anchors = [
            ...standMachines(context, 2, [6, 6], (spot) =>
                addStorageTank(context, spot, {
                    radius: 2.45,
                    height: random.range(5, 7.2),
                    spill: random.pick(['toxicSludge', 'greasyIron'] as const),
                }),
            ),
            ...standMachines(context, 3, [4, 4], (spot) =>
                addStorageTank(context, spot, { radius: 1.5, height: random.range(3.6, 6) }),
            ),
            ...standMachines(context, 1, [2.6, 2.6], (spot) =>
                addFlareStack(context, spot, { height: 13, candela: 240, period: 7, phase: random.next() }),
            ),
        ];
        finishYard(context, anchors, { cables: 10 });
    },
};

/** Ponds of something bright and yellow-green that nothing drinks, pipes still running into them under a stack. */
const wastePools: Archetype = {
    zone: 'gasworks',
    label: 'Waste pools',
    weight: 1.2,
    build: (context) => {
        const { random, mesh } = context;
        layWays(context);
        const anchors: Vec3[] = [];
        standMachines(context, 3, [5, 4.4], (spot) => {
            const { position } = spot;
            const radii: Vec2 = spot.turns % 2 ? [1.6, 1.95] : [1.95, 1.6];
            const outline = ragged(context, position, radii, { rough: 0.1, corners: 18 });
            addRockPool(context, outline, { depth: 0.45, rim: 'toxicSludge', water: 'toxicWater', bed: 'toxicSludge' });
            // An outfall, still running, over the pond's rim.
            const angle = random.range(0, Math.PI * 2);
            const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
            const lip: Vec3 = [position[0] + dx * radii[0] * 0.75, 0.75, position[1] + dz * radii[1] * 0.75];
            const back: Vec3 = [position[0] + dx * (radii[0] + 0.35), 0.9, position[1] + dz * (radii[1] + 0.35)];
            mesh.tube('rustBright', back, lip, 0.2, 10);
            mesh.tube('greasyIron', back, lip, 0.17, 10);
            mesh.tube('rustBright', [back[0], -0.3, back[2]], [back[0], 1, back[2]], 0.21, 10, true);
            context.addCircleCollider([back[0], back[2]], 0.24, { top: 1 });
            context.addLight([position[0], 0.9, position[1]], {
                color: 0xa8c41e,
                candela: 7,
                behavior: { kind: 'pulse', periodSeconds: 6, minimum: 0.6 },
            });
        });
        anchors.push(
            ...standMachines(context, 1, [3.4, 3.4], (spot) =>
                addChimney(context, spot, {
                    height: random.range(17, 23),
                    radius: 1.1,
                    body: 'steel',
                    smoke: 'acidSmoke',
                }),
            ),
            ...standMachines(context, 1, [3.2, 3.2], (spot) =>
                addProcessColumn(context, spot, { radius: 0.8, height: 12 }),
            ),
        );
        finishYard(context, anchors, { cables: 8, heaps: 2 });
    },
};

/** Pumpjacks nodding over wells long dry, each on a beat of its own, and a flare burning off nothing. */
const wellField: Archetype = {
    zone: 'gasworks',
    label: 'Well field',
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        layWays(context);
        const anchors = [
            ...standMachines(context, 3, [6.9, 2.1], (spot) =>
                addPumpjack(context, spot, { rate: random.range(0.1, 0.18), phase: random.next() }),
            ),
            ...standMachines(context, 1, [2.6, 2.6], (spot) =>
                addFlareStack(context, spot, { height: 12, candela: 250, period: 6.5, phase: random.next() }),
            ),
        ];
        for (let spill = 0; spill < 4; spill++)
            addPuddle(
                context,
                [random.range(2, size - 2), random.range(2, size - 2)],
                [random.range(0.6, 1.5), random.range(0.5, 1)],
                { material: 'oilSlick' },
            );
        finishYard(context, anchors, { cables: 6, heaps: 2 });
    },
};

/**
 * A mountain of plant standing in the open, works heaped on works, its chimneys going up out of sight. A way goes
 * round it, and another straight through its foot between two furnaces.
 */
const plantPeak: Archetype = {
    zone: 'gasworks',
    label: 'Mountain of plant',
    weight: 1.5,
    takesStairs: false,
    build: (context) => {
        const { random, size, placement } = context;
        const axis = preferredAxis(context);
        const middle: Vec2 = [size / 2, size / 2];
        const half = plantMountain.across / 2;
        layRingWay(context, 1.9);
        context.flatten(rectAround(middle, half + 0.2));
        const anchors: Vec3[] = [];
        context.withFrame({ position: middle, turns: axis === 'x' ? 1 : 0, decay: 'whole' }, () => {
            anchors.push(...drawPlantMountain(context).map((point) => context.mesh.toChunk(point)));
            for (const side of [-1, 1]) {
                const [near, far] = [side * plantMountain.way.half, side * half];
                context.addBoxCollider({
                    x0: Math.min(near, far),
                    z0: -half,
                    x1: Math.max(near, far),
                    z1: half,
                });
            }
        });
        placement.reserve(rectAround(middle, half + 0.2));
        finishYard(context, [...anchors, [1, 4.4, random.range(4, 12)], [size - 1, 4.4, random.range(4, 12)]], {
            cables: 6,
            heaps: 0,
            totems: 0,
        });
    },
};

/** A robot as tall as a house, on its knees in the scrap it was welded from, one eye still lit, cables run into its back. */
const weldedTitan: Archetype = {
    zone: 'gasworks',
    label: 'Welded titan',
    weight: 1.1,
    takesStairs: false,
    build: (context) => {
        const { random, size, placement, mesh } = context;
        const middle: Vec2 = [size / 2, size / 2];
        layRingWay(context, 2);
        const knees = rectAround(middle, 3.9);
        context.flatten(knees);
        placement.reserve(knees);
        const frame = axisFrame(preferredAxis(context));
        const anchors: Vec3[] = [];
        const pose = random.pick(['kneeling', 'praying', 'crouching'] as const);
        const facing: PropPlacement = { position: middle, turns: frame.facingAlong(random.pick([-1, 1] as const)) };
        const plate = random.pick([wreckPaintOf(context), 'rustDeep', 'machineGreen'] as const);
        context.withFrame({ ...facing, decay: 'whole' }, () => {
            mesh.withFrame({ position: [0, 0.6], turns: 0, pose: { scale: 6 } }, () =>
                drawBrokenMachine(
                    mesh,
                    { plate, patch: 'worksPlate', iron: 'sootyIron', eye: 'sodiumLamp' },
                    heldAs(pose),
                ),
            );
            for (const x of [-1.5, 0, 1.4]) anchors.push(mesh.toChunk([x, 5.4, -1.2]));
            context.addBoxCollider({ x0: -2.6, z0: -3.4, x1: 2.6, z1: 3.4 });
        });
        for (const [x, z] of [
            [2.9, 2.9],
            [size - 2.9, 2.9],
            [2.9, size - 2.9],
            [size - 2.9, size - 2.9],
        ])
            anchors.push([x, random.range(4, 6), z]);
        finishYard(context, anchors, { cables: 12, heaps: 3, totems: 0 });
    },
};

export const gasworksArchetypes = {
    stackField,
    flareYard,
    pipeRacks,
    substation,
    coolingShell,
    scrapyard,
    reactorRuin,
    tankFarm,
    wastePools,
    wellField,
    plantPeak,
    weldedTitan,
} satisfies Record<string, Archetype>;
