import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import { unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { FacadeStyle } from '../../types/zones';
import { neighborOf } from '../../world/chunkKeys';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeWallHeight, ownStoneOn } from '../walls';

/**
 * The amber halls over their front, in metres: terraces of the same stone, each leaning in as it rises and set back from the
 * one below on every side. A stepped atrium rises past the front inside, so a casing stands round it up to `casing` over
 * its floor, clear of its ceiling and of its skylight, and the terraces start up there.
 */
export const templeRoof = {
    count: [2, 3],
    high: [2.7, 3.7],
    setBack: [1.4, 1.9],
    lean: 0.5,
    casing: 26.3,
    /** How far the casing stands before the wall it goes on from, over the front. */
    proud: 0.05,
} as const;

/** What each stone the halls are cut from is where it stands over them, in the light of the open air. */
const inTheOpen: Partial<Record<MaterialKey, MaterialKey>> = {
    amberStone: 'outerAmberStone',
    amberSand: 'outerAmberSand',
    amberDarkStone: 'outerAmberDark',
};

/** One stage over a hall: how far in from every side of it, and how high, each at its foot and at its top. */
type Terrace = { inset: Vec2; heights: Vec2 };

/** The terraces over the hall beyond `side`, from the lowest up. Every chunk round the hall makes out the same ones. */
export const terracesOver = (owner: EdgeOwner, side: Side): Terrace[] => {
    const { info } = owner;
    const { neighbor, rise } = info.edges[side];
    const { x, z } = neighborOf(info.coordinates, side);
    const { count, high, setBack, lean, casing } = templeRoof;
    const random = new SeededRandom(hash(info.worldSeed, x, z, 'temple terraces'));
    const [step, back] = [random.range(...high), random.range(...setBack)];
    const roof = rise + zones[neighbor.zone].ceilingHeight;
    const isRaised = neighbor.archetype === 'steppedAtrium';
    const base = isRaised ? rise + casing : edgeWallHeight(owner, side);
    const steps = Array.from({ length: random.integer(...count) }, (_, index): Terrace => {
        const inset = back + index * (back + lean);
        // The lowest stands on the roof behind the front, so no gap shows over the top of the wall.
        const foot = index || isRaised ? base + index * step : roof + 0.05;
        return { inset: [inset, inset + lean], heights: [foot, base + (index + 1) * step] };
    });
    return isRaised ? [{ inset: [0, 0], heights: [roof, base] }, ...steps] : steps;
};

/** Lays one terrace over the chunk whose north-west corner is at `corner`. */
const layTerrace = (mesh: MeshBatcher, stone: MaterialKey, [x, z]: Vec2, size: number, terrace: Terrace): void => {
    const [foot, top] = [0, 1].map((end): [Vec3, Vec3, Vec3, Vec3] => {
        const [inset, up] = [terrace.inset[end], terrace.heights[end]];
        const [x0, z0, x1, z1] = [x + inset, z + inset, x + size - inset, z + size - inset];
        return [
            [x0, up, z0],
            [x1, up, z0],
            [x1, up, z1],
            [x0, up, z1],
        ];
    });
    mesh.quad(stone, top, [0, 1, 0]);
    const tall = terrace.heights[1] - terrace.heights[0];
    const lean = terrace.inset[1] - terrace.inset[0];
    for (const [index, [nx, nz]] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
    ].entries()) {
        const next = (index + 1) % 4;
        mesh.quad(stone, [foot[index], foot[next], top[next], top[index]], unit([nx * tall, lean, nz * tall]));
    }
};

/**
 * Raises the terraces over the hall beyond `side`, where its front there is a temple's. The open ground draws them, since a
 * hall's own roof is left out wherever nobody can see into it. From afar they stand `behind` where they do when built, as the
 * walls do.
 */
export const drawTempleRoof = (
    owner: EdgeOwner,
    mesh: MeshBatcher,
    side: Side,
    style: FacadeStyle | undefined,
    behind = 0,
): void => {
    const stone = ownStoneOn(owner, side);
    if (style !== 'temple' || !stone) return;

    const { info, size } = owner;
    const hall = neighborOf(info.coordinates, side);
    const corner: Vec2 = [(hall.x - info.coordinates.x) * size, (hall.z - info.coordinates.z) * size];
    const terraces = terracesOver(owner, side);
    for (const { inset, heights } of terraces)
        layTerrace(mesh, inTheOpen[stone] ?? stone, corner, size, {
            inset: [inset[0] + behind, inset[1] + behind],
            heights: [heights[0], heights[1] - behind],
        });
    const [{ inset, heights }] = terraces;
    if (inset[1] > 0) return;

    // Over the front itself a casing goes on in the front's own light.
    const at = (along: number, up: number): Vec3 => wallFacePoint(side, along, up, templeRoof.proud - behind);
    const [low, high] = heights;
    mesh.quad(stone, [at(0, low), at(size, low), at(size, high), at(0, high)], wallFaceNormal(side));
};
