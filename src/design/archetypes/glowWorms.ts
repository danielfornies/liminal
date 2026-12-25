import type { ChunkContext } from '../../construction/ChunkContext';
import type { Cave } from '../../construction/elements/caveHollow';
import { glowColorOf } from '../../construction/elements/lighting';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { chamberWithPassages, hollow, hubOf } from './cave';
import { layTrails, type Trail } from './recipes';

/** One worm on the rock over `at`: a bead of light no bigger than a match head, none where the rock comes down. */
const addWorm = (context: ChunkContext, cave: Cave, at: Vec2): void => {
    const roof = cave.roofAt(at);
    if (roof === undefined || roof < 2.4) return;

    const size = context.random.range(0.012, 0.03);
    context.mesh.taperedTube(
        'glowWorm',
        [at[0], roof + 0.02, at[1]],
        [at[0], roof - size * 2.4, at[1]],
        [size, size * 0.5],
        3,
    );
};

/** Worms in a drift over `center`, thickest at its middle and thinning out to `reach`. */
const driftOfWorms = (context: ChunkContext, cave: Cave, center: Vec2, reach: number, count: number): void => {
    const { random } = context;
    for (let worm = 0; worm < count; worm++) {
        const [angle, away] = [random.range(0, Math.PI * 2), reach * random.next() ** 1.5];
        addWorm(context, cave, [center[0] + Math.cos(angle) * away, center[1] + Math.sin(angle) * away]);
    }
};

/** The light worms throw down, `candela` strong, from just under the rock over `at`. */
const wormLight = (context: ChunkContext, cave: Cave, at: Vec2, candela: number): void => {
    const roof = cave.roofAt(at);
    if (roof === undefined) return;

    context.addLight([at[0], Math.max(1.8, roof - 1.2), at[1]], {
        color: glowColorOf('glowWorm'),
        candela,
        behavior: steadyLight,
    });
};

/** A river of worms along a passage's roof, so each way on is a line of stars to follow. */
const riverOfWorms = (context: ChunkContext, cave: Cave, { points }: Trail): void => {
    const { random } = context;
    for (const point of points)
        for (let worm = random.integer(2, 4); worm > 0; worm--)
            addWorm(context, cave, [point[0] + random.range(-0.7, 0.7), point[1] + random.range(-0.7, 0.7)]);
    const middle = points[Math.floor(points.length * 0.4)];
    if (middle) wormLight(context, cave, middle, 1.6);
};

/**
 * A glow-worm grotto: a dark dome with nothing in it at all, and overhead a night sky of small blue lights, gathered in drifts
 * like stars and running out along the roof of every passage.
 */
const glowWormGrotto: Archetype = {
    zone: 'cave',
    label: 'Glow-worm grotto',
    weight: 2.4,
    build: (context) => {
        const { random, size } = context;
        const roof = random.range(6, 8);
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 1.5);
        const trails = layTrails(context, hub, 0.9);
        const cave = hollow(context, chamberWithPassages(context, { hub, trails, roof }));
        for (const trail of trails) riverOfWorms(context, cave, trail);
        for (let drift = random.integer(5, 7); drift > 0; drift--) {
            const center: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
            driftOfWorms(context, cave, center, random.range(1.6, 3.4), random.integer(50, 80));
        }
        wormLight(context, cave, hub, 3.2);
        for (const angle of [0.6, 2.7, 4.8])
            wormLight(context, cave, [hub[0] + Math.cos(angle) * 3.4, hub[1] + Math.sin(angle) * 3.4], 1.8);
    },
};

export const glowWormArchetypes = { glowWormGrotto } satisfies Record<string, Archetype>;
