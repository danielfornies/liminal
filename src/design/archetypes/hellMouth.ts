import type { ChunkContext } from '../../construction/ChunkContext';
import { discKeepout } from '../../construction/elements/rock';
import { addLavaRill } from '../../construction/props/hellProps';
import { drawScreamingHead } from '../../construction/props/screamingHead';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { chamberWithPassages, clearings } from './cave';
import { carve, dressRock } from './hell';
import { layTrails } from './recipes';

/** How far the head reaches from the middle of its chin: to either side, and back into the rock it grows from. */
const [cheeks, crown] = [1.55, 2.5];

/** Where the head has room to lie clear of every way through, as near as it can be to `corner`. */
const roomForHead = ({ placement, size }: ChunkContext, corner: Vec2): Vec2 | undefined => {
    const steps = Array.from({ length: 18 }, (_, step) => 3 + (step * (size - 6)) / 17);
    const awayFrom = ([x, z]: Vec2) => Math.hypot(x - corner[0], z - corner[1]);
    return steps
        .flatMap((x) => steps.map((z): Vec2 => [x, z]))
        .sort((a, b) => awayFrom(a) - awayFrom(b))
        .find((at) => placement.claim(rectAround(at, 1.9)));
};

/**
 * A cavern where a head twice as tall as you has worked its way out of the rock, a man's, screaming at the roof with
 * his jaw torn down, lava in his mouth and running from his eyes, and out of one temple the horn of a goat.
 */
const hellMouth: Archetype = {
    zone: 'hell',
    label: 'The scream',
    weight: 1.7,
    takesStairs: false,
    build: (context) => {
        const { random, mesh, size } = context;
        const roof = 9.4;
        context.raiseCeiling(roof + 1.2);
        // The ways meet away from one corner, and the head lies in it.
        const [east, south] = [random.pick([-1, 1]), random.pick([-1, 1])];
        const hub: Vec2 = [size / 2 + east * 2.2, size / 2 + south * 2.2];
        const trails = layTrails(context, hub, 0.9);
        const at = roomForHead(context, [size / 2 - east * 4.3, size / 2 - south * 4.3]);
        const cave = carve(context, [
            ...chamberWithPassages(context, { hub: [size / 2, size / 2], trails, roof, inset: 1.2 }),
            ...clearings(at ? [discKeepout(at, 2.6)] : [], 7.4),
        ]);
        if (at) {
            const yaw = Math.atan2(hub[0] - at[0], hub[1] - at[1]);
            const [ux, uz] = [Math.sin(yaw), Math.cos(yaw)];
            const beside = (across: number, along: number): Vec2 => [
                at[0] + uz * across + ux * along,
                at[1] - ux * across + uz * along,
            ];
            mesh.withFrame({ position: at, turns: 0, pose: { yaw } }, () => drawScreamingHead(mesh));
            context.addPolygonCollider(
                [beside(-cheeks, -crown), beside(cheeks, -crown), beside(cheeks, 0.9), beside(-cheeks, 0.9)],
                { bottom: 0, top: 6 },
            );
            // What spills from its mouth finds its way over the floor, and lights the face from below.
            const course = Array.from({ length: 7 }, (_, step) =>
                beside(step ? random.range(-0.35, 0.35) : 0.1, 0.95 + step * 0.42),
            );
            addLavaRill(context, course, 0.24);
            const [x, z] = beside(1.9, 3.9);
            context.addLight([x, 1.5, z], { color: 0xff8a4a, candela: 85, behavior: { kind: 'fire' } });
            context.addSight(at, 3, 'dreadful');
        }
        dressRock(context, cave, trails, {
            spires: [random.integer(2, 4), random.integer(10, 16)],
            stones: random.integer(6, 10),
            bones: random.integer(2, 4),
            cracks: random.integer(1, 3),
            thorns: random.integer(1, 3),
        });
    },
};

export const hellMouthArchetypes = { hellMouth } satisfies Record<string, Archetype>;
