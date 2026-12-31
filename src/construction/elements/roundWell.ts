import type { MaterialKey } from '../../materials/materialCatalog';
import { polar } from '../../shared/geometry';
import type { Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addEdgeGuard, addPathGuard, addSlab, arcPath, type GuardOptions } from './organic';
import { addSpiralStair } from './stairs';

export type RoundWellStair = {
    center: Vec2;
    /** The well's radius, and that of the open eye its stair leaves down the middle. */
    radius: number;
    eye: number;
    depth: number;
    /** How far the stair falls in one whole turn. */
    fallPerTurn: number;
    /** The way the doorway at the foot lies, as an angle, where there is one. */
    below?: number;
    material: MaterialKey;
    guard: GuardOptions;
};

/** How far short of the doorway at its foot the stair ends, and the level ground it sets out from, as angles. */
const [footGap, landing] = [0.5, 0.42];

/** A stair winding down the wall of a round well to the doorway at its foot, guarded on its open side and round the mouth. */
export const addRoundWellStair = (context: ChunkContext, options: RoundWellStair): void => {
    const { random } = context;
    const { center, radius, eye, depth, below, material, guard } = options;
    const direction = random.pick([1, -1]);
    const sweep = direction * (depth / options.fallPerTurn) * Math.PI * 2;
    const foot = below === undefined ? random.range(0, Math.PI * 2) : below - direction * footGap;
    const head = foot - sweep;
    const back = head - direction * landing;
    addSlab(context, [...arcPath(center, radius + 0.02, back, head, 6), ...arcPath(center, eye, head, back, 4)], 0, {
        thickness: 0.35,
        material,
        guard: false,
    });
    addPathGuard(context, arcPath(center, eye + 0.06, back, head, 4), 0, guard);
    addEdgeGuard(context, polar(center, back, eye + 0.06), polar(center, back, radius + 0.06), 0, guard);
    addSpiralStair(context, {
        center,
        inner: eye,
        outer: radius - 0.04,
        startAngle: head,
        sweep,
        from: 0,
        to: -depth,
        material,
        guard,
        wall: { radius },
    });
    const start = Math.min(back, head);
    addPathGuard(context, arcPath(center, radius + 0.08, start + landing, start + Math.PI * 2, 44), 0, guard);
};
