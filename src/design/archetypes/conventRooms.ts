import type { ChunkContext } from '../../construction/ChunkContext';
import { addInterlacedArcade, arcadePitch } from '../../construction/elements/interlacedArcade';
import { addPool } from '../../construction/elements/pool';
import { drawCushion } from '../../construction/elements/soft';
import { addBarrelVault, addCrossVaults } from '../../construction/elements/vaults';
import {
    addFireBasket,
    addFriarsBench,
    addLanternCluster,
    addMarbleAltar,
    addMilkSconce,
    addOilJar,
    addPoinsettiaUrn,
    addPottedFir,
    addPottedOlive,
    addRockingLounger,
    addTeakSofa,
    addTeakTable,
    layKeyBorder,
} from '../../construction/props/conventProps';
import { addFloorLamp, addSideTable, addSofa } from '../../construction/props/homeProps';
import { addNavePew } from '../../construction/props/sacredProps';
import { addLounger, addTowelStand } from '../../construction/props/spaProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { valueNoise } from '../../shared/random';
import { expandRect, rectAround, rectCenter, rectOf } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { oppositeSide } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { type Court, courtOf } from './courtKit';
import { layLongCorridor } from './hotelWays';
import { askew, axisFrame, axisFrameTowards, footprintOf, preferredAxis, solidSides, turnsToward } from './recipes';

/**
 * The convent's own house, in the places it lends its rooms to: the cloister in the middle of a hotel, a bath or a church,
 * the hall the hotel receives people in, the baths under the vaults of its undercroft, and the friars' church. All of it is
 * white plaster, brown tile and stone the sea air has been at.
 */

/** The walk round the cloister, in metres: how deep it is, how high its roof hangs, and how high the wall over the arches goes. */
const cloister = { deep: 16 - 10 * arcadePitch, roof: 5.7, top: 6.3, tie: 4.5, bench: 0.44 } as const;

/** One arm of the cloister: which way it runs from the corner of the walk, and which way the garth lies from it. */
const armsOf = ({ point }: Court): { from: Vec2; along: Vec2; inward: Vec2 }[] => {
    const { deep } = cloister;
    const [corner, onU, onV] = [point(deep, deep), point(deep + 1, deep), point(deep, deep + 1)];
    const alongU: Vec2 = [onU[0] - corner[0], onU[1] - corner[1]];
    const alongV: Vec2 = [onV[0] - corner[0], onV[1] - corner[1]];
    return [
        { from: corner, along: alongU, inward: alongV },
        { from: corner, along: alongV, inward: alongU },
    ];
};

/** Cushions along a bench of the walk: one long pad to each length of it, and a pillow or two against the wall. */
const cushionBench = (context: ChunkContext, seat: Rect, wall: Vec2): void => {
    const { mesh, random } = context;
    const { bench } = cloister;
    mesh.box('conventPlaster', [seat.x0, 0, seat.z0], [seat.x1, bench - 0.05, seat.z1], ['bottom']);
    const [x, z] = rectCenter(seat);
    const [wide, deep] = [seat.x1 - seat.x0, seat.z1 - seat.z0];
    mesh.roundedBox(
        'terraceLinen',
        [seat.x0 + 0.01, bench - 0.05, seat.z0 + 0.01],
        [seat.x1 - 0.01, bench + 0.04, seat.z1 - 0.01],
        0.03,
    );
    const isLong = wide > deep;
    const length = Math.max(wide, deep);
    for (const off of [-0.28, 0.24]) {
        const along = off * length + random.range(-0.1, 0.1);
        const back = Math.min(wide, deep) / 2 - 0.13;
        const at: Vec3 = isLong
            ? [x + along, bench + 0.25, z + wall[1] * back]
            : [x + wall[0] * back, bench + 0.25, z + along];
        const yaw = Math.atan2(-wall[0], -wall[1]);
        drawCushion(mesh, off < 0 ? 'terraceLinen' : 'ticking', at, [0.44, 0.42, 0.14], [-0.25, yaw, 0]);
    }
    context.mesh.withFrame({ position: [x, z], turns: turnsToward([-wall[0], -wall[1]]) }, () =>
        context.addSeat([0, bench + 0.04, 0.05], { span: length / 2 - 0.4 }),
    );
    context.addBoxCollider(seat, { top: bench + 0.1 });
};

