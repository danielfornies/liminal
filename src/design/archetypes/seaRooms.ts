import type { ChunkContext } from '../../construction/ChunkContext';
import { addFallenMasonry, addRuinArch, addRuinPier } from '../../construction/elements/ruins';
import { addStainedWindow } from '../../construction/elements/stainedWindow';
import { addFerrisWheel } from '../../construction/props/fairProps';
import { addFigure } from '../../construction/props/figures';
import { addArmchair, addBed, addLampTable } from '../../construction/props/grandProps';
import { addGraveLantern } from '../../construction/props/graveProps';
import { addColumnStump, addLotChair } from '../../construction/props/outdoorProps';
import { addRowBoat } from '../../construction/props/rockProps';
import { addNavePew } from '../../construction/props/sacredProps';
import { addGrandPiano } from '../../construction/props/salonProps';
import { addColossalHead, drawPainting } from '../../construction/props/sculptureProps';
import {
    addBrokenJetty,
    addDrownedBandstand,
    addHotelCorridor,
    addJetty,
    addOutfall,
    addSeaCave,
    addSeaFort,
    addSeaStair,
    addTenement,
} from '../../construction/props/shoreProps';
import { polarOffset } from '../../shared/geometry';
import { clamp, lerp } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { expandRect, rectAround } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Vec2 } from '../../types/geometry';
import { shoreGivesConfig } from '../shoreGives';
import type { Archetype } from './archetype';
import { standCabin } from './openCabins';
import { freeSpot } from './openLand';
import { askew, randomTurns } from './recipes';
import { depthAt, headingDown, layShoreBed, rockOf } from './seaGround';
import { layWildBed } from './seaThings';

/**
 * The great things that only one shore has: what a place built where the sea is now, come upon a few times in a walk.
 * Each stands in the daylight water, so it is seen first as a shape.
 */

/** Out where a thing twice a person's height is under water, but has the day on it. */
const under = { shelf: [28, 86], deep: [28, 94] } as const;

/** Levels the middle of a room, `half` metres each way, and keeps everything else off it. */
const levelMiddle = (context: ChunkContext, half: Vec2): PropPlacement => {
    const middle = context.size / 2;
    const rect = rectAround([middle, middle], ...half);
    context.flatten(rect);
    context.placement.reserve(expandRect(rect, 0.3));
    return { position: [middle, middle], turns: 0 };
};

/** Which way a room falls to the deep, to the nearest quarter turn. */
const quarterDown = (context: ChunkContext): QuarterTurns =>
    (((Math.round(headingDown(context) / (Math.PI / 2)) % 4) + 4) % 4) as QuarterTurns;

/** The nave of a church, its floor under the sea and the tops of its arches near enough out of it, one window still alight. */
const seaNave: Archetype = {
    zone: 'sea',
    label: 'The flooded nave',
    weight: 0.12,
    relief: 0.2,
    shores: ['graves'],
    offshore: under,
    build: (context) => {
        const middle = levelMiddle(context, [4.6, 6.4]);
        layShoreBed(context);
        context.withFrame({ ...middle, turns: quarterDown(context) }, () => furnishNave(context));
    },
};

/** The bays of the nave: how far apart its piers are, how far its rows are from its middle, and where its arches spring. */
const nave = { bay: 3.7, row: 3.3, spring: 4.4, bays: 3 } as const;

