import { Matrix4, PlaneGeometry } from 'three';
import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import { polar } from '../../construction/elements/organic';
import { addCandelabra } from '../../construction/props/catacombProps';
import { drawMoltenFigure, type FigurePose } from '../../construction/props/figures';
import { valueNoise } from '../../construction/sculpt/sdf';
import { smoothstep } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { candleBurns, edgeWallPoints, hangLedges, strewRubble } from './catacombKit';
import { layTrails, randomTurns } from './recipes';

/** The hill: how high it stands, how far it reaches, and how tall the steps are that the wax set in, in metres. */
const hill = { high: 3.9, reach: 3.3, step: 0.52 } as const;

/**
 * How high the wax stands at a point of the hill `seed` made. It climbs to the middle in steps, no two at a level, their
 * edges running out in tongues where it flowed and set.
 */
const waxAt = (seed: number, x: number, z: number): number => {
    const shift = seed % 97;
    const angle = Math.atan2(z, x);
    const tongues =
        0.22 * valueNoise(Math.cos(angle) * 1.6 + shift, Math.sin(angle) * 1.6, 3) +
        0.1 * valueNoise(Math.cos(angle) * 5 + shift, Math.sin(angle) * 5, 9);
    const out = Math.hypot(x, z) / (hill.reach * (0.86 + tongues));
    if (out >= 1) return 0;

    const climb = hill.high * (1 - out) ** 0.82 + 0.42 * valueNoise(x * 0.9 + shift, 1, z * 0.9) * (1 - out);
    const level = Math.max(0, climb) / hill.step;
    const tread = Math.floor(level);
    // Runnels down each riser, between one tear of wax and the next.
    const runnel = 0.09 * Math.sin(angle * 46 + 3 * valueNoise(x * 2, tread, z * 2));
    return hill.step * (tread + smoothstep(0.02, 0.5, level - tread + runnel) * 0.94 + 0.06 * (level - tread));
};

/** The hill as one skin of wax, from its top out to where it runs onto the floor. */
const drawWax = (context: ChunkContext, seed: number): void => {
    const [rounds, spokes] = [44, 84];
    const skin = new PlaneGeometry(1, 1, spokes, rounds);
    const position = skin.attributes.position;
    for (let index = 0; index < position.count; index++) {
        const [spoke, round] = [index % (spokes + 1), Math.floor(index / (spokes + 1))];
        const angle = -((spoke % spokes) / spokes) * Math.PI * 2;
        // Out to where the pool it ran into ends, its last ring sunk under the floor.
        const pool = hill.reach * (1.04 + 0.2 * valueNoise(Math.cos(angle) * 2.4 + seed / 7, Math.sin(angle) * 2.4, 5));
        const [x, z] = polar([0, 0], angle, (round / rounds) * pool);
        position.setXYZ(index, x, round === rounds ? -0.05 : waxAt(seed, x, z) + 0.012, z);
    }
    skin.computeVertexNormals();
    context.mesh.geometry('candleWax', skin, new Matrix4(), 'planar');
};

/** The candles standing in the wax wherever it set level, all but a few of them burning. */
const standCandles = (context: ChunkContext, seed: number): void => {
    const { mesh, random } = context;
    const flames: Vec3[] = [];
    const level = ([x, z]: Vec2): boolean =>
        Math.abs(waxAt(seed, x + 0.06, z) - waxAt(seed, x - 0.06, z)) < 0.05 &&
        Math.abs(waxAt(seed, x, z + 0.06) - waxAt(seed, x, z - 0.06)) < 0.05;
    for (let attempt = 0; attempt < 900; attempt++) {
        const foot = polar([0, 0], random.range(0, Math.PI * 2), hill.reach * Math.sqrt(random.range(0.01, 0.95)));
        const tall = random.range(0.05, 0.34) * random.range(0.5, 1);
        const bottom = waxAt(seed, ...foot);
        if (bottom < 0.2 || !level(foot)) continue;

        mesh.cylinder('candleWax', foot, 0.022, [bottom - 0.03, bottom + tall], { segments: 5, topRadius: 0.018 });
        if (random.chance(0.88)) flames.push([foot[0], bottom + tall, foot[1]]);
    }
    addGlow(context, 'nakedFlame', { behavior: { kind: 'fire' } }, (slot) => {
        for (const foot of flames) mesh.flame(slot, foot, random.range(0.09, 0.13), 8);
    });
};

/** Who is in the wax: how they hold themselves, how far out from the middle, and how far round. */
const settled: { pose: FigurePose; out: number; round: number }[] = [
    { pose: 'clawingUp', out: 2.05, round: 0.4 },
    { pose: 'coveringEyes', out: 1.35, round: 2.7 },
    { pose: 'reaching', out: 1.9, round: 4.6 },
];

/** The people in the hill, sunk in it to the thighs and facing out, and one at its top with nothing above them but smoke. */
const drawPeople = (context: ChunkContext, seed: number, start: number): void => {
    const { mesh } = context;
    for (const { pose, out, round } of settled) {
        const angle = start + round;
        const position = polar([0, 0], angle, out);
        mesh.withFrame(
            { position, turns: 0, pose: { yaw: Math.PI / 2 - angle } },
            () => drawMoltenFigure(mesh, pose, 'candleWax'),
            waxAt(seed, ...position) - 0.62,
        );
    }
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { yaw: start } },
        () => drawMoltenFigure(mesh, 'armsOpen', 'candleWax'),
        waxAt(seed, 0, 0) - 0.7,
    );
};

/**
 * A hill of candle wax twice as high as anyone, burnt down over centuries onto what they were lit for, with a couple of
 * hundred candles alight on it. Go round it and there are people in it, set where they stood.
 */
const waxHill: Archetype = {
    zone: 'catacombs',
    label: 'Hill of candles',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(6.6);
        const hub: Vec2 = [size / 2 + random.range(-0.6, 0.6), size / 2 + random.range(-0.6, 0.6)];
        layTrails(context, hub, 1);
        placement.reserve(rectAround(hub, hill.reach + 1));
        const seed = random.integer(0, 2 ** 30);
        const start = random.range(0, Math.PI * 2);
        context.withFrame({ position: hub, turns: randomTurns(random) }, () => {
            drawWax(context, seed);
            standCandles(context, seed);
            drawPeople(context, seed, start);
            context.addCircleCollider([0, 0], hill.reach + 0.1);
            // The whole hill shines through three lights standing off it, so each side of it is lit from its own flames.
            for (let light = 0; light < 3; light++) {
                const [x, z] = polar([0, 0], start + (light * Math.PI * 2) / 3, 4.2);
                context.addLight([x, 3.4, z], { color: 0xffa24a, candela: 8, behavior: { kind: 'fire' } });
            }
        });
        for (const corner of random
            .shuffle([
                [2, 2],
                [size - 2, 2],
                [size - 2, size - 2],
                [2, size - 2],
            ] satisfies Vec2[])
            .slice(0, 2))
            if (placement.claim(rectAround(corner, 0.3), { borderMargin: 0.3 }))
                addCandelabra(context, { position: corner, turns: 0 }, candleBurns(context, corner, 0.2));
        const points = edgeWallPoints(context, 3.4);
        hangLedges(context, points, 2, 0.15);
        strewRubble(context, points, 0.25);
        context.addSight(hub, 3.4, 'sombre');
    },
};

export const waxHillArchetypes = { waxHill } satisfies Record<string, Archetype>;
