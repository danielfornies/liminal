import { type ScanId, scanIds, scans } from '../../design/scans';
import type { MaterialKey } from '../../materials/materialCatalog';
import { SeededRandom } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { type Decay, decayKinds, decayName, drawDecayed } from './degenerate';
import { scanBounds, scanSolid } from './scans';
import { above, below, displace, intersect, morph, placed, type Solid, smoothUnion, sphere, valueNoise } from './sdf';

/**
 * How the dream has got at a scanned sculpture (`scans.ts`), from carved as it was to something no sculptor
 * made:
 *
 * - `whole`: as it was scanned;
 * - `decayed`: coming apart partway up into growths, a wrung knot, sliding slabs or drifting blocks
 *   (`degenerate.ts`);
 * - `morphed`: caught `amount` of the way to becoming another sculpture, `into`;
 * - `blended`: melted into another, `with`, turned `turn` about the upright and stood `shift` along x;
 * - `glued`: broken at `cut` of its height and its top lost, another's top glued on in its place, turned and
 *   tipped, a crust of glue round the seam;
 * - `evolved`: grown more of its own head, buds of it sprouting from its shoulders, as `seed` sets.
 */
export type ScanVision =
    | { kind: 'whole' }
    | { kind: 'decayed'; decay: Decay }
    | { kind: 'morphed'; into: ScanId; amount: number }
    | { kind: 'blended'; with: ScanId; turn: number; shift: number }
    | { kind: 'glued'; with: ScanId; cut: number; turn: number; tilt: number }
    | { kind: 'evolved'; seed: number };

export type ScanVisionKind = ScanVision['kind'];

/** A name for a vision that says everything that shapes it, for remembering what it meshes to. */
const visionName = (vision: ScanVision): string => {
    switch (vision.kind) {
        case 'whole':
            return 'whole';
        case 'decayed':
            return `decayed:${decayName(vision.decay)}`;
        case 'morphed':
            return `morphed:${vision.into}:${vision.amount.toFixed(2)}`;
        case 'blended':
            return `blended:${vision.with}:${vision.turn.toFixed(2)}:${vision.shift.toFixed(2)}`;
        case 'glued':
            return `glued:${vision.with}:${vision.cut.toFixed(2)}:${vision.turn.toFixed(2)}:${vision.tilt.toFixed(2)}`;
        case 'evolved':
            return `evolved:${vision.seed}`;
    }
};

const heightOf = (id: ScanId): number => scanBounds(id)[1][1];

/** Scan `other` stood on the same feet and grown or shrunk to the height of `id`, turned `turn` about the upright. */
const matched = (other: ScanId, id: ScanId, turn = 0, at: Vec3 = [0, 0, 0], tilt = 0): Solid =>
    placed(scanSolid(other), { at, turn: [tilt, turn, 0], scale: heightOf(id) / heightOf(other) });

/** Scan `id` broken at `cut` of its height, and the top of `other` glued on where its own was. */
const glued = (id: ScanId, other: ScanId, cut: number, turn: number, tilt: number): Solid => {
    const height = heightOf(id);
    const seam = height * cut;
    const lower = scanSolid(id);
    const top = above(matched(other, id, turn, [0, 0, 0], tilt), seam);
    // The top overhangs the break no faster than it rises, so no thin ledge of it juts out over the seam.
    const fitted: Solid = {
        field: (x, y, z) => Math.max(top.field(x, y, z), lower.field(x, seam, z) - (y - seam)),
        bounds: top.bounds,
    };
    const joined = smoothUnion(0, below(lower, seam), fitted);
    const bead = height * 0.012;
    const span = bead * 3;
    // The glue swells the break most at the seam and thins into the stone above and below it.
    const glue = (x: number, y: number, z: number): number => {
        const fade = 1 - Math.abs(y - seam) / span;
        return fade <= 0 ? 0 : bead * fade * fade * (0.8 + 0.4 * valueNoise(x * 40, y * 40, z * 40));
    };
    return displace(joined, glue, bead * 1.2);
};

/** How far from `from` along `toward` the surface of `solid` lies, marching in from outside it. */
const surfaceAlong = (solid: Solid, from: Vec3, toward: Vec3, longest: number, close: number): number | undefined => {
    for (let travelled = 0; travelled < longest; ) {
        const distance = solid.field(
            from[0] + toward[0] * travelled,
            from[1] + toward[1] * travelled,
            from[2] + toward[2] * travelled,
        );
        if (distance < close) return travelled;
        travelled += Math.max(distance, close);
    }
    return undefined;
};

/** Where the head of an upright figure sits: the deepest point inside it a head's radius under its top. */
const crownOf = (solid: Solid, height: number, radius: number): Vec3 => {
    const [min, max] = solid.bounds;
    const steps = 16;
    let crown: Vec3 = [(min[0] + max[0]) / 2, height - radius, (min[2] + max[2]) / 2];
    let deepest = solid.field(...crown);
    for (let i = 0; i <= steps; i++)
        for (let k = 0; k <= steps; k++) {
            const point: Vec3 = [
                min[0] + ((max[0] - min[0]) * i) / steps,
                height - radius,
                min[2] + ((max[2] - min[2]) * k) / steps,
            ];
            const distance = solid.field(...point);
            if (distance < deepest) [crown, deepest] = [point, distance];
        }
    return crown;
};