const furnishNave = (context: ChunkContext): void => {
    const { random, mesh } = context;
    const { bay, row, spring, bays } = nave;
    const near = (-bays * bay) / 2;
    for (let x = -3; x <= 3; x++)
        for (let z = -5; z <= 5; z++)
            if (!random.chance(0.22))
                mesh.orientedBox(
                    'drownedStone',
                    [x * 1.12, 0.01, z * 1.12],
                    [1.08, 0.09, 1.08],
                    [random.range(-0.03, 0.03), 0, random.range(-0.03, 0.03)],
                );
    for (const side of [-1, 1]) {
        const stands = Array.from({ length: bays + 1 }, () => !random.chance(0.14));
        stands.forEach((whole, pier) =>
            addRuinPier(
                context,
                { position: [side * row, near + pier * bay], turns: 0 },
                whole ? spring : random.range(1.2, 3),
                whole,
            ),
        );
        for (let index = 0; index < bays; index++) {
            if (!stands[index] || !stands[index + 1]) continue;

            addRuinArch(
                context,
                { position: [side * row, near + (index + 0.5) * bay], turns: 0 },
                { span: bay - 0.9, spring, band: 0.6, thickness: 0.7, kept: random.chance(0.25) ? 0.55 : 1 },
            );
        }
    }
    // The end wall looks out to sea, with the light on behind its glass.
    const end = -near + 0.85;
    context.withFrame({ position: [0, end], turns: 2 }, () => {
        addStainedWindow(
            context,
            { style: 'tracery', width: 3.4, height: 5.2, lights: 3 },
            { palette: random.pick(['ember', 'jewel', 'sunset'] as const), stone: 'drownedStone', sill: 1.2, reach: 9 },
        );
        mesh.box('drownedStone', [-2.15, -0.4, -0.35], [2.15, 0.95, 0.2]);
        for (const x of [-2.1, 2.1])
            mesh.box('drownedStone', [x - 0.32, -0.4, -0.5], [x + 0.32, random.range(4.6, 6.2), 0.4]);
        context.addBoxCollider({ x0: -2.45, z0: -0.5, x1: 2.45, z1: 0.4 });
    });
    addGraveLantern(context, { position: [random.range(-0.5, 0.5), end - 1.2], turns: 0 }, true);
    for (let pew = 0; pew < 4; pew++)
        for (const side of [-1, 1]) {
            if (random.chance(0.25)) continue;

            addNavePew(
                context,
                {
                    position: [side * 1.75, near + 1.5 + pew * 1.7],
                    turns: 0,
                    elevation: random.range(-0.08, 0.04),
                    pose: askew(random, random.chance(0.3) ? 0.5 : 0.08, 0.05),
                },
                1.75,
                { wood: 'bleachedWood' },
            );
        }
    addFallenMasonry(context, { position: [random.pick([-1, 1]) * 4.7, random.range(-2, 2)], turns: 0 }, 2);
};

/** A house of iron on four legs, standing out in the sea with a lamp on, and nobody's boat at it. */
const seaFort: Archetype = {
    zone: 'sea',
    label: 'The sea fort',
    weight: 0.14,
    relief: 0.5,
    standsTall: true,
    shores: ['seawall', 'ice'],
    offshore: { shelf: [34, 68], deep: [34, 68] },
    build: (context) => {
        const { random } = context;
        const middle = levelMiddle(context, [4.6, 4.6]);
        addSeaFort(
            context,
            { ...middle, turns: randomTurns(random) },
            depthAt(context, middle.position),
            random.range(5, 8),
        );
        layWildBed(context);
    },
};

/** Something the size of a road tunnel that the city let out into the sea. You can go in. */
const seaOutfall: Archetype = {
    zone: 'sea',
    label: 'The outfall',
    weight: 0.06,
    relief: 0.3,
    shores: ['seawall', 'city'],
    offshore: under,
    build: (context) => {
        const { random } = context;
        const middle = levelMiddle(context, [6, 6]);
        addOutfall(
            context,
            { ...middle, turns: 0, pose: { yaw: headingDown(context) + random.range(-0.3, 0.3) } },
            random.range(2.4, 2.9),
        );
        layWildBed(context);
    },
};

/** A stack of black rock the sea has bored through, with fire at the bottom of a crack in its floor. */
const seaCave: Archetype = {
    zone: 'sea',
    label: 'The sea cave',
    weight: 0.07,
    relief: 0.4,
    shores: ['black', 'dunes', 'strand'],
    offshore: under,
    build: (context) => {
        const { random } = context;
        const middle = levelMiddle(context, [5.8, 5.8]);
        addSeaCave(
            context,
            { ...middle, turns: 0, pose: { yaw: headingDown(context) + random.range(-0.5, 0.5) } },
            rockOf(context),
            6,
        );
        layWildBed(context);
    },
};

/** The big wheel, stood where the fair was, half of it out of the water. */
const seaWheel: Archetype = {
    zone: 'sea',
    label: 'The drowned wheel',
    weight: 0.06,
    relief: 0.4,
    standsTall: true,
    shores: ['pier'],
    offshore: { shelf: [24, 74], deep: [24, 74] },
    build: (context) => {
        const { random } = context;
        const middle = levelMiddle(context, [6.4, 2.6]);
        addFerrisWheel(
            context,
            { ...middle, turns: 0, pose: { roll: random.range(-0.03, 0.03) } },
            random.range(5, 5.8),
            {
                stripe: random.pick([
                    ['fairRed', 'fairCream'],
                    ['fairTeal', 'fairYellow'],
                    ['fairBlue', 'fairCream'],
                ] as const),
                lights: random.chance(0.6) ? 'bulbs' : 'dark',
                rusted: true,
            },
        );
        layShoreBed(context);
    },
};

