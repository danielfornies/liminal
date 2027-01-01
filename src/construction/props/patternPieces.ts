import type { MaterialKey } from '../../materials/materialCatalog';
import { polar } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { onCircle, plus, times, unit } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { glowColorOf } from '../elements/lighting';
import { drawSpotted } from '../elements/patterning';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';
import { ellipsoid, roundCone, type Solid, smoothUnion, sphere } from '../sculpt/sdf';

/** The gallery's works that repeat themselves until there is nothing else: swellings, ribs, lanterns, spokes, nets and loops. */

/** Things that swell out of a floor, each on its own patch about a metre across: a pool of it, a stalk and what it carries. */
const swellings = {
    drop: () =>
        smoothUnion(
            0.5,
            ellipsoid([0, 0, 0], [0.85, 0.16, 0.8]),
            roundCone([0, 0.1, 0], [0.06, 1.3, 0], 0.2, 0.09),
            sphere([0.1, 1.72, 0], 0.34),
        ),
    twin: () =>
        smoothUnion(
            0.45,
            ellipsoid([0, 0, 0], [0.9, 0.18, 0.7]),
            sphere([-0.28, 0.5, 0], 0.4),
            sphere([0.34, 0.86, 0.06], 0.32),
            sphere([0.12, 1.5, -0.04], 0.2),
        ),
    wave: () =>
        smoothUnion(
            0.4,
            ellipsoid([0, 0, 0], [0.8, 0.16, 0.8]),
            roundCone([-0.35, 0.1, 0], [-0.3, 0.95, 0], 0.3, 0.22),
            roundCone([-0.3, 0.95, 0], [0.2, 1.4, 0], 0.22, 0.15),
            roundCone([0.2, 1.4, 0], [0.52, 1.02, 0], 0.15, 0.12),
            sphere([0.55, 0.86, 0], 0.17),
        ),
    /** From the floor to the ceiling, 6 m of it, in at the waist and out again wherever it likes. */
    pillar: () =>
        smoothUnion(
            0.6,
            ellipsoid([0, 0, 0], [0.95, 0.5, 0.95]),
            sphere([0.08, 0.95, 0.04], 0.5),
            sphere([-0.1, 1.9, 0], 0.36),
            sphere([0.14, 2.75, -0.08], 0.52),
            sphere([-0.04, 3.7, 0.06], 0.34),
            sphere([0.06, 4.6, 0], 0.46),
            ellipsoid([0, 6, 0], [1.25, 0.75, 1.25]),
        ),
} as const satisfies Record<string, () => Solid>;
export type Swelling = keyof typeof swellings;

/** A swelling of `skin`, `scale` times its size, turned by its placement. A body walks round it. */
export const addSwelling = (
    context: ChunkContext,
    placement: PropPlacement,
    kind: Swelling,
    skin: MaterialKey,
    scale: number,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale } }, () =>
            mesh.withoutRefinement(() => mesh.sculpture(skin, `swelling:${kind}`, 0.1, swellings[kind])),
        );
        context.addCircleCollider([0, 0], 0.62 * scale);
    });

/** What glows in the skin of a colony, and how slowly each breathes. */
const breaths = (colours: readonly MaterialKey[]): SlotInput[] =>
    colours.map((material, index) => ({
        material,
        animation: { kind: 'pulse', periodSeconds: 5.3 + index * 1.9, minimum: 0.25 },
    }));

/** One of a colony: a swelling of black lacquer come out in spots of light, which grow and dim as if it slept. */
export const addSpottedSwelling = (
    context: ChunkContext,
    placement: PropPlacement,
    kind: Swelling,
    colours: readonly MaterialKey[],
    scale: number,
): void => {
    const { mesh, random } = context;
    context.withFrame({ ...placement, decay: 'whole' }, () =>
        drawSpotted(mesh, random, { slots: breaths(colours), radii: [0.03, 0.15], perSquareMetre: 160 }, () =>
            addSwelling(context, { position: [0, 0], turns: 0 }, kind, 'lacquerInk', scale),
        ),
    );
};

