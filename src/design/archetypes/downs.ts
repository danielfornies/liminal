import type { ChunkContext } from '../../construction/ChunkContext';
import { distanceToPath } from '../../construction/elements/caveHollow';
import { addLeafClump } from '../../construction/elements/nature';
import { type Landform, mound, shapeGround, sunkAlong } from '../../construction/elements/relief';
import { addHillDesk, addStandingWindow } from '../../construction/props/countryProps';
import {
    addFruitTree,
    addHayBales,
    addHaystack,
    addWheelbarrow,
    type FruitKind,
} from '../../construction/props/farmProps';
import { addTree } from '../../construction/props/forestProps';
import { addBed } from '../../construction/props/grandProps';
import { addIronBed } from '../../construction/props/homeProps';
import { addLoneDoorframe, addLotChair, addParkBench } from '../../construction/props/outdoorProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { beastAmong } from './cave';
import { addDoorRing, waysTo } from './countryKit';
import { freeSpot } from './openLand';
import { anyWay, askew, axisFrame, footprintOf, layTrails, preferredAxis, randomTurns, standsBare } from './recipes';

/**
 * The downs: green hills rolling under a sky bluer than any was, long grass running in waves before the wind, and
 * over the next rise, something that was never meant to be out here.
 */

/** A spot off the middle of the chunk by up to `shift`, where a crest or a thing may stand. */
const spotOf = ({ size, random }: ChunkContext, shift: number): Vec2 => [
    size / 2 + random.range(-shift, shift),
    size / 2 + random.range(-shift, shift),
];

/** Rolls the chunk into hills: a crest at `crest` this high, and a few lower swells round it. */
const rollHills = (context: ChunkContext, crest: Vec2, height: number, extra: readonly Landform[] = []): void => {
    const { size, random } = context;
    const swells = Array.from({ length: random.integer(2, 3) }, () => {
        const at: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
        return mound(at, random.range(4, 7), random.range(-0.7, 1));
    });
    shapeGround(context, [mound(crest, 7.5, height), ...swells, ...extra], [0.4, 3.2]);
};

/** Claims the crest for what stands on it, level under its feet. */
const standOnCrest = (context: ChunkContext, at: Vec2, radius: number): boolean =>
    context.placement.claim(rectAround(at, radius), { borderMargin: 0.3 });

const rollingDowns: Archetype = {
    zone: 'downs',
    label: 'Rolling downs',
    weight: 3,
    build: (context) => {
        const { random } = context;
        const crest = spotOf(context, 2.5);
        rollHills(context, crest, random.range(1.4, 2.6));
        addDoorRing(context);
        if (random.chance(0.3) && standOnCrest(context, crest, 0.8))
            addLoneDoorframe(context, { position: crest, turns: randomTurns(random), decay: 'whole' });
        beastAmong(context, 0.1);
    },
};

/** A great window standing on the crest of a hill with nothing round it, a chair set to look out of it. */
const windowHill: Archetype = {
    zone: 'downs',
    label: 'Window on the hill',
    weight: 1.3,
    build: (context) => {
        const { random } = context;
        const crest = spotOf(context, 1.5);
        const turns = randomTurns(random);
        const facing: Vec2 = [Math.sin((turns * Math.PI) / 2), Math.cos((turns * Math.PI) / 2)];
        rollHills(context, crest, random.range(1.8, 2.5));
        context.placement.reserve(rectAround(crest, 2));
        addStandingWindow(context, { position: crest, turns, decay: 'whole' });
        const seat: Vec2 = [crest[0] + facing[0] * 2.6, crest[1] + facing[1] * 2.6];
        if (context.placement.claim(rectAround(seat, 0.5), { borderMargin: 0.3 }))
            addLotChair(context, {
                position: seat,
                turns: ((turns + 2) % 4) as 0 | 1 | 2 | 3,
                pose: askew(random, 0.2),
            });
        context.addSight(crest, 2.5, 'tender');
        addDoorRing(context);
    },
};

