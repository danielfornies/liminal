import type { MaterialKey } from '../../../materials/materialCatalog';
import { MeshBatcher } from '../../MeshBatcher';
import { placed, roundCone, type Solid, smoothUnion } from '../../sculpt/sdf';
import { type WeldedGeometry, welded } from '../../weld';
import { plus, times } from '../figures';
import { clothedSolid, neckwearSolid, ribsSolid, shoesSolid, wornClothes, wornNeckwear } from './clothes';
import { bandsSolid } from './coat';
import { handSolid } from './hand';
import { headSolid } from './head';
import { type DreamerBody, type DreamerPose, dreamerBody } from './poses';
import { fingersLeft, fingersLost, sheared, type Wear, wearAt, wearStep, weathered, wornBody } from './wear';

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

const neckedHead = ({ head, neck, up }: DreamerBody, bareHead = headSolid()): Solid =>
    smoothUnion(
        0.02,
        placed(bareHead, { ...head, scale: headSize }),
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
    { name: 'neckwear', cell: cells.neckwear, solid: () => neckwearSolid(body, bare) },
    { name: 'shoes', cell: cells.shoes, solid: () => shoesSolid(body) },
    { name: 'head', cell: cells.head, solid: () => neckedHead(body) },
    ...body.arms.map(({ side, bones, hand }) => ({
        name: `hand:${side}`,
        cell: cells.hand,
        solid: () => handSolid(bones.joint, bones.end, hand, side),
    })),
];

/** The statue worn away, its coarser detail meshed coarser. The coat's bands have worn into its cloth. */
const wornAway = (whole: DreamerBody, pose: DreamerPose, bare: boolean, wear: Wear): Part[] => {
    const body = wornBody(whole, pose, wear);
    const { cloth, neck, depth } = wear;
    const softenAt = (cell: number, spread: number, deep: number) => (solid: Solid) =>
        weathered(solid, cell, spread, deep);
    const { clothes, neckwear, shoes, head, hand: palm } = wornCells;
    const softHead = (): Solid => {
        const soft = softenAt(head / headSize, wear.head, depth * 0.15)(headSolid());
        return neckedHead(body, wear.maimed ? sheared(soft) : soft);
    };
    return [
        {
            name: 'clothes',
            cell: clothes,
            solid: () => wornClothes(body, bare, wear, softenAt(clothes, cloth, depth)),
        },
        {
            name: 'neckwear',
            cell: neckwear,
            solid: () => wornNeckwear(body, bare, wear.hood, softenAt(neckwear, neck, depth * 0.3)),
        },
        { name: 'shoes', cell: shoes, solid: () => softenAt(shoes, cloth * 0.5, depth * 0.6)(shoesSolid(body)) },
        { name: 'head', cell: head, solid: softHead },
        ...body.arms
            .filter(({ broken }) => !broken)
            .map(({ side, bones, hand }) => ({
                name: `hand:${side}`,
                cell: palm,
                solid: () => {
                    const whole = handSolid(bones.joint, bones.end, hand, side);
                    const left = fingersLost(whole, bones.end, hand.fingers, hand.palm, fingersLeft(pose, wear));
                    return softenAt(palm, wear.hand, depth * 0.3)(left);
                },
            })),
    ];
};

/** A name for the statue in `pose` and `state` that says everything that shapes it. */
export const dreamerName = (pose: DreamerPose, { bare = false, wear = 0 }: DreamerState = {}): string => {
    const step = wearStep(wear);
    return `dreamer:${pose}${bare ? ':bare' : ''}${step ? `:worn${step}` : ''}`;
};

/** The stone the statue is of once it has worn away as far as `wear`: what to have ready before it is shown. */
export const dreamerStoneAt = ({ wear = 0 }: DreamerState = {}): MaterialKey => wearAt(wear)?.stone ?? dreamerStone;

/**
 * The statue of the dreamer, always the same person, in `pose`: in their coat, or `bare` without it, and worn away as far
 * as `wear` says, in three steps. It stands on the floor at its origin facing +z.
 */
export const drawDreamerStatue = (mesh: MeshBatcher, pose: DreamerPose, state: DreamerState = {}): void =>
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { scale: state.bare ? bareStature : stature } },
        () => {
            const { bare = false, wear = 0 } = state;
            const worn = wearAt(wear);
            const body = dreamerBody(pose);
            const stone = dreamerStoneAt(state);
            for (const { name, cell, solid } of worn ? wornAway(body, pose, bare, worn) : carved(body, bare))
                mesh.sculpture(stone, `${dreamerName(pose, state)}:${name}`, cell, solid);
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
