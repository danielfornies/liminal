import type { MaterialKey } from '../../../materials/materialCatalog';
import { MeshBatcher } from '../../MeshBatcher';
import { type WeldedGeometry, welded } from '../../weld';
import { plus } from '../figures';
import { sweatshirtFront, sweatshirtStones, trouserStones } from './clothes';
import { coatStones } from './coat';
import { footSolid } from './foot';
import { handSolid } from './hand';
import { cowlStones, headStones } from './head';
import { type DreamerBody, type DreamerPose, dreamerBody } from './poses';
import { driftOf, loosened, slipsOf, wearStep } from './slips';
import { meshStones, type Stone, slipped } from './stone';

/** The stone the statue of the dreamer is cut from. */
export const dreamerStone: MaterialKey = 'honedSlate';

/** How much bigger than life the statue stands: a little taller than the player. */
const stature = 1.03;
/** And without its coat, a little smaller. */
const bareStature = 1.005;

/** The cubes its hands and feet are meshed with, in metres: fine, as they are all of it that looks alive. */
const cells = { hand: 0.0058, foot: 0.006 } as const;

/** How the statue has changed since it was carved: `bare`, its coat put off; `wear`, how far it has come apart, 0 to 1. */
export type DreamerState = { bare?: boolean; wear?: number };

/** A name for the statue in `pose` and `state` that says everything that shapes it. */
export const dreamerName = (pose: DreamerPose, { bare = false, wear = 0 }: DreamerState = {}): string => {
    const step = wearStep(wear);
    return `dreamer:${pose}${bare ? ':bare' : ''}${step ? `:worn${step}` : ''}`;
};

const stonesOf = (body: DreamerBody, bare: boolean): Stone[] => [
    ...headStones(body),
    ...cowlStones(body),
    ...(bare ? sweatshirtStones(body) : [...sweatshirtFront(body), ...coatStones(body)]),
    ...trouserStones(body),
];

/**
 * The statue of the dreamer, always the same person, in `pose`: in their coat, or `bare` without it, and come apart as far
 * as `wear` says, in three steps. It stands on the floor at its origin facing +z.
 */
export const drawDreamerStatue = (mesh: MeshBatcher, pose: DreamerPose, state: DreamerState = {}): void =>
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { scale: state.bare ? bareStature : stature } },
        () => {
            const { bare = false, wear = 0 } = state;
            const name = dreamerName(pose, state);
            const drift = driftOf(bare, wear);
            const body = loosened(dreamerBody(pose), drift);
            mesh.faceted(dreamerStone, `${name}:stones`, () =>
                meshStones(slipsOf(body, drift).reduce(slipped, stonesOf(body, bare))),
            );
            for (const { side, bones, hand, apart } of body.arms) {
                const [elbow, wrist] = [bones.joint, bones.end].map((at) => (apart ? plus(at, apart) : at));
                mesh.sculpture(dreamerStone, `${name}:hand:${side}`, cells.hand, () =>
                    handSolid(elbow, wrist, hand, side),
                );
            }
            for (const index of body.legs.keys())
                mesh.sculpture(dreamerStone, `${name}:foot:${index}`, cells.foot, () => footSolid(body, index));
        },
        0,
    );

/** The statue drawn by itself, to show outside any chunk: plain data, so a worker can make it and hand it over. */
export const dreamerStatue = (pose: DreamerPose, state?: DreamerState): WeldedGeometry => {
    const mesh = new MeshBatcher([0, 0], 1);
    drawDreamerStatue(mesh, pose, state);
    const [drawn] = mesh.entries().map(welded);
    return drawn;
};
