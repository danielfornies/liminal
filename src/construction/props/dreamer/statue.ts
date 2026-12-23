import type { MaterialKey } from '../../../materials/materialCatalog';
import { MeshBatcher } from '../../MeshBatcher';
import { placed, roundCone, type Solid, smoothUnion } from '../../sculpt/sdf';
import { type WeldedGeometry, welded } from '../../weld';
import { plus, times } from '../figures';
import { clothedSolid, neckwearSolid, ribsSolid, shoesSolid } from './clothes';
import { bandsSolid } from './coat';
import { handSolid } from './hand';
import { headSolid } from './head';
import { type DreamerBody, type DreamerPose, dreamerBody } from './poses';
import { fingersLeft, fingersLost, wearAt, wearStep, weathered, wornBody } from './wear';

/** The stone the statue of the dreamer is cut from. */
export const dreamerStone: MaterialKey = 'wornStone';

/** How much bigger than life the statue stands: a little taller than the player. */
const stature = 1.06;
/** And without its coat, a little smaller. */
const bareStature = 1.035;

/** The cubes each part is meshed with, in metres: hair, fingers and the edges of cloth finer than its folds. */
const cells = {
    clothes: 0.0205,
    bareClothes: 0.0176,
    ribs: 0.009,
    bands: 0.011,
    neckwear: 0.01,
    shoes: 0.0095,
    head: 0.0055,
    hand: 0.0068,
} as const;

const wornCells = { clothes: 0.0155, neckwear: 0.0125, shoes: 0.012, head: 0.0072, hand: 0.0068 } as const;

const headSize = 1.06;

const neckedHead = ({ head, neck, up }: DreamerBody): Solid =>
    smoothUnion(
        0.02,
        placed(headSolid(), { ...head, scale: headSize }),
        roundCone(plus(neck, times(up, -0.05)), plus(head.at, [0, -0.025, 0]), 0.057, 0.052),
    );

/** How the statue has changed since it was carved: `bare`, its coat put off; `wear`, how far it has worn away, 0 to 1. */
export type DreamerState = { bare?: boolean; wear?: number };

/** One part of the statue to mesh. */
type Part = { name: string; cell: number; solid: () => Solid };

/** The statue as it was carved. */
const carved = (body: DreamerBody, bare: boolean): Part[] => [
    { name: 'clothes', cell: bare ? cells.bareClothes : cells.clothes, solid: () => clothedSolid(body, bare) },
    bare
        ? { name: 'ribs', cell: cells.ribs, solid: () => ribsSolid(body) }
        : { name: 'bands', cell: cells.bands, solid: () => bandsSolid(body) },
    { name: 'neckwear', cell: cells.neckwear, solid: () => neckwearSolid(body, { bare }) },
    { name: 'shoes', cell: cells.shoes, solid: () => shoesSolid(body) },
    { name: 'head', cell: cells.head, solid: () => neckedHead(body) },
    ...body.arms.map(({ side, bones, hand }) => ({
        name: `hand:${side}`,
        cell: cells.hand,
        solid: () => handSolid(bones.joint, bones.end, hand, side),
    })),
];

/** The statue worn away by `step`, its coarser detail meshed coarser. The coat's bands have worn into its cloth. */
const wornAway = (whole: DreamerBody, pose: DreamerPose, bare: boolean, step: number): Part[] => {
    const wear = wearAt(step);
    const body = wornBody(whole, pose, wear);
    const { cloth, neck, depth, bite } = wear;
    const part = (name: string, cell: number, spread: number, solid: () => Solid, deep = depth): Part => ({
        name,
        cell,
        solid: () => weathered(solid(), cell, spread, deep),
    });
    return [
        {
            name: 'clothes',
            cell: wornCells.clothes,
            solid: () => {
                const soften = (solid: Solid) => weathered(solid, wornCells.clothes, cloth, depth);
                return clothedSolid(body, bare, { soften, bite });
            },
        },
        part('neckwear', wornCells.neckwear, neck, () => neckwearSolid(body, { bare, worn: step > 1 }), depth * 0.4),
        part('shoes', wornCells.shoes, cloth * 0.5, () => shoesSolid(body), depth * 0.6),
        part('head', wornCells.head, wear.head, () => neckedHead(body), depth * 0.15),
        ...body.arms
            .filter(({ broken }) => !broken)
            .map(({ side, bones, hand }) =>
                part(
                    `hand:${side}`,
                    wornCells.hand,
                    wear.hand,
                    () =>
                        fingersLost(
                            handSolid(bones.joint, bones.end, hand, side),
                            bones.end,
                            hand.fingers,
                            hand.palm,
                            fingersLeft(pose, wear),
                        ),
                    depth * 0.3,
                ),
            ),
    ];
};

/**
 * The statue of the dreamer, always the same person, in `pose`: in their coat, or `bare` without it, and worn away as far
 * as `wear` says, in three steps. It stands on the floor at its origin facing +z.
 */
export const drawDreamerStatue = (
    mesh: MeshBatcher,
    pose: DreamerPose,
    { bare = false, wear = 0 }: DreamerState = {},
): void =>
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { scale: bare ? bareStature : stature } },
        () => {
            const step = wearStep(wear);
            const body = dreamerBody(pose);
            const parts = step ? wornAway(body, pose, bare, step) : carved(body, bare);
            const state = `${bare ? ':bare' : ''}${step ? `:worn${step}` : ''}`;
            for (const { name, cell, solid } of parts)
                mesh.sculpture(dreamerStone, `dreamer:${pose}${state}:${name}`, cell, solid);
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