/** A computer on a school desk on a hilltop, still on, showing the hill it stands on. */
const deskOnHill: Archetype = {
    zone: 'downs',
    label: 'Desk on the hill',
    weight: 1,
    build: (context) => {
        const { random } = context;
        const crest = spotOf(context, 1.5);
        const turns = randomTurns(random);
        const facing: Vec2 = [Math.sin((turns * Math.PI) / 2), Math.cos((turns * Math.PI) / 2)];
        rollHills(context, crest, random.range(2, 2.7));
        context.placement.reserve(rectAround(crest, 1.6));
        addHillDesk(context, { position: crest, turns, decay: 'whole' });
        addLotChair(context, {
            position: [crest[0] + facing[0] * 1.1, crest[1] + facing[1] * 1.1],
            turns: ((turns + 2) % 4) as 0 | 1 | 2 | 3,
            pose: askew(random, 0.6),
        });
        context.addSight(crest, 1.6, 'tender');
        addDoorRing(context);
    },
};

/** One great tree on the highest hill for a long way round, a bench under it and a swing from its bough. */
const loneTree: Archetype = {
    zone: 'downs',
    label: 'The one tree',
    weight: 1.2,
    build: (context) => {
        const { random, mesh } = context;
        const crest = spotOf(context, 1.2);
        rollHills(context, crest, random.range(2, 2.8));
        if (!standOnCrest(context, crest, 1.4)) return;

        addTree(
            context,
            { position: crest, turns: 0, pose: askew(random, Math.PI) },
            { kind: 'ancient', girth: random.range(0.7, 0.85), height: random.range(10, 12), bare: false },
        );
        const swing: Vec2 = [crest[0] + 2.3, crest[1] + 0.4];
        const ground = context.groundHeight(swing);
        for (const z of [-0.24, 0.24])
            mesh.tube('rope', [swing[0], ground + 4.6, swing[1] + z], [swing[0], ground + 0.7, swing[1] + z], 0.014, 4);
        mesh.box(
            'plankOld',
            [swing[0] - 0.14, ground + 0.66, swing[1] - 0.3],
            [swing[0] + 0.14, ground + 0.7, swing[1] + 0.3],
        );
        const bench: Vec2 = [crest[0] - 0.4, crest[1] + 2.2];
        if (context.placement.claim(rectAround(bench, 1, 0.4), { borderMargin: 0.3 }))
            addParkBench(context, { position: bench, turns: 0, pose: askew(random, 0.15) }, 1.7);
        context.addSight(crest, 3, 'tender');
        addDoorRing(context);
    },
};

/** The bare chalk of a lane along `way`, lying on the ground however it dips. */
const drawLane = (context: ChunkContext, way: readonly Vec2[]): void => {
    const half = 0.55;
    for (let index = 0; index + 1 < way.length; index++) {
        const [from, to] = [way[index], way[index + 1]];
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        if (length < 0.1) continue;

        const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
        const at = (along: number, side: number): [number, number, number] => {
            const [x, z] = [from[0] + dx * along - dz * side, from[1] + dz * along + dx * side];
            return [x, context.groundHeight([x, z]) + 0.03, z];
        };
        const steps = Math.ceil(length / 0.6);
        for (let step = 0; step < steps; step++) {
            const [a, b] = [(step * length) / steps, ((step + 1) * length) / steps];
            context.mesh.quad('gravel', [at(a, -half), at(b, -half), at(b, half), at(a, half)], [0, 1, 0]);
        }
    }
};

