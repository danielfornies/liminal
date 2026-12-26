import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import { cross, dot, middleOf, minus } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { FacadeStyle } from '../../types/zones';
import { openSpanOf, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeOpeningHeight, edgeOpeningLevel, edgeWallHeight } from '../walls';
import type { FacadeBuilder } from './facadeSite';

/**
 * How the wall against the sea is cut, in metres. Blades of its own concrete grow out of it every `every` or so: each comes
 * to a point `from` over the ground, too high to be touched, and is deepest at the crest, where some run out into a spike over it. Between
 * them are slits, black from top to bottom.
 */
const seawall = {
    concrete: 'seaConcrete',
    dark: 'darkPaint',
    blade: { every: 5.4, stray: 1.3, from: [5, 17], wide: [1.1, 2], deep: [1.1, 2.7], over: [2, 7.5], spiked: 0.5 },
    slit: { odds: 0.55, wide: [0.45, 0.95], high: [7, 17], under: [2, 6] },
    /** How much an opening keeps clear over itself, and how much of a wall there must be over that for any of this. */
    clear: 1.6,
    least: 9,
} as const satisfies { concrete: MaterialKey; dark: MaterialKey } & Record<string, unknown>;

/** The sea wall stands bare up to where its blades start, which {@link drawSeawall} draws. */
export const seawallFacade: FacadeBuilder = { bayWidths: [16, 16], drawBay: () => 0 };

/**
 * Cuts the wall on `side` into the wall against the sea, where its front is one. A chunk far off draws the same one as when
 * it is built, `behind` the wall's face by so many metres.
 */
export const drawSeawall = (
    owner: EdgeOwner,
    mesh: MeshBatcher,
    side: Side,
    style: FacadeStyle | undefined,
    behind = 0,
): void => {
    if (style !== 'seawall') return;

    const { info, size } = owner;
    const { concrete, dark, blade, slit, clear, least } = seawall;
    const top = edgeWallHeight(owner, side);
    const span = openSpanOf(info.edges[side].shape);
    const foot = span ? Math.max(0, edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side)) + clear : 0;
    if (top - foot < least) return;

    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'seawall', side));
    const at = (along: number, up: number, out: number): Vec3 => wallFacePoint(side, along, up, out - behind);
    const count = Math.round(size / blade.every);
    for (let index = 0; index < count; index++) {
        const middle = ((index + 0.5) / count) * size;
        const along = middle + random.range(-blade.stray, blade.stray);
        const low = Math.min(foot + random.range(...blade.from), top - least * 0.7);
        const crest = top + (random.chance(blade.spiked) ? random.range(...blade.over) : 0.05);
        const half = random.range(...blade.wide) / 2;
        const deep = random.range(...blade.deep);
        drawBlade(mesh, concrete, [
            at(along, low, 0),
            at(along - half, top + 0.05, -0.12),
            at(along + half, top + 0.05, -0.12),
            at(along + random.range(-0.3, 0.3), crest, deep),
        ]);

        const beside = along + blade.every / 2;
        const [wide, high, under] = [
            random.range(...slit.wide),
            random.range(...slit.high),
            random.range(...slit.under),
        ];
        if (!random.chance(slit.odds) || beside > size - 1) continue;

        const head = top - under;
        const sill = Math.max(foot + 3, head - high);
        if (head - sill < 2) continue;

        mesh.quad(
            dark,
            [
                at(beside - wide / 2, sill, 0.02),
                at(beside + wide / 2, sill, 0.02),
                at(beside + wide / 2, head, 0.02),
                at(beside - wide / 2, head, 0.02),
            ],
            minus(at(0, 0, 1), at(0, 0, 0)),
        );
    }
};

/** A solid of four corners, its faces all flat and its edges sharp. */
const drawBlade = (mesh: MeshBatcher, material: MaterialKey, corners: readonly [Vec3, Vec3, Vec3, Vec3]): void => {
    const heart = middleOf(corners);
    for (let missing = 0; missing < corners.length; missing++) {
        const [a, b, c] = corners.filter((_, corner) => corner !== missing);
        const normal = cross(minus(b, a), minus(c, a));
        const isInward = dot(normal, minus(a, heart)) < 0;
        mesh.triangle(material, [a, b, c], isInward ? minus([0, 0, 0], normal) : normal);
    }
};
