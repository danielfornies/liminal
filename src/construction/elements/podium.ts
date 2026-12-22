import type { MaterialKey } from '../../materials/materialCatalog';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { arcPath } from './organic';

/**
 * The floor on top of a podium: a rect whose steps run down along its `open` sides, its other sides standing
 * against walls, or a circle stepped all round.
 */
export type PodiumTop =
    { kind: 'square'; rect: Rect; open: readonly Side[] } | { kind: 'round'; center: Vec2; radius: number };

export type PodiumOptions = {
    steps: number;
    rise: number;
    tread: number;
    material: MaterialKey;
};

/** How far a tread's nosing stands out over its riser, and how thick it is. */
const nosing = 0.03;
const treadThickness = 0.05;
const roundSegments = 56;

/** The rect a podium's top becomes `out` metres further down its steps. */
const spread = ({ rect, open }: Extract<PodiumTop, { kind: 'square' }>, out: number): Rect => ({
    x0: rect.x0 - (open.includes('w') ? out : 0),
    x1: rect.x1 + (open.includes('e') ? out : 0),
    z0: rect.z0 - (open.includes('n') ? out : 0),
    z1: rect.z1 + (open.includes('s') ? out : 0),
});

/** The floor a podium takes, its lowest step and all. */
export const podiumGround = (top: PodiumTop, { steps, tread }: PodiumOptions): Rect => {
    const out = (steps - 1) * tread + nosing;
    if (top.kind === 'square') return spread(top, out);

    const [[x, z], reach] = [top.center, top.radius + out];
    return { x0: x - reach, x1: x + reach, z0: z - reach, z1: z + reach };
};

/** One step of a podium: a riser of the mass under a tread that stands out over it a little. */
const addPodiumStep = (
    context: ChunkContext,
    top: PodiumTop,
    out: number,
    [bottom, height]: Vec2,
    material: MaterialKey,
): void => {
    const { mesh } = context;
    const under = height - treadThickness;
    if (top.kind === 'square') {
        const [riser, tread] = [spread(top, out), spread(top, out + nosing)];
        mesh.box(material, [riser.x0, bottom, riser.z0], [riser.x1, under, riser.z1], ['top', 'bottom']);
        mesh.box(material, [tread.x0, under, tread.z0], [tread.x1, height, tread.z1]);
        context.addFloorRegion(tread, height);
        return;
    }
    const ring = (radius: number) => arcPath(top.center, radius, 0, Math.PI * 2, roundSegments).slice(0, -1);
    const tread = ring(top.radius + out + nosing);
    mesh.prism(material, ring(top.radius + out), [bottom, under], { hidden: ['top', 'bottom'] });
    mesh.prism(material, tread, [under, height]);
    context.addFloorPolygon(tread.map(([x, z]): Vec3 => [x, height, z]));
};

/**
 * A platform of solid mass up a run of broad steps, as a temple or an altar stands on: every step runs the
 * whole length of the sides it falls from, so it is walked up from anywhere before it. Things set down on its
 * top afterwards stand on it. Returns how high its top is.
 */
export const addPodium = (context: ChunkContext, top: PodiumTop, options: PodiumOptions): number => {
    const { steps, rise, tread, material } = options;
    for (let step = 1; step <= steps; step++)
        addPodiumStep(context, top, (steps - step) * tread, [(step - 1) * rise, step * rise], material);
    const height = steps * rise;
    const { rect } = top.kind === 'square' ? top : { rect: podiumGround(top, { ...options, steps: 1 }) };
    context.standOn(
        [
            [rect.x0, rect.z0],
            [rect.x1, rect.z0],
            [rect.x1, rect.z1],
            [rect.x0, rect.z1],
        ],
        height,
    );
    context.placement.reserve(podiumGround(top, options));
    return height;
};
