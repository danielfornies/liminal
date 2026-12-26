import type { ChunkContext } from '../../construction/ChunkContext';
import { addPool } from '../../construction/elements/pool';
import { addArcade } from '../../construction/elements/vaults';
import { signedArea } from '../../construction/MeshBatcher';
import { addTree } from '../../construction/props/forestProps';
import { addYew } from '../../construction/props/graveProps';
import { addOfficeChair, addTypingDesk } from '../../construction/props/officeProps';
import { addBench, addLounger } from '../../construction/props/spaProps';
import { addFrostBoulder } from '../../construction/props/winterProps';
import { rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { examField, paperDrift } from './courtDrifts';
import { gardenDepartment, stormChannel } from './courtGrounds';
import { type Court, courtOf, courtRunsOn } from './courtKit';
import { lakeCourt, skyCourt } from './courtLake';
import { clubYard, openDeck } from './courtYards';
import { addHugePiece } from './galleryPieces';
import { turnsToward } from './recipes';

/**
 * The courts: the open middle of a building, four rooms of the plan square, each holding one thing alone. The building's
 * own fronts look down on it from all sides (`elements/courtFacades.ts`).
 */

/** The squares of the hopscotch: how far from the middle the first lies and the last, between turns, and each to the next. */
const hopscotch = { outer: 12.6, inner: 1.9, turn: 1.75, step: 0.66, half: 0.28, line: 0.05 } as const;

/** The middle and heading of every square of a hopscotch that winds in to its middle, in metres from there. */
const hopscotchSquares = (start: number, hand: 1 | -1): { at: Vec2; angle: number; pair: boolean }[] => {
    const { outer, inner, turn, step } = hopscotch;
    const squares: { at: Vec2; angle: number; pair: boolean }[] = [];
    let angle = start;
    for (let radius = outer; radius > inner; ) {
        squares.push({
            at: [Math.cos(angle) * radius, Math.sin(angle) * radius],
            angle: angle + (hand * Math.PI) / 2,
            pair: squares.length % 3 === 2,
        });
        const by = step / radius;
        angle += by * hand;
        radius -= (turn * by) / (Math.PI * 2);
    }
    return squares;
};

/** One square's four lines, painted on the ground. */
const paintSquare = ({ mesh }: ChunkContext, [x, z]: Vec2, angle: number): void => {
    const { half, line } = hopscotch;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const point = (along: number, across: number): Vec3 => [
        x + cos * along - sin * across,
        0.012,
        z + sin * along + cos * across,
    ];
    const bar = ([a0, a1]: Vec2, [c0, c1]: Vec2) =>
        mesh.quad('roadPaint', [point(a0, c0), point(a1, c0), point(a1, c1), point(a0, c1)], [0, 1, 0]);
    for (const edge of [-half, half - line]) {
        bar([-half, half], [edge, edge + line]);
        bar([edge, edge + line], [-half + line, half - line]);
    }
};

/**
 * A school's playground, and all there is to it one hopscotch: it starts by the wall and winds round and round the whole
 * yard, some four hundred squares, in to the middle, where somebody has left the ball.
 */
const schoolYard: Archetype = {
    zone: 'courtyard',
    label: 'Playground',
    weight: 1,
    courtOf: ['school'],
    build: (context) => {
        const { size, mesh } = context;
        context.finishIn({ floor: 'parkingTerrazzo' });
        context.standAlone();
        const { middle, shared, first, point } = courtOf(context);
        const isOurs = ([x, z]: Vec2) => x >= 0 && x < size && z >= 0 && z < size;
        for (const { at, angle, pair } of hopscotchSquares(shared.range(0, Math.PI * 2), shared.pick([1, -1]))) {
            const beside: Vec2 = [-Math.sin(angle) * hopscotch.half, Math.cos(angle) * hopscotch.half];
            for (const hand of pair ? [-1, 1] : [0]) {
                const square: Vec2 = [middle[0] + at[0] + beside[0] * hand, middle[1] + at[1] + beside[1] * hand];
                if (isOurs(square)) paintSquare(context, square, angle);
            }
        }
        if (!first) return;

        const [x, z] = point(size - 0.4, size - 0.4);
        mesh.sphere('plasticRed', [x, 0.12, z], 0.12, 12);
        context.addSight([x, z], 1);
    },
};

/** The walk of a cloister, in metres: how deep it is, how high its arches spring and its roof hangs on either side. */
const walk = { deep: 3.7, spring: 2.5, eaves: 4.1, ridge: 5.2, bays: 4 } as const;

/** The lean-to roof over both arms of the walk, mitred where they meet. */
const roofWalk = ({ mesh, size }: ChunkContext, { point }: Court): void => {
    const { deep, eaves, ridge } = walk;
    const edge = deep - 0.5;
    const at = (u: number, v: number, height: number): Vec3 => {
        const [x, z] = point(u, v);
        return [x, height, z];
    };
    const arms = [
        [at(0, 0, ridge), at(size, 0, ridge), at(size, edge, eaves), at(edge, edge, eaves)],
        [at(0, 0, ridge), at(0, size, ridge), at(edge, size, eaves), at(edge, edge, eaves)],
    ] satisfies [Vec3, Vec3, Vec3, Vec3][];
    for (const corners of arms) {
        const [inX, inZ] = [corners[3][0] - corners[0][0], corners[3][2] - corners[0][2]];
        const isAlongX = corners[0][2] === corners[1][2];
        const [nx, nz] = isAlongX ? [0, Math.sign(inZ)] : [Math.sign(inX), 0];
        mesh.quad('slate', corners, [nx * 0.3, 0.95, nz * 0.3]);
        const under = corners.map(([x, y, z]): Vec3 => [x, y - 0.12, z]) as [Vec3, Vec3, Vec3, Vec3];
        mesh.quad('plankOld', under, [-nx * 0.3, -0.95, -nz * 0.3]);
    }
    for (let along = edge + 0.4; along < size; along += 1.55)
        for (const [from, to] of [
            [at(along, 0.02, ridge - 0.17), at(along, edge, eaves - 0.17)],
            [at(0.02, along, ridge - 0.17), at(edge, along, eaves - 0.17)],
        ] satisfies [Vec3, Vec3][])
            mesh.tube('charredWood', from, to, 0.06, 4);
};

/**
 * A quarter of a cloister: a walk under round arches along the two walls it has, a lean-to roof over it, and the garth in
 * the middle, grass between two paths that cross. One old tree has the whole of it.
 */
const cloisterGarth: Archetype = {
    zone: 'courtyard',
    label: 'Cloister',
    weight: 1,
    courtOf: ['cathedral'],
    build: (context) => {
        const { size, mesh } = context;
        context.finishIn({ floor: 'gothicFloor', wallLower: 'gothicStone', wallUpper: 'gothicStone' });
        context.standFronts(15.5);
        context.standAlone();
        const court = courtOf(context);
        const { point, rect, first } = court;
        const { deep, spring, eaves, bays } = walk;
        const arches = {
            bays,
            springHeight: spring,
            top: eaves + 0.24,
            thickness: 0.5,
            pierWidth: 0.55,
            material: 'gothicStone',
        } as const;
        const corner = point(deep, deep);
        addArcade(context, corner, point(size, deep), arches);
        addArcade(context, corner, point(deep, size), arches);
        roofWalk(context, court);

        const path = 1.2;
        const garth = rect([deep + 0.9, size - path], [deep + 0.9, size - path]);
        mesh.level('grass', garth, 0.015);
        if (!first) return;

        const tree = point(size - path - 3.8, size - path - 3.8);
        context.placement.claim(rectAround(tree, 1));
        addTree(context, { position: tree, turns: 0 }, { kind: 'ancient', height: 8.5, girth: 0.62 });
        context.addSight(tree, 3);
    },
};

/** Four pools alike in the middle of a hotel, lit from under the water, with one lounger to each, all turned the same way. */
const poolCourt: Archetype = {
    zone: 'courtyard',
    label: 'Pool court',
    weight: 1,
    courtOf: ['hotel'],
    build: (context) => {
        const { size } = context;
        context.finishIn({ floor: 'gardenFlags' });
        context.standFronts(10.4);
        context.standAlone();
        const { rect, point, shared } = courtOf(context);
        const pool = rect([4.4, size - 1.7], [4.4, size - 1.7]);
        addPool(context, pool, { depth: 1.4, underwaterLights: true, oneOfMany: true, finish: { water: 'coldWater' } });
        const at = point(size - 6, 2.9);
        const spot = rectAround(at, 1.05);
        if (!context.placement.claim(spot)) return;

        addLounger(context, { position: at, turns: turnsToward(shared.pick([[1, 0] as Vec2, [-1, 0] as Vec2])) });
    },
};

/** The rings of box hedge in a quarter of a parterre: how far in each lies, and which of its sides are cut by a way in. */
const hedge = { height: 0.62, thick: 0.55, rings: [3.6, 5.7], gap: 0.95 } as const;

/** One ring of clipped box, a gap in the middle of two sides facing each other. */
const plantRing = (context: ChunkContext, { rect }: Court, inset: number, cut: 'u' | 'v'): void => {
    const { thick, height, gap } = hedge;
    const [near, far] = [inset, context.size - (inset - 1.6)];
    const middle = (near + far) / 2;
    const runs = (isCut: boolean): Vec2[] =>
        isCut
            ? [
                  [near, middle - gap],
                  [middle + gap, far],
              ]
            : [[near, far]];
    const hedges: Rect[] = [near, far - thick].flatMap((at) => [
        ...runs(cut === 'u').map((run) => rect(run, [at, at + thick])),
        ...runs(cut === 'v').map((run) => rect([at, at + thick], run)),
    ]);
    for (const row of hedges) {
        context.mesh.box('clippedHedge', [row.x0, 0, row.z0], [row.x1, height, row.z1], ['bottom']);
        context.addBoxCollider(row, { top: height });
        context.placement.reserve(row);
    }
};

/** A palace's garden, clipped: box hedges in rings, one inside the other, a cone of yew in each, and every quarter the mirror of the next. */
const parterre: Archetype = {
    zone: 'courtyard',
    label: 'Parterre',
    weight: 1,
    courtOf: ['palace'],
    build: (context) => {
        const { size } = context;
        context.finishIn({ floor: 'gravel' });
        context.standFronts(10.8);
        context.standAlone();
        const court = courtOf(context);
        for (const [index, inset] of hedge.rings.entries()) plantRing(context, court, inset, index % 2 ? 'v' : 'u');
        const heart = court.point((size + 1.6) / 2, (size + 1.6) / 2);
        context.placement.reserve(rectAround(heart, 0.8));
        addYew(context, { position: heart, turns: 0 }, { height: 3.4, kind: 'cone' });
    },
};

/** Raked gravel between blank white walls, one great piece on it, and one bench across the court to look at it from. */
const courtPiece: Archetype = {
    zone: 'courtyard',
    label: 'Sculpture court',
    weight: 1,
    courtOf: ['gallery'],
    build: (context) => {
        const { size } = context;
        context.finishIn({ floor: 'rakedGravelLoose', wallLower: 'galleryWhite', wallUpper: 'galleryWhite' });
        context.standFronts(7.6);
        context.standAlone();
        const { first, point, inward } = courtOf(context);
        if (first) {
            addHugePiece(context, 'modern');
            return;
        }
        const isAcross = inward.join('') === 'wn';
        const at = point(size - 2.4, size - 2.4);
        if (!isAcross || !context.placement.claim(rectAround(at, 1))) return;

        addBench(context, { position: at, turns: turnsToward([-1, 0]) });
    },
};

/** A lawn in the middle of the offices, mown square, and one desk on it with the chair pushed back and its lamp on. */
const deskCourt: Archetype = {
    zone: 'courtyard',
    label: 'Desk on the lawn',
    weight: 1,
    courtOf: ['office'],
    build: (context) => {
        const { size, mesh } = context;
        context.finishIn({ floor: 'concrete' });
        context.standFronts(14.4);
        context.standAlone();
        const { rect, point, first } = courtOf(context);
        const lawn = rect([4.2, size], [4.2, size]);
        mesh.box('grass', [lawn.x0, 0, lawn.z0], [lawn.x1, 0.05, lawn.z1], ['bottom']);
        context.addFloorRegion(lawn, 0.05);
        if (!first) return;

        const desk = point(size - 1.6, size - 1.6);
        context.placement.claim(rectOf(desk[0] - 1, desk[1] - 1.4, desk[0] + 1, desk[1] + 1));
        context.withFrame({ position: [0, 0], turns: 0, elevation: 0.05 }, () => {
            addTypingDesk(context, { position: desk, turns: 0 });
            addOfficeChair(context, { position: [desk[0] + 0.35, desk[1] - 0.95], turns: 0 });
        });
        context.addLight([desk[0], 1.5, desk[1]], { color: 0xffe2b0, candela: 14, behavior: { kind: 'steady' } });
        context.addSight(desk, 2);
    },
};

/** The open-air bath: how far its bank lies from the walls, how deep it is, and how far the bank wanders. */
const bath = { bank: 3.7, depth: 0.8, wander: 0.4 } as const;

/** The bank of a quarter of the bath, whose water reaches as far as `ends`, from one of them round to the other. */
const bankOf = ({ random }: ChunkContext, { point }: Court, [endU, endV]: Vec2): Vec2[] => {
    const { bank, wander } = bath;
    const round = 2.6;
    const legs = 9;
    const straight = (end: number) =>
        Array.from({ length: legs }, (_, index) => end - (index * (end - bank - round)) / legs);
    const turn = Array.from({ length: 7 }, (_, index) => (index / 6) * (Math.PI / 2));
    const line: Vec2[] = [
        ...straight(endU).map((u): Vec2 => [u, bank]),
        ...turn.map((angle): Vec2 => [bank + round * (1 - Math.sin(angle)), bank + round * (1 - Math.cos(angle))]),
        ...straight(endV)
            .reverse()
            .map((v): Vec2 => [bank, v]),
    ];
    // Its ends lie on the border, where the next quarter's bank takes over.
    return line.map(([u, v], index) => {
        const isEnd = index === 0 || index === line.length - 1;
        const by = isEnd ? 0 : random.range(-wander, wander);
        return point(u + by * 0.5, v + by);
    });
};

/** A quarter of the bath, sunk in the flags: its bank, its bed, and its water, which runs on into the next quarters. */
const layBath = (context: ChunkContext, { point, rect, inward }: Court, bank: readonly Vec2[], ends: Vec2): void => {
    const { mesh } = context;
    const { depth } = bath;
    const [endU, endV] = ends;
    const lip = bath.bank - 1.2;
    const hole = rect([lip, endU], [lip, endV]);
    context.floorHoles.push(hole);
    context.placement.reserve(hole);
    mesh.polygon('gardenFlags', [point(lip, lip), point(endU, lip), ...bank, point(lip, endV)], 0, 'up');

    const outline = [...bank, point(endU, endV)];
    const facing = signedArea(outline) > 0 ? 1 : -1;
    mesh.wall('frostRockBlack', bank, [-depth, 0.04], facing, { smooth: true });
    for (const [index, foot] of [bank[0], bank[bank.length - 1]].entries()) {
        const side = inward[index];
        if (courtRunsOn(context, side)) context.hollowThrough.add(side);
        else {
            const closed = index ? [foot, point(endU, endV)] : [point(endU, endV), foot];
            mesh.wall('frostRockBlack', closed, [-depth, 0], facing);
        }
    }
    mesh.polygon('gravel', outline, -depth, 'up');
    mesh.polygon('hotSpringWater', outline, worldConfig.waterLevel, 'up');
    context.addFloorPolygon(
        outline.map(([x, z]): Vec3 => [x, -depth, z]),
        true,
    );
};

/**
 * One hot bath the size of the whole court, black rock along its bank and its water smoking up past the lit windows, and a
 * rock in the middle to hold on to.
 */
const springCourt: Archetype = {
    zone: 'courtyard',
    label: 'Bath under the sky',
    weight: 1,
    courtOf: ['spa', 'nightPools'],
    build: (context) => {
        const { size, random } = context;
        context.finishIn({ floor: 'gardenFlags' });
        context.standFronts(9.6);
        context.standAlone();
        const court = courtOf(context);
        const { first, point, inward } = court;
        const [endU, endV] = inward.map((side) => (courtRunsOn(context, side) ? size : size - bath.bank));
        const bank = bankOf(context, court, [endU, endV]);
        layBath(context, court, bank, [endU, endV]);
        for (const [index, at] of bank.entries()) {
            if (index % 4 === 1 || index === 0 || index === bank.length - 1) continue;

            addFrostBoulder(context, at, random.range(0.2, 0.34), 'frostRockBlack');
        }
        if (!first) return;

        const rock = point(endU - 2, endV - 2.4);
        addFrostBoulder(context, rock, 1.35, 'frostRockBlack');
        context.addLight([rock[0], 0.6, rock[1]], {
            color: 0x58c8c0,
            candela: 9,
            behavior: { kind: 'pulse', periodSeconds: 11, minimum: 0.7 },
        });
        context.addSight(rock, 3, 'tender');
    },
};

export const courtArchetypes = {
    schoolYard,
    cloisterGarth,
    poolCourt,
    parterre,
    courtPiece,
    deskCourt,
    springCourt,
    lakeCourt,
    skyCourt,
    openDeck,
    clubYard,
    gardenDepartment,
    stormChannel,
    examField,
    paperDrift,
} satisfies Record<string, Archetype>;
