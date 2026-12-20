import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * Walls of a ruined church: roofless runs of masonry with empty pointed windows, doorways and breaches,
 * their tops broken off at ragged heights, and the arches of an arcade standing broken between piers.
 */

/** One stretch of a ruined wall along its length. */
export type RuinBay = {
    kind: 'window' | 'solid' | 'door' | 'gap';
    width: number;
};

const arcSteps = 8;

/**
 * Points of one of a pointed arch's two arcs, `radius` from the springing opposite it, from its own springing
 * (at the origin of `z`, `y` measured up from the springing line) round to `end` radians.
 */
const arc = (span: number, radius: number, end: number): Vec2[] =>
    Array.from({ length: arcSteps + 1 }, (_, step): Vec2 => {
        const angle = Math.PI - (Math.PI - end) * (step / arcSteps);
        return [span / 2 + Math.cos(angle) * radius, Math.sin(angle) * radius];
    });

const mirrored = (points: readonly Vec2[]): Vec2[] => points.map(([z, y]): Vec2 => [-z, y]);

/** The angle at which an equilateral pointed arch's two arcs meet, at its apex. */
const apexAngle = (2 * Math.PI) / 3;

/** The curve of a lancet opening `span` wide, from its left springing over the point to its right, `y` above the springing. */
const lancet = (span: number): Vec2[] => {
    const left = arc(span, span, apexAngle);
    return [...left, ...mirrored(left).reverse().slice(1)];
};

/**
 * The outline, in (across, up), of a pointed arch band `band` thick over an opening `span` wide, springing at
 * `spring`: the whole arch, or only the `kept` share of it from the left springing where the rest has fallen.
 * Equilateral: its two arcs meet at a point `span × 0.866` above the springing.
 */
export const archBandOutline = (span: number, spring: number, band: number, kept = 1): Vec2[] => {
    const up = ([z, y]: Vec2): Vec2 => [z, y + spring];
    const outerApex = Math.acos(-span / (2 * (span + band)));
    if (kept >= 0.999) {
        const outer = arc(span, span + band, outerApex);
        const inner = arc(span, span, apexAngle);
        return [...outer, ...mirrored(outer).reverse().slice(1), ...mirrored(inner), ...inner.reverse().slice(1)].map(
            up,
        );
    }
    const end = Math.PI - (Math.PI - apexAngle) * Math.max(0.2, kept);
    return [...arc(span, span + band, end), ...arc(span, span, end).reverse()].map(up);
};

/** The ragged top of a stretch of wall from `from` to `to`, its height wandering down from `top` by up to `fall`. */
const raggedTop = (random: SeededRandom, [from, to]: Vec2, top: number, fall: number): Vec2[] => {
    const count = Math.max(1, Math.round((to - from) / 0.5));
    const points: Vec2[] = [];
    let height = top - random.range(0, fall);
    for (let step = 0; step <= count; step++) {
        const z = from + ((to - from) * step) / count;
        height = Math.max(top - fall, Math.min(top, height + random.range(-fall * 0.5, fall * 0.5)));
        points.push([z, height]);
        if (step < count && random.chance(0.25))
            points.push([z + (to - from) / count / 2, top - random.range(0, fall)]);
    }
    return points;
};

type RuinWallOptions = {
    bays: readonly RuinBay[];
    height: number;
    thickness?: number;
    material?: MaterialKey;
    /** How far the broken tops fall short of `height`, in metres. */
    ruin?: number;
    /** Metres from the floor to a window's sill. */
    sill?: number;
};

/** A broken heap of stone where the wall has gone, `width` across. */
const rubbleBay = (context: ChunkContext, [from, to]: Vec2, thickness: number, material: MaterialKey): void => {
    const { mesh, random } = context;
    const count = Math.max(1, Math.round((to - from) / 0.6));
    for (let block = 0; block < count; block++) {
        const z = from + ((block + 0.5) * (to - from)) / count;
        const size = random.range(0.18, 0.4);
        mesh.orientedBox(
            material,
            [random.range(-thickness / 3, thickness / 3), size / 2, z],
            [size * 1.2, size, size * 1.5],
            [random.range(-0.4, 0.4), random.range(0, 3), random.range(-0.4, 0.4)],
        );
    }
};

/**
 * A ruined wall running along z with its middle at the origin, `thickness` thick across x. Each bay is a window
 * (a pointed lancet), solid wall, a pointed doorway down to the floor, or a gap where it has come down to a heap.
 * Whatever stands stops a body, and a window's sill is too high to climb.
 */
