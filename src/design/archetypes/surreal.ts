import type { ChunkContext } from '../../construction/ChunkContext';
import { addBareBulb, addPendant, behaviorOf, fixtureLights } from '../../construction/elements/lighting';
import { addPathWall, addSlab, orientedRect } from '../../construction/elements/organic';
import { addPool } from '../../construction/elements/pool';
import { addFlight } from '../../construction/elements/stairs';
import { addSkylight } from '../../construction/elements/structure';
import {
    addDoorToNowhere,
    addPaintedSky,
    addPlainChair,
    addToppledChair,
    addWallFlat,
} from '../../construction/elements/surreal';
import { addWallPanel, addWindowRow } from '../../construction/elements/wallDecor';
import { addStreetLamp } from '../../construction/props/cityProps';
import { addFigure } from '../../construction/props/figures';
import { addArmchair, addBanquette, addBed, addLampTable } from '../../construction/props/grandProps';
import {
    addFloorLamp,
    addGrandfatherClock,
    addRockingChair,
    addSofa,
    addTelevision,
} from '../../construction/props/homeProps';
import { addCrtMonitor, addDesk, addOfficeChair } from '../../construction/props/officeProps';
import { addMattress, addRubble, drawPainting } from '../../construction/props/sculptureProps';
import { addLounger } from '../../construction/props/spaProps';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { Axis, QuarterTurns, Vec2 } from '../../types/geometry';
import type { ZoneId } from '../../types/world';
import { paintingSubjects } from '../artworks';
import { stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { leftBehind } from './brutalist';
import {
    anyWay,
    askew,
    axisFrame,
    claimFreeSpot,
    facadeWindows,
    fixtureState,
    gridCenters,
    preferredAxis,
    randomTurns,
    solidSides,
    turnsToward,
} from './recipes';
import { surrealDreams } from './surrealDreams';

/** A fluorescent panel set into the floor, shining up: the ceiling's lights, fallen. */
const addFloorTroffer = (context: ChunkContext, [x, z]: Vec2, axis: Axis): void => {
    const [halfX, halfZ] = axis === 'x' ? [0.6, 0.3] : [0.3, 0.6];
    // The power never fails down here: the floor stays lit when the rest of the wing goes dark.
    const state = fixtureState(context.random, { flickering: 0.12, dead: 0.12 });
    context.mesh.box(
        'metalPaint',
        [x - halfX - 0.03, 0, z - halfZ - 0.03],
        [x + halfX + 0.03, 0.012, z + halfZ + 0.03],
        ['bottom'],
    );
    const panel = rectAround([x, z], halfX, halfZ);
    if (state === 'dead') {
        context.mesh.level('trofferDead', panel, 0.014);
        return;
    }
    const behavior = behaviorOf(state);
    context.mesh.level({ material: 'troffer', animation: behavior }, panel, 0.014);
    context.addLight([x, 0.3, z], { ...fixtureLights.troffer, behavior });
};

/**
 * An open-plan office the wrong way up: carpet overhead, ceiling tiles underfoot with their lights shining
 * up out of the floor, and every workstation hanging from above, screens still on. One chair stands on
 * the floor.
 */
const invertedOffice: Archetype = {
    zone: 'office',
    label: 'Upside-down office',
    weight: 0.8,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const all = rectOf(0, 0, size, size);
        context.mesh.level(
            random.pick(['carpet', 'carpet', 'hotelCarpet'] as const),
            all,
            ceilingHeight - 0.01,
            'down',
        );
        context.mesh.level('ceilingTile', all, 0.008);
        const axis = preferredAxis(context);
        for (const x of gridCenters(size, 4))
            for (const z of gridCenters(size, 4)) addFloorTroffer(context, [x, z], axis);
        const facing: QuarterTurns = axis === 'x' ? random.pick([1, 3] as const) : random.pick([0, 2] as const);
        for (const x of [4, 8, 12]) {
            for (const z of [4, 8, 12]) {
                if (!random.chance(0.8)) continue;

                const bare = random.chance(0.12);
                // Low enough to strike a head: nobody walks under it. Each hangs a little off its row.
                const at: Vec2 = [x + random.range(-0.25, 0.25), z + random.range(-0.25, 0.25)];
                const footprint = rectAround(at, 1.05);
                context.placement.reserve(footprint);
                context.addBoxCollider(footprint, { bottom: ceilingHeight - 1.2, top: ceilingHeight });
                const pose = { ...askew(random, 0.14, 0.04), roll: Math.PI + random.range(-0.04, 0.04) };
                const turned = random.chance(0.15) ? 2 : 0;
                context.withFrame(
                    { position: at, turns: ((facing + turned) % 4) as QuarterTurns, elevation: ceilingHeight, pose },
                    () => {
                        addDesk(context, { position: [0, -0.35], turns: 0 }, random.pick([1.2, 1.5, 1.5, 1.8]));
                        if (!bare && random.chance(0.9))
                            addCrtMonitor(context, { position: [0, -0.35], turns: 0 }, random.chance(0.6));
                        if (!bare && random.chance(0.85))
                            addOfficeChair(context, {
                                position: [random.range(-0.15, 0.15), random.range(0.4, 0.8)],
                                turns: 2,
                                pose: { yaw: random.range(-0.9, 0.9) },
                            });
                    },
                );
            }
        }
        for (let chair = random.pick([0, 1, 1, 1, 2, 2, 3]); chair > 0; chair--) {
            const spot = claimFreeSpot(context, random, [0.5, 0.5]);
            if (!spot) break;

            const placement = anyWay(random, spot);
            const lying = random.weighted({ office: 2, plain: 1, toppled: 1 });
            if (lying === 'office') addOfficeChair(context, placement);
            else if (lying === 'plain') addPlainChair(context, placement);
            else addToppledChair(context, placement);
        }
        // Ceiling tiles from above lie broken on the floor where the lights shine up through them.
        if (random.chance(0.6)) leftBehind(context, random.integer(1, 2));
    },
};