/** The ring of a gullet `share` of the way along it, as `[across, up]` points: never round, and never the same twice. */
export const ribAt = (share: number, points: number): Vec2[] => {
    const sway = Math.sin(share * 7.2) * 0.5;
    const swell = 1 + 0.16 * Math.sin(share * 11.5 + 1);
    return Array.from({ length: points }, (_, point): Vec2 => {
        const angle = (point / points) * Math.PI * 2;
        const lobe = 1 + 0.14 * Math.sin(3 * angle + share * 9) + 0.07 * Math.sin(5 * angle - share * 13);
        const [x, y] = polar([0, 0], angle, swell * lobe);
        return [sway + x * 2.15, Math.max(0.03, 2.05 + y * 2.2)];
    });
};

/**
 * A gullet of light along the current frame's z, `length` long from its origin: rib after rib of neon, none quite the shape of
 * the last, running through `colours` from one end to the other, the floor left clear to walk down it.
 */
export const addGullet = (context: ChunkContext, length: number, colours: readonly MaterialKey[]): void => {
    const { mesh } = context;
    const ribs = 32;
    for (let rib = 0; rib < ribs; rib++) {
        const share = rib / (ribs - 1);
        const z = share * length;
        const colour = colours[Math.min(colours.length - 1, Math.floor(share * colours.length))];
        const points = ribAt(share, 64).map(([x, y]): Vec3 => [x, y, z]);
        points.forEach((point, index) => mesh.tube(colour, point, points[(index + 1) % points.length], 0.02, 4));
        const low = points.filter(([, y]) => y > 0.3 && y < 1.5);
        for (const side of [Math.min, Math.max]) {
            const x = side(...low.map(([across]) => across));
            context.addCircleCollider([x, z], 0.08);
        }
    }
    colours.forEach((colour, index) =>
        context.addLight([0, 2.6, ((index + 0.5) / colours.length) * length], {
            color: glowColorOf(colour),
            candela: 3,
            behavior: steadyLight,
        }),
    );
};

/** A lantern no bigger than two hands, hung on a thread from `top`. */
const drawLantern = (mesh: MeshBatcher, colour: MaterialKey, [x, y, z]: Vec3, top: number): void => {
    mesh.tube('metalDark', [x, y + 0.12, z], [x, top, z], 0.0025, 3);
    mesh.ellipsoid(colour, [x, y, z], [0.075, 0.12, 0.075], [0, 1, 0], 0, 8);
};

/**
 * A tide of lanterns under the whole ceiling, `pitch` apart, hung to the shape of a sea that has stopped: swell behind swell,
 * the colour running through it on a slant.
 */
export const addLanternTide = (
    context: ChunkContext,
    { pitch, low, high, colours }: { pitch: number; low: number; high: number; colours: readonly MaterialKey[] },
): void => {
    const { mesh, random, size, ceilingHeight } = context;
    const [first, second] = [random.range(0, Math.PI * 2), random.range(0, Math.PI * 2)];
    const count = Math.floor((size - 1.4) / pitch);
    const start = (size - (count - 1) * pitch) / 2;
    for (let column = 0; column < count; column++)
        for (let row = 0; row < count; row++) {
            const [x, z] = [start + column * pitch, start + row * pitch];
            const swell =
                0.5 + 0.27 * Math.sin(x * 0.62 + z * 0.28 + first) + 0.23 * Math.sin(z * 0.83 - x * 0.31 + second);
            const along = (x + z) / (2 * size) + (swell - 0.5) * 0.3;
            const colour = colours[Math.min(colours.length - 1, Math.max(0, Math.floor(along * colours.length)))];
            drawLantern(mesh, colour, [x, lerp(low, high, swell), z], ceilingHeight);
        }
    colours.forEach((colour, index) => {
        const at = ((index + 0.5) / colours.length) * size;
        for (const slant of [-2.6, 2.6]) {
            const [x, z] = [at + slant, at - slant];
            if (Math.min(x, z) < 0.6 || Math.max(x, z) > size - 0.6) continue;

            context.addLight([x, low + 0.6, z], { color: glowColorOf(colour), candela: 5, behavior: steadyLight });
        }
    });
};

/** A wheel of black spokes that bend as they go out, `radius` across from its middle, facing +z at `z`. */
const drawSpokes = (mesh: MeshBatcher, z: number, radius: number, spokes: number, bend: number): void => {
    const steps = 12;
    const at = (step: number, spoke: number): Vec3 => {
        const out = step / steps;
        const [x, y] = polar([0, 0], (spoke / spokes) * Math.PI * 2 + bend * out ** 1.4, lerp(0.16, 1, out) * radius);
        return [x, y, z];
    };
    for (let spoke = 0; spoke < spokes; spoke++)
        for (let step = 0; step < steps; step++)
            mesh.quad(
                'galleryBlack',
                [at(step, spoke), at(step + 1, spoke), at(step + 1, spoke + 0.5), at(step, spoke + 0.5)],
                [0, 0, 1],
            );
};

