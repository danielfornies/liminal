import { type Scan, type ScanId, scans, sharedScanIds } from '../../design/scans';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { type Decay, decayKinds, decayName, drawDecayed } from './degenerate';
import { scanBounds, scanSolid } from './scans';
import {
    above,
    below,
    displace,
    intersect,
    morph,
    placed,
    roundBox,
    type Solid,
    smoothUnion,
    sphere,
    valueNoise,
} from './sdf';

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
 * - `evolved`: grown more of its own head, buds of it sprouting from its shoulders, as `seed` sets;
 * - `mirrored`: two of its foreparts grown together back to back, joined `cut` of the way along it;
 * - `stilted`: its legs drawn out `stretch` times as long, the body carried high over them;
 * - `echoed`: caught in `count` moments of one movement, each melted into the last and smaller;
 * - `unhewn`: still held in the raw rock it was being cut from, all but `freed` of it.
 */
export type ScanVision =
    | { kind: 'whole' }
    | { kind: 'decayed'; decay: Decay }
    | { kind: 'morphed'; into: ScanId; amount: number }
    | { kind: 'blended'; with: ScanId; turn: number; shift: number }
    | { kind: 'glued'; with: ScanId; cut: number; turn: number; tilt: number }
    | { kind: 'evolved'; seed: number }
    | { kind: 'mirrored'; cut: number }
    | { kind: 'stilted'; stretch: number }
    | { kind: 'echoed'; count: number }
    | { kind: 'unhewn'; freed: number; seed: number };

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
        case 'mirrored':
            return `mirrored:${vision.cut.toFixed(2)}`;
        case 'stilted':
            return `stilted:${vision.stretch.toFixed(2)}`;
        case 'echoed':
            return `echoed:${vision.count}`;
        case 'unhewn':
            return `unhewn:${vision.freed.toFixed(2)}:${vision.seed}`;
    }
};

const heightOf = (id: ScanId): number => scanBounds(id)[1][1];

const isAnimal = (id: ScanId): boolean => scans[id].kind === 'animal';

/** Whether scan `id` is stout enough for the dream to change it (see `Scan.slight`). */
export const isDreamt = (id: ScanId): boolean => {
    const scan: Scan = scans[id];
    return !scan.slight;
};

/** The heights between which scan `id` stands on its legs alone, where it does. */
const legsOf = (id: ScanId): Vec2 | undefined => {
    const scan: Scan = scans[id];
    return scan.legs;
};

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
    // An animal's head is a bigger share of its height than a person's.
    const radius = height * (isAnimal(id) ? 0.17 : 0.11);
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

/** The front of scan `id`, from `cut` of the way along it, and the same again facing the other way behind it. */
const mirrored = (id: ScanId, cut: number): Solid => {
    const solid = scanSolid(id);
    const [min, max] = solid.bounds;
    const seam = lerp(min[2], max[2], cut);
    const reach = max[2] - seam;
    return {
        field: (x, y, z) => solid.field(x, y, seam + Math.abs(z)),
        bounds: [
            [min[0], min[1], -reach],
            [max[0], max[1], reach],
        ],
    };
};

/** Scan `id` with what lies between the heights `legs` drawn out `stretch` times as long. */
const stilted = (id: ScanId, [foot, hip]: Vec2, stretch: number): Solid => {
    const solid = scanSolid(id);
    const [min, max] = solid.bounds;
    const lift = (hip - foot) * (stretch - 1);
    return {
        field: (x, y, z) => {
            const low = y <= foot ? y : y >= hip + lift ? y - lift : foot + (y - foot) / stretch;
            return solid.field(x, low, z);
        },
        bounds: [min, [max[0], max[1] + lift, max[2]]],
    };
};

/** How far each echo stands behind the one before it, and how much smaller it is, as shares of the whole. */
const [echoStep, echoShrink] = [0.2, 0.13];