/** What the marble hall round a room within a room keeps: a heap of fallen plaster, a chair, a mattress. */
const hallLitter = (context: ChunkContext): void => {
    const { random } = context;
    const spot = claimFreeSpot(context, random, [1, 1], { margin: 0.6 });
    if (spot && random.chance(0.6)) {
        const placement = anyWay(random, spot);
        const kind = random.weighted({ rubble: 2, chair: 1, mattress: 1 });
        if (kind === 'rubble') addRubble(context, placement, random.range(0.4, 0.8), 'plasterWall');
        else if (kind === 'chair') addPlainChair(context, placement);
        else addMattress(context, placement);
    }
};

/** What the little room holds: a made bed, a sitting room's sofa and television, or a desk left mid-work. */
const furnishRoom = (context: ChunkContext, a: number, b: number, door: number): void => {
    const { random } = context;
    const kind = random.weighted({ bedroom: 3, sitting: 1.6, study: 1.4 });
    const sign = random.chance(0.5) ? 1 : -1;
    if (kind === 'bedroom') {
        const bedX = random.range(-a + 1.4, a - 1.4);
        addBed(
            context,
            { position: [bedX, b - 1.2], turns: 2, pose: askew(random, 0.05) },
            random.pick(['damask', 'velvet', 'fabric'] as const),
        );
        if (random.chance(0.85))
            addLampTable(
                context,
                { position: [bedX + (bedX < 0 ? 1.3 : -1.3), b - 0.5], turns: 0 },
                random.chance(0.3),
            );
    } else if (kind === 'sitting') {
        addSofa(context, { position: [random.range(-0.4, 0.4), b - 0.8], turns: 2, pose: askew(random, 0.05) });
        if (random.chance(0.7))
            addTelevision(context, { position: [random.range(-0.5, 0.5), -b + 0.7], turns: 0 }, random.chance(0.5));
        addFloorLamp(context, { position: [sign * (a - 0.5), b - 0.5], turns: 0 });
    } else {
        const x = random.range(-a + 1.2, a - 1.2);
        addDesk(context, { position: [x, b - 0.6], turns: 2 });
        addCrtMonitor(context, { position: [x, b - 0.6], turns: 2 }, random.chance(0.5));
        addOfficeChair(context, { position: [x, b - 1.4], turns: 0, pose: { yaw: random.range(-0.8, 0.8) } });
    }
    if (random.chance(kind === 'bedroom' ? 0.85 : 0.5))
        addArmchair(context, {
            position: [door < 0 ? a - 0.75 : -a + 0.75, -b + 0.85],
            turns: 0,
            pose: { yaw: random.range(0.15, 0.7) * (random.chance(0.5) ? 1 : -1) },
        });
    else if (random.chance(0.5))
        addPlainChair(context, {
            position: [-sign * (a - 0.6), -b + 0.7],
            turns: 0,
            pose: { yaw: random.range(-0.6, 0.6) },
        });
};