/** Scan `id` with buds of its own head sprouting from its shoulders. */
const evolved = (id: ScanId, seed: number): Solid => {
    const random = new SeededRandom(seed * 7907 + 11);
    const solid = scanSolid(id);
    const height = heightOf(id);
    const radius = height * 0.11;
    const crown = crownOf(solid, height, radius);
    // Its head, moved to the origin so it can be set down anywhere.
    const head = placed(intersect(solid, sphere(crown, radius)), {
        at: [-crown[0], -crown[1], -crown[2]],
    });
    const count = random.integer(2, 4);
    const buds = Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + random.range(-0.4, 0.4);
        const scale = random.range(0.55, 0.95);
        const outward: Vec3 = [Math.sin(angle), 0, Math.cos(angle)];
        const level = height - radius * random.range(1.8, 3.2);
        const start: Vec3 = [crown[0] + outward[0] * height, level, crown[2] + outward[2] * height];
        const inward: Vec3 = [-outward[0], 0, -outward[2]];
        const reach = surfaceAlong(solid, start, inward, height * 2, height * 0.005);
        if (reach === undefined) return undefined;
        // Half sunk into the body it grows from, so it reads as grown rather than set down beside it.
        const rooted = height - reach + radius * scale * 0.45;
        return placed(head, {
            at: [crown[0] + outward[0] * rooted, level + radius * scale * 0.3, crown[2] + outward[2] * rooted],
            turn: [random.range(-0.5, 0.5), angle + random.range(-0.6, 0.6), random.range(-0.5, 0.5)],
            scale,
        });
    });
    return smoothUnion(height * 0.025, solid, ...buds.filter((bud) => bud !== undefined));
};

const visionSolid = (id: ScanId, vision: Exclude<ScanVision, { kind: 'whole' | 'decayed' }>): Solid => {
    switch (vision.kind) {
        case 'morphed':
            return morph(scanSolid(id), matched(vision.into, id), vision.amount);
        case 'blended':
            return smoothUnion(
                heightOf(id) * 0.05,
                scanSolid(id),
                matched(vision.with, id, vision.turn, [vision.shift * heightOf(id), 0, 0]),
            );
        case 'glued':
            return glued(id, vision.with, vision.cut, vision.turn, vision.tilt);
        case 'evolved':
            return evolved(id, vision.seed);
    }
};

/** Cubes a dreamt scan is meshed with, as a share of its height: about a figure's at life size. */
const cellShare = 1 / 64;

/** Draws scan `id` as `vision` sees it, in `material`, feet at the origin and facing +z. */
export const drawScan = (mesh: MeshBatcher, material: MaterialKey, id: ScanId, vision: ScanVision): void => {
    if (vision.kind === 'whole') {
        mesh.scan(material, id);
        return;
    }
    const cell = heightOf(id) * cellShare;
    if (vision.kind === 'decayed') {
        drawDecayed(mesh, material, `scan:${id}`, cell, () => scanSolid(id), vision.decay);
        return;
    }
    mesh.sculpture(material, `scan:${id}:${visionName(vision)}`, cell, () => visionSolid(id, vision));
};

/** How far a scan seen as `vision` may spread beyond its own footprint, as a share of its height. */
export const visionSpread = (vision: ScanVision): number =>
    vision.kind === 'blended' ? Math.abs(vision.shift) + 0.15 : vision.kind === 'whole' ? 0 : 0.12;

/**
 * How the dream sees scan `id` where the wing has frayed `fraying` far: nearly always whole where the world is
 * plausible, and more often, and stranger, the further it frays. The sculptures it borrows from show the
 * same kind of thing, so a figure morphs into a figure and a bust is glued to a bust.
 */
export const scanVisionOf = (random: SeededRandom, id: ScanId, fraying: number): ScanVision => {
    if (!random.chance(0.03 + 0.72 * fraying)) return { kind: 'whole' };

    const kind = random.weighted<Exclude<ScanVisionKind, 'whole'>>({
        decayed: 1.2,
        morphed: 0.5 + fraying,
        blended: 0.4 + fraying,
        glued: 0.7 + fraying * 0.5,
        evolved: 0.2 + fraying * 1.3,
    });
    const others = scanIds.filter((other) => other !== id && scans[other].kind === scans[id].kind);
    const other = others.length ? random.pick(others) : id;
    const height = heightOf(id);
    switch (kind) {
        case 'decayed': {
            const start = random.range(0.3, 0.6);
            return {
                kind,
                decay: {
                    kind: random.pick(decayKinds),
                    seed: random.integer(0, 3),
                    from: height * start,
                    to: height * Math.min(1.05, start + 0.45),
                    axis: [0, 1, 0],
                },
            };
        }
        case 'morphed':
            return { kind, into: other, amount: random.pick([0.25, 0.35, 0.45]) };
        case 'blended':
            return {
                kind,
                with: other,
                turn: random.pick([Math.PI / 2, Math.PI, -Math.PI / 2]),
                shift: random.pick([-0.12, 0, 0.12]),
            };
        case 'glued':
            return {
                kind,
                with: other,
                cut: random.pick([0.4, 0.5, 0.6]),
                turn: random.pick([0, Math.PI / 2, Math.PI]),
                tilt: random.pick([0, 0.12, -0.12]),
            };
        case 'evolved':
            return { kind, seed: random.integer(0, 3) };
    }
};
