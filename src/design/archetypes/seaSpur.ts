import type { ChunkContext } from '../../construction/ChunkContext';
import { addLump } from '../../construction/elements/nature';
import { outFrom } from '../../construction/terrain';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { spurRock } from '../clifftops';
import { coastConfig, onSpur } from '../coastLand';
import type { Archetype } from './archetype';
import { shoreOfRoom } from './seaGround';
import { layWildBed } from './seaThings';

/**
 * The rocks a spur is heaped of: how far apart they lie along it, how large they are, and how far off its middle line, as
 * shares of the way down its side, foot last.
 */
const heap = { apart: 1.6, radius: [1.2, 2.5], down: [0, 0.35, 0.75, 1.15] } as const;

/** The points of a spur's middle line that lie in the room or within `beyond` of it, `apart` metres from one another. */
const lineThrough = (context: ChunkContext, apart: number, beyond = 0): Vec2[] => {
    const { info, origin, size } = context;
    const coast = info.ground?.coast;
    if (coast?.spur === undefined) return [];

    const { spur, outward } = coast;
    const middle = (origin[0] + size / 2) * outward[0] + (origin[1] + size / 2) * outward[1];
    const first = Math.ceil((middle - size) / apart);
    return Array.from({ length: Math.ceil((size * 2) / apart) }, (_, index): Vec2 => {
        const [x, z] = onSpur(spur, outward, (first + index) * apart);
        return [x - origin[0], z - origin[1]];
    }).filter((at) => {
        const out = outFrom(context.terrain, at);
        const isInside = Math.min(...at) >= -beyond && Math.max(...at) < size + beyond;
        return isInside && out !== undefined && out < coastConfig.spur.until;
    });
};

/** Heaps the rocks of the spur over the ground that rises under it, so it is rock from its crest to its foot. */
const heapRocks = (context: ChunkContext): void => {
    const { random, info } = context;
    const { half, side } = coastConfig.spur;
    const rock = spurRock(shoreOfRoom(context));
    const [outX, outZ] = info.ground?.coast?.outward ?? [0, 1];
    for (const [x, z] of lineThrough(context, heap.apart))
        for (const down of heap.down)
            for (const way of down ? [-1, 1] : [1]) {
                const off = way * (down ? half + side * down : 0) + random.range(-0.3, 0.3);
                const slip = random.range(-0.6, 0.6);
                const at: Vec2 = [x - outZ * off + outX * slip, z + outX * off + outZ * slip];
                const radius = random.range(...heap.radius) * (down > 1 ? 0.75 : 1);
                addLump(context, rock, [at[0], context.groundHeight(at) - radius * 0.35, at[1]], {
                    radii: [radius * random.range(0.9, 1.6), radius * random.range(0.6, 1.1), radius],
                    roughness: 0.42,
                    facets: random.integer(7, 12),
                    cut: 0.42,
                    detail: 3,
                    up: [random.range(-0.4, 0.4), 1, random.range(-0.4, 0.4)],
                    spin: random.range(0, Math.PI * 2),
                });
            }
};

/**
 * A spur of rock from the land out across the beach and into the sea, with the rest of the beach in sight past it. The way
 * on is inland, or down along the bed and round its tip.
 */
const seaSpur: Archetype = {
    zone: 'sea',
    label: 'The spur',
    weight: 0,
    relief: 0.3,
    landsEnd: 'beach',
    build: (context) => {
        const { half, side } = coastConfig.spur;
        // Stopped at its foot, or a body would walk some way up the ground under the rocks.
        const line = lineThrough(context, 1, 4);
        for (const [index, to] of line.entries()) {
            const from = line[index - 1];
            if (from && Math.hypot(to[0] - from[0], to[1] - from[1]) < 2)
                context.addSegmentCollider(from, to, half + side);
            context.placement.reserve(rectAround(to, half + side));
        }
        heapRocks(context);
        layWildBed(context);
    },
};

export const seaSpurArchetypes = { seaSpur };