/**
 * The cloister: a walk round four sides under a white roof, twin columns to every arch, and the bands of the arches crossing
 * and crossing again in the wall over them. One corner of it came down long ago and was left so. Somebody has put a fire in
 * the middle, chairs that rock round the fire, a fir with its lights on, and cushions on the stone bench along the wall.
 */
const conventCloister: Archetype = {
    zone: 'courtyard',
    label: 'The convent cloister',
    weight: 2.4,
    courtOf: ['hotel', 'spa', 'cathedral'],
    courtSince: 41,
    build: (context) => {
        const { random, size, mesh, placement } = context;
        context.finishIn({ floor: 'conventPaving', wallLower: 'conventPlaster', wallUpper: 'conventPlaster' });
        context.standAlone();
        const court = courtOf(context);
        const { point, rect, middle, shared, first } = court;
        const quarter = (middle[0] === 0 ? 1 : 0) + (middle[1] === 0 ? 2 : 0);
        const fallen = shared.integer(0, 3);
        const [way, seed] = [shared.integer(3, 5), shared.integer(1, 1e6)];
        const isFallen = quarter === fallen;
        const { deep, roof, top, tie } = cloister;
        for (const [arm, { from, along, inward }] of armsOf(court).entries()) {
            const yaw = Math.atan2(-along[1], along[0]);
            const garthward = Math.sin(yaw) * inward[0] + Math.cos(yaw) * inward[1] > 0 ? 1 : -1;
            const long = size - deep;
            const left = (at: number) =>
                lerp(1.2, top + 0.6, smoothstep(0.12, 0.72, at / long)) +
                0.7 * valueNoise(at / 0.8, arm * 9, seed) +
                0.3 * valueNoise(at / 0.3, arm * 9, seed + 1);
            addInterlacedArcade(
                context,
                { position: from, turns: 0, pose: { yaw } },
                { bays: 10, ways: [way], top, strung: garthward, ...(isFallen ? { left } : {}) },
            );
        }
        const [cx, cz] = point(deep, deep);
        const pier = isFallen ? 3.1 : top;
        for (const [reach, low, high] of [
            [0.36, 0, 0.62],
            [0.3, 2.2, Math.max(2.3, pier)],
        ])
            mesh.box('conventStone', [cx - reach, low, cz - reach], [cx + reach, high, cz + reach]);
        for (const walk of [rect([0, size], [0, deep]), rect([0, deep], [deep, size])]) {
            // The fallen corner has the sky over it.
            if (isFallen) break;

            context.outOfReach(() =>
                mesh.box('conventWhite', [walk.x0, roof, walk.z0], [walk.x1, roof + 0.22, walk.z1]),
            );
        }
        if (!isFallen)
            for (let at = deep + arcadePitch * 1.5; at < size; at += arcadePitch * 3)
                for (const [a, b] of [
                    [point(at, 0.05), point(at, deep)],
                    [point(0.05, at), point(deep, at)],
                ])
                    mesh.tube('metalRust', [a[0], tie, a[1]], [b[0], tie, b[1]], 0.02, 5);

        // The bench along both walls, wherever no door opens.
        const pad = 2;
        for (let start = deep; start + pad < size; start += pad + 0.04)
            for (const [seat, wall] of [
                [rect([start, start + pad], [0.13, 0.66]), [point(0, 1), point(0, 0)]],
                [rect([0.13, 0.66], [start, start + pad]), [point(1, 0), point(0, 0)]],
            ] as [Rect, [Vec2, Vec2]][]) {
                if (!context.isClear(seat) || !placement.claim(seat, { borderMargin: 0, ignoreCorners: true }))
                    continue;

                const [near, at] = wall;
                cushionBench(context, seat, [at[0] - near[0], at[1] - near[1]]);
            }

        if (first) {
            const fire = point(size - 3.4, size - 3.4);
            addFireBasket(context, { position: fire, turns: 0, decay: 'whole' });
            const start = shared.range(0, Math.PI * 2);
            for (let chair = 0; chair < 6; chair++) {
                const angle = start + (chair / 6) * Math.PI * 2;
                const position: Vec2 = [fire[0] + Math.cos(angle) * 1.95, fire[1] + Math.sin(angle) * 1.95];
                addRockingLounger(context, {
                    position,
                    turns: 0,
                    decay: 'whole',
                    pose: { yaw: Math.atan2(-Math.cos(angle), -Math.sin(angle)) + shared.range(-0.15, 0.15) },
                });
            }
            context.addSight(fire, 2.4, 'wondrous');
        } else if (quarter === 3 || (fallen === 3 && quarter === 1))
            addPottedFir(context, { position: point(size - 3.2, size - 3.2), turns: 0 }, 3.4);
        else {
            const at = point(size - 3, size - 3);
            addTeakTable(context, { position: at, turns: 0 });
            const across: Vec2 = random.chance(0.5) ? [1, 0] : [0, 1];
            for (const sign of [-1, 1]) {
                const position: Vec2 = [at[0] + across[0] * sign * 1.35, at[1] + across[1] * sign * 1.35];
                addTeakSofa(
                    context,
                    { position, turns: turnsToward([-across[0] * sign, -across[1] * sign]), decay: 'whole' },
                    sign > 0 ? 2 : 1,
                );
            }
            addPottedOlive(context, { position: point(deep + 1, deep + 1), turns: 0 });
        }
    },
};