/**
 * A small hotel bedroom standing in the middle of a marble hall, set down at a slant: papered walls with
 * no ceiling, a made bed, a lamp left on, a door that opens onto the rest of the hall.
 */
const roomInRoom: Archetype = {
    zone: 'palace',
    label: 'Room within a room',
    takesStairs: false,
    weight: 0.8,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const center: Vec2 = [size / 2 + random.range(-0.6, 0.6), size / 2 + random.range(-0.6, 0.6)];
        const [a, b] = [random.range(2.3, 2.7), random.range(1.9, 2.2)];
        const yaw = random.range(0.12, 0.4) * (random.chance(0.5) ? 1 : -1) + random.pick([0, Math.PI / 2, Math.PI]);
        context.placement.reserve(rectAround(center, Math.hypot(a, b) + 0.4));
        context.withFrame({ position: center, turns: 0, pose: { yaw } }, () => {
            const corners: Vec2[] = [
                [-a, -b],
                [a, -b],
                [a, b],
                [-a, b],
            ];
            context.mesh.polygon(random.pick(['hotelCarpet', 'hotelCarpet', 'carpet'] as const), corners, 0.012);
            const door = random.range(-a + 1, a - 1);
            const gap = 0.56;
            addPathWall(
                context,
                [
                    [door + gap, -b],
                    [a, -b],
                    [a, b],
                    [-a, b],
                    [-a, -b],
                    [door - gap, -b],
                ],
                {
                    height: 2.8,
                    thickness: 0.16,
                    material: 'plaster',
                    leftMaterial: random.pick(['damask', 'damask', 'wallpaper'] as const),
                    wainscot: { material: 'woodPanel', height: 0.9 },
                },
            );
            addDoorToNowhere(context, { position: [door, -b], turns: 0 }, { fill: 'empty' });
            furnishRoom(context, a, b, door);
            addPendant(context, [0, 0], 2.5);
        });
        if (random.chance(0.5)) addPaintedSky(context, rectOf(2, 2, size - 2, size - 2));
        hallLitter(context);
        for (const side of solidSides(context))
            addWallPanel(context, side, [size / 2 - 1.1, size / 2 + 1.1], [1, ceilingHeight - 2.8], 'chrome', 'gold');
    },
};

/** Blocks of the same concrete hanging in the air, no two the same size or turned the same way. */
const hangingBlocks = (context: ChunkContext): void => {
    const { random } = context;
    for (let block = random.integer(1, 3); block > 0; block--) {
        const edge = random.range(0.5, 1.9);
        context.mesh.orientedBox(
            'boardConcrete',
            [random.range(3, 13), random.range(4.5, 7), random.range(3, 13)],
            [edge * random.range(0.6, 1.3), edge, edge * random.range(0.6, 1.3)],
            [random.range(0, 1.4), random.range(0, 3), random.range(0, 1.4)],
        );
    }
};

