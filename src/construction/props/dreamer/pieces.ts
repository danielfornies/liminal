import { Quaternion, Vector3 } from 'three';
import { dot, minus, times, unit } from '../../../shared/vectors';
import type { Vec3 } from '../../../types/geometry';
import { meshSolid, type SculptedMesh } from '../../sculpt/surfaceNets';
import { sweatshirtFront } from './clothes';
import { coatStones } from './coat';
import { headFrame, trunkFrame } from './frames';
import { handSolid } from './hand';
import { headStones } from './head';
import { type DreamerBody, dreamerBody } from './poses';
import { meshStones, type Plane, type Stone, slipped } from './stone';

/**
 * A piece the statue has lost, found on a floor (`world/LostPiece.ts`): its hooded head tipped back
 * on a slanting cut; a forearm standing on its elbow, the hand reaching up; or a slab of its waist.
 */
export const dreamerPieces = ['face', 'hand', 'waist'] as const;
export type DreamerPiece = (typeof dreamerPieces)[number];

/** A piece as it is cut from the body, and which way of the body's the floor is on where it is found. */
type Cut = { stones: Stone[]; hand?: SculptedMesh; down: Vec3 };

/** What is left of `stones` on the near side of every one of `planes`. */
const cutTo = (stones: readonly Stone[], planes: readonly Plane[]): Stone[] =>
    planes.reduce<Stone[]>(
        (left, from) => slipped(left, { parts: ['head', 'trunk', 'skirts'], from, by: 'gone' }),
        [...stones],
    );

/** How much bigger than on the statue a piece is, so that it is not taken for litter from across a room. */
const larger = 1.25;

const facingFrom = (through: Vec3, facing: Vec3): Plane => ({ facing, reach: dot(through, facing) });

const cuts: Record<DreamerPiece, (body: DreamerBody, cell: number) => Cut> = {
    face: (body) => {
        const at = headFrame(body);
        const way = (x: number, y: number, z: number): Vec3 => unit(minus(at(x, y, z), at(0, 0, 0)));
        // Tipped back on the cut, so that it looks up at whoever stands over it.
        const under = way(0.14, -0.62, -0.78);
        return { stones: cutTo(headStones(body), [facingFrom(at(0, -0.1, -0.05), under)]), down: under };
    },
    hand: (body, cell) => {
        const [arm] = body.arms;
        const { joint, end } = arm.bones;
        const along = unit(minus(end, joint));
        return {
            stones: coatStones(body).filter(
                ({ part, planes }) =>
                    part === 'forearm' && planes.every(({ facing, reach }) => dot(end, facing) <= reach + 0.2),
            ),
            hand: meshSolid(handSolid(joint, end, arm.hand, arm.side), cell),
            // Not quite upright, its palm a little towards the floor.
            down: unit(minus(times(arm.hand.palm, 0.14), along)),
        };
    },
    waist: (body) => {
        const at = trunkFrame({ ...body, twist: 0, hunch: 0 });
        const facing = unit([0.12, 1, 0]);
        const under = times(facing, -1);
        const planes = [facingFrom(at(0, 0.02, 0), under), facingFrom(at(0, 0.13, 0), facing)];
        const stones = [...sweatshirtFront(body), ...coatStones(body)].filter(
            ({ part }) => part === 'trunk' || part === 'skirts',
        );
        return { stones: cutTo(stones, planes), down: under };
    },
};

/** `piece` as it is found on the floor, the middle of it over the origin. */
export const pieceMesh = (piece: DreamerPiece, cell: number): SculptedMesh => {
    const { stones, hand, down } = cuts[piece](dreamerBody('waiting'), cell);
    const meshes = [meshStones(stones), ...(hand ? [hand] : [])];
    const turn = new Quaternion().setFromUnitVectors(new Vector3(...down), new Vector3(0, -1, 0));
    const turned = (from: (mesh: SculptedMesh) => Float32Array): Float32Array => {
        const all = Float32Array.from(meshes.flatMap((mesh) => [...from(mesh)]));
        const point = new Vector3();
        for (let i = 0; i < all.length; i += 3) point.fromArray(all, i).applyQuaternion(turn).toArray(all, i);
        return all;
    };
    const positions = turned((mesh) => mesh.positions);
    const low: Vec3 = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    const high = times(low, -1);
    for (let i = 0; i < positions.length; i++) {
        low[i % 3] = Math.min(low[i % 3], positions[i]);
        high[i % 3] = Math.max(high[i % 3], positions[i]);
    }
    const origin = [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2];
    return {
        positions: positions.map((value, i) => (value - origin[i % 3]) * larger),
        normals: turned((mesh) => mesh.normals),
    };
};
