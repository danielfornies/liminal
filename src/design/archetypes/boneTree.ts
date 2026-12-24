import type { ChunkContext } from '../../construction/ChunkContext';
import { addBoneHeap, drawLongBone, drawSkull } from '../../construction/props/catacombProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { edgeWallPoints, hangLedges, strewRubble } from './catacombKit';
import { layTrails, randomTurns } from './recipes';

const height = 7.4;

const plus = (a: Vec3, b: Vec3, by: number): Vec3 => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
const unit = (v: Vec3): Vec3 => v.map((part) => part / Math.hypot(...v)) as Vec3;

/** Something growing: where it has got to, which way it is going, how long it still is and how thick. */
type Growth = { at: Vec3; way: Vec3; length: number; girth: number };

/** A length of the tree: thigh bones laid side by side round a stem, each overlapping the last, twisting as they climb. */
const sheaf = (context: ChunkContext, { at, way, length, girth }: Growth): Vec3 => {
    const { mesh, random } = context;
    const [ax, , az] = Math.abs(way[1]) > 0.9 ? ([1, 0, 0] as Vec3) : ([0, 1, 0] as Vec3);
    const side = unit(Math.abs(way[1]) > 0.9 ? [ax, 0, az] : [-way[2], 0, way[0]]);
    const over = unit([
        way[1] * side[2] - way[2] * side[1],
        way[2] * side[0] - way[0] * side[2],
        way[0] * side[1] - way[1] * side[0],
    ]);
    const around = (angle: number, out: number, up: number): Vec3 =>
        plus(plus(plus(at, way, up), side, Math.cos(angle) * out), over, Math.sin(angle) * out);
    const strands = Math.max(1, Math.round(girth * 24));
    for (let up = 0; up < length; up += 0.4)
        for (let strand = 0; strand < strands; strand++) {
            const angle = (strand / strands) * Math.PI * 2 + up * 1.1;
            const from = up + random.range(-0.1, 0.06);
            const waist = girth * (1 - (up / length) * 0.28);
            const out = strands > 1 ? waist : 0;
            drawLongBone(
                mesh,
                around(angle, out * random.range(0.86, 1.08), from),
                around(angle + 0.42, out * 0.95, from + random.range(0.46, 0.56)),
                0.026 + girth * 0.045,
            );
        }
    return plus(at, way, length);
};

/** The last of a bough: three bones to a point, like the fingers of a hand held up. */
const fingers = ({ mesh, random }: ChunkContext, at: Vec3, way: Vec3): void => {
    for (let finger = 0; finger < 4; finger++) {
        const splay = (): number => random.range(-0.55, 0.55);
        const first = unit([way[0] + splay(), way[1] + splay() * 0.6, way[2] + splay()]);
        const knuckle = plus(at, first, random.range(0.24, 0.36));
        const second = unit([first[0] + splay() * 0.6, first[1] - 0.22, first[2] + splay() * 0.6]);
        const joint = plus(knuckle, second, random.range(0.16, 0.24));
        mesh.taperedTube('bone', at, knuckle, [0.022, 0.016], 4);
        mesh.taperedTube('bone', knuckle, joint, [0.02, 0.012], 4);
        mesh.taperedTube(
            'bone',
            joint,
            plus(joint, unit([second[0], second[1] - 0.35, second[2]]), 0.24),
            [0.014, 0.001],
            4,
        );
    }
};

/** A skull hung under a bough on a cord with a light in it, or grown into the fork with none. */
const fruit = (context: ChunkContext, at: Vec3, isLit: boolean): void => {
    const { mesh, random } = context;
    if (!isLit) {
        drawSkull(
            mesh,
            [at[0], at[1] - 0.05, at[2]],
            random.range(0, 6.28),
            random.range(1.1, 1.5),
            random.range(-0.2, 0.5),
        );
        return;
    }
    const drop = random.range(0.5, 1.3);
    const low = Math.max(2.35, at[1] - drop);
    mesh.tube('rope', at, [at[0], low + 0.24, at[2]], 0.008, 3);
    drawSkull(mesh, [at[0], low, at[2]], random.range(0, 6.28), 1.35, 0.15);
    mesh.sphere('amberGlow', [at[0], low + 0.13, at[2]], 0.062, 6);
};