/**
 * A bare concrete hall of stairs climbing out of the floor in every direction to stop in the air. One
 * reaches a landing with nothing on it but a door, lit from the side you have not climbed to.
 */
const stairsToNowhere: Archetype = {
    zone: 'brutalist',
    label: 'Stairs to nowhere',
    weight: 0.8,
    build: (context) => {
        const { random } = context;
        const wanted = random.integer(2, 5);
        const treads = random.pick(['polishedConcrete', 'polishedConcrete', 'concrete', 'concreteBlock'] as const);
        let landing = false;
        for (let attempt = 0, placed = 0; attempt < 14 && placed < wanted; attempt++) {
            const rise = random.range(2.2, 3.8);
            const width = random.range(1.4, 2.2);
            const length = Math.ceil(rise / 0.18) * 0.3;
            const withLanding = !landing && random.chance(0.6);
            const total = length + (withLanding ? 2.6 : 0);
            const across = withLanding ? Math.max(width, 2.6) : width;
            const turns = randomTurns(random);
            const heading = (turns * Math.PI) / 2;
            const [dx, dz] = [Math.round(Math.cos(heading)), Math.round(Math.sin(heading))];
            const half: Vec2 = dx ? [total / 2, across / 2] : [across / 2, total / 2];
            const center = claimFreeSpot(context, random, half, { margin: 0.6 });
            if (!center) continue;

            placed++;
            const start: Vec2 = [center[0] - (dx * total) / 2, center[1] - (dz * total) / 2];
            addFlight(context, {
                start,
                heading,
                width,
                from: 0,
                to: rise,
                material: treads,
                sideMaterial: 'boardConcrete',
                finish: stairLookFor(context, { salt: `nowhere${placed}` }).finish,
                support: { kind: 'solid', base: 0 },
                left: false,
                right: false,
            });
            if (!withLanding) continue;

            landing = true;
            const top: Vec2 = [start[0] + dx * length, start[1] + dz * length];
            addSlab(context, orientedRect(top, heading, 2.6, across), rise, {
                material: treads,
                sideMaterial: 'boardConcrete',
                thickness: 0.6,
                guard: false,
            });
            const door: Vec2 = [top[0] + dx * 1.5, top[1] + dz * 1.5];
            addDoorToNowhere(
                context,
                { position: door, turns: turnsToward([dx, dz]), elevation: rise },
                { fill: 'light' },
            );
            // Someone waited here: a chair set facing the door, or flung down beside it, or a lamp left on.
            const beside: Vec2 = [top[0] + dx * 0.6 - dz * 0.7, top[1] + dz * 0.6 + dx * 0.7];
            const waited = random.weighted({ chair: 3, toppled: 1, lamp: 1, nothing: 1.4 });
            if (waited === 'lamp')
                addLampTable(context, { position: beside, turns: 0, elevation: rise }, random.chance(0.5));
            else if (waited !== 'nothing')
                (waited === 'chair' ? addPlainChair : addToppledChair)(context, {
                    position: beside,
                    turns: turnsToward([dx, dz]),
                    pose: { yaw: random.range(-0.5, 0.5) },
                    elevation: rise,
                });
        }
        hangingBlocks(context);
        leftBehind(context, random.integer(1, 3));
        for (const corner of [3.5, context.size - 3.5])
            addSkylight(context, rectAround([corner, context.size - corner], 1.1), { mullionSpacing: 1.1 });
    },
};

/**
 * A pool hall whose columns hang from the vault and stop short of the floor, high enough to walk under;
 * their bases stand where they should, holding up nothing.
 */
