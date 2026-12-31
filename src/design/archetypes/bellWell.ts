import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { circlePoints } from '../../construction/elements/rotunda';
import { addRoundWellStair } from '../../construction/elements/roundWell';
import { sideAngle } from '../../construction/elements/windingShaft';
import { addCandleLedge, drawCandle } from '../../construction/props/catacombProps';
import { polar, yawTo } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { candleBurns, edgeWallPoints, hangLedges } from './catacombKit';
import { layTrails } from './recipes';

/** The well's measures: its radius, the open eye its stair leaves, how high the room round it is, and how far its stair falls in one turn. */
const well = { radius: 4.7, eye: 3.3, ceiling: 5.6, fallPerTurn: 9 } as const;

/** The iron hoops the bells hang from, by their radii, how far apart the bells hang along them, and how far under the ceiling. */
const hoops = { radii: [0.45, 0.95, 1.45, 1.95, 2.45], apart: 0.62, drop: 0.7 } as const;

/** The round tomb every cord goes down into. */
const tomb = { radius: 2.75, height: 0.62 } as const;

/**
 * One bell no bigger than a hand under its hoop, rocking where it `isRung`, and the cord tied to it, down to a hole in the lid
 * of the tomb.
 */
const hangBell = ({ mesh, random }: ChunkContext, [x, y, z]: Vec3, lid: number, isRung: boolean): void => {
    const [low, size] = [y - random.range(0.05, 0.3), random.pick([1.2, 1.45, 1.7])];
    const drawBell = () => {
        mesh.tube('metalDark', [x, low, z], [x, y, z], 0.006, 3);
        mesh.cylinder('brass', [x, z], 0.065 * size, [low - 0.12 * size, low], {
            segments: 7,
            topRadius: 0.026 * size,
        });
    };
    if (isRung)
        mesh.driven({ kind: 'rock', pivot: [x, y, z], axis: [1, 0, 0], angle: 0.3, rate: 0.8, phase: 0 }, drawBell);
    else drawBell();
    mesh.tube('bellCord', [x, lid, z], [x, low - 0.1 * size, z], 0.0065, 3);
    mesh.disc('inkBlack', [x, z], [0, 0.035], lid + 0.004);
};

/** A bell for everyone in the tomb, on a cord down to their hand. One of them is ringing. */
const hangBells = (context: ChunkContext, center: Vec2, lid: number): void => {
    const { mesh, random, ceilingHeight } = context;
    const iron = ceilingHeight - hoops.drop;
    const spots = hoops.radii.flatMap((radius, ring) => {
        const count = Math.round((Math.PI * 2 * radius) / hoops.apart);
        return Array.from(
            { length: count },
            (_, index): Vec2 => polar(center, ((index + (ring % 2) / 2) / count) * Math.PI * 2, radius),
        );
    });
    const rung = random.integer(6, spots.length - 1);
    for (const [index, [x, z]] of spots.entries()) hangBell(context, [x, iron, z], lid, index === rung);
    for (const radius of hoops.radii) mesh.torus('metalDark', [center[0], iron, center[1]], radius, 0.018);
    for (let spoke = 0; spoke < 4; spoke++) {
        const angle = (spoke / 4) * Math.PI;
        const ends = [polar(center, angle, 2.6), polar(center, angle + Math.PI, 2.6)] as const;
        const [from, to] = ends;
        mesh.tube('metalDark', [from[0], iron + 0.03, from[1]], [to[0], iron + 0.03, to[1]], 0.022, 5);
        for (const [x, z] of ends) {
            mesh.tube('metalDark', [x, iron, z], [x, ceilingHeight, z], 0.014, 4);
            const [candleX, candleZ] = polar([x, z], Math.atan2(z - center[1], x - center[0]), 0.12);
            mesh.cylinder('metalDark', [candleX, candleZ], 0.07, [iron, iron + 0.03], { segments: 8 });
            drawCandle(context, [candleX, iron + 0.03, candleZ], 'glows', random.range(0.08, 0.2));
        }
    }
    const [x, z] = center;
    context.addLight([x, iron - 0.9, z], { color: 0xffb35c, candela: 27, behavior: fireLight });
};

/** The tomb at the bottom of the well: a drum of stone as wide as the eye, its lid pierced for the cords, candles round its rim. */
const layTomb = (context: ChunkContext, center: Vec2, foot: number): number => {
    const { mesh, random } = context;
    const { radius, height } = tomb;
    const lid = foot + height;
    mesh.cylinder('cryptStone', center, radius, [foot, lid - 0.14], { segments: 40 });
    mesh.cylinder('cryptStone', center, radius + 0.12, [lid - 0.14, lid], { segments: 40 });
    context.addCircleCollider(center, radius + 0.12, { bottom: foot, top: lid });
    for (let candle = 0; candle < 14; candle++) {
        const [x, z] = polar(center, (candle / 14) * Math.PI * 2 + random.range(-0.12, 0.12), radius - 0.02);
        drawCandle(context, [x, lid, z], candle % 3 ? 'glows' : candle === 0, random.range(0.06, 0.24));
    }
    return lid;
};

/** Ledges of candles down the wall of the well beside the stair, every few metres as far as it goes. */
const lightWell = (context: ChunkContext, center: Vec2, depth: number): void => {
    const first = context.random.range(0, Math.PI * 2);
    for (let ledge = 0; ledge * 3 + 2.6 < depth; ledge++) {
        const angle = first + ledge * 2.4;
        const at = polar(center, angle, well.radius);
        const pose = { yaw: yawTo(at, center) };
        context.withFrame({ position: at, turns: 0, elevation: -ledge * 3 - 0.6, pose }, () =>
            addCandleLedge(
                context,
                { position: [0, 0], turns: 0 },
                ledge % 2 === 1 && candleBurns(context, at, 0.9),
                0.3,
            ),
        );
    }
};

/**
 * The bell well: everybody in one round tomb at the bottom of a well, and for each of them a cord, tied to their hand and
 * run up the whole height of it to a small brass bell under the roof, in case there had been a mistake. The stair winds down
 * round the cords. One of the bells is moving.
 */
const bellWell: Archetype = {
    zone: 'catacombs',
    label: 'Bell well',
    weight: 0.5,
    takesStairs: false,
    holdsOddities: false,
    descender: { weight: 3, drops: [4.5, 27] },
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(well.ceiling);
        const center: Vec2 = [size / 2, size / 2];
        const { radius, eye, fallPerTurn } = well;
        layTrails(context, [size / 2, size / 2 - radius - 1], 0.9);
        const { depth, descent } = addDescendingShaft(context, rectAround(center, radius), {
            fallback: random.pick([9, 13.5]),
            wall: 'cryptStone',
            floor: 'cryptFlags',
            round: circlePoints(center, radius, 48),
        });
        addRoundWellStair(context, {
            center,
            radius,
            eye,
            depth,
            fallPerTurn,
            below: descent && sideAngle[descent.side],
            material: 'cryptStone',
            guard: { style: 'railing', material: 'metalDark', height: 0.95 },
        });
        hangBells(context, center, layTomb(context, center, -depth));
        lightWell(context, center, depth);
        hangLedges(context, edgeWallPoints(context, 3.5), 1.4, 0.6);
        context.addSight(center, eye, 'sombre');
    },
};

export const bellWellArchetypes = { bellWell } satisfies Record<string, Archetype>;
