import type { ChunkContext } from '../../construction/ChunkContext';
import { addPuddle } from '../../construction/elements/puddles';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { randomTurns } from './recipes';

/** How far the wave runs either side of its middle, and how high it stands there. */
const wave = { half: 6.4, crest: 5 };

/**
 * The wave cut across at its middle, out of the floor behind it, up its back, over and down its face again: each
 * point how far forward it lies and how high, as shares of the crest's height.
 */
const section: readonly Vec2[] = [
    [-0.95, 0],
    [-0.72, 0.07],
    [-0.5, 0.2],
    [-0.31, 0.4],
    [-0.17, 0.62],
    [-0.02, 0.82],
    [0.17, 0.95],
    [0.4, 1],
    [0.62, 0.95],
    [0.79, 0.82],
    [0.87, 0.64],
    [0.78, 0.74],
    [0.64, 0.83],
    [0.45, 0.86],
    [0.26, 0.8],
    [0.12, 0.66],
    [0.06, 0.48],
    [0.09, 0.29],
    [0.2, 0.13],
    [0.38, 0.03],
    [0.56, 0],
];
/** The section's points that make its lip, where the tiles run out into foam. */
const lip = 10;

/** How tall the wave is `t` of the way along it, -1 to 1: it swells out of the floor and sinks back into it. */
const swellAt = (t: number): number => Math.max(0, 1 - Math.abs(t) ** 2.6) ** 0.8;

const pointOn = (t: number, index: number): Vec3 => {
    const height = wave.crest * swellAt(t);
    const [forward, up] = section[index];
    // The crest runs ahead at one end and hangs back at the other, as a wave breaks along a beach.
    return [forward * height + 0.9 * t, up * height, t * wave.half];
};

/** The way the surface looks at a point: square to its section, on the side the room is. */
const facingAt = (t: number, index: number): Vec3 => {
    const before = pointOn(t, Math.max(0, index - 1));
    const after = pointOn(t, Math.min(section.length - 1, index + 1));
    const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(dx, dy) || 1;
    return [-dy / length, dx / length, 0];
};

/** How far each point of the section lies along it from the first, so the tiles follow the surface round. */
const runs: readonly number[] = section.reduce<number[]>((far, [x, y], index) => {
    const [px, py] = section[Math.max(0, index - 1)];
    far.push((far[index - 1] ?? 0) + Math.hypot(x - px, y - py) * wave.crest);
    return far;
}, []);
/** Metres of the wave's surface one repeat of its tiles covers. */
const tileRepeat = 1.2;

const drawWave = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const stations = 30;
    const along = (station: number) => (station / stations) * 1.98 - 0.99;
    for (let station = 0; station < stations; station++)
        for (let index = 0; index + 1 < section.length; index++) {
            const [t0, t1] = [along(station), along(station + 1)];
            mesh.smoothQuad(
                index < lip ? 'zelligePool' : 'zelligeWall',
                [pointOn(t0, index), pointOn(t1, index), pointOn(t1, index + 1), pointOn(t0, index + 1)],
                [facingAt(t0, index), facingAt(t1, index), facingAt(t1, index + 1), facingAt(t0, index + 1)],
                [
                    [(t0 * wave.half) / tileRepeat, runs[index] / tileRepeat],
                    [(t1 * wave.half) / tileRepeat, runs[index] / tileRepeat],
                    [(t1 * wave.half) / tileRepeat, runs[index + 1] / tileRepeat],
                    [(t0 * wave.half) / tileRepeat, runs[index + 1] / tileRepeat],
                ],
            );
        }
    // The foam: white tiles that have come away from the lip and hang where they were thrown.
    for (let tile = 0; tile < 90; tile++) {
        const t = random.range(-0.82, 0.82);
        const [x, y, z] = pointOn(t, lip);
        const thrown = random.next() ** 2;
        const size = random.range(0.05, 0.12);
        mesh.orientedBox(
            'porcelain',
            [x + thrown * 1.1, y + random.range(-0.1, 0.35) - thrown * 0.5, z + random.range(-0.1, 0.1)],
            [size, size, 0.02],
            [random.range(0, 3), random.range(0, 3), random.range(0, 3)],
        );
    }
};

/** What of the wave is in a walker's way: its foot and its back, and its lip too where that hangs below a head. */
const standInWay = (context: ChunkContext): void => {
    const slices = 16;
    for (let slice = 0; slice < slices; slice++) {
        const t = ((slice + 0.5) / slices) * 2 - 1;
        const height = wave.crest * swellAt(t);
        if (height < 0.3) continue;

        const headroom = 0.64 * height;
        const reach = headroom < 2.3 ? 0.87 : 0.3;
        const lean = 0.9 * t;
        const half = wave.half / slices + 0.02;
        const z = t * wave.half;
        context.addBoxCollider({
            x0: lean - 0.72 * height,
            z0: z - half,
            x1: lean + reach * height,
            z1: z + half,
        });
    }
};

/**
 * A bath hall whose tiled floor has risen in a wave taller than a house and stopped as it broke. You can walk along
 * under its curl, among the white tiles that hang in the air where its foam was.
 */
const tiledWave: Archetype = {
    zone: 'spa',
    label: 'The wave that stopped',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        context.raiseCeiling(8);
        context.fitsItsCeiling = true;
        const centre: Vec2 = [size / 2, size / 2];
        context.withFrame({ position: centre, turns: randomTurns(random), decay: 'whole' }, () => {
            placement.reserve(mesh.toChunkRect({ x0: -4.8, z0: -wave.half, x1: 3.6, z1: wave.half }));
            drawWave(context);
            standInWay(context);
            context.addDownlight([4.4, 7.8, 0], 6.5, 0, { color: 0xd8f4f0, candela: 55, behavior: steadyLight });
            context.addLight([1.7, 1.6, 0], {
                color: 0x7fe0dc,
                candela: 9,
                behavior: { kind: 'pulse', periodSeconds: 8, minimum: 0.65 },
            });
            context.addLight([-5.2, 3.4, 0], { color: 0xbfe8e6, candela: 14, behavior: steadyLight, fill: true });
            for (const z of [-3.4, 0.6, 3.6]) addPuddle(context, [random.range(3.4, 5), z], [1.1, 0.7]);
        });
        placement.reserve(rectAround(centre, 1));
    },
};

export const tiledWaveArchetypes = { tiledWave } satisfies Record<string, Archetype>;