/** The bandstand of the grand hotel, its chandelier lit, and two people of stone who have not stopped dancing. */
const seaBandstand: Archetype = {
    zone: 'sea',
    label: 'The bandstand',
    weight: 0.13,
    relief: 0.3,
    shores: ['resort'],
    offshore: under,
    build: (context) => {
        const { random } = context;
        const middle = levelMiddle(context, [5, 5]);
        context.withFrame({ ...middle, turns: randomTurns(random) }, () => {
            addDrownedBandstand(context, { position: [0, 0], turns: 0 });
            const floor = 0.14;
            const heading = random.range(0, Math.PI * 2);
            const material = random.pick(['drownedStone', 'drownedBronze'] as const);
            for (const way of [0, Math.PI]) {
                const yaw = heading + way;
                addFigure(
                    context,
                    {
                        position: [-Math.sin(yaw) * 0.42, -Math.cos(yaw) * 0.42],
                        turns: 0,
                        elevation: floor,
                        pose: { yaw },
                    },
                    { pose: way ? 'armsOpen' : 'reaching', material },
                );
            }
            addGrandPiano(context, {
                position: [-2.1, -1.6],
                turns: 0,
                elevation: floor,
                pose: { yaw: 0.8, roll: 0.03 },
            });
            for (let chair = 0; chair < 3; chair++) {
                const turn = 0.2 + chair * 0.75;
                addArmchair(context, {
                    position: polarOffset(turn, 2.9),
                    turns: 0,
                    elevation: floor,
                    pose: { ...askew(random, 0.3, 0.05), yaw: Math.atan2(-Math.cos(turn), -Math.sin(turn)) },
                });
            }
        });
        layWildBed(context);
    },
};

/** What is left of a house in a street under the sea. Go in by its door; the light is on upstairs. */
const seaTenement: Archetype = {
    zone: 'sea',
    label: 'The drowned tenement',
    weight: 0.13,
    relief: 0.3,
    shores: ['city'],
    offshore: { shelf: [30, 86], deep: [30, 100] },
    build: (context) => {
        const { random } = context;
        const middle = levelMiddle(context, [5, 4.4]);
        const depth = depthAt(context, middle.position);
        const storey = 3.1;
        const floors = clamp(Math.round(depth / storey) + random.integer(0, 1), 3, 5);
        const turns = ((quarterDown(context) + 2) % 4) as QuarterTurns;
        addTenement(context, { ...middle, turns }, { across: 5, deep: 4, floors, storey });
        context.withFrame({ ...middle, turns, elevation: 0.04 }, () => {
            addArmchair(context, { position: [random.range(-2, 2), -1.6], turns: 0, pose: askew(random, 0.6, 0.06) });
            addLotChair(context, { position: [random.range(-3, 3), 0.4], turns: 0, pose: askew(random, Math.PI, 0.1) });
        });
        layWildBed(context);
    },
};

/** A temple the dunes had before the sea did: two rows of columns, what is left of what they carried, and its god's head. */
const seaTemple: Archetype = {
    zone: 'sea',
    label: 'The temple under the dunes',
    weight: 0.13,
    relief: 0.4,
    shores: ['dunes'],
    offshore: { shelf: [20, 86], deep: [20, 94] },
    build: (context) => {
        const { random, mesh } = context;
        const middle = levelMiddle(context, [4.8, 6]);
        context.withFrame({ ...middle, turns: quarterDown(context) }, () => {
            const [row, bay, high] = [2.9, 2.6, random.range(4.2, 5.4)];
            for (const side of [-1, 1]) {
                const stands = Array.from({ length: 5 }, () => !random.chance(0.22));
                stands.forEach((whole, index) =>
                    addColumnStump(
                        context,
                        { position: [side * row, (index - 2) * bay], turns: 0 },
                        { height: whole ? high : random.range(0.7, 2.8), radius: 0.46 },
                    ),
                );
                for (let index = 0; index < 4; index++)
                    if (stands[index] && stands[index + 1])
                        mesh.roundedBox(
                            'sandstone',
                            [side * row - 0.5, high + 0.02, (index - 2) * bay - 0.05],
                            [side * row + 0.5, high + 0.85, (index - 1) * bay + 0.05],
                            0.05,
                        );
            }
            addColossalHead(
                context,
                { position: [random.range(-0.6, 0.6), 3.4], turns: 0, pose: askew(random, 0.35, 0.12) },
                { height: 3.8, material: 'sandstone', attitude: 'upright' },
            );
        });
    },
};