/** The corridor of the friars' cells, in metres: how wide it is, and where its vault springs. */
const cells = { width: 2.9, spring: 2.45 } as const;

/**
 * The corridor of the friars' cells: a tunnel of lime plaster thrown on by hand, so long that the far end is a lit speck. A
 * runner of sisal goes down it over tiles waxed nearly black, lamps of milk glass burn all along one wall, and along the
 * other stand black benches with red cushions, waiting for whoever is let into the next cell. The doors are black, and shut.
 */
const friarsCorridor: Archetype = {
    zone: 'hotel',
    label: "The friars' corridor",
    weight: 1.1,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.standAlone();
        context.finishIn({
            floor: 'conventWaxed',
            ceiling: 'conventWhite',
            wallLower: 'conventLimewash',
            wallUpper: 'conventLimewash',
        });
        context.raiseCeiling(4.1);
        layLongCorridor(context, {
            width: cells.width,
            door: 'benchBlack',
            line: ({ frame, corridor, rooms }) => {
                const [low, high] = [corridor[0] + 0.05, corridor[1] - 0.05];
                const middle = (low + high) / 2;
                addBarrelVault(context, frame.rect([0, size], [low, high]), frame.axis, {
                    springHeight: cells.spring,
                    material: 'conventLime',
                    segments: 22,
                });
                const runner = 0.78;
                mesh.level('sisalHem', frame.rect([0, size], [middle - runner - 0.03, middle + runner + 0.03]), 0.008);
                mesh.level('conventSisal', frame.rect([0, size], [middle - runner, middle + runner]), 0.013);

                // The lamps keep to one wall and the benches to the other, from room to room down the whole of it.
                const lampWall = frame.axis === 'x' ? 1 : -1;
                const free = (wall: number, along: number, reach: number) =>
                    !rooms.some(
                        ({ doorway }) =>
                            doorway &&
                            Math.abs(doorway.at - corridor[wall > 0 ? 1 : 0]) < 0.05 &&
                            along > doorway.span[0] - reach &&
                            along < doorway.span[1] + reach,
                    );
                for (let along = 1.1; along < size; along += 0.5) {
                    if (!free(lampWall, along, 0.32)) continue;

                    const position = frame.point(along, lampWall > 0 ? corridor[1] - 0.07 : corridor[0] + 0.07);
                    addMilkSconce(
                        context,
                        { position, turns: frame.facingAcross(lampWall > 0 ? -1 : 1) },
                        1.95,
                        !context.lampsOffAt(position),
                    );
                    along += 1.9;
                }
                const cushions = wingRandom(context.info, 'cushions').pick([
                    'corduroyRed',
                    'corduroyRed',
                    'corduroyGreen',
                ] as const);
                for (let along = 1.5; along < size - 1.2; along += 0.4) {
                    if (!free(-lampWall, along, 1)) continue;

                    const position = frame.point(along, lampWall > 0 ? corridor[0] + 0.38 : corridor[1] - 0.38);
                    const turns = frame.facingAcross(lampWall);
                    addFriarsBench(context, { position, turns }, random.chance(0.85) ? cushions : 'corduroyGreen');
                    along += 4.4;
                }
            },
        });
    },
};

