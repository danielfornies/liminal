import { type BufferAttribute, Group, Matrix4, type Mesh, type Object3D, Vector3 } from 'three';
import type { AnimatedGlow, MaterialLibrary } from '../materials/MaterialLibrary';
import type { DoorHandle } from '../types/doors';
import type { LeafParts } from '../world/DoorSystem';
import type { SeenAt } from './MeshBatcher';
import { type DrawnMesh, joinedDraws } from './merge';

/** A door's leaf drawn in its own frame, and each part of it that gives to the hand drawn about its spindle. */
export type DrawnLeaf = { meshes: DrawnMesh[]; handles: { handle: DoorHandle; meshes: DrawnMesh[] }[] };

/** Something drawn in the frame of `on`, a part of the leaf that `parts` moves. */
type Carried = { drawn: DrawnMesh; on: Object3D; parts: LeafParts };

/** The meshes leaves are drawn in, the glows among them, and those shown only from near by or from far off. */
export type HungLeaves = { meshes: Mesh[]; animated: AnimatedGlow[]; nearby: { mesh: Mesh; seen: SeenAt }[] };

type MeshMaker = (drawn: DrawnMesh) => { mesh: Mesh; animated: AnimatedGlow[] };

/** What a leaf moves by: standing at its hinge, not yet turned, its handles at rest. */
export const partsOf = ({ handles }: DrawnLeaf, hinge: Vector3): LeafParts => {
    const parts: LeafParts = {
        turn: new Group(),
        slide: new Group(),
        handles: handles.map(({ handle }) => {
            const part = new Group();
            part.position.set(handle.pivot[0], handle.pivot[1], 0);
            return { part, handle };
        }),
    };
    parts.turn.position.copy(hinge);
    parts.turn.add(parts.slide);
    for (const { part } of parts.handles) parts.slide.add(part);
    return parts;
};

const standing = new Matrix4();
const point = new Vector3();

/** Where `on` stands in the chunk: on its leaf, under every part that moves it. */
const standingOf = ({ on, parts }: Carried): Matrix4 => {
    standing.identity();
    for (let part: Object3D | null = on; part; part = part === parts.turn ? null : part.parent) {
        part.updateMatrix();
        standing.premultiply(part.matrix);
    }
    return standing;
};

/** One mesh of all that is `carried`, alike in what draws it, each part brought along whenever its leaf moves. */
const carriedMesh = (carried: readonly Carried[], meshOf: MeshMaker): ReturnType<MeshMaker> => {
    const [drawn, stretches] = joinedDraws(carried.map((each) => each.drawn));
    const made = meshOf(drawn);
    const { geometry } = made.mesh;
    const positions = geometry.getAttribute('position') as BufferAttribute;
    const normals = geometry.getAttribute('normal') as BufferAttribute;
    const bound = () => {
        geometry.computeBoundingSphere();
        if (geometry.boundingBox) geometry.computeBoundingBox();
    };
    for (const [index, each] of carried.entries()) {
        const { from, to } = stretches[index];
        const { positions: ownPositions, normals: ownNormals } = each.drawn.corners;
        const follow = () => {
            const stand = standingOf(each);
            for (let corner = 0; corner < to - from; corner++) {
                point.fromArray(ownPositions, corner * 3).applyMatrix4(stand);
                point.toArray(positions.array, (from + corner) * 3);
                point.fromArray(ownNormals, corner * 3).transformDirection(stand);
                point.toArray(normals.array, (from + corner) * 3);
            }
        };
        follow();
        const { parts } = each;
        const others = parts.follow;
        parts.follow = () => {
            others?.();
            follow();
            for (const attribute of [positions, normals]) {
                // Only the corners that moved go to the GPU, not every door of the room.
                attribute.addUpdateRange(from * 3, (to - from) * 3);
                attribute.needsUpdate = true;
            }
            bound();
        };
    }
    bound();
    return made;
};

/**
 * The leaves of a chunk's doors, their glass and their handles, in chunk coordinates: one mesh for each paint and
 * each other material, however many doors there are. A leaf is a few hundred corners and seldom moves, so it carries
 * them along itself (`LeafParts.follow`), where meshes of its own would cost several draws a door. What mirrors the
 * room reads it from where it hangs, so it stays a mesh on its own leaf.
 */
export const hangLeaves = (
    leaves: readonly { drawn: DrawnLeaf; parts: LeafParts }[],
    library: MaterialLibrary,
    meshOf: MeshMaker,
): HungLeaves => {
    const alike = new Map<string, Carried[]>();
    const animated: AnimatedGlow[] = [];
    for (const { drawn: leaf, parts } of leaves) {
        const carried = [
            ...leaf.meshes.map((drawn): Carried => ({ drawn, on: parts.slide, parts })),
            ...leaf.handles.flatMap(({ meshes }, index) =>
                meshes.map((drawn): Carried => ({ drawn, on: parts.handles[index].part, parts })),
            ),
        ];
        for (const each of carried) {
            const { paint, parts: slots } = each.drawn;
            const { mirror, reflective } = library.roleOf(slots[0].slot.material);
            if (mirror || reflective) {
                const made = meshOf(each.drawn);
                each.on.add(made.mesh);
                animated.push(...made.animated);
                continue;
            }
            const { slot } = slots[0];
            const key = paint ? `${paint}:${JSON.stringify(slot.seen)}` : JSON.stringify(slot);
            alike.set(key, [...(alike.get(key) ?? []), each]);
        }
    }
    const made = [...alike.values()].map((carried) => ({
        ...carriedMesh(carried, meshOf),
        seen: carried[0].drawn.parts[0].slot.seen,
    }));
    return {
        meshes: made.map(({ mesh }) => mesh),
        animated: [...animated, ...made.flatMap((each) => each.animated)],
        nearby: made.flatMap(({ mesh, seen }) => (seen ? [{ mesh, seen }] : [])),
    };
};