/** A jetty out over the water, a chair at the end of it, and a lamp somebody lit for whoever was out there. */
const seaJetty: Archetype = {
    zone: 'sea',
    label: 'The jetty',
    weight: 0.035,
    relief: 0.2,
    shores: ['strand', 'wood', 'ice', 'pier', 'graves'],
    offshore: { shelf: [3, 16], deep: [3, 16] },
    build: (context) => {
        const { random, size, info } = context;
        const middle = size / 2;
        const yaw = headingDown(context);
        const long = 13;
        const surface = (info.seaLevel ?? 0) - (info.record.elevation ?? 0);
        const point = (along: number, aside = 0): Vec2 => [
            middle + Math.sin(yaw) * along + Math.cos(yaw) * aside,
            middle + Math.cos(yaw) * along - Math.sin(yaw) * aside,
        ];
        const foot = context.groundHeight(point(-long / 2));
        const height = Math.max(surface + 0.85, foot + 0.3);
        for (let along = -long / 2; along <= long / 2; along++)
            context.placement.reserve(rectAround(point(along), 1.6));
        const raise = info.isTornDown ? addBrokenJetty : addJetty;
        raise(context, { position: [middle, middle], turns: 0, elevation: 0, pose: { yaw } }, { long, height, foot });
        if (info.isTornDown) return;

        if (random.chance(0.6))
            addLotChair(context, {
                position: point(long / 2 - 3.1, random.range(-0.3, 0.3)),
                turns: 0,
                elevation: height,
                pose: { yaw: yaw + random.range(-0.2, 0.2) },
            });
        if (random.chance(0.6)) {
            const along = random.range(-1, 2);
            const aside = random.pick([-1, 1]);
            const at = point(along, aside * 2.6);
            // It is drawn clear of the jetty, to the side it lies on.
            const luck = hashUnit(info.worldSeed, 'boat', ...at.map(Math.round)) / 2 + (aside < 0 ? 0.5 : 0);
            context.holding(shoreGivesConfig.boat.goes, () =>
                context.mesh.driven(
                    {
                        kind: 'adrift',
                        pivot: [at[0], surface, at[1]],
                        holds: 0,
                        phase: luck,
                    },
                    () =>
                        addRowBoat(context, {
                            position: at,
                            turns: 0,
                            elevation: surface - 0.22,
                            pose: { yaw: yaw + 0.1 },
                            decay: 'whole',
                        }),
                ),
            );
        }
    },
};

/** A cabin above the beach, its lamp lit against the weather, the sea in its window. */
const shoreCabin: Archetype = {
    zone: 'sea',
    label: 'The cabin by the sea',
    weight: 0.2,
    relief: 0.2,
    shores: ['ice', 'wood', 'strand'],
    offshore: { shelf: [-70, -30], deep: [-70, -30] },
    landsEnd: 'beach',
    build: (context) => {
        const { random } = context;
        standCabin(context, random.weighted({ kept: 5, empty: 1, lost: 1 }));
        const boat = freeSpot(context, 1.3, 1.6);
        if (boat)
            addRowBoat(context, {
                position: boat,
                turns: randomTurns(random),
                elevation: context.groundHeight(boat),
                pose: askew(random, 0.6, 0.1),
            });
    },
};

/** The way back to a room on some floor of the grand hotel. The lamps are on, and someone has stopped at the end of it. */
const seaCorridor: Archetype = {
    zone: 'sea',
    label: 'The hotel corridor',
    weight: 0.1,
    relief: 0.3,
    shores: ['resort'],
    offshore: { shelf: [42, 90], deep: [42, 120] },
    build: (context) => {
        const { random } = context;
        const middle = levelMiddle(context, [1.9, 6.3]);
        const turns = quarterDown(context);
        addHotelCorridor(context, { ...middle, turns }, 4);
        if (random.chance(0.7))
            context.withFrame({ ...middle, turns, elevation: 0.045 }, () =>
                addFigure(
                    context,
                    { position: [random.pick([-0.75, 0.75]), 5.2], turns: 0, pose: { yaw: random.range(-0.2, 0.2) } },
                    { pose: 'standing', material: 'drownedStone' },
                ),
            );
        layWildBed(context);
    },
};