const hangingColonnade: Archetype = {
    zone: 'spa',
    label: 'Hanging colonnade',
    takesStairs: false,
    weight: 0.7,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const pool = frame.rect([3.2, size - 3.2], [middle - 2.2, middle + 2.2]);
        addPool(context, pool, {
            depth: random.range(1.2, 1.5),
            stepsFrom: frame.startSide,
            laneCount: 2,
            ladders: [{ side: frame.endSide, along: middle }],
        });
        if (random.chance(0.5)) addPaintedSky(context, expandRect(pool, 0.6));
        else addSkylight(context, expandRect(pool, 0.3), { mullionSpacing: 1.2 });
        for (const along of gridCenters(size, 4)) {
            for (const across of [middle - 3.6, middle + 3.6]) {
                const center = frame.point(along, across);
                const bottom = random.range(1.9, 3);
                const girth = random.range(0.32, 0.46);
                // Uncapped: the coping closes its foot and the ceiling its head, where a cap would lie in the roof.
                context.mesh.cylinder('columnTile', center, girth, [bottom, ceilingHeight], {
                    segments: 24,
                    capped: false,
                });
                context.mesh.cylinder('coping', center, 0.5, [bottom - 0.14, bottom], { segments: 24 });
                context.addCircleCollider(center, 0.5, { bottom: bottom - 0.14, top: ceilingHeight });
                if (!context.placement.claim(rectAround(center, 0.55))) continue;

                const stump = random.range(0.25, 0.7);
                context.mesh.cylinder('coping', center, 0.52, [0, 0.14], { segments: 24 });
                context.mesh.cylinder('columnTile', center, girth, [0.14, stump], { segments: 24 });
                context.addCircleCollider(center, 0.52);
            }
        }
        for (const along of gridCenters(size, 4).slice(1, -1)) {
            for (const across of [middle - 5.4, middle + 5.4]) {
                const footprint = frame.rect([along - 0.4, along + 0.4], [across - 1, across + 1]);
                if (random.chance(0.5) && context.placement.claim(footprint))
                    addLounger(context, {
                        position: frame.point(along + random.range(-0.15, 0.15), across + random.range(-0.3, 0.3)),
                        turns: frame.facingAcross(across < middle ? 1 : -1),
                        pose: askew(random, 0.14),
                    });
            }
        }
        // A column's drum, fallen from where it hung, lies on the deck; a chair left beside the pool.
        const drum = claimFreeSpot(context, random, [0.9, 0.9], { margin: 0.6 });
        if (drum && random.chance(0.5)) {
            const pose = anyWay(random, drum);
            context.withFrame(pose, () => {
                context.mesh.tube('columnTile', [-0.6, 0.4, 0], [0.6, 0.4, 0], 0.4, 16, true);
                context.addBoxCollider({ x0: -0.6, z0: -0.4, x1: 0.6, z1: 0.4 });
            });
        }
        // A plain chair set at the pool's edge, facing the water, or a second drum on its side.
        const chair = claimFreeSpot(context, random, [0.4, 0.4], { margin: 0.5 });
        if (chair && random.chance(0.45)) {
            if (random.chance(0.7)) addPlainChair(context, anyWay(random, chair));
            else addToppledChair(context, anyWay(random, chair));
        }
        if (random.chance(0.5)) leftBehind(context, random.integer(1, 2));
        for (const side of solidSides(context)) addWindowRow(context, side);
    },
};

/**
 * A hotel floor with its rooms taken away and only the beds left: rows of identical made beds in one long
 * dim room, all facing the same way. One has been moved.
 */
