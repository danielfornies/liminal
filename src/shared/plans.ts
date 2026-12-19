import type { EdgeKind, EdgeShape, PlannedChunk, WorldPlan } from '../types/world';

/** Every room of a hand-made world, by key, act after act. */
export const roomsOf = (plan: WorldPlan): Record<string, PlannedChunk> =>
    Object.assign({}, ...Object.values(plan.acts).map(({ chunks }) => chunks));

/** Every edge a hand-made world pins, by key, act after act. */
export const plannedEdgesOf = (plan: WorldPlan): Record<string, EdgeKind | EdgeShape> =>
    Object.assign({}, ...Object.values(plan.acts).map(({ edges }) => edges));
