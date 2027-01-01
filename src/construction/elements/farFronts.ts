import { frontOf } from '../../design/fronts';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { FacadeStyle } from '../../types/zones';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeOpeningHeight, edgeOpeningLevel, edgeWallHeight } from '../walls';
import { courtFrontAfar } from './courtFacades';
import { drawCourtRoof } from './courtRoofs';
import { drawBack, drawFlank, flankFoot } from './flanks';
import { drawMinster } from './minster';
import { drawRooftops } from './rooftops';
import { drawSeawall } from './seawall';
import { chimneyOdds, terraceOf, terraceRoofs } from './suburbFacades';
import { drawTempleRoof } from './templeRoof';
import type { WindowedFront } from './windowedFront';

/**
 * How the fronts of an outdoor place are drawn on a chunk too far off to build: house by house, each in a facing of its
 * own, with its rows of windows and its roof. Lengths are in metres.
 */
type FarFront = {
    /** What its houses are faced with, one each; left out, all in the wall's own. */
    facings?: readonly MaterialKey[];
    /** How wide a house is. */
    house: Vec2;
    /** How high its ground floor and each floor over it is. */
    storey: { ground: number; upper: number };
    /** How wide and high a window is, how high over its floor, and the metres to each. */
    window?: { wide: number; high: number; sill: number; every: number; pane?: MaterialKey; lit?: number };
    /** Whether its ground floor has windows as well. */
    groundWindows?: boolean;
    /** How high the front itself goes over the ground, where what is behind it stands higher. */
    tall?: number;
    /** The gables over it, by how high they stand, and what they are roofed with. */
    gable?: { rises: Vec2; roof: MaterialKey };
    /** Whether its houses are a terrace, each under a gable or a slope of its own with a chimney now and then, as they are built. */
    isTerrace?: true;
};

const farFronts: Partial<Record<FacadeStyle, FarFront>> = {
    city: {
        facings: ['brickDark', 'brickRed', 'renderOchre', 'fieldRender', 'panelConcrete', 'streakedConcrete'],
        house: [4.2, 7],
        storey: { ground: 4.2, upper: 3.1 },
        window: { wide: 1.15, high: 1.6, sill: 0.8, every: 2 },
    },
    backs: {
        facings: ['brickRed', 'brickDark', 'yellowBrick', 'grimeConcrete'],
        house: [4, 7],
        storey: { ground: 3.3, upper: 3 },
        window: { wide: 0.95, high: 1.3, sill: 0.9, every: 2.7 },
    },
    slab: {
        facings: ['blockConcrete', 'blockStreaked', 'streakedConcrete', 'panelConcrete'],
        house: [5, 8.4],
        storey: { ground: 6, upper: 3.1 },
        window: { wide: 4.4, high: 1.5, sill: 0.8, every: 5.3 },
    },
    estate: {
        house: [16, 16],
        storey: { ground: 2.9, upper: 2.7 },
        window: { wide: 1.9, high: 1.35, sill: 0.8, every: 3.2 },
    },
    suburb: {
        house: [4.4, 6.8],
        storey: { ground: 2.75, upper: 2.75 },
        window: { wide: 1.1, high: 1.1, sill: 0.95, every: 2.7 },
        isTerrace: true,
    },
    home: {
        facings: ['estateCream'],
        house: [16, 16],
        storey: { ground: 2.9, upper: 2.6 },
        window: { wide: 1.3, high: 1.2, sill: 0.8, every: 3.6 },
    },
    premises: { house: [16, 16], storey: { ground: 9, upper: 9 } },
    souk: {
        facings: ['adobeWhite', 'sandstone', 'adobe', 'adobeWhite'],
        house: [3.4, 6],
        storey: { ground: 3, upper: 2.9 },
        window: { wide: 0.6, high: 1.05, sill: 0.9, every: 2.6 },
    },
    fair: {
        facings: ['fairBoards', 'fairFence', 'fairCanvas', 'fairCanvasRed'],
        house: [3.4, 5.4],
        storey: { ground: 9, upper: 9 },
        gable: { rises: [0.8, 2.4], roof: 'fairCanvasRed' },
    },
    garden: {
        facings: ['gardenPlaster'],
        house: [3.8, 4.2],
        storey: { ground: 9, upper: 9 },
        tall: 2.3,
    },
    office: {
        facings: ['metalDark'],
        house: [16, 16],
        storey: { ground: 3.4, upper: 3 },
        window: { wide: 5, high: 2.62, sill: 0.12, every: 5.33, pane: 'skylineGlass' },
    },
    lodge: {
        house: [16, 16],
        storey: { ground: 3.2, upper: 3.05 },
        window: { wide: 1.1, high: 1.3, sill: 0.9, every: 3.3 },
    },
};

