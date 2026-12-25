import { addTree } from '../../construction/props/forestProps';
import { addGraveLantern, addPlainStone, addTombCircle } from '../../construction/props/graveProps';
import { rectAround } from '../../shared/rect';
import type { QuarterTurns, Vec2 } from '../../types/geometry';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { twinsIn } from './recipes';

/** Burial grounds laid out as one great figure: stones by the thousand in ranks, and tombs in a ring. */

/** How far apart the plain stones stand in their rank, and the ranks from one another. Both divide a chunk evenly. */
const rankConfig = { stones: 1.6, ranks: 3.2 } as const;

/**
 * A ground of plain pale stones, every one alike, in ranks that run on over the hills from chunk to chunk as far as the mist lets
 * them show, and nothing else. In some of its chunks one stone has its back to all the rest, and a lantern is lit at it.
 */
const whiteStones: Archetype = {
    zone: 'cemetery',
    label: 'Ground of white stones',
    weight: 2,
    build: (context) => {
        const { random, size, placement } = context;
        context.standAlone();
        const facing = wingRandom(context.info, 'white stones').integer(0, 3) as QuarterTurns;
        const alongX = facing % 2 === 0;
        const spots: Vec2[] = [];
        for (let rank = rankConfig.ranks / 2; rank < size; rank += rankConfig.ranks)
            for (let stone = rankConfig.stones / 2; stone < size; stone += rankConfig.stones)
                spots.push(alongX ? [stone, rank] : [rank, stone]);
        const inner = spots.filter(([x, z]) => Math.min(x, z) > 3 && Math.max(x, z) < size - 3);
        const turned = random.chance(0.3) ? random.pick(inner) : undefined;
        const twin = twinsIn(context, 0.7);
        for (const position of spots) {
            // Even at the edges, where the rank goes on in the next chunk, but never in front of a doorway.
            if (!placement.claim(rectAround(position, 0.3), { borderMargin: 0 })) continue;

            const isTurned = position === turned;
            const turns = (isTurned ? (facing + 2) % 4 : facing) as QuarterTurns;
            twin(() => addPlainStone(context, { position, turns }));
            if (!isTurned) continue;

            const [x, z] = position;
            const beside: Vec2 = alongX ? [x + 0.7, z] : [x, z + 0.7];
            addGraveLantern(context, { position: beside, turns: ((turns + 1) % 4) as QuarterTurns }, true);
            context.addSight(position, 1.5, 'sombre');
        }
    },
};

/**
 * A circle of tombs in the open grass, ten doors facing out under one cornice and a great old tree grown out of the turf over
 * them, as in the oldest part of a garden cemetery. The way goes round it, so nobody sees all its doors at once. One
 * is ajar, and there is a light in it.
 */
const tombCircle: Archetype = {
    zone: 'cemetery',
    label: 'Circle of tombs',
    weight: 0.7,
    build: (context) => {
        const { random, size, placement } = context;
        context.standAlone();
        const [middle, radius, tombs]: [Vec2, number, number] = [[size / 2, size / 2], 3.7, 10];
        const ground = rectAround(middle, radius + 1.6);
        context.flatten(ground);
        placement.reserve(ground);
        context.mesh.disc('gravel', middle, [radius, radius + 1.5], context.groundHeight(middle) + 0.012);
        const turned = { position: middle, turns: 0 as const, pose: { yaw: random.range(0, Math.PI * 2) } };
        addTombCircle(context, turned, { radius, tombs, ajar: random.integer(0, tombs - 1) });
        addTree(
            context,
            { ...turned, elevation: context.groundHeight(middle) + 3.7 },
            { kind: 'ancient', height: random.range(8, 9.5), girth: random.range(0.6, 0.75) },
        );
        context.addSight(middle, 4.5, 'sombre');
    },
};

export const burialGroundArchetypes = { whiteStones, tombCircle } satisfies Record<string, Archetype>;
