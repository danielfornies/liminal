import type { MaterialKey } from '../../materials/materialCatalog';
import { type Likeness, likenesses } from '../../materials/textures/likenesses';
import { clamp } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { decodeLikeness, type LikenessShape, looseLikeness } from './likenessShape';
import { likenessShapes } from './likenessShapes';

const shapes = new Map<Likeness, LikenessShape>();

const shapeOf = (id: Likeness): LikenessShape => {
    let shape = shapes.get(id);
    if (!shape) {
        shape = decodeLikeness(Uint8Array.from(atob(likenessShapes[id]), (letter) => letter.charCodeAt(0)));
        shapes.set(id, shape);
    }
    return shape;
};

/** Half as far across as a likeness is at its widest, in metres. */
export const likenessReach = (id: Likeness): number => {
    const [min, max] = shapeOf(id).bounds;
    return Math.max(max[0] - min[0], max[2] - min[2]) / 2;
};

/** Where a likeness stands in its frame, and how many times its own size. */
type Standing = { foot?: Vec3; scale?: number };

/** A small thing scanned with its photograph. */
export const drawLikeness = (
    mesh: MeshBatcher,
    id: Likeness,
    { foot: [x, y, z] = [0, 0, 0], scale = 1 }: Standing = {},
): void => {
    const shape = shapeOf(id);
    const [, [, tall]] = shape.bounds;
    mesh.withFrame(
        { position: [x, z], turns: 0, pose: { scale } },
        () =>
            mesh.carved(id, {
                name: `likeness:${id}`,
                tall,
                triangles: shape.fine.length / 3,
                make: (fine) => looseLikeness(shape, fine),
            }),
        y,
    );
};

/**
 * Draws `likeness` where `plainer` drew a plainer one of its own before. That is still asked, so the numbers it draws and what
 * it weighs in the room stay as they were, and nothing beside it moves.
 */
export const inPlaceOf = (mesh: MeshBatcher, plainer: () => void, likeness: () => void): void => {
    mesh.lift(plainer);
    mesh.withoutHolding(likeness);
};

/** The fruit that is scanned rather than modelled, by what that would have been made of. */
export const scannedFruit: Partial<Record<MaterialKey, Likeness>> = {
    plasticRed: 'redApple',
    carOxblood: 'redApple',
    signOrange: 'redApple',
    signalRed: 'redApple',
    plasticYellow: 'lemon',
    carMustard: 'lemon',
    leaf: 'greenLime',
    plumVelvet: 'pomegranate',
};

/** How far over a fruit lies, in radians: the long ones on their sides, the round ones a little askew. */
const tipped: Partial<Record<Likeness, number>> = { lemon: 1.45, greenLime: 1.5, redApple: 0.35, pomegranate: 0.5 };

/**
 * Where the middle of each of `count` pieces of fruit lies, of `radius` each, heaped round the middle of a bowl whose lowest lie at
 * `height`: a ring of them, each against the next, and one on top once there are more than three.
 */
export const heapedFruit = (count: number, radius: number, height: number, turn: number): Vec3[] => {
    const inRing = clamp(count - 1, 3, 5);
    const out = (radius * 1.02) / Math.sin(Math.PI / inRing);
    const ring = Array.from({ length: Math.min(count, inRing) }, (_, index): Vec3 => {
        const angle = turn + (index / inRing) * Math.PI * 2;
        return [Math.cos(angle) * out, height, Math.sin(angle) * out];
    });
    return count > inRing ? [...ring, [0, height + Math.sqrt(Math.max(0, 4 * radius ** 2 - out ** 2)), 0]] : ring;
};

/** A scanned fruit round `middle`, `scale` times its own size, tipped over by `pitch` and turned a way of its own. */
const layFruit = (mesh: MeshBatcher, id: Likeness, [x, y, z]: Vec3, scale: number, pitch = 0): void => {
    const yaw = hashUnit(Math.round(x * 1e4), Math.round(z * 1e4)) * Math.PI * 2;
    mesh.withFrame(
        { position: [x, z], turns: 0, pose: { yaw, pitch } },
        () => drawLikeness(mesh, id, { foot: [0, (-likenesses[id].height * scale) / 2, 0], scale }),
        y,
    );
};

/** A scanned fruit left by itself: a round one on its foot, a long one on its side. */
export const drawLoneFruit = (mesh: MeshBatcher, id: Likeness): void => {
    const pitch = tipped[id] ?? 0;
    if (pitch < 1) drawLikeness(mesh, id);
    else layFruit(mesh, id, [0, likenessReach(id) * 1.05, 0], 1, pitch);
};

/** A piece of fruit round `middle`, for a bowl of them, a ball with so many `segments` where it is not scanned. */
export const drawFruit = (
    mesh: MeshBatcher,
    material: MaterialKey,
    middle: Vec3,
    { radius, segments }: { radius: number; segments: number },
): void => {
    const plain = () => mesh.sphere(material, middle, radius, segments);
    const scanned = scannedFruit[material];
    if (!scanned) return plain();

    inPlaceOf(mesh, plain, () => layFruit(mesh, scanned, middle, radius / likenessReach(scanned), tipped[scanned]));
};
