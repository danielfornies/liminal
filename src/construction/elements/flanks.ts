import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { FacadeStyle } from '../../types/zones';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeWallHeight } from '../walls';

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
    const normal = wallFaceNormal(side);
    const face = (material: MaterialKey, [from, to]: Vec2, [low, high]: Vec2, out: number): void =>
        mesh.quad(
            material,
            [
                wallFacePoint(side, from, low, out - behind),
                wallFacePoint(side, to, low, out - behind),
                wallFacePoint(side, to, high, out - behind),
                wallFacePoint(side, from, high, out - behind),
            ],
            normal,
        );
    face(random.pick(facings), [0, size], [foot, top], proud.face);
    const count = Math.round(size / window.every);
    const isBlind = Array.from({ length: count }, () => random.chance(odds.blind));
    for (let floor = foot + 0.5; floor + storey < top; floor += storey)
        for (let index = 0; index < count; index++) {
            const isLit = random.chance(odds.lit);
            if (isBlind[index]) continue;

            const middle = ((index + 0.5) / count) * size;
            const across: Vec2 = [middle - window.wide / 2, middle + window.wide / 2];
            const heights: Vec2 = [floor + 0.8, floor + 0.8 + window.high];
            if (!behind)
                face(
                    'concrete',
                    [across[0] - 0.12, across[1] + 0.12],
                    [heights[0] - 0.14, heights[1] + 0.1],
                    proud.frame,
                );
            face(isLit ? 'litWindow' : 'darkWindow', across, heights, proud.glass);
        }
};