/** The piers of a hall under groined vaults: stout white columns on square feet, one to each place `at`. */
const raisePiers = (
    context: ChunkContext,
    at: readonly Vec2[],
    spring: number,
    stone: MaterialKey = 'conventWhite',
): void => {
    for (const [x, z] of at) {
        if (!context.placement.claim(rectAround([x, z], 0.5), { borderMargin: 0 })) continue;

        const { mesh } = context;
        mesh.box('conventStone', [x - 0.42, 0, z - 0.42], [x + 0.42, 0.2, z + 0.42], ['bottom']);
        mesh.lathe(
            stone,
            [x, 0.2, z],
            [
                [0.36, 0],
                [0.31, 0.12],
                [0.29, spring - 0.75],
                [0.32, spring - 0.7],
                [0.3, spring - 0.64],
                [0.42, spring - 0.42],
            ],
            20,
        );
        mesh.box('conventStone', [x - 0.45, spring - 0.22, z - 0.45], [x + 0.45, spring, z + 0.45]);
        context.addCircleCollider([x, z], 0.42);
    }
};

/**
 * The hall of the hotel: the friars' own, four white columns and vaults going up out of the lamplight, a floor of brown tile
 * polished until it holds the lanterns. The sofas are the colour of cream on a rug that is half sand and half sea.
 */
const conventHall: Archetype = {
    zone: 'hotel',
    label: 'The convent hall',
    weight: 0.9,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh, placement } = context;
        context.standAlone();
        context.finishIn({
            floor: 'conventWaxed',
            ceiling: 'conventWhite',
            wallLower: 'conventLimewash',
            wallUpper: 'conventLimewash',
        });
        const spring = 3.7;
        context.raiseCeiling(spring + 4.1);
        const { piers } = addCrossVaults(context, { spring, material: 'conventWhite', rib: 'conventStone', bays: 2 });
        raisePiers(context, piers, spring);
        layKeyBorder(context, rectOf(1.1, 1.1, size - 1.1, size - 1.1));
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const rug = frame.rect([middle - 2.9, middle + 2.9], [middle - 2.3, middle + 2.3]);
        mesh.level('sofaOat', rug, 0.008);
        mesh.level('hotelMidnightSilk', frame.rect([middle - 0.4, middle + 2.9], [middle - 2.3, middle + 0.9]), 0.012);
        if (placement.claim(frame.rect([middle - 2, middle + 2], [middle - 1.9, middle + 1.9]))) {
            const table = frame.point(middle, middle);
            addTeakTable(context, { position: table, turns: 0 }, 0.6);
            for (const sign of [-1, 1] as const)
                addSofa(
                    context,
                    {
                        position: frame.point(middle, middle + sign * 1.5),
                        turns: frame.facingAcross(sign > 0 ? -1 : 1),
                        decay: 'whole',
                    },
                    'sofaOat',
                    2.6,
                );
            addLanternCluster(context, table, 2.9);
        }
        const wall = solidSides(context)[0];
        if (wall) {
            // The desks stand along a wall with nothing in it, a lamp and something white on each.
            const along = axisFrameTowards(oppositeSide[wall]);
            for (const across of [middle - 2.3, middle + 2.3]) {
                const position = along.point(0.85, across);
                const spot = footprintOf({ position, turns: along.facingAlong(1) }, [1.9, 0.9]);
                if (placement.claim(spot, { borderMargin: 0.1 }))
                    addSideTable(context, { position, turns: along.facingAlong(1), decay: 'whole' }, 'walnut');
            }
            const fir = along.point(1.8, middle);
            if (placement.claim(rectAround(fir, 0.8))) addPottedFir(context, { position: fir, turns: 0 }, 2.7);
        }
        for (const [dx, dz] of [
            [-1, -1],
            [1, 1],
            [-1, 1],
            [1, -1],
        ]) {
            const at: Vec2 = [middle + dx * 5.7, middle + dz * 5.7];
            if (!placement.claim(rectAround(at, 0.4))) continue;

            if (dx === dz) addFloorLamp(context, { position: at, turns: 0, decay: 'whole' });
            else addPoinsettiaUrn(context, { position: at, turns: 0 });
        }
        if (random.chance(0.5)) {
            const at = frame.point(middle + 5.6, middle);
            if (placement.claim(rectAround(at, 0.5))) addOilJar(context, { position: at, turns: 0 }, 1.2);
        }
    },
};

/**
 * The undercroft baths: where the friars kept their oil, two long pools now under low white vaults, lit from under the water,
 * and between them, standing in it to the foot of its wall, an arcade of the old cloister. The steam goes up into the net of its arches.
 */
