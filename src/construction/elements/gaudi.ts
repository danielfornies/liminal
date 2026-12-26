import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, smoothstep } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import { cross, lerp3, minus, plus, times, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

/**
 * Stone grown rather than laid, after Gaudí's Sagrada Família: trunks whose flutes twist both ways at once, knots
 * that glow where they branch, and vaults of folded stars round eyes of light.
 */

/** A place along a grown limb, and how thick it is there. */
type LimbStation = { at: Vec3; radius: number };

/** How a limb is fluted: its flutes, how deep they cut as a share of its radius at foot and head, and its turn in radians. */
type Fluting = { flutes: number; depth: Vec2; twist: number };

/** How far out the arrises of a trunk stand at `angle`: two stars of flutes turned against each other, cut into one. */
const flutedReach = (angle: number, turned: number, depth: number, flutes: number): number => {
    const star = (at: number) => 1 - depth * (1 - Math.abs(Math.cos((at * flutes) / 2)));
    return Math.min(star(angle + turned), star(angle - turned));
};

/** A limb of stone through `stations`, its flutes softening from foot to head, open at both ends. */
const drawLimb = (
    mesh: MeshBatcher,
    material: MaterialKey,
    stations: readonly LimbStation[],
    { flutes, depth, twist }: Fluting,
    sides: number,
): void => {
    const around = mesh.segments(sides, 6);
    const last = stations.length - 1;
    let across: Vec3 = [1, 0, 0];
    let grown = 0;
    const rows = stations.map(({ at, radius }, row) => {
        const along = unit(minus(stations[Math.min(row + 1, last)].at, stations[Math.max(row - 1, 0)].at));
        // Carried up from the row below, so the limb never spins as it bends.
        across = unit(minus(across, times(along, across[0] * along[0] + across[1] * along[1] + across[2] * along[2])));
        const beside = cross(along, across);
        if (row) grown += Math.hypot(...minus(at, stations[row - 1].at));
        const up = row / last;
        const points = Array.from({ length: around + 1 }, (_, step): Vec3 => {
            const angle = (step / around) * Math.PI * 2;
            const reach = radius * flutedReach(angle, twist * up, depth[0] + (depth[1] - depth[0]) * up, flutes);
            return plus(at, plus(times(across, Math.cos(angle) * reach), times(beside, Math.sin(angle) * reach)));
        });
        return { at, points, height: grown };
    });
    const normalAt = (row: number, step: number): Vec3 => {
        const [below, above] = [rows[Math.max(row - 1, 0)], rows[Math.min(row + 1, last)]];
        const { at, points } = rows[row];
        const ring = minus(points[(step + 1) % around], points[(step - 1 + around) % around]);
        const normal = unit(cross(ring, minus(above.points[step], below.points[step])));
        const out = minus(points[step], at);
        return normal[0] * out[0] + normal[1] * out[1] + normal[2] * out[2] < 0 ? times(normal, -1) : normal;
    };
    const girth = (stations[0].radius * Math.PI * 2) / 2.4;
    for (let row = 0; row < last; row++)
        for (let step = 0; step < around; step++) {
            const [low, high] = [rows[row], rows[row + 1]];
            const [u0, u1] = [(step / around) * girth, ((step + 1) / around) * girth];
            const [v0, v1] = [low.height / 2.4, high.height / 2.4];
            mesh.smoothQuad(
                material,
                [low.points[step], low.points[step + 1], high.points[step + 1], high.points[step]],
                [normalAt(row, step), normalAt(row, step + 1), normalAt(row + 1, step + 1), normalAt(row + 1, step)],
                [
                    [u0, v0],
                    [u1, v0],
                    [u1, v1],
                    [u0, v1],
                ],
            );
        }
};

/** The stations of a limb bowing from `from` to `to`, `bow` metres out of the straight at its middle. */
const bowed = (from: Vec3, to: Vec3, [foot, head]: Vec2, bow: Vec3, count: number): LimbStation[] =>
    Array.from({ length: count + 1 }, (_, index) => {
        const up = index / count;
        return {
            at: plus(lerp3(from, to, up), times(bow, Math.sin(up * Math.PI))),
            radius: foot + (head - foot) * up,
        };
    });

/** The knot a trunk branches from: an egg of stone with an oval lamp on each side, now and then an eye. */
const drawKnot = (
    context: ChunkContext,
    at: Vec3,
    radius: number,
    options: { stone: MaterialKey; glow: MaterialKey; eyes: boolean },
): void => {
    const { mesh } = context;
    mesh.ellipsoid(options.stone, at, [radius, radius * 1.4, radius], [0, 1, 0], 0, 14);
    for (let lamp = 0; lamp < 4; lamp++) {
        const angle = ((lamp + 0.5) / 4) * Math.PI * 2;
        const facing: Vec3 = [Math.cos(angle), 0, Math.sin(angle)];
        const middle = plus(at, times(facing, radius * 0.88));
        mesh.ellipsoid(options.glow, middle, [radius * 0.42, radius * 0.2, radius * 0.62], facing, 0, 9);
        if (options.eyes)
            mesh.ellipsoid(
                'basalt',
                plus(middle, times(facing, radius * 0.14)),
                [radius * 0.2, radius * 0.1, radius * 0.2],
                facing,
                0,
                7,
            );
    }
};

export type StoneTreeOptions = {
    stone: MaterialKey;
    glow: MaterialKey;
    /** The colour of the light its knot sheds. */
    color: number;
    radius: number;
    /** How high its knot is. */
    knot: number;
    /** How far its knot stands from over its foot. */
    lean?: Vec2;
    /** How high the vault is over a point of the floor, where its boughs end. */
    vaultAt: (point: Vec2) => number;
    /** How far out its boughs reach. */
    spread: number;
    /** Its lamps are eyes. */
    eyes?: boolean;
};

/**
 * A column grown as a tree: a trunk whose flutes twist both ways into one another, a knot of lamps where it
 * branches, and four boughs that fork again and bear up the vault. It claims no floor. Skips a spot that stairs
 * climb through, and says whether it stood.
 */
export const addStoneTree = (context: ChunkContext, center: Vec2, options: StoneTreeOptions): boolean => {
    const { radius, stone, knot, vaultAt, spread } = options;
    if (!context.clearOfStairs(rectAround(center, radius + 0.5))) return false;

    const { mesh, random } = context;
    const [x, z] = center;
    const [leanX, leanZ] = options.lean ?? [0, 0];
    const top: Vec3 = [x + leanX, knot, z + leanZ];
    mesh.cylinder(stone, center, radius * 1.35, [0, 0.16], { segments: 24 });
    mesh.cylinder(stone, center, radius * 1.2, [0.16, 0.34], { segments: 24 });
    drawLimb(
        mesh,
        stone,
        bowed([x, 0.3, z], top, [radius, radius * 0.68], [0, 0, 0], 20),
        { flutes: 8, depth: [0.3, 0.1], twist: Math.PI / 4 },
        32,
    );
    drawKnot(context, top, radius * 1.05, { stone, glow: options.glow, eyes: options.eyes ?? false });
    context.addLight([top[0], knot - radius * 1.8, top[2]], {
        color: options.color,
        candela: 16,
        behavior: steadyLight,
    });
    const turn = random.range(-0.25, 0.25) + Math.PI / 4;
    for (let bough = 0; bough < 4; bough++) {
        const angle = turn + (bough / 4) * Math.PI * 2;
        const reach = (out: number, swing: number): Vec2 => [
            clamp(top[0] + Math.cos(angle + swing) * out, 0.3, context.size - 0.3),
            clamp(top[2] + Math.sin(angle + swing) * out, 0.3, context.size - 0.3),
        ];
        const [forkX, forkZ] = reach(spread * 0.5, 0);
        const fork: Vec3 = [forkX, knot + (vaultAt([forkX, forkZ]) - knot) * 0.58, forkZ];
        const outward: Vec3 = [Math.cos(angle) * 0.22, 0, Math.sin(angle) * 0.22];
        const girth = radius * 0.4;
        drawLimb(
            mesh,
            stone,
            bowed(top, fork, [girth, girth * 0.78], outward, 6),
            { flutes: 6, depth: [0.16, 0.08], twist: 0.5 },
            12,
        );
        mesh.ellipsoid(stone, fork, [girth * 1.05, girth * 1.5, girth * 1.05], [0, 1, 0], 0, 8);
        for (const swing of [-0.55, 0, 0.55]) {
            const [tipX, tipZ] = reach(swing ? spread : spread * 0.72, swing);
            const tip: Vec3 = [tipX, vaultAt([tipX, tipZ]) + 0.15, tipZ];
            const stations = bowed(fork, tip, [girth * 0.62, girth * 0.4], [0, 0, 0], 4);
            // The tip flares into the vault it carries.
            stations[4] = { at: tip, radius: girth * 0.95 };
            drawLimb(mesh, stone, stations, { flutes: 5, depth: [0.1, 0.05], twist: 0.3 }, 7);
        }
    }
    context.addCircleCollider(center, radius * 1.25, { top: knot });
    context.placement.reserve(rectAround(center, radius * 1.5));
    return true;
};

/** A vault folded into a star about its eye, over a square of the floor. */
export type StarVault = {
    /** The middle of its eye, and half the side of the square it covers. */
    center: Vec2;
    half: number;
    /** The radius of the eye. */
    eye: number;
    /** How high it is at the rim of the eye, and as low as it comes far from it. */
    heights: Vec2;
};

/** How high a star vault hangs over `point`, its folds left out: steep at the eye, flattening as it spreads. */
export const starVaultHeight = ({ center, half, eye, heights: [top, low] }: StarVault, point: Vec2): number => {
    const distance = Math.max(eye, Math.hypot(point[0] - center[0], point[1] - center[1]));
    const farthest = half * Math.SQRT2;
    const flared = (eye / distance - eye / farthest) / (1 - eye / farthest);
    const straight = (farthest - distance) / (farthest - eye);
    return low + (top - low) * (flared * 0.55 + straight * 0.45);
};

/** The triangles of glass let into a vault's folds, and the glass its eye is glazed with. */
type StarGlass = { panes: MaterialKey; eye: MaterialKey; odds: Vec2 };

const drawFacet = (
    mesh: MeshBatcher,
    material: MaterialKey,
    corners: readonly [Vec3, Vec3, Vec3],
    glass?: MaterialKey,
): void => {
    const normal = unit(cross(minus(corners[1], corners[0]), minus(corners[2], corners[0])));
    const down = normal[1] > 0 ? times(normal, -1) : normal;
    mesh.triangle(material, corners, down);
    if (!glass) return;

    const middle = times(plus(plus(corners[0], corners[1]), corners[2]), 1 / 3);
    const inset = corners.map((corner) => plus(lerp3(middle, corner, 0.52), times(down, 0.025)));
    mesh.triangle(glass, [inset[0], inset[1], inset[2]], down);
};

/** The eye of a vault: a collar of stone up to a pane of light. One over the chunk's edge is left out, hidden by the wall there. */
const drawEye = (
    context: ChunkContext,
    { center, eye, heights: [rim] }: StarVault,
    stone: MaterialKey,
    glass: MaterialKey,
) => {
    const { mesh, size } = context;
    const [x, z] = center;
    if (Math.min(x, z) < 1 || Math.max(x, z) > size - 1) return;

    mesh.ring(stone, center, eye, [rim - 0.05, rim + 0.5], 'inward');
    mesh.disc(glass, center, [0, eye], rim + 0.45, 'down');
    mesh.torus(stone, [x, rim, z], eye + 0.06, 0.1, { axis: 'y' });
};

/**
 * A star vault: folds of stone running out from an eye of light, `spokes` of them (a multiple of eight, so
 * vaults side by side meet along their edges), with triangles of lit glass let into them, crowding towards the
 * eye. What would lie outside the chunk is left to the neighbour.
 */
export const drawStarVault = (
    context: ChunkContext,
    vault: StarVault,
    options: { stone: MaterialKey; glass: StarGlass; spokes: number; rings: number; fold: number },
): void => {
    const { mesh, random, size } = context;
    const { center, half, eye } = vault;
    const { spokes, rings, fold, glass, stone } = options;
    const point = (spoke: number, ring: number): Vec3 => {
        const angle = (spoke / spokes) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const edge = half / Math.max(Math.abs(cos), Math.abs(sin));
        const out = (ring / rings) ** 1.35;
        const distance = eye + (edge - eye) * out;
        const at: Vec2 = [center[0] + cos * distance, center[1] + sin * distance];
        const folded = spoke % 2 ? fold * smoothstep(0, 0.3, out) : 0;
        return [at[0], starVaultHeight(vault, at) - folded, at[1]];
    };
    const inside = (corners: readonly Vec3[]) => {
        const [x, z] = [0, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length);
        return x > 0 && z > 0 && x < size && z < size;
    };
    for (let spoke = 0; spoke < spokes; spoke++)
        for (let ring = 0; ring < rings; ring++) {
            const [a, b, c, d] = [
                point(spoke, ring),
                point(spoke + 1, ring),
                point(spoke + 1, ring + 1),
                point(spoke, ring + 1),
            ];
            const odds = glass.odds[0] + (glass.odds[1] - glass.odds[0]) * (ring / Math.max(1, rings - 1));
            const [first, second] = [random.chance(odds), random.chance(odds)];
            if (!inside([a, b, c, d])) continue;

            // Cut along the fold, so each crease runs straight from the eye.
            if (spoke % 2) {
                drawFacet(mesh, stone, [a, b, d], first ? glass.panes : undefined);
                drawFacet(mesh, stone, [b, c, d], second ? glass.panes : undefined);
            } else {
                drawFacet(mesh, stone, [a, b, c], first ? glass.panes : undefined);
                drawFacet(mesh, stone, [a, c, d], second ? glass.panes : undefined);
            }
        }
    drawEye(context, vault, stone, glass.eye);
};
