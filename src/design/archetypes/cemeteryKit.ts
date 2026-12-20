import type { ChunkContext } from '../../construction/ChunkContext';
import { addTree } from '../../construction/props/forestProps';
import {
    addGrave,
    addGraveAngel,
    addGraveLantern,
    addGraveUrn,
    addYew,
    type StoneShape,
} from '../../construction/props/graveProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { askew, footprintOf, forwardOf, randomTurns, type Trail, turnsToward } from './recipes';

/** The shapes headstones were cut in over the years, each age's own odds: weathered round tops, then Gothic and crosses. */
export const stoneEras = {
    old: { round: 3, slab: 2, shoulder: 2, gothic: 1 },
    victorian: { gothic: 3, cross: 3, round: 1, shoulder: 1.4, square: 1 },
    plain: { square: 3, slab: 1.5, round: 1.5, cross: 1 },
} as const satisfies Record<string, Partial<Record<StoneShape, number>>>;

export type StoneEra = keyof typeof stoneEras;

/** A point `offset` metres to one side of a trail at `index`, off its line. */
export const besideTrail = (trail: Trail, index: number, offset: number): Vec2 | undefined => {
    const [a, b] = [trail.points[index], trail.points[Math.min(index + 1, trail.points.length - 1)]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1e-6) return undefined;

    return [a[0] - ((b[1] - a[1]) / length) * offset, a[1] + ((b[0] - a[0]) / length) * offset];
};

/** Yews standing about the room, clipped into cones and rounds along its edge or grown old and shaggy. */
export const plantYews = (
    context: ChunkContext,
    count: number,
    odds: { cone: number; stacked: number; ancient: number },
): void => {
    const { random, size, placement } = context;
    for (let yew = 0; yew < count; yew++) {
        const kind = random.weighted(odds);
        const position: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
        const radius = kind === 'ancient' ? 1.5 : 0.8;
        if (!placement.claim(rectAround(position, radius), { borderMargin: 0.3 })) continue;

        addYew(
            context,
            { position, turns: randomTurns(random), pose: askew(random, Math.PI, 0.02) },
            { height: kind === 'ancient' ? random.range(4.5, 6.5) : random.range(2, 3.4), kind },
        );
    }
};

/** Yews clipped alike, one every `spacing` metres down each side of a trail, an avenue to wherever it goes. */
export const yewAvenue = (context: ChunkContext, trail: Trail, spacing: number, offset: number): void => {
    const { random, placement } = context;
    for (let index = 5; index < trail.points.length - 3; index += Math.round(spacing / 0.4)) {
        for (const side of [-1, 1]) {
            const position = besideTrail(trail, index, side * offset);
            if (position && placement.claim(rectAround(position, 0.65), { borderMargin: 0.4 }))
                addYew(context, { position, turns: 0 }, { height: random.range(2.3, 2.9), kind: 'cone' });
        }
    }
};

/** A lantern on an iron post by a trail, burning now and then, its crook turned towards the way. */
export const lanternBeside = (context: ChunkContext, trails: readonly Trail[], lit: boolean): void => {
    const { random, placement } = context;
    const trail = trails.length ? random.pick([...trails]) : undefined;
    if (!trail || trail.points.length < 12) return;

    const index = random.integer(6, trail.points.length - 5);
    const position = besideTrail(trail, index, random.chance(0.5) ? 1.3 : -1.3);
    if (!position || !placement.claim(rectAround(position, 0.3), { borderMargin: 0.5 })) return;

    const toward = trail.points[index];
    addGraveLantern(context, { position, turns: turnsToward([toward[0] - position[0], toward[1] - position[1]]) }, lit);
};

/** A weeping angel or an urn on a plinth, set down where there is room for it. */
export const setMonument = (context: ChunkContext, kind: 'angel' | 'urn'): void => {
    const { random, size, placement } = context;
    for (let attempt = 0; attempt < 12; attempt++) {
        const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (!placement.claim(rectAround(position, 0.9), { borderMargin: 0.3 })) continue;

        const turns = randomTurns(random);
        if (kind === 'angel')
            addGraveAngel(context, { position, turns, pose: askew(random, 0.1, 0.02) }, random.range(1.15, 1.4));
        else addGraveUrn(context, { position, turns }, random.range(1.1, 1.6));
        return;
    }
};

/** Trees that have died where they stood among the stones: bare limbs against the mist. */
export const deadTrees = (context: ChunkContext, count: number): void => {
    const { random, size, placement } = context;
    for (let tree = 0; tree < count; tree++) {
        const position: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
        if (!placement.claim(rectAround(position, 0.7), { borderMargin: 0.3 })) continue;

        addTree(
            context,
            { position, turns: 0, pose: askew(random, Math.PI, 0.08) },
            {
                kind: 'dead',
                girth: random.range(0.15, 0.28),
                height: random.range(5, 8),
                bare: true,
            },
        );
    }
};

/** Graves in `era` set one after another down a row from `from` towards `to`, every `gap` metres, their stones facing `turns`. */
export const layRow = (
    context: ChunkContext,
    options: { from: Vec2; to: Vec2; gap: number; turns: 0 | 1 | 2 | 3; era: StoneEra; skip?: number; ruin?: number },
): void => {
    const { random, placement } = context;
    const [dx, dz] = [options.to[0] - options.from[0], options.to[1] - options.from[1]];
    const length = Math.hypot(dx, dz);
    const count = Math.floor(length / options.gap);
    const [fx, fz] = forwardOf(options.turns);
    for (let grave = 0; grave <= count; grave++) {
        if (random.chance(options.skip ?? 0.12)) continue;

        const t = count ? grave / count : 0;
        const position: Vec2 = [
            options.from[0] + dx * t + random.range(-0.15, 0.15),
            options.from[1] + dz * t + random.range(-0.15, 0.15),
        ];
        const plot = footprintOf(
            { position: [position[0] + fx * 0.9, position[1] + fz * 0.9], turns: options.turns },
            [1.0, 2.5],
        );
        if (!placement.claim(plot, { borderMargin: 0.35 })) continue;

        const shape = random.weighted<StoneShape>(stoneEras[options.era]);
        const width = shape === 'cross' ? random.range(0.5, 0.8) : random.range(0.42, 0.68);
        const fallen = random.chance(options.ruin ?? 0.1);
        addGrave(
            context,
            { position, turns: options.turns, pose: askew(random, fallen ? 0.35 : 0.1, fallen ? 0.35 : 0.06) },
            {
                shape,
                width,
                height: shape === 'slab' ? random.range(0.35, 0.55) : random.range(0.7, 1.35),
                mound: random.chance(0.8),
                kerb: random.chance(0.14),
                wreath: random.chance(0.07),
            },
        );
    }
};