/**
 * An eye of light on a wall, facing +z from the current frame's origin and `radius` from its pupil to its rim: rings of
 * colour lit from behind, and before them two wheels of bent spokes. One stands still. The other hardly turns, and the whole
 * of it boils.
 */
export const addRestlessEye = (context: ChunkContext, radius: number, rings: readonly MaterialKey[]): void => {
    const { mesh } = context;
    const upright = (draw: () => void) => mesh.withFrame({ position: [0, 0], turns: 0 }, draw);
    upright(() => {
        const segments = 60;
        const ringAt = (reach: number, step: number, z: number): Vec3 => {
            const [x, y] = polar([0, 0], (step / segments) * Math.PI * 2, reach);
            return [x, y, z];
        };
        const band = (material: SlotInput, [from, to]: Vec2, z: number) => {
            for (let step = 0; step < segments; step++)
                mesh.quad(
                    material,
                    [ringAt(from, step, z), ringAt(to, step, z), ringAt(to, step + 1, z), ringAt(from, step + 1, z)],
                    [0, 0, 1],
                );
        };
        rings.forEach((ring, index) =>
            band(ring, [(index / rings.length) * radius, ((index + 1) / rings.length) * radius], 0.02),
        );
        drawSpokes(mesh, 0.07, radius, 46, 1.5);
        mesh.driven({ kind: 'turn', pivot: [0, 0, 0], axis: [0, 0, 1], rate: 1 / 150, phase: 0 }, () =>
            drawSpokes(mesh, 0.12, radius, 44, -1.5),
        );
        band('inkBlack', [0, radius * 0.17], 0.15);
        band('galleryBlack', [radius, radius + 0.14], 0.17);
        for (let step = 0; step < segments; step++) {
            const [a, b] = [ringAt(radius + 0.14, step, 0), ringAt(radius + 0.14, step + 1, 0)];
            const out: Vec3 = [a[0] + b[0], a[1] + b[1], 0];
            mesh.quad('galleryBlack', [a, b, [b[0], b[1], 0.17], [a[0], a[1], 0.17]], unit(out));
        }
    });
};

/** How a pierced lantern is cut: its two radii, how many windows go round it and up it, and how much of each is open. */
const pierced = { wide: 0.72, tall: 1, round: 14, rows: 11, open: 0.62 } as const;

/** Where on the skin of a pierced lantern a place is, `around` and `up` it in windows, each row a little further round. */
const onLantern = (around: number, up: number): Vec3 => {
    const rise = lerp(-0.94, 0.94, up / pierced.rows);
    const angle = ((around + up * 0.5) / pierced.round) * Math.PI * 2;
    return onCircle(angle, Math.sqrt(1 - rise * rise) * pierced.wide, rise * pierced.tall);
};

/** The four corners of a window in the skin, slanting with its row, as shares of the cell it is cut in. */
const windowOf = (column: number, row: number, open: number): Vec3[] => {
    const rim = (1 - open) / 2;
    return [
        [0.5, rim],
        [1 - rim, 0.5],
        [0.5, 1 - rim],
        [rim, 0.5],
    ].map(([around, up]) => onLantern(column + around, row + up));
};

/**
 * A pierced lantern as tall as a child, hung at `at` with one lamp in it and slowly turning, and everything its windows throw
 * turning with it, over the floor and over the ceiling, stretched the longer the further off it falls.
 */
