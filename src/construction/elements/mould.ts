import { repeatMetersOf } from '../../materials/materialCatalog';
import { algaeOverWater, type Mould, mouldCells, moulds } from '../../materials/wallSheets';
import type { Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { sheetCorners, sheetPiece } from './hangingParts';
import { freeStretches, placementOn, takeSpot, type WallFaces } from './wallFace';

/**
 * What grows on a wall that is kept wet: mould in patches that run together, and algae along the line of the water that stands
 * against it. Both are cut from sheets (`materials/textures/mouldTexture.ts`) and lie flat on the wall.
 */

/** How often each mould grows where nothing says otherwise. */
const usual: Partial<Record<Mould, number>> = { black: 4, damp: 3, green: 2.2, rot: 1.2 };

/** How far off the wall the first patch lies, and each one over it, in metres, so that none flickers through another. */
const layers = { first: 0.005, apart: 0.0011 } as const;

/** How much of its half a patch fills at the widest: the rest of its cell fades out. */
const filled = 0.92;

/**
 * Mould on a wall round `center` (x along the wall, y up it), out to about `radius`: one kind that has settled there, in a
 * patch or two, and smaller ones strayed from them. Nothing goes above `top`. `spread`, from 0 to 1, is how far it has got.
 */
export const addMould = (
    context: ChunkContext,
    center: Vec2,
    radius: number,
    top: number,
    { spread = 1, kinds = usual }: { spread?: number; kinds?: Partial<Record<Mould, number>> } = {},
): void => {
    const { random } = context;
    const settled = random.weighted(kinds);
    const patches = random.integer(3, 6);
    for (let patch = 0; patch < patches; patch++) {
        const isFirst = patch === 0;
        const kind = isFirst || random.chance(0.65) ? settled : random.weighted(kinds);
        const half = radius * (isFirst ? 1 : random.range(0.3, 0.7)) * spread;
        const angle = random.range(0, Math.PI * 2);
        const away = isFirst ? 0 : radius * random.range(0.55, 1.05) * spread;
        const askew = random.range(0, Math.PI * 2);
        const x = center[0] + Math.cos(angle) * away;
        const y = Math.min(center[1] + Math.sin(angle) * away, top - half * filled);
        sheetPiece(context, 'mould', mouldCells[moulds.indexOf(kind)], [half * 2, half * 2], {
            askew,
            at: [x, y - half],
            out: layers.first + patch * layers.apart,
        });
    }
};

/** Mould in `count` places on the bare walls of a room, its foot anywhere in `bottom` metres over the floor. */
export const mouldWalls = (
    context: ChunkContext,
    walls: WallFaces,
    {
        count,
        radius,
        bottom,
        kinds,
    }: { count: number; radius: Vec2; bottom: Vec2; kinds?: Partial<Record<Mould, number>> },
): void => {
    const { random } = context;
    for (let place = 0; place < count; place++) {
        const reach = random.range(...radius);
        const spot = takeSpot(walls, random, [reach * 2, reach * 2], bottom);
        if (!spot) continue;

        context.mesh.withFrame(placementOn(spot.face, spot.x), () =>
            addMould(context, [0, spot.bottom + reach], reach, spot.face.top, { kinds }),
        );
    }
};

/** Algae along every bare stretch of wall at `level`, most of it over that: alive where the water stands, dried where it stood. */
export const growAlgae = (
    { mesh, random }: ChunkContext,
    walls: WallFaces,
    level: number,
    algae: 'waterlineAlgae' | 'driedAlgae',
): void => {
    const [across, tall] = repeatMetersOf(algae);
    const [foot, head] = [level - tall * (1 - algaeOverWater), level + tall * algaeOverWater];
    const lowest = Math.max(0, foot);
    const bare: WallFaces = { ...walls, isFree: walls.isBare };
    for (const face of walls.faces)
        for (const [from, to] of freeStretches(bare, face, [lowest, head], 0.3)) {
            const start = random.next();
            mesh.withFrame(placementOn(face, from), () =>
                mesh.quad(
                    algae,
                    [
                        [0, lowest, layers.first],
                        [to - from, lowest, layers.first],
                        [to - from, head, layers.first],
                        [0, head, layers.first],
                    ],
                    [0, 0, 1],
                    sheetCorners({ u: [start, start + (to - from) / across], v: [(lowest - foot) / tall, 1] }),
                ),
            );
        }
};