const undercroftBaths: Archetype = {
    zone: 'spa',
    label: 'Undercroft baths',
    weight: 1.8,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement } = context;
        context.finishIn({
            floor: 'conventCotto',
            ceiling: 'conventWhite',
            wallLower: 'conventPlaster',
            wallUpper: 'conventWhite',
        });
        const spring = 2.85;
        const crown = spring + size / 6;
        context.raiseCeiling(crown + 0.15);
        const { piers } = addCrossVaults(context, { spring, material: 'conventWhite', rib: 'conventStone' });
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const isInWater = (at: Vec2) => {
            const [x, z] = frame.point(middle, middle);
            return Math.hypot(at[0] - x, at[1] - z) < 0.5;
        };
        const ends: Vec2 = [middle - arcadePitch * 4, middle + arcadePitch * 4];
        for (const [low, high] of [
            [3.35, 7.35],
            [size - 7.35, size - 3.35],
        ])
            addPool(context, frame.rect([ends[0] - 0.1, ends[1] + 0.1], [low, high]), {
                depth: 1.25,
                stepsFrom: frame.startSide,
                underwaterLights: true,
                copingWidth: 0.28,
                finish: { water: 'tealWater', tile: 'zelligePool', coping: 'limestone' },
            });
        raisePiers(
            context,
            piers.filter((at) => !isInWater(at)),
            spring,
        );
        const [x, z] = frame.point(ends[0], middle);
        addInterlacedArcade(
            context,
            { position: [x, z], turns: frame.axis === 'x' ? 0 : 3 },
            {
                bays: 8,
                // As high as the vault is over it, which it runs up into.
                left: (along) => {
                    const past = (((along + ends[0] - size / 6) % (size / 3)) + size / 3) % (size / 3);
                    const off = Math.abs(past - size / 6);
                    return spring + Math.sqrt(Math.max(0, (size / 6) ** 2 - off ** 2)) - 0.02;
                },
                strung: random.pick([1, -1]),
            },
        );
        for (const side of [1, -1] as const)
            for (const along of [middle - 2.7, middle, middle + 2.7]) {
                const position = frame.point(along, middle + side * 6.5);
                if (
                    !placement.claim(footprintOf({ position, turns: frame.facingAcross(1) }, [0.8, 1.95]), {
                        borderMargin: 0.15,
                    })
                )
                    continue;

                addLounger(context, { position, turns: frame.facingAcross(side > 0 ? -1 : 1), decay: 'whole' });
            }
        for (const at of [frame.point(1.5, 1.6), frame.point(size - 1.5, size - 1.6)])
            if (placement.claim(rectAround(at, 0.75)))
                addTowelStand(context, { position: at, turns: frame.facingAlong(1) });
        const urn = frame.point(1.5, size - 1.6);
        if (placement.claim(rectAround(urn, 0.45))) addOilJar(context, { position: urn, turns: 0 }, 1.25);
        context.addSight(frame.point(middle, middle), 3, 'wondrous');
    },
};

/**
 * The friars' church: white all through, four white columns, and a floor of brown tile with a border of keys and daisies round
 * it. An altar of coloured marble stands against the end wall under a dark picture, poinsettias in tall urns either side of it,
 * and the pews face it. It is swept every day.
 */
