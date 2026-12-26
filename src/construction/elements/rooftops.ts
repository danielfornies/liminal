import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { FacadeStyle } from '../../types/zones';
import { wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeWallHeight } from '../walls';
import { flankFoot } from './flanks';

/**
 * What stands on the roofs of a city's blocks or a town's houses, over the top of their fronts, so that no street ends
 * in one straight line against the sky. A chunk far off is drawn with the same ones as when it is built, and so keeps
 * its skyline.
 */
type Roofscape = {
    /** What its parapets and the storeys set on top of it are faced with. */
    facings: readonly MaterialKey[];
    /** How long each stretch of roof is, and how much higher than the wall one that is raised stands, in metres. */
    stretch: Vec2;
    raised: Vec2;
    /** The share of them that are raised, and that carry a chimney, a tank or a mast. */
    odds: { raised: number; crowned: number };
};

/** The roofs over the flank of a building that stands behind lower fronts (`flanks.ts`). */
const flankRoofs: Roofscape = {
    facings: ['brickDark', 'grimeConcrete', 'streakedConcrete'],
    stretch: [3.5, 7],
    raised: [0.5, 3.2],
    odds: { raised: 0.5, crowned: 0.6 },
};

const roofscapes: Partial<Record<FacadeStyle, Roofscape>> = {
    // The wall against the sea was never finished to one height.
    seawall: { facings: ['seaConcrete'], stretch: [5, 16], raised: [1.5, 7], odds: { raised: 0.45, crowned: 0 } },
    city: {
        facings: ['brickDark', 'brickRed', 'panelConcrete', 'grimeConcrete'],
        stretch: [3.4, 6.5],
        raised: [0.5, 2.9],
        odds: { raised: 0.6, crowned: 0.55 },
    },
    backs: {
        facings: ['brickDark', 'brickRed', 'grimeConcrete'],
        stretch: [3, 6],
        raised: [0.4, 2.6],
        odds: { raised: 0.55, crowned: 0.7 },
    },
    slab: {
        facings: ['blockConcrete', 'blockStreaked', 'streakedConcrete'],
        stretch: [3.5, 8],
        raised: [1.2, 8.5],
        odds: { raised: 0.62, crowned: 0.5 },
    },
    // Parapets and rooms on the roof, one house's above the next.
    souk: {
        facings: ['adobe', 'adobeWhite', 'sandstone'],
        stretch: [2.6, 5.5],
        raised: [0.35, 2.4],
        odds: { raised: 0.7, crowned: 0 },
    },
    // The plant of an office block, behind a screen here and there.
    office: {
        facings: ['metalDark', 'panelConcrete'],
        stretch: [4, 7.5],
        raised: [1, 3.2],
        odds: { raised: 0.45, crowned: 0.4 },
    },
    estate: {
        facings: ['panelConcrete', 'grimeConcrete'],
        stretch: [4, 7],
        raised: [0.5, 2.7],
        odds: { raised: 0.3, crowned: 0.4 },
    },
};

/** How far back from the front a chimney or a tank stands, and how far back a roof reaches over a building, in metres. */
const depths = { setBack: 0.1, over: 2.6 } as const;

/** How far behind the face of the wall on `side` anything may stand: over a building's own roof, or no further than the wall. */
export const roomBehind = (owner: EdgeOwner, side: Side): number => {
    const { neighbor, rise } = owner.info.edges[side];
    const { enclosure, ceilingHeight } = zones[neighbor.zone];
    const isOverRoof = enclosure === 'indoor' && rise + ceilingHeight < edgeWallHeight(owner, side) - 0.3;
    return isOverRoof ? depths.over : worldConfig.wallHalfThickness;
};

/**
 * Raises the roofs over the wall on `side` where the front there is one of a city's or a town's, or a taller building
 * stands behind it. Seen from afar they stand `behind` the wall's face by so many metres, and have no coping.
 */
export const drawRooftops = (
    owner: EdgeOwner,
    mesh: MeshBatcher,
    side: Side,
    style: FacadeStyle | undefined,
    behind = 0,
): void => {
    const roofscape = flankFoot(owner, side, style) === undefined ? style && roofscapes[style] : flankRoofs;
    if (!roofscape) return;

    const { info, size } = owner;
    const { facings, stretch, raised, odds } = roofscape;
    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'rooftops', side));
    const top = edgeWallHeight(owner, side);
    const back = roomBehind(owner, side);
    const block = (material: MaterialKey, [from, to]: Vec2, [low, high]: Vec2, [near, far]: Vec2): void => {
        const [ax, , az] = wallFacePoint(side, from, 0, -near - behind);
        const [bx, , bz] = wallFacePoint(side, to, 0, -far - behind);
        mesh.box(
            material,
            [Math.min(ax, bx), low, Math.min(az, bz)],
            [Math.max(ax, bx), high, Math.max(az, bz)],
            ['bottom'],
        );
    };
    for (let from = 0; from < size - 0.1; ) {
        const long = random.range(...stretch);
        const to = size - from - long < stretch[0] * 0.6 ? size : from + long;
        const facing = random.pick(facings);
        const isRaised = random.chance(odds.raised);
        const roof = isRaised ? top + random.range(...raised) : top;
        if (isRaised) {
            block(facing, [from, to], [top - 0.02, roof], [0, back]);
            if (!behind) block('concrete', [from, to], [roof, roof + 0.14], [-0.07, back]);
        }
        if (random.chance(odds.crowned)) crown(random, block, [from, to], roof, back);
        from = to;
    }
};

/** A chimney, a tank on its frame, or a mast, somewhere on the stretch of roof `from` one end `to` the other. */
const crown = (
    random: SeededRandom,
    block: (material: MaterialKey, along: Vec2, heights: Vec2, depth: Vec2) => void,
    [from, to]: Vec2,
    roof: number,
    back: number,
): void => {
    const kind = random.weighted({ chimney: 3, tank: back > 1 ? 2 : 0, mast: 2 });
    const wide = { chimney: 0.9, tank: 1.7, mast: 0.09 }[kind];
    const at = random.range(from + 0.3, Math.max(from + 0.3, to - wide - 0.3));
    const high =
        roof + { chimney: random.range(1.1, 2.4), tank: random.range(2.2, 3), mast: random.range(2, 4.5) }[kind];
    const depth: Vec2 = [Math.min(depths.setBack, back / 2), Math.min(back, depths.setBack + Math.max(wide, 0.3))];
    if (kind === 'tank') {
        for (const leg of [at + 0.1, at + wide - 0.2]) block('sootyIron', [leg, leg + 0.1], [roof, high - 1.3], depth);
        block('rustDeep', [at, at + wide], [high - 1.3, high], depth);
        return;
    }
    block(kind === 'chimney' ? 'brickDark' : 'sootyIron', [at, at + wide], [roof - 0.02, high], depth);
    if (kind === 'mast') block('sootyIron', [at - 0.5, at + 0.6], [high - 0.5, high - 0.42], depth);
};
