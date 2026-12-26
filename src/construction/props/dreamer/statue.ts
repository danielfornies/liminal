import type { MaterialKey } from '../../../materials/materialCatalog';
import { plus, times } from '../../../shared/vectors';
import type { Vec3 } from '../../../types/geometry';
import { MeshBatcher } from '../../MeshBatcher';
import { type WeldedGeometry, welded } from '../../weld';
import { sweatshirtFront, sweatshirtStones, trouserStones } from './clothes';
import { coatStones } from './coat';
import { footSolid } from './foot';
import { handSolid } from './hand';
import { cowlStones, eyePoints, headStones } from './head';
import { pieceMesh } from './pieces';
import { type DreamerBody, type DreamerPose, dreamerBody } from './poses';
import { type DreamerState, driftOf, loosened, slipsOf, stateName } from './slips';
import { meshStones, type Slip, type Stone, slipped } from './stone';

/** The stone the statue of the dreamer is cut from. */
export const dreamerStone: MaterialKey = 'honedSlate';

/** How much bigger than life the statue stands: a little taller than the player. */
const stature = 1.03;
/** And without its coat, a little smaller. */
const bareStature = 1.005;

/** The cubes its hands and feet are meshed with, in metres: fine, as they are all of it that looks alive. */
const cells = { hand: 0.0058, foot: 0.006 } as const;

/** A name for the statue in `pose` and `state` that says everything that shapes it. */
export const dreamerName = (pose: DreamerPose, state: DreamerState = {}): string =>
    `dreamer:${pose}${stateName(state)}`;

/** Its body in `pose` and `state`, and the cuts through it. */
const cutBody = (pose: DreamerPose, state: DreamerState): { body: DreamerBody; slips: Slip[] } => {
    const drift = driftOf(state);
    const body = loosened(dreamerBody(pose), drift);
    return { body, slips: slipsOf(body, drift) };
};

const statureOf = ({ bare }: DreamerState): number => (bare ? bareStature : stature);

/**
 * Where on its blank face two eyes would be, from where it stands: they show only as points of light in the dark
 * (`rendering/StatueEyes.ts`). They stay level and together however far its head has come apart.
 */
export const dreamerEyes = (pose: DreamerPose, state: DreamerState = {}): Vec3[] => {
    const { body, slips } = cutBody(pose, state);
    return eyePoints(body, slips).map((point) => times(point, statureOf(state)));
};

const stonesOf = (body: DreamerBody, bare: boolean): Stone[] => [
    ...headStones(body),
    ...cowlStones(body),
    ...(bare ? sweatshirtStones(body) : [...sweatshirtFront(body), ...coatStones(body)]),
    ...trouserStones(body),
];

/**
 * The statue of the dreamer, always the same person, in `pose`: in their coat, or `bare` without it, and come apart as
 * `state` says, or only a piece of them. It stands on the floor at its origin facing +z.
 */
export const drawDreamerStatue = (mesh: MeshBatcher, pose: DreamerPose, state: DreamerState = {}): void =>
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { scale: statureOf(state) } },
        () => {
            const name = dreamerName(pose, state);
            const { piece } = state;
            if (piece) {
                mesh.faceted(dreamerStone, name, () => pieceMesh(piece, cells.hand));
                return;
            }
            const { body, slips } = cutBody(pose, state);
            mesh.faceted(dreamerStone, `${name}:stones`, () =>
                meshStones(slips.reduce(slipped, stonesOf(body, state.bare ?? false))),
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
