import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import { polar } from '../../construction/elements/organic';
import { addBucket, addVihta } from '../../construction/props/saunaProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { anyWay, randomTurns } from './recipes';

/** The mound: how wide it is at the floor and how high, and the ladle's bowl over it. */
const mound = { radius: 2.5, height: 3.1 } as const;
const roof = 8.2;

/** How far out the mound's face is at `up` metres. */
const faceAt = (up: number): number => mound.radius * (1 - up / mound.height) ** 0.72;

/** Stones as big as heads heaped up to a point, black on the outside, and the fire they lie on showing between them. */
const stones = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random } = context;
    addGlow(
        context,
        'ember',
        { behavior: { kind: 'fire' }, lightPosition: [x, mound.height + 1, z], candela: 34 },
        (slot) =>
            mesh.lathe(
                slot,
                [x, 0, z],
                Array.from({ length: 7 }, (_, step): Vec2 => {
                    const up = (step / 6) * mound.height * 0.9;
                    return [Math.max(0, faceAt(up) - 0.24), up];
                }),
                18,
            ),
    );
    for (let up = 0.12; up < mound.height; up += 0.25) {
        const out = faceAt(up);
        const count = Math.max(1, Math.round((out * Math.PI * 2) / 0.4));
        for (let stone = 0; stone < count; stone++) {
            if (random.chance(0.06)) continue;

            const angle = ((stone + random.range(-0.2, 0.2)) / count) * Math.PI * 2 + up * 2;
            const size = random.range(0.15, 0.25);
            mesh.ellipsoid(
                random.pick(['stoveStone', 'stoveStone', 'stoveStone', 'metalRust'] as const),
                [x + Math.cos(angle) * out, up + random.range(-0.05, 0.05), z + Math.sin(angle) * out],
                [size, size * random.range(0.6, 0.85), size * random.range(0.8, 1.1)],
                [random.range(-0.4, 0.4), 1, random.range(-0.4, 0.4)],
                angle,
                6,
            );
        }
    }
    context.addCircleCollider([x, z], mound.radius + 0.2, { top: 1.6 });
    context.addCircleCollider([x, z], mound.radius - 0.5);
    context.addEmitter('stove', [x, 1, z]);
};

/** A ladle as long as a boat hung over the stones from two chains, tipped, with a lip of water that has not fallen. */
const ladle = ({ mesh }: ChunkContext, [x, z]: Vec2, heading: number): void => {
    const [dx, dz] = [Math.cos(heading), Math.sin(heading)];
    const at = (along: number, up: number, across = 0): Vec3 => [
        x + dx * along - dz * across,
        up,
        z + dz * along + dx * across,
    ];
    const bowl: Vec2[] = [
        [0, 0],
        [0.42, 0.04],
        [0.78, 0.26],
        [0.96, 0.62],
        [0.99, 0.72],
        [0.93, 0.72],
        [0.88, 0.6],
        [0, 0.52],
    ];
    mesh.withFrame(
        { position: [x, z], turns: 0, pose: { yaw: -heading, roll: -0.3 } },
        () => {
            mesh.lathe('copper', [0, 0, 0], bowl.slice(0, 7), 24);
            mesh.disc('coldWater', [0, 0], [0, 0.9], 0.6);
        },
        4.5,
    );
    mesh.taperedTube('birchWood', at(-0.75, 5.0), at(-5.6, 6.1), [0.13, 0.075], 9);
    mesh.torus('rope', at(-5.35, 6.05), 0.13, 0.03, { axis: Math.abs(dx) > 0.7 ? 'x' : 'z' });
    for (const [along, up, across] of [
        [0.1, 5.2, 0.95],
        [0.1, 5.2, -0.95],
        [-4.4, 5.85, 0],
    ]) {
        const from = at(along, up, across);
        for (let y = from[1]; y < roof; y += 0.17)
            mesh.torus('metalDark', [from[0], y + 0.08, from[2]], 0.055, 0.014, {
                axis: Math.round((y - from[1]) / 0.17) % 2 ? 'x' : 'z',
            });
    }
};

/** Two tiers of slatted bench round a quarter of the room between two ways in, the higher one behind. */
const benches = (context: ChunkContext, centre: Vec2, middle: number): void => {
    const { mesh } = context;
    const half = 0.5;
    const steps = 7;
    for (const [inner, outer, top] of [
        [5.05, 5.75, 0.45],
        [5.75, 6.6, 0.95],
    ]) {
        const slats = Math.round((outer - inner) / 0.14);
        for (let step = 0; step < steps; step++) {
            const [a, b] = [step, step + 1].map((s) => middle - half + (s / steps) * half * 2);
            for (let slat = 0; slat < slats; slat++) {
                const [near, far] = [
                    inner + (slat / slats) * (outer - inner),
                    inner + ((slat + 0.84) / slats) * (outer - inner),
                ];
                const outline = [
                    polar(centre, a, near),
                    polar(centre, b, near),
                    polar(centre, b, far),
                    polar(centre, a, far),
                ];
                mesh.prism('saunaBench', outline, [top - 0.045, top]);
            }
            const [p, q] = [polar(centre, a, inner + 0.02), polar(centre, b, inner + 0.02)];
            mesh.quad(
                'saunaWood',
                [
                    [p[0], 0, p[1]],
                    [q[0], 0, q[1]],
                    [q[0], top - 0.06, q[1]],
                    [p[0], top - 0.06, p[1]],
                ],
                [-Math.cos(middle), 0, -Math.sin(middle)],
            );
            context.addPolygonCollider(
                [polar(centre, a, inner), polar(centre, b, inner), polar(centre, b, outer), polar(centre, a, outer)],
                { bottom: 0, top: top - 0.02 },
            );
        }
    }
};

/**
 * The heart of the saunas: one hall round one heap of stones, still red inside, with benches in tiers on every side of it as
 * in a theatre. Over it hangs the ladle, the size of the heap, tipped, and the water in it has not come down yet.
 */
const emberMound: Archetype = {
    zone: 'sauna',
    label: 'The great stove',
    weight: 1.8,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        context.raiseCeiling(roof);
        const centre: Vec2 = [size / 2, size / 2];
        placement.reserve(rectAround(centre, mound.radius + 0.4));
        mesh.withoutRefinement(() => {
            stones(context, centre);
            ladle(context, centre, Math.PI / 4 + random.integer(0, 3) * (Math.PI / 2));
            for (let quarter = 0; quarter < 4; quarter++)
                benches(context, centre, Math.PI / 4 + (quarter * Math.PI) / 2);
        });
        for (let left = 0; left < 4; left++) {
            const at = polar(centre, random.range(0, Math.PI * 2), 3.6);
            if (!placement.claim(rectAround(at, 0.28))) continue;

            if (left < 3) addBucket(context, anyWay(random, at));
            else addVihta(context, { position: at, turns: randomTurns(random) }, false);
        }
        context.addSight(centre, 3, 'wondrous');
    },
};

export const emberMoundArchetypes = { emberMound } satisfies Record<string, Archetype>;