/** A hollow way worn deep between two hills, hedged on both banks, so that nothing shows until a bend is rounded. */
const hollowWay: Archetype = {
    zone: 'downs',
    label: 'Hollow way',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const hub = spotOf(context, 3);
        const ways = waysTo(context, hub, 4);
        const hills = [0, 1, 2, 3].map((index) =>
            mound([index % 2 ? size - 4 : 4, index < 2 ? 4 : size - 4], random.range(4.5, 6), random.range(0.9, 1.7)),
        );
        shapeGround(context, [...hills, sunkAlong(ways, 1, 1.1, 3.2)], [0.4, 3.2]);
        const clear = (point: Vec2, reach: number) => ways.every((way) => distanceToPath(way, ...point) >= reach);
        for (const way of ways) drawLane(context, way);
        // A hedge along the lip of each bank, grown together, leaving every lane clear.
        for (const way of ways)
            for (let index = 0; index + 1 < way.length; index++) {
                const [from, to] = [way[index], way[index + 1]];
                const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
                const [nx, nz] = [(from[1] - to[1]) / (length || 1), (to[0] - from[0]) / (length || 1)];
                for (let at = 0.4; at < length; at += 1.15)
                    for (const side of [-1, 1]) {
                        const point: Vec2 = [
                            from[0] + ((to[0] - from[0]) * at) / length + nx * side * 2.1,
                            from[1] + ((to[1] - from[1]) * at) / length + nz * side * 2.1,
                        ];
                        if (!clear(point, 1.75)) continue;
                        if (!context.placement.claim(rectAround(point, 0.5), { borderMargin: 0.8 })) continue;

                        const height = random.range(0.6, 1.1);
                        addLeafClump(
                            context,
                            'clippedHedge',
                            [point[0], context.groundHeight(point) + height * 0.6, point[1]],
                            { radii: [0.8, height, 0.8], roughness: 0.35, detail: 1 },
                        );
                        context.addCircleCollider(point, 0.55);
                    }
            }
        addDoorRing(context);
    },
};

/** An old drystone fold, two walls one inside the other with their gaps turned apart, and at its heart a bed made up. */
const sheepFold: Archetype = {
    zone: 'downs',
    label: 'Sheepfold',
    weight: 1.2,
    build: (context) => {
        const { random, mesh } = context;
        const centre = spotOf(context, 0.5);
        rollHills(context, centre, random.range(0.8, 1.4));
        context.placement.reserve(rectAround(centre, 6.4));
        const turn = random.range(0, Math.PI * 2);
        for (const [radius, gapAt] of [
            [5.8, turn],
            [3.2, turn + Math.PI],
        ]) {
            const stones = Math.round(radius * 12);
            for (let stone = 0; stone < stones; stone++) {
                const angle = (stone / stones) * Math.PI * 2;
                if (Math.abs(Math.atan2(Math.sin(angle - gapAt), Math.cos(angle - gapAt))) < 1.1 / radius) continue;

                const at: Vec2 = [centre[0] + Math.cos(angle) * radius, centre[1] + Math.sin(angle) * radius];
                const ground = context.groundHeight(at);
                // Laid dry: rough stones course on course, none true to the next, and a row on edge along the top.
                let up = ground - 0.1;
                for (let course = 0; course < 4; course++) {
                    const height = random.range(0.2, 0.34);
                    mesh.orientedBox(
                        'fieldStone',
                        [at[0] + random.range(-0.05, 0.05), up + height / 2, at[1] + random.range(-0.05, 0.05)],
                        [random.range(0.36, 0.5), height, random.range(0.42, 0.66)],
                        [random.range(-0.08, 0.08), -angle + random.range(-0.2, 0.2), random.range(-0.08, 0.08)],
                    );
                    up += height - 0.015;
                }
                mesh.orientedBox(
                    'fieldStone',
                    [at[0], up + 0.1, at[1]],
                    [0.3, 0.26, 0.18],
                    [0, -angle, random.range(-0.3, 0.3)],
                );
                context.addCircleCollider(at, 0.3);
            }
        }
        addBed(context, { position: centre, turns: randomTurns(random) }, 'linen');
        context.addSight(centre, 1.5, 'tender');
    },
};

/**
 * Two rows of iron beds running over the hill as far as it goes, every one made but one, and a way between them. By that
 * one a lamp has been left on.
 */