/** Grows `growth` and everything that forks from it, `depth` forks deep, and gathers where its forks are. */
const grow = (context: ChunkContext, growth: Growth, depth: number, forks: Vec3[]): void => {
    const { random } = context;
    const end = sheaf(context, growth);
    if (depth === 0) {
        fingers(context, end, growth.way);
        return;
    }
    forks.push(end);
    const boughs = depth === 3 ? 5 : 2;
    const start = random.range(0, Math.PI * 2);
    for (let bough = 0; bough < boughs; bough++) {
        const angle = start + (bough / boughs) * Math.PI * 2 + random.range(-0.3, 0.3);
        const spread = depth === 3 ? 1.05 : 0.62;
        const way = unit([
            growth.way[0] + Math.cos(angle) * spread,
            depth === 3 ? 0.62 : growth.way[1] * 0.72 + random.range(-0.1, 0.25),
            growth.way[2] + Math.sin(angle) * spread,
        ]);
        const length = growth.length * (depth === 3 ? 0.52 : 0.74) * random.range(0.85, 1.12);
        grow(context, { at: end, way, length, girth: growth.girth * 0.5 }, depth - 1, forks);
    }
};

/**
 * A tree in the catacombs, put together from the people in them: a trunk of thigh bones, boughs of arms, and at the end of
 * every twig a hand. Lights have been hung in it, each inside a skull.
 */
const boneTree: Archetype = {
    zone: 'catacombs',
    label: 'The bone tree',
    weight: 1.9,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh, placement } = context;
        context.raiseCeiling(height);
        const foot: Vec2 = [size / 2 + random.range(-0.4, 0.4), size / 2 + random.range(-0.4, 0.4)];
        context.addCircleCollider(foot, 0.85);
        placement.reserve(rectAround(foot, 1.5));
        const forks: Vec3[] = [];
        mesh.withoutRefinement(() => {
            grow(context, { at: [foot[0], -0.1, foot[1]], way: [0, 1, 0], length: 2.9, girth: 0.46 }, 3, forks);
            // The roots run out over the flags and end in the ground.
            for (let root = 0; root < 7; root++) {
                const angle = (root / 7) * Math.PI * 2 + random.range(-0.2, 0.2);
                const way = unit([Math.cos(angle), -0.32, Math.sin(angle)]);
                sheaf(context, {
                    at: [foot[0] + Math.cos(angle) * 0.3, 0.46, foot[1] + Math.sin(angle) * 0.3],
                    way,
                    length: random.range(1.3, 1.7),
                    girth: 0.13,
                });
            }
            for (const [index, fork] of random.shuffle(forks.slice(1)).entries()) fruit(context, fork, index % 5 < 2);
        });
        layTrails(context, [foot[0], foot[1] + 2.4], 0.9);
        for (let heap = 0; heap < 5; heap++) {
            const at: Vec2 = [random.range(1.6, size - 1.6), random.range(1.6, size - 1.6)];
            if (placement.claim(rectAround(at, 0.6), { borderMargin: 0.3 }))
                addBoneHeap(context, { position: at, turns: randomTurns(random) }, random.range(0.4, 0.6));
        }
        for (const [aside, candela] of [
            [2.6, 11],
            [-2.6, 8],
        ])
            context.addLight([foot[0] + aside, 3, foot[1] + aside * 0.6], {
                color: 0xffa850,
                candela,
                behavior: { kind: 'flicker' },
            });
        const points = edgeWallPoints(context, 3.6);
        hangLedges(context, points, 2, 0.5);
        strewRubble(context, points, 0.25);
        context.addSight(foot, 3, 'dreadful');
    },
};

export const boneTreeArchetypes = { boneTree } satisfies Record<string, Archetype>;