const dormitory: Archetype = {
    zone: 'hotel',
    label: 'Dormitory',
    weight: 0.6,
    build: (context) => {
        const { random } = context;
        const frame = axisFrame(preferredAxis(context));
        const turns = frame.facingAcross(1);
        const odd = random.integer(0, 14);
        const sheets = random.pick(['damask', 'damask', 'fabric', 'velvet'] as const);
        const beside = random.weighted({ lamp: 3, chair: 1, none: 1.4 });
        let index = 0;
        for (const across of [2.9, 7.1, 11.3]) {
            for (const along of [2, 4.7, 7.4, 10.1, 12.8]) {
                const footprint = frame.rect([along - 0.9, along + 0.9], [across - 1.2, across + 1.2]);
                if (!context.placement.claim(footprint)) {
                    index++;
                    continue;
                }
                const isOdd = index++ === odd;
                const missing = !isOdd && random.chance(0.06);
                const at = frame.point(along + random.range(-0.1, 0.1), across);
                // Where a bed was, only its mattress is left on the boards, dragged askew.
                if (missing)
                    addMattress(context, {
                        position: at,
                        turns: ((turns + random.pick([0, 2])) % 4) as QuarterTurns,
                        pose: { yaw: random.range(-0.3, 0.3) },
                    });
                else
                    addBed(
                        context,
                        {
                            position: at,
                            turns,
                            pose: isOdd ? { yaw: random.range(0.3, 0.6) } : askew(random, 0.035),
                        },
                        isOdd ? 'velvet' : sheets,
                    );
                const table = frame.point(along + 1.35, across - 0.8);
                // The turned bed swings its corners out over the tables either side of it.
                if (
                    !missing &&
                    !isOdd &&
                    index !== odd &&
                    along < 12 &&
                    beside !== 'none' &&
                    random.chance(0.85) &&
                    context.placement.claim(rectAround(table, 0.3))
                ) {
                    if (beside === 'lamp')
                        addLampTable(
                            context,
                            { position: table, turns: 0, pose: askew(random, 0.2) },
                            random.chance(0.35),
                        );
                    else
                        addPlainChair(context, {
                            position: table,
                            turns: randomTurns(random),
                            pose: { yaw: random.range(-0.5, 0.5) },
                        });
                }
                if (!missing && random.chance(0.1)) {
                    // A kitchen chair drawn up at the foot of the bed, or knocked over beside it.
                    const seat = frame.point(along - 0.2, across + 1.45);
                    if (context.placement.claim(rectAround(seat, 0.3)))
                        (random.chance(0.7) ? addPlainChair : addToppledChair)(context, {
                            position: seat,
                            turns: randomTurns(random),
                            pose: { yaw: random.range(-0.8, 0.8) },
                        });
                }
            }
        }
    },
};

