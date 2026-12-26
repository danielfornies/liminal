import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { FacadeStyle } from '../../types/zones';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeOpeningHeight, edgeOpeningLevel, edgeWallHeight } from '../walls';

/** The fronts no taller than a booth or a garden wall, over which a wall that hides something higher up would stand bare. */
const lowStyles: ReadonlySet<FacadeStyle> = new Set(['fair', 'garden']);

/** How a flank is drawn, in metres: from how far over the low fronts, how much of it is worth drawing, and its windows. */
const flankConfig = {
    clears: 0.8,
    least: 3.4,
    storey: 3.2,
    window: { wide: 1.1, high: 1.45, every: 3.2 },
    /** The share of windows that are walled up, and of the rest, that are lit. */
    odds: { blind: 0.16, lit: 0.07 },
    /** How far its face and its windows stand before the wall, so that the two never flicker. */
    proud: { face: 0.06, frame: 0.11, glass: 0.14 },
} as const;

const facings = ['brickDark', 'streakedConcrete', 'yellowBrick', 'grimeConcrete', 'brickRed'] as const;

/** From how high the wall on `side` is the flank of a building behind the low fronts of `style`; undefined where it is not. */
export const flankFoot = (owner: EdgeOwner, side: Side, style: FacadeStyle | undefined): number | undefined => {
    if (!style || !lowStyles.has(style)) return undefined;

    const foot = owner.info.zone.ceilingHeight + flankConfig.clears;
    return edgeWallHeight(owner, side) - foot < flankConfig.least ? undefined : foot;
};

/**
 * The side of the building that stands behind the low fronts on `side`, where the place beyond lies so much higher that its
 * wall shows over them: storey over storey of windows in a facing of its own. Seen from afar it stands `behind` the wall's
 * face by so many metres.
 */
export const drawFlank = (
    owner: EdgeOwner,
    mesh: MeshBatcher,
    side: Side,
    style: FacadeStyle | undefined,
    behind = 0,
): void => {
    const foot = flankFoot(owner, side, style);
    if (foot === undefined) return;

    const { info, size } = owner;
    const { storey, window, odds, proud } = flankConfig;
    const top = edgeWallHeight(owner, side);
    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'flank', side));
    const face = facesOn(mesh, side, -behind);
    face(random.pick(facings), [0, size], [foot, top], proud.face);
    drawWindowRows(face, random, size, [foot + 1.3, top - storey + 0.8], {
        storey,
        window,
        odds,
        proud,
        isAfar: behind > 0,
    });
};

/** Lays an upright piece of a wall, so long and so high, `out` metres before it. */
type LayFace = (material: MaterialKey, along: Vec2, heights: Vec2, out: number) => void;

/** Lays pieces `depth` metres before the face of the wall on `side`, or with `isBack`, before its other face, turned to the land beyond. */
const facesOn =
    (mesh: MeshBatcher, side: Side, depth: number, isBack = false): LayFace =>
    (material, [from, to], [low, high], out) => {
        const at = (along: number, up: number): Vec3 =>
            wallFacePoint(side, along, up, isBack ? -worldConfig.wallHalfThickness - depth - out : depth + out);
        const [nx, , nz] = wallFaceNormal(side);
        mesh.quad(
            material,
            [at(from, low), at(to, low), at(to, high), at(from, high)],
            isBack ? [-nx, 0, -nz] : [nx, 0, nz],
        );
    };

type WindowRows = {
    storey: number;
    window: { wide: number; high: number; every: number };
    odds: { blind: number; lit: number };
    proud: { frame: number; glass: number };
    /** Seen from too far off for the frames to show. */
    isAfar: boolean;
    /** Whether a way through the wall leaves room for a window there. */
    isClear?: (across: Vec2, sill: number) => boolean;
};

/** Storey over storey of windows along a wall `size` long, the first sill at `sills[0]` and none at or over `sills[1]`. */
const drawWindowRows = (face: LayFace, random: SeededRandom, size: number, sills: Vec2, rows: WindowRows): void => {
    const { storey, window, odds, proud, isAfar, isClear } = rows;
    const count = Math.round(size / window.every);
    const isBlind = Array.from({ length: count }, () => random.chance(odds.blind));
    for (let sill = sills[0]; sill < sills[1]; sill += storey)
        for (let index = 0; index < count; index++) {
            const isLit = random.chance(odds.lit);
            const middle = ((index + 0.5) / count) * size;
            const across: Vec2 = [middle - window.wide / 2, middle + window.wide / 2];
            if (isBlind[index] || isClear?.(across, sill) === false) continue;

            const heights: Vec2 = [sill, sill + window.high];
            if (!isAfar)
                face(
                    'concrete',
                    [across[0] - 0.12, across[1] + 0.12],
                    [heights[0] - 0.14, heights[1] + 0.1],
                    proud.frame,
                );
            face(isLit ? 'litWindow' : 'darkWindow', across, heights, proud.glass);
        }
};

/** The windows on the other side of a terrace, in metres, and the share of them walled up or lit. */
const terraceBack = {
    storey: 2.75,
    sill: 1.5,
    under: 0.5,
    window: { wide: 0.95, high: 1.15, every: 2.65 },
    odds: { blind: 0.2, lit: 0.1 },
    proud: { frame: 0.03, glass: 0.05 },
} as const;

/**
 * The other side of a terrace of houses on `side`, where open land lies beyond that raises no wall of its own there: rows of
 * windows over that land, and none where the way through is. Seen from afar it stands `behind` as the wall does.
 */
export const drawTerraceBack = (
    owner: EdgeOwner,
    mesh: MeshBatcher,
    side: Side,
    style: FacadeStyle | undefined,
    behind = 0,
): void => {
    const { info, size } = owner;
    const { neighbor, rise, shape } = info.edges[side];
    const border = zones[neighbor.zone].form?.border;
    if (style !== 'suburb' || !border || border === 'cliff') return;

    const { storey, sill, under, window, odds, proud } = terraceBack;
    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'terrace back', side));
    const span = openSpanOf(shape);
    const head = edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side) + 0.3;
    drawWindowRows(
        facesOn(mesh, side, 0, true),
        random,
        size,
        [rise + sill, edgeWallHeight(owner, side) - window.high - under],
        {
            storey,
            window,
            odds,
            proud,
            isAfar: behind > 0,
            isClear: ([from, to], foot) => !span || foot > head || to < span[0] - 0.3 || from > span[1] + 0.3,
        },
    );
};