const friarsChapel: Archetype = {
    zone: 'cathedral',
    label: "The friars' church",
    weight: 0.7,
    takesStairs: false,
    worksWalls: true,
    build: (context) => {
        const { random, size, placement } = context;
        context.finishIn({
            floor: 'conventCotto',
            ceiling: 'conventWhite',
            wallLower: 'conventWhite',
            wallUpper: 'conventWhite',
        });
        const spring = 4.6;
        const { piers } = addCrossVaults(context, { spring, material: 'conventWhite', rib: 'conventStone', bays: 2 });
        raisePiers(context, piers, spring);
        layKeyBorder(context, rectOf(0.9, 0.9, size - 0.9, size - 0.9));
        const end = solidSides(context)[0];
        const frame = end ? axisFrameTowards(end) : axisFrame(preferredAxis(context));
        const middle = size / 2;
        const high = size - (end ? 0.75 : 2.4);
        if (placement.claim(frame.rect([high - 1.6, high + 0.5], [middle - 2.2, middle + 2.2]), { borderMargin: 0 })) {
            addMarbleAltar(context, { position: frame.point(high, middle), turns: frame.facingAlong(-1) });
            if (end) hangAltarpiece(context, frame.point(size - 0.13, middle), frame.facingAlong(-1));
            layKeyBorder(context, expandRect(frame.rect([high - 3.4, high - 1.5], [middle - 2.6, middle + 2.6]), 0));
        }
        for (const side of [-1, 1]) {
            const urn = frame.point(high - 1.6, middle + side * 2.9);
            if (placement.claim(rectAround(urn, 0.4))) addPoinsettiaUrn(context, { position: urn, turns: 0 }, 1.1);
            for (let row = 0; row < 5; row++) {
                const position = frame.point(3.1 + row * 1.25, middle + side * 1.95);
                const pew = footprintOf({ position, turns: frame.facingAlong(1) }, [2.3, 0.8]);
                if (!context.clearOfStairs(pew) || !placement.claim(pew)) continue;

                addNavePew(context, { position, turns: frame.facingAlong(1), pose: askew(random, 0.02) }, 2.2, {
                    wood: 'walnut',
                });
            }
        }
        // Daylight from windows up under the vault that nobody can see out of.
        for (const at of [frame.point(4, middle), frame.point(10.5, middle)]) {
            const window = rectAround(at, 0.7);
            context.addDaylight(window, clamp(context.ceilingHeight - 0.4, 3, 8));
            context.addLight([at[0], 5.4, at[1]], { color: 0xfff0dc, candela: 30, behavior: steadyLight });
        }
    },
};

/** A tall dark picture in a white frame on the wall over an altar, a pediment on it and a dove in a blue round over that. */
const hangAltarpiece = (context: ChunkContext, position: Vec2, turns: 0 | 1 | 2 | 3): void =>
    context.mesh.withFrame({ position, turns }, () => {
        const { mesh } = context;
        for (const x of [-1.5, 1.5]) {
            mesh.box('conventStone', [x - 0.2, 1.7, 0], [x + 0.2, 4.7, 0.1]);
            mesh.box('conventWhite', [x - 0.28, 4.7, 0], [x + 0.28, 4.95, 0.16]);
        }
        mesh.box('conventWhite', [-0.95, 2.45, 0], [0.95, 4.65, 0.08]);
        mesh.quad(
            'grandFrescoWalls',
            [
                [-0.8, 2.6, 0.085],
                [0.8, 2.6, 0.085],
                [0.8, 4.5, 0.085],
                [-0.8, 4.5, 0.085],
            ],
            [0, 0, 1],
            [
                [0.1, 0.1],
                [0.6, 0.1],
                [0.6, 0.8],
                [0.1, 0.8],
            ],
        );
        mesh.box('conventStone', [-1.95, 4.95, 0], [1.95, 5.12, 0.24]);
        const bow = Array.from({ length: 13 }, (_, step): Vec2 => {
            const angle = (step / 12) * Math.PI;
            return [Math.cos(angle) * 1.95, 5.12 + Math.sin(angle) * 0.75];
        });
        mesh.withFrame({ position: [0, 0], turns: 3 }, () => mesh.extrudeSide('conventWhite', bow, [0, 0.14]));
        mesh.withFrame({ position: [0, 0], turns: 3 }, () => {
            const round = (radius: number): Vec2[] =>
                Array.from({ length: 20 }, (_, step): Vec2 => {
                    const angle = (step / 20) * Math.PI * 2;
                    return [Math.cos(angle) * radius, 6.25 + Math.sin(angle) * radius];
                });
            mesh.extrudeSide('conventWhite', round(0.42), [0, 0.1]);
            mesh.extrudeSide('houseTeal', round(0.3), [0.1, 0.112]);
        });
        mesh.ellipsoid('conventWhite', [0, 6.23, 0.13], [0.05, 0.11, 0.03], [0, 1, 0], 0, 8);
        for (const side of [-1, 1])
            mesh.ellipsoid('conventWhite', [side * 0.12, 6.28, 0.13], [0.12, 0.04, 0.02], [side * 0.5, 1, 0], 0, 8);
    });

export const conventCourtArchetypes = { conventCloister } satisfies Record<string, Archetype>;
export const conventRoomArchetypes = { conventHall, friarsCorridor, undercroftBaths, friarsChapel } satisfies Record<
    string,
    Archetype
>;