/** Scan `id` in `count` moments of one movement, melted into one stone. */
const echoed = (id: ScanId, count: number): Solid => {
    const solid = scanSolid(id);
    const length = solid.bounds[1][2] - solid.bounds[0][2];
    const middle = ((count - 1) * echoStep * length) / 2;
    return smoothUnion(
        heightOf(id) * 0.03,
        ...Array.from({ length: count }, (_, moment) =>
            placed(solid, {
                at: [0, 0, middle - moment * echoStep * length],
                scale: 1 - moment * echoShrink,
            }),
        ),
    );
};

/** Scan `id` with only `freed` of its height cut clear, the rest of it still in a rough block. */
const unhewn = (id: ScanId, freed: number, seed: number): Solid => {
    const solid = scanSolid(id);
    const height = heightOf(id);
    const [min, max] = solid.bounds;
    const level = height * (1 - freed);
    const [middleX, middleZ] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
    const block = roundBox(
        [middleX, level / 2, middleZ],
        [(max[0] - min[0]) * 0.47, level / 2, (max[2] - min[2]) * 0.47],
        height * 0.04,
    );
    const frequency = 5 / height;
    // Broken off, not sawn: the block's faces swell and dip, and its top slopes away from the face.
    const rough = displace(
        block,
        (x, y, z) =>
            height * 0.07 * valueNoise(x * frequency + seed * 13, y * frequency, z * frequency) +
            height * 0.02 * valueNoise(x * frequency * 3, y * frequency * 3 + seed * 7, z * frequency * 3),
        height * 0.09,
    );
    return smoothUnion(height * 0.02, solid, rough);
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
        case 'mirrored':
            return mirrored(id, vision.cut);
        case 'stilted':
            return stilted(id, legsOf(id) ?? [0, heightOf(id)], vision.stretch);
        case 'echoed':
            return echoed(id, vision.count);
        case 'unhewn':
            return unhewn(id, vision.freed, vision.seed);
    }
};

/** Cubes a dreamt figure is meshed with, as a share of its height: about a modelled figure's at life size. */
const cellShare = 1 / 64;

/** Cubes that would cover the box a dreamt scan fits in: its mesh comes to about twice as many triangles, or fewer. */
const mostCubes = 9000;

/**
 * The cube scan `id` is meshed with when seen as `vision`. An animal's goes by how much surface it has, as a long
 * low beast has far more of it for its height than a figure. So does that of a sleeper or a head lying down.
 */
const cellOf = (id: ScanId, vision: ScanVision): number => {
    const [min, max] = scanBounds(id);
    const [across, up, along] = visionReach(id, vision).map((reach, axis) => (max[axis] - min[axis]) * reach);
    const bySurface = Math.sqrt((2 * (across * up + up * along + along * across)) / mostCubes);
    return isAnimal(id) ? bySurface : Math.max(heightOf(id) * cellShare, bySurface);
};

/**
 * Draws scan `id` as `vision` sees it, in `material`, feet at the origin and facing +z. A dreamt one is meshed
 * with cubes `coarseness` times the usual size, as suits one of a row.
 */
export const drawScan = (
    mesh: MeshBatcher,
    material: MaterialKey,
    id: ScanId,
    vision: ScanVision,
    coarseness = 1,
): void => {
    if (vision.kind === 'whole') {
        mesh.scan(material, id);
        return;
    }
    const cell = cellOf(id, vision) * coarseness;
    const draw = () => {
        if (vision.kind === 'decayed')
            drawDecayed(mesh, material, `scan:${id}`, cell, () => scanSolid(id), vision.decay);
        else mesh.sculpture(material, `scan:${id}:${visionName(vision)}`, cell, () => visionSolid(id, vision));
    };
    // An animal's field holds no more than its usual cubes show, so finer ones would only cost frames.
    if (isAnimal(id)) mesh.withoutRefinement(draw);
    else draw();
};

/**
 * How many times its own reach and height scan `id` takes up when seen as `vision`: across, up and along. Blends
 * and echoes spread sideways, and stilts rise.
 */