/** The sleeper's own bedroom, the corner of it with the bed, stood on the floor of the sea. The lamp beside it is on. */
const seaBedroom: Archetype = {
    zone: 'sea',
    label: 'The bedroom under the sea',
    weight: 0.05,
    relief: 0.3,
    holdsOddities: false,
    shores: ['wood', 'mudflat', 'riviera'],
    offshore: under,
    build: (context) => {
        const middle = levelMiddle(context, [2.6, 2.5]);
        // Whoever lies there looks up the slope, to the light.
        const turns = ((quarterDown(context) + 2) % 4) as QuarterTurns;
        // Nothing here has come apart, or there would be no bed to wake in.
        context.withFrame({ ...middle, turns, decay: 'whole' }, () => {
            const { mesh } = context;
            const wall = { x0: -2.3, x1: 2.3, z: -1.5, thick: 0.12, height: 2.5 };
            const wainscot = 0.9;
            for (const { x0, z0, x1, z1 } of [
                { x0: wall.x0, z0: wall.z - wall.thick, x1: wall.x1, z1: wall.z },
                { x0: wall.x1 - wall.thick, z0: wall.z, x1: wall.x1, z1: 0.9 },
            ]) {
                mesh.box('doorFrame', [x0, -0.3, z0], [x1, wainscot, z1]);
                mesh.box('bedroomWallpaper', [x0, wainscot, z0], [x1, wall.height, z1]);
                context.addBoxCollider({ x0, z0, x1, z1 });
            }
            mesh.box('bedroomRug', [-1.35, 0, -1.3], [1.35, 0.03, 1.75], ['bottom']);
            addBed(context, { position: [0, -0.35], turns: 0 }, 'quilt');
            addLampTable(context, { position: [-1.3, wall.z + 0.42], turns: 0 }, true, true);
            addLampTable(context, { position: [1.3, wall.z + 0.42], turns: 0 }, false);
            for (const x of [-1.16, -1]) mesh.roundedBox('fabricDark', [x, 0.03, 0.5], [x + 0.1, 0.08, 0.77], 0.02, 1);
            context.withFrame({ position: [0, wall.z], turns: 0 }, () =>
                drawPainting(mesh, 'house', 0.9, 1.45, 'woodPanel'),
            );
        });
        layWildBed(context);
    },
};

/** The least line over `heights` that never turns upwards again as it goes: what a stair laid over that ground follows. */
const lineOver = (heights: readonly Vec2[]): ((along: number) => number) => {
    const line: Vec2[] = [];
    for (const point of heights) {
        for (let last = line.length - 1; last > 0; last--) {
            const [[x0, y0], [x1, y1]] = [line[last - 1], line[last]];
            if ((y1 - y0) * (point[0] - x1) > (point[1] - y1) * (x1 - x0)) break;

            line.pop();
        }
        line.push(point);
    }
    return (along) => {
        const next = Math.max(
            1,
            line.findIndex(([at]) => at >= along),
        );
        const [[x0, y0], [x1, y1]] = [line[next - 1], line[next]];
        return lerp(y0, y1, clamp((along - x0) / (x1 - x0), 0, 1));
    };
};

/** A stair as wide as a street, down the sea wall and on down under the water, as if the sea were a floor of the place. */
const seaStairs: Archetype = {
    zone: 'sea',
    label: 'The stair into the sea',
    weight: 0.1,
    relief: 0.2,
    shores: ['seawall'],
    offshore: { shelf: [-3, 10], deep: [-3, 10] },
    landsEnd: 'beach',
    build: (context) => {
        const { size, info } = context;
        const middle = size / 2;
        const yaw = headingDown(context);
        const long = 12.6;
        const point = (along: number, aside: number): Vec2 => [
            middle + Math.sin(yaw) * along + Math.cos(yaw) * aside,
            middle + Math.cos(yaw) * along - Math.sin(yaw) * aside,
        ];
        const samples = Array.from({ length: 31 }, (_, index): Vec2 => {
            const along = -long / 2 + (index / 30) * long;
            return [
                along,
                Math.max(...[-2.3, -1.1, 0, 1.1, 2.3].map((aside) => context.groundHeight(point(along, aside)))),
            ];
        });
        for (let along = -long / 2; along <= long / 2; along++)
            context.placement.reserve(rectAround(point(along, 0), 3.4));
        addSeaStair(
            context,
            { position: [middle, middle], turns: 0, elevation: 0, pose: { yaw } },
            { long, heightAt: lineOver(samples), surface: (info.seaLevel ?? 0) - (info.record.elevation ?? 0) },
        );
    },
};

/** What each shore alone has, from the cabin behind its beach to the shapes standing in its last daylight. */
export const seaRoomArchetypes = {
    seaNave,
    seaFort,
    seaOutfall,
    seaCave,
    seaWheel,
    seaBandstand,
    seaTenement,
    seaTemple,
    seaCorridor,
    seaBedroom,
    seaStairs,
    seaJetty,
    shoreCabin,
};
