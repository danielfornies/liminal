import type { MaterialKey } from '../../materials/materialCatalog';
import type { Likeness } from '../../materials/textures/likenesses';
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

/** Where a likeness stands in its frame, how many times its own size, and whether only its coarse level is ever drawn. */
type Standing = { foot?: Vec3; scale?: number; coarse?: boolean };

/** A small thing scanned with its photograph. */
export const drawLikeness = (
    mesh: MeshBatcher,
    id: Likeness,
    { foot: [x, y, z] = [0, 0, 0], scale = 1, coarse = false }: Standing = {},
): void => {
    const shape = shapeOf(id);
    const [, [, tall]] = shape.bounds;
    mesh.withFrame(
        { position: [x, z], turns: 0, pose: { scale } },
        () =>
            mesh.carved(
                id,
                {
                    name: `likeness:${id}`,
                    tall,
                    triangles: shape.fine.length / 3,
                    make: (fine) => looseLikeness(shape, fine),
                },
                coarse,
            ),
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

    const [x, y, z] = middle;
    const scale = radius / likenessReach(scanned);
    inPlaceOf(mesh, plain, () => drawLikeness(mesh, scanned, { foot: [x, y - radius, z], scale, coarse: true }));
};