export const visionReach = (id: ScanId, vision: ScanVision): Vec3 => {
    const grown = (share: number): Vec3 => [1 + share, 1 + share * 0.5, 1 + share];
    const outBy = (share: number): Vec3 => {
        const [, [x, height, z]] = scanBounds(id);
        return [1 + (share * height) / x, 1 + share * 0.5, 1 + (share * height) / z];
    };
    switch (vision.kind) {
        case 'whole':
            return [1, 1, 1];
        case 'blended':
            return grown(Math.abs(vision.shift) + 0.15);
        case 'stilted': {
            const [foot, hip] = legsOf(id) ?? [0, heightOf(id)];
            return [1, 1 + ((hip - foot) * (vision.stretch - 1)) / heightOf(id), 1];
        }
        case 'mirrored':
            return [1, 1, 2 * (1 - vision.cut)];
        case 'echoed':
            return [1, 1, lerp(1, vision.count, echoStep)];
        // An animal's heads and its block are big for its body, and reach out as far from a slim one as from a stout.
        case 'evolved':
            return isAnimal(id) ? outBy(0.14) : grown(0.12);
        case 'unhewn':
            return outBy(0.08);
        default:
            return grown(0.12);
    }
};

/** A decay for scan `id`: up through it, or along the back of a beast longer than it is tall, from its tail or its head. */
const decayOf = (random: SeededRandom, id: ScanId): Decay => {
    const start = random.range(0.3, 0.6);
    const [kind, seed] = [random.pick(decayKinds), random.integer(0, 3)];
    const [min, max] = scanBounds(id);
    const [height, length] = [max[1], max[2] - min[2]];
    if (!isAnimal(id) || length <= height)
        return { kind, seed, from: height * start, to: height * Math.min(1.05, start + 0.45), axis: [0, 1, 0] };

    const from = length * (start - 0.5);
    return { kind, seed, from, to: from + length * 0.55, axis: [0, 0, random.pick([1, -1])] };
};

/**
 * How the dream sees scan `id` where the wing has frayed `fraying` far: nearly always whole where the world is
 * plausible, and more often, and stranger, the further it frays. The sculptures it borrows from show the
 * same kind of thing, so a figure morphs into a figure and a bust is glued to a bust.
 */
export const scanVisionOf = (random: SeededRandom, id: ScanId, fraying: number): ScanVision => {
    if (!random.chance(0.03 + 0.72 * fraying) || !isDreamt(id)) return { kind: 'whole' };

    // Only an animal is echoed, mirrored, put on stilts or left in the rock, so a figure's odds are its own.
    const animal = isAnimal(id);
    const kind = random.weighted<Exclude<ScanVisionKind, 'whole'>>({
        decayed: 1.2,
        morphed: 0.5 + fraying,
        blended: 0.4 + fraying,
        glued: 0.7 + fraying * 0.5,
        evolved: 0.2 + fraying * 1.3,
        mirrored: animal ? 0.5 + fraying : 0,
        stilted: animal && legsOf(id) ? 1 + fraying * 2 : 0,
        echoed: animal ? 0.4 + fraying : 0,
        unhewn: animal ? 1.4 : 0,
    });
    const others = sharedScanIds.filter(
        (other) => other !== id && scans[other].kind === scans[id].kind && isDreamt(other),
    );
    const other = others.length ? random.pick(others) : id;
    switch (kind) {
        case 'decayed':
            return { kind, decay: decayOf(random, id) };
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
        case 'mirrored':
            return { kind, cut: random.pick([0.45, 0.55]) };
        case 'stilted':
            return { kind, stretch: random.pick([2.2, 3, 4]) };
        case 'echoed':
            return { kind, count: random.pick([3, 4]) };
        case 'unhewn':
            return { kind, freed: random.pick([0.4, 0.55, 0.7]), seed: random.integer(0, 2) };
    }
};