export const addPiercedLantern = (
    context: ChunkContext,
    at: Vec3,
    colours: readonly MaterialKey[],
    reach: number,
): void => {
    const { mesh, ceilingHeight } = context;
    const [x, y, z] = at;
    mesh.sphere('globe', at, 0.13, 14);
    mesh.tube('metalDark', [x, y + pierced.tall, z], [x, ceilingHeight, z], 0.012, 5);
    mesh.driven({ kind: 'turn', pivot: at, axis: [0, 1, 0], rate: 1 / 75, phase: 0 }, () => {
        for (let row = 0; row < pierced.rows; row++)
            for (let column = 0; column < pierced.round; column++) {
                const [cell, hole] = [
                    [
                        [0, 0],
                        [1, 0],
                        [1, 1],
                        [0, 1],
                    ].map(([around, up]) => onLantern(column + around, row + up)),
                    windowOf(column, row, pierced.open),
                ];
                cell.forEach((corner, index) => {
                    const next = (index + 1) % 4;
                    const [low, high] = [hole[index], hole[(index + 3) % 4]];
                    for (const side of [1, -1]) {
                        const out = times(unit(corner), side);
                        mesh.triangle(
                            'brass',
                            [corner, cell[next], low].map((point) => plus(at, point)) as [Vec3, Vec3, Vec3],
                            out,
                        );
                        mesh.triangle(
                            'brass',
                            [corner, low, high].map((point) => plus(at, point)) as [Vec3, Vec3, Vec3],
                            out,
                        );
                    }
                });
                throwWindow(context, at, hole, colours[(row + column) % colours.length], reach);
            }
    });
};

/** The patch a window of a lantern at `at` throws on the floor or the ceiling, where it falls within `reach` of under it. */
const throwWindow = (
    { mesh, ceilingHeight }: ChunkContext,
    at: Vec3,
    hole: readonly Vec3[],
    colour: MaterialKey,
    reach: number,
): void => {
    const isUp = hole.reduce((sum, [, y]) => sum + y, 0) > 0;
    const level = isUp ? ceilingHeight - 0.014 : 0.014;
    const thrown = hole.map((point): Vec3 => {
        const far = (level - at[1]) / point[1];
        return [at[0] + point[0] * far, level, at[2] + point[2] * far];
    });
    const falls = thrown.every(
        ([x, , z], index) => Math.sign(hole[index][1]) === (isUp ? 1 : -1) && Math.hypot(x - at[0], z - at[2]) < reach,
    );
    if (falls) mesh.quad(colour, thrown as [Vec3, Vec3, Vec3, Vec3], [0, isUp ? -1 : 1, 0]);
};

/** The sheet a line runs over: its corner, the way its two sides go, how many cells there are along each, and what it faces. */
export type LoopSheet = {
    corner: Vec3;
    along: Vec3;
    up: Vec3;
    cells: Vec2;
    normal: Vec3;
    skips?: (centre: Vec3) => boolean;
};

/** A quarter turn of a line from the angle `from`, between two radii, `at` placing each point of it on its sheet. */
const drawBend = (
    mesh: MeshBatcher,
    slot: SlotInput,
    normal: Vec3,
    from: number,
    [inner, outer]: Vec2,
    at: (x: number, y: number) => Vec3,
): void => {
    const steps = 6;
    const point = (step: number, reach: number) => {
        const angle = from + (step / steps) * (Math.PI / 2);
        return at(Math.cos(angle) * reach, Math.sin(angle) * reach);
    };
    for (let step = 0; step < steps; step++)
        mesh.quad(
            slot,
            [point(step, inner), point(step, outer), point(step + 1, outer), point(step + 1, inner)],
            normal,
        );
};

/**
 * A line that wanders over a sheet for ever, in loops and hairpins, always leaving one cell where it enters the next, so that it
 * goes over the edge of one sheet and on over the one beside it. `along` and `up` are one cell long.
 */
export const drawEndlessLine = (
    { mesh, random }: ChunkContext,
    slot: SlotInput,
    { corner, along, up, cells, normal, skips }: LoopSheet,
    wide: number,
): void => {
    const at = (column: number, row: number) => plus(plus(plus(corner, along, column), up, row), normal, 0.012);
    for (let column = 0; column < cells[0]; column++)
        for (let row = 0; row < cells[1]; row++) {
            const isTurned = random.chance(0.5);
            if (skips?.(at(column + 0.5, row + 0.5))) continue;

            for (const end of [0, 1]) {
                const [cx, cy] = [column + (isTurned ? 1 - end : end), row + end];
                const from = (isTurned ? [Math.PI / 2, -Math.PI / 2] : [0, Math.PI])[end];
                // Two lines side by side, as far from the middle of each side of the cell as one another.
                for (const radius of [0.32, 0.68])
                    drawBend(mesh, slot, normal, from, [radius - wide / 2, radius + wide / 2], (x, y) =>
                        at(cx + x, cy + y),
                    );
            }
        }
};