export const addRuinWall = (context: ChunkContext, placement: PropPlacement, options: RuinWallOptions): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const thickness = options.thickness ?? 0.8;
        const material = options.material ?? 'abbeyStone';
        const ruin = options.ruin ?? 1.4;
        const sill = options.sill ?? 1.15;
        const length = options.bays.reduce((sum, bay) => sum + bay.width, 0);
        const across: Vec2 = [-thickness / 2, thickness / 2];
        let cursor = -length / 2;
        for (const bay of options.bays) {
            const [from, to] = [cursor, cursor + bay.width];
            cursor = to;
            if (bay.kind === 'gap') {
                rubbleBay(context, [from, to], thickness, material);
                continue;
            }
            const top = options.height - random.range(0, ruin * 0.6);
            if (bay.kind === 'solid') {
                mesh.extrudeSide(material, [[from, 0], ...raggedTop(random, [from, to], top, ruin), [to, 0]], across);
            } else {
                const opening = Math.min(bay.kind === 'door' ? 1.5 : 1.0, bay.width - 0.7);
                const middle = (from + to) / 2;
                const [left, right] = [middle - opening / 2, middle + opening / 2];
                const floor = bay.kind === 'door' ? 0 : sill;
                const spring = floor + (bay.kind === 'door' ? 1.9 : 1.7);
                const rise = opening * 0.866;
                const arch: Vec2[] = lancet(opening).map(([z, y]): Vec2 => [middle + z, spring + y]);
                // Piers either side of the opening, then the spandrel and tympanum above it.
                mesh.extrudeSide(
                    material,
                    [[from, 0], ...raggedTop(random, [from, left], top, ruin * 0.8), [left, 0]],
                    across,
                );
                mesh.extrudeSide(
                    material,
                    [[right, 0], ...raggedTop(random, [right, to], top, ruin * 0.8), [to, 0]],
                    across,
                );
                const crown = spring + rise;
                if (top > crown + 0.25) {
                    mesh.extrudeSide(
                        material,
                        [
                            [left, spring],
                            ...arch,
                            [right, spring],
                            [right, Math.max(crown + 0.15, top - random.range(0, ruin * 0.4))],
                            [left, Math.max(crown + 0.15, top - random.range(0, ruin * 0.4))],
                        ],
                        across,
                    );
                }
                if (floor > 0)
                    mesh.extrudeSide(
                        material,
                        [
                            [left, 0],
                            [right, 0],
                            [right, floor],
                            [left, floor],
                        ],
                        across,
                    );
            }
            context.addBoxCollider({ x0: across[0], z0: from, x1: across[1], z1: to });
        }
    });

/**
 * One arch of an arcade between two piers `span` apart along z with its middle at the origin, `thickness`
 * through along x: whole, or broken so that only the `kept` share of it stands, from one springing.
 */
export const addRuinArch = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { span: number; spring: number; band?: number; thickness?: number; kept?: number; material?: MaterialKey },
): void =>
    context.withFrame(placement, () => {
        const thickness = options.thickness ?? 0.55;
        const outline = archBandOutline(options.span, options.spring, options.band ?? 0.5, options.kept ?? 1);
        context.mesh.extrudeSide(options.material ?? 'abbeyStone', outline, [-thickness / 2, thickness / 2]);
    });

/** A round pier of an arcade, `height` tall and broken off there, standing on a foot of cut stone, with its capital if whole. */
export const addRuinPier = (context: ChunkContext, placement: PropPlacement, height: number, whole: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const material: MaterialKey = 'abbeyStone';
        mesh.cylinder(material, [0, 0], 0.55, [0, 0.35], { segments: 10 });
        mesh.cylinder(material, [0, 0], 0.4, [0.35, height - (whole ? 0.3 : 0)], { segments: 10 });
        if (whole) {
            mesh.cylinder(material, [0, 0], 0.55, [height - 0.3, height], { segments: 10, topRadius: 0.6 });
        } else {
            mesh.ellipsoid(material, [0.1, height, 0], [0.38, 0.12, 0.36], [random.range(-0.3, 0.3), 1, 0], 0, 5);
        }
        context.addCircleCollider([0, 0], 0.5);
    });

/** Drums of a fallen pier lying where they rolled, and a few blocks of the wall beside them. */
export const addFallenMasonry = (context: ChunkContext, placement: PropPlacement, drums: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let drum = 0; drum < drums; drum++) {
            const at: Vec2 = [random.range(-0.8, 0.8), random.range(-0.8, 0.8)];
            const heading = random.range(0, Math.PI);
            const half = random.range(0.18, 0.3);
            mesh.tube(
                'abbeyStone',
                [at[0] - Math.cos(heading) * half, 0.38, at[1] - Math.sin(heading) * half],
                [at[0] + Math.cos(heading) * half, 0.38, at[1] + Math.sin(heading) * half],
                0.38,
                9,
                true,
            );
        }
        for (let block = random.integer(3, 6); block > 0; block--) {
            const size = random.range(0.2, 0.5);
            mesh.orientedBox(
                'abbeyStone',
                [random.range(-1.1, 1.1), size / 2, random.range(-1.1, 1.1)],
                [size * 1.4, size, size],
                [random.range(-0.3, 0.3), random.range(0, 3), random.range(-0.3, 0.3)],
            );
        }
        context.addCircleCollider([0, 0], 0.75);
    });