/** A living room with its house taken away, standing out of doors: rug, sofa, armchair, lamp, television. */
const addLivingRoom = (context: ChunkContext, center: Vec2, turns: QuarterTurns): void => {
    const { random } = context;
    context.flatten(rectAround(center, 3.8));
    context.withFrame({ position: center, turns }, () => {
        const [rugX, rugZ] = [random.range(1.4, 2), random.range(1.1, 1.6)];
        context.mesh.withFrame(
            { position: [0, 0], turns: 0, pose: askew(random, 0.1) },
            () =>
                context.mesh.roundedBox(
                    random.pick(['hotelCarpet', 'hotelCarpet', 'carpet'] as const),
                    [-rugX, -0.02, -rugZ],
                    [rugX, 0.025, rugZ],
                    0.01,
                    1,
                ),
            0,
        );
        const window = random.chance(0.7);
        addWallFlat(context, { position: [0, -2.2], turns: 0 }, { length: 4.8, height: 2.7, window });
        if (random.chance(0.6))
            addSofa(
                context,
                { position: [random.range(-0.2, 0.2), -1.2], turns: 0, pose: askew(random, 0.06) },
                random.pick(['fabric', 'velvet', 'damask'] as const),
            );
        else addBanquette(context, { position: [0, -1.25], turns: 0 }, 2);
        const slewed = { yaw: random.range(-0.7, 0.3) };
        const [armX, armZ] = [random.range(-1.7, -1.35), random.range(0, 0.5)];
        if (random.chance(0.7)) addArmchair(context, { position: [armX, armZ], turns: 1, pose: slewed });
        else addRockingChair(context, { position: [armX, armZ], turns: 1, pose: slewed });
        if (random.chance(0.5)) addLampTable(context, { position: [1.5, -1.25], turns: 0, pose: askew(random, 0.2) });
        else addFloorLamp(context, { position: [1.45, -1.4], turns: 0 });
        if (random.chance(0.4)) {
            // A kitchen chair brought in from somewhere, left at an angle to everything, or fallen.
            const chair = {
                position: [random.range(0.7, 1.6), random.range(0.2, 0.9)] as Vec2,
                turns: randomTurns(random),
            };
            if (random.chance(0.75)) addPlainChair(context, { ...chair, pose: { yaw: random.range(-0.8, 0.8) } });
            else addToppledChair(context, chair);
        }
        if (random.chance(0.5)) {
            context.mesh.roundedBox('teak', [-0.5, 0, 1.45], [0.5, 0.5, 1.95], 0.02, 1);
            context.addBoxCollider({ x0: -0.5, z0: 1.45, x1: 0.5, z1: 1.95 });
            addCrtMonitor(context, { position: [0, 1.75], turns: 2, elevation: 0.5 - 0.755 }, true);
        } else addTelevision(context, { position: [0, 1.7], turns: 2 }, true);
        // A guest, cast in plaster, who stayed on after the house went.
        if (random.chance(0.22))
            addFigure(
                context,
                {
                    position: [random.range(1.7, 2), random.range(0.9, 1.3)],
                    turns: 3,
                    pose: { yaw: random.range(-0.4, 0.4) },
                },
                { pose: random.pick(['standing', 'walking', 'mourning'] as const), material: 'plasterCast' },
            );
        const wallFlat = random.weighted({ painting: window ? 0 : 2, clock: 1, nothing: 1.5 });
        if (wallFlat === 'painting')
            context.withFrame({ position: [random.range(-0.6, 0.6), -2.14], turns: 0, elevation: 0 }, () =>
                drawPainting(context.mesh, random.pick(paintingSubjects), random.range(0.7, 1.1), 1.3, 'gold'),
            );
        else if (wallFlat === 'clock') addGrandfatherClock(context, { position: [-1.9, -1.8], turns: 0 });
        addBareBulb(context, [0, 2.5, 0], { cableTop: 80, candela: 5 });
        if (random.chance(0.6))
            addDoorToNowhere(
                context,
                { position: [2.7, 0], turns: 3 },
                { fill: random.pick(['light', 'empty'] as const) },
            );
    });
};

/** A living room out of doors in `zone`, among whatever that zone puts round its edges. */
const livingRoomIn = (zone: ZoneId, weight: number, surroundings: (context: ChunkContext) => void): Archetype => ({
    zone,
    label: 'Living room',
    weight,
    build: (context) => {
        const { size, random } = context;
        const center: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        context.placement.reserve(rectAround(center, 3.6));
        addLivingRoom(context, center, randomTurns(random));
        surroundings(context);
    },
});

/** A dead or dying street lamp at a free spot near the room. */
const lonelyLamp = (context: ChunkContext): void => {
    const spot = claimFreeSpot(context, context.random, [0.3, 0.3], { clearance: 0.5 });
    if (spot)
        addStreetLamp(
            context,
            { position: spot, turns: randomTurns(context.random) },
            {
                state: fixtureState(context.random, { flickering: 0.4, dead: 0.2 }),
                height: 5,
            },
        );
};

const fieldLivingRoom = livingRoomIn('field', 0.8, (context) => {
    for (const side of solidSides(context))
        facadeWindows(context, side, { firstFloor: 1.2, storey: 2.8, spacing: 3.2, lit: 0.1 });
    lonelyLamp(context);
});

const streetLivingRoom = livingRoomIn('street', 0.6, (context) => {
    for (const side of solidSides(context)) facadeWindows(context, side, { lit: 0.12 });
    lonelyLamp(context);
    lonelyLamp(context);
});

const desertLivingRoom = livingRoomIn('desert', 0.7, () => {});

/** Dreamlike rooms that grow among the ordinary ones of their zones, rarely. */
export const surrealArchetypes = {
    invertedOffice,
    roomInRoom,
    stairsToNowhere,
    hangingColonnade,
    dormitory,
    fieldLivingRoom,
    streetLivingRoom,
    desertLivingRoom,
    ...surrealDreams,
} satisfies Record<string, Archetype>;