const bedsOverHill: Archetype = {
    zone: 'downs',
    label: 'Beds over the hill',
    weight: 1.6,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        rollHills(context, frame.point(middle, middle), random.range(1.6, 2.2));
        addDoorRing(context);
        const slept = random.integer(1, 4);
        const lampSide = random.pick([-1, 1]);
        for (let place = 0; place < 6; place++)
            for (const side of [-1, 1] as const) {
                const along = ((place + 0.5) * size) / 6;
                const position = frame.point(along, middle + side * 2.1);
                const turns = frame.facingAcross(side === -1 ? 1 : -1);
                if (!context.placement.claim(footprintOf({ position, turns }, [1.1, 2.2]), { borderMargin: 0 }))
                    continue;

                const lampBeside = place === slept && side === lampSide;
                if (lampBeside) addIronBed(context, { position, turns, decay: 'whole' }, 'metalPaint');
                else addIronBed(context, { position, turns, decay: 'whole' }, 'metalPaint', 'linen');
                if (!lampBeside) continue;

                const table = frame.point(along + 0.85, middle + side * 2.9);
                const ground = context.groundHeight(table);
                mesh.box(
                    'plankOld',
                    [table[0] - 0.2, ground - 0.1, table[1] - 0.2],
                    [table[0] + 0.2, ground + 0.55, table[1] + 0.2],
                );
                mesh.taperedTube(
                    'metalPaint',
                    [table[0], ground + 0.55, table[1]],
                    [table[0], ground + 0.8, table[1]],
                    [0.05, 0.012],
                    8,
                );
                mesh.cylinder('lampWindow', table, 0.15, [ground + 0.78, ground + 0.98], {
                    topRadius: 0.09,
                    segments: 12,
                });
            }
        context.addSight([middle, middle], 3, 'wondrous');
    },
};

/** A mown slope of hay: ricks and cones and bales standing on it in the long light. */
const hayField: Archetype = {
    zone: 'downs',
    label: 'Hay field',
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        rollHills(context, spotOf(context, 3), random.range(1, 2));
        addDoorRing(context);
        for (let rick = random.integer(4, 7); rick > 0; rick--) {
            const radius = random.range(0.9, 1.4);
            const at = freeSpot(context, radius * 1.3, 2);
            if (at) addHaystack(context, anyWay(random, at), radius);
        }
        for (let group = random.integer(1, 3); group > 0; group--) {
            const at = freeSpot(context, 1.6, 2.5);
            if (at) addHayBales(context, anyWay(random, at));
        }
        beastAmong(context, 0.12);
    },
};

/**
 * An orchard: fruit trees in rows pruned low, grass trodden between them, crates and fallen fruit under
 * the branches, a haystack at one end. Some rows are bare.
 */
const orchard: Archetype = {
    zone: 'downs',
    label: 'Orchard',
    weight: 2.4,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        rollHills(context, spotOf(context, 3), random.range(0.6, 1.4));
        layTrails(context, spotOf(context, 2.5), 0.9);
        const spacing = random.range(3.2, 4.2);
        const kind: FruitKind = random.pick(['apple', 'apple', 'pear', 'plum']);
        for (let across = 1.8 + random.range(0, 0.6); across < size - 1.2; across += spacing) {
            const bareRow = random.chance(0.12);
            for (let along = 1.6 + random.range(0, 0.6); along < size - 1.2; along += spacing) {
                const position = frame.point(along + random.range(-0.25, 0.25), across + random.range(-0.25, 0.25));
                if (random.chance(0.1) || !context.placement.claim(rectAround(position, 0.7), { borderMargin: 0.3 }))
                    continue;

                addFruitTree(
                    context,
                    { position, turns: randomTurns(random), pose: askew(random, Math.PI, 0.04) },
                    bareRow || random.chance(0.08) || standsBare(context, position) ? 'bare' : kind,
                );
            }
        }
        for (let each = random.integer(1, 3); each > 0; each--) {
            const at = freeSpot(context, 0.8, 2);
            if (at) addWheelbarrow(context, anyWay(random, at));
        }
        const stack = freeSpot(context, 1.6, 2.5);
        if (stack && random.chance(0.6)) addHaystack(context, anyWay(random, stack), random.range(0.9, 1.3));
        beastAmong(context, 0.1);
    },
};

export const downsArchetypes = {
    rollingDowns,
    windowHill,
    deskOnHill,
    loneTree,
    hollowWay,
    sheepFold,
    hayField,
    bedsOverHill,
    orchard,
} satisfies Record<string, Archetype>;