/** How wide a bay of the front of a court is, and how much of its height the round or pointed head of a window adds. */
const court = { bay: 3.2, head: 1.15 } as const;

/** The front of a court, or of the same building in the wild, in its own facing and with its own windows. */
const farCourt = ({ facing, ground, storey, window, groundWindows }: WindowedFront): FarFront => ({
    facings: [facing],
    house: [16, 16],
    storey: { ground, upper: storey },
    groundWindows: !!groundWindows,
    ...(window && {
        window: {
            wide: window.width * court.bay,
            high: window.height * (window.head === 'flat' ? 1 : court.head),
            sill: window.sill,
            every: court.bay,
            pane: window.pane,
            lit: window.lit,
        },
    }),
});

/** How far windows and houses stand before the wall behind them, so the two never flicker far off. */
const proud = { house: 0.05, window: 0.15 } as const;

/** The style of the fronts on `side` of a far chunk, if it has any drawn house by house. */
const styleOn = ({ info }: EdgeOwner, side: Side): FacadeStyle | undefined => {
    const front = frontOf(info, side);
    return front ? front.style : info.zone.form?.facade;
};

/** Draws an upright face on the wall, `out` metres before the plain wall behind it. */
export type LayFace = (material: MaterialKey, along: Vec2, heights: Vec2, out: number) => void;

const faceOn =
    (mesh: MeshBatcher, side: Side, inset: number): LayFace =>
    (material, [from, to], [low, high], out) =>
        mesh.quad(
            material,
            [
                wallFacePoint(side, from, low, out - inset),
                wallFacePoint(side, to, low, out - inset),
                wallFacePoint(side, to, high, out - inset),
                wallFacePoint(side, from, high, out - inset),
            ],
            wallFaceNormal(side),
        );

/** The rows of windows of the house `from` one end `to` the other, but for those the way through under `head` takes. */
const drawWindows = (
    face: LayFace,
    { storey, window, groundWindows }: FarFront,
    [from, to]: Vec2,
    [foot, top]: Vec2,
    way: { head: number; isOver: (along: Vec2) => boolean },
    random: SeededRandom,
): void => {
    if (!window) return;

    const count = Math.max(1, Math.round((to - from) / window.every));
    for (
        let floor = groundWindows ? foot : foot + storey.ground;
        floor + storey.upper * 0.85 < top;
        floor += floor === foot ? storey.ground : storey.upper
    )
        for (let index = 0; index < count; index++) {
            const middle = lerp(from, to, (index + 0.5) / count);
            const across: Vec2 = [middle - window.wide / 2, middle + window.wide / 2];
            const sill = floor + window.sill;
            if (sill < way.head && way.isOver(across)) continue;

            const isLit = !!window.lit && random.chance(window.lit);
            face(isLit ? 'litWindow' : (window.pane ?? 'darkWindow'), across, [sill, sill + window.high], proud.window);
        }
};

