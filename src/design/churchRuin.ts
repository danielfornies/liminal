import type { ChunkContext } from '../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { addWallIvy } from '../construction/elements/hangingGrowth';
import { addDragTrail, addHighScratches, addLurker } from '../construction/props/ruinProps';
import { hash, SeededRandom } from '../shared/random';
import { rectAround } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import { type Side, sides } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { churchKindOf } from './churchWings';
import type { ScanId } from './scans';

/**
 * What a church fallen to ruin has in every room, whatever the room: ivy over its walls, and signs that something else has
 * moved in. A figure of black stone may stand in a corner, facing whoever comes, with a black track leading to it.
 */
export const churchRuinConfig = {
    /** The chance of ivy on each wall, and how high it climbs. */
    ivy: { chance: 0.62, climbs: [3.5, 9] as const },
    /** The chance of clawings on a wall, and how high they are: over the head of anybody. */
    scratches: { chance: 0.3, heights: [2.5, 3.4] as const },
    /** The chance that somebody stands in a corner, of a track to them, who they may be and how tall. */
    lurkers: {
        chance: 0.5,
        trail: 0.6,
        heights: { dyingSeneca: 2.05, transi: 2.2 } satisfies Partial<Record<ScanId, number>>,
    },
} as const;

/** The rooms with somebody in them already, set where the room needs them (`archetypes/cathedralFallen.ts`). */
const alreadyKept: ReadonlySet<ArchetypeId> = new Set(['rooflessChoir', 'fallenCrypt']);

export const isRuinedChurch = ({ info }: ChunkContext): boolean =>
    info.record.zone === 'cathedral' && churchKindOf(info.record.finish) === 'ruined';

/** The stream a ruin's own things are drawn from, apart from the room's, so the room itself comes out as it would have. */
export const ruinRandom = ({ info }: ChunkContext, purpose: string): SeededRandom =>
    new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'church ruin', purpose));

/** A place along the wall at `side` with no way through it within `reach`, or none. */
const bareStretch = (context: ChunkContext, side: Side, reach: number): number | undefined => {
    const { shape } = context.info.edges[side];
    if (shape.kind === 'open') return undefined;

    const span = openSpanOf(shape);
    for (let attempt = 0; attempt < 5; attempt++) {
        const along = context.random.range(reach + 0.4, context.size - reach - 0.4);
        if (!span || along + reach < span[0] || along - reach > span[1]) return along;
    }
    return undefined;
};

/** Somebody in a corner of the room, with their face to the middle of it. */
const letSomebodyIn = (context: ChunkContext): void => {
    const { random, size } = context;
    const { chance, trail, heights } = churchRuinConfig.lurkers;
    if (!random.chance(chance)) return;

    const scan = random.pick(['dyingSeneca', 'transi'] as const);
    const near = 1.7;
    const corners: Vec2[] = [
        [near, near],
        [size - near, near],
        [size - near, size - near],
        [near, size - near],
    ];
    const spot = random
        .shuffle(corners)
        .find((corner) => context.placement.claim(rectAround(corner, 0.6), { ignoreCorners: true }));
    if (!spot) return;

    const middle = size / 2;
    addLurker(
        context,
        { position: spot, turns: 0, pose: { yaw: Math.atan2(middle - spot[0], middle - spot[1]) } },
        scan,
        heights[scan],
    );
    if (random.chance(trail))
        addDragTrail(
            context,
            [middle + random.range(-1, 1), middle + random.range(-1, 1)],
            [spot[0] + Math.sign(middle - spot[0]) * 0.5, spot[1] + Math.sign(middle - spot[1]) * 0.5],
        );
};

/** Lets the ruin into a room of a fallen church, once the room itself is built. */
export const letRuinIn = (context: ChunkContext): void => {
    if (!isRuinedChurch(context)) return;

    context.withRandom(ruinRandom(context, 'walls'), () => {
        const { ivy, scratches } = churchRuinConfig;
        const { random } = context;
        for (const side of sides) {
            const grows = random.chance(ivy.chance) ? bareStretch(context, side, 1.2) : undefined;
            if (grows !== undefined)
                addWallIvy(context, side, grows, Math.min(random.range(...ivy.climbs), context.ceilingHeight - 0.6));
            const clawed = random.chance(scratches.chance) ? bareStretch(context, side, 0.9) : undefined;
            if (clawed !== undefined)
                addHighScratches(
                    context,
                    {
                        position: wallFacePoint(side, clawed, random.range(...scratches.heights), 0),
                        normal: wallFaceNormal(side),
                    },
                    random.integer(2, 4),
                );
        }
    });
    if (!alreadyKept.has(context.info.record.archetype))
        context.withRandom(ruinRandom(context, 'somebody'), () => letSomebodyIn(context));
};