/** The houses along the wall on `side`, before its plain wall, `inset` metres behind the face of the chunk's real one. */
export const drawFarFront = (owner: EdgeOwner, mesh: MeshBatcher, side: Side, inset: number): void => {
    const { info, size } = owner;
    if (info.edges[side].shape.kind === 'open') return;

    const style = styleOn(owner, side);
    drawFlank(owner, mesh, side, style, inset);
    drawBack(owner, mesh, side, style, inset);
    drawRooftops(owner, mesh, side, style, inset);
    drawSeawall(owner, mesh, side, style, inset);
    drawMinster(owner, mesh, side, style, inset);
    drawTempleRoof(owner, mesh, side, style, inset);
    drawCourtRoof(owner, mesh, side, style, inset);
    const front = style === 'court' ? farCourt(courtFrontAfar(info, side)) : style && farFronts[style];
    if (!front) return;

    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'front afar', side));
    const { house, gable, tall = Number.POSITIVE_INFINITY } = front;
    const terrace = front.isTerrace && terraceOf(info);
    const facings = terrace ? terrace.walls : front.facings;
    const highest = flankFoot(owner, side, style) ?? edgeWallHeight(owner, side);
    const face = faceOn(mesh, side, inset);
    const span = openSpanOf(info.edges[side].shape);
    const head = edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side) + 0.3;
    const isOver = ([from, to]: Vec2): boolean => !!span && to > span[0] - 0.2 && from < span[1] + 0.2;
    const street = (along: number): number => {
        const [x, , z] = wallFacePoint(side, along, 0, 0);
        return owner.groundHeight([x, z]);
    };
    for (let from = 0; from < size - 0.1; ) {
        const wide = random.range(...house);
        const to = size - from - wide < house[0] * 0.6 ? size : from + wide;
        const foot = Math.min(street(from), street(to));
        const top = Math.min(highest, foot + tall);
        const facing = facings && random.pick(facings);
        const low = isOver([from, to]) ? head : foot - 0.5;
        if (facing && low < top) face(facing, [from, to], [low, top], proud.house);
        if (gable)
            drawGable(mesh, side, gable.roof, [from + 0.1, to - 0.1], [top, top + random.range(...gable.rises)], inset);
        if (terrace && facing)
            drawTerraceRoof(mesh, side, { wall: facing, roof: terrace.roof }, [from, to], top, inset, random);
        drawWindows(face, front, [from, to], [foot, top], { head, isOver }, random);
        from = to;
    }
};

/** The ways what stands over a wall is seen from: before the wall, and over it from behind. */
const bothWaysOf = (side: Side): [Vec3, Vec3] => {
    const [nx, , nz] = wallFaceNormal(side);
    return [
        [nx, 0, nz],
        [-nx, 0, -nz],
    ];
};

const drawGable = (
    mesh: MeshBatcher,
    side: Side,
    material: MaterialKey,
    [from, to]: Vec2,
    [eaves, peak]: Vec2,
    inset: number,
): void => {
    const at = (along: number, up: number): Vec3 => wallFacePoint(side, along, up, proud.house - inset);
    for (const normal of bothWaysOf(side))
        mesh.triangle(material, [at(from, eaves), at(to, eaves), at((from + to) / 2, peak)], normal);
};

/** The roof of a house of a terrace: a gable of its wall, or a slope of its slates going back, and a chimney over most. */
const drawTerraceRoof = (
    mesh: MeshBatcher,
    side: Side,
    { wall, roof }: { wall: MaterialKey; roof: MaterialKey },
    [from, to]: Vec2,
    eaves: number,
    inset: number,
    random: SeededRandom,
): void => {
    const rise = Math.min(2.2, (to - from) * 0.3);
    const at = (along: number, up: number): Vec3 => wallFacePoint(side, along, up, proud.house - inset);
    const stand = (material: MaterialKey, [foot, end]: Vec2, [low, high]: Vec2, slant: number): void => {
        for (const normal of bothWaysOf(side))
            mesh.quad(material, [at(foot, low), at(end, low), at(end - slant, high), at(foot + slant, high)], normal);
    };
    if (random.chance(terraceRoofs.gables)) drawGable(mesh, side, wall, [from, to], [eaves, eaves + rise], inset);
    else stand(roof, [from, to], [eaves, eaves + rise * 0.8], 0.5);
    if (!random.chance(chimneyOdds)) return;

    const foot = random.pick([from + 0.5, to - 1]);
    stand(terraceRoofs.chimney, [foot, foot + 0.5], [eaves + rise * 0.3, eaves + rise + 0.7], 0);
};
