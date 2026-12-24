import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { distanceToPath } from '../../construction/elements/caveHollow';
import { addCornCard, addCornCards } from '../../construction/elements/corn';
import { addLoneDoorframe } from '../../construction/props/outdoorProps';
import { hash, hashUnit } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';

/** What the rooms of the open country share: ways in from every opening, corn carved round them, and the great rings. */

/** Where the way through the opening at `side` comes in, a little inside the chunk, or nothing on a walled side. */
const gateOf = (context: ChunkContext, side: Side): Vec2 | undefined => {
    const { key, shape } = context.info.edges[side];
    if (shape.kind === 'wall') return undefined;

    // On an open side both chunks pick the same spot along it, so their ways meet.
    const span = shape.kind === 'open' ? undefined : openSpanOf(shape);
    const along = span ? (span[0] + span[1]) / 2 : 3.2 + (hash(context.info.worldSeed, key, 'gate') % 97) / 10;
    const [x, , z] = wallFacePoint(side, along, 0, -0.15);
    return [x, z];
};

/** The sides the room opens on, with where each comes in. */
export const gatesOf = (context: ChunkContext): { side: Side; at: Vec2 }[] =>
    sides.flatMap((side) => {
        const at = gateOf(context, side);
        return at ? [{ side, at }] : [];
    });

/** A wandering way from each opening to `hub`: in square to its edge, then bent once or twice. */
export const waysTo = (context: ChunkContext, hub: Vec2, wander = 2.6): Vec2[][] => {
    const { random, size } = context;
    const inward: Record<Side, Vec2> = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };
    return gatesOf(context).map(({ side, at }) => {
        const [dx, dz] = inward[side];
        const first: Vec2 = [at[0] + dx * 2, at[1] + dz * 2];
        const bend = random.range(-wander, wander);
        const middle: Vec2 = [
            Math.min(size - 2, Math.max(2, (first[0] + hub[0]) / 2 + (dz ? bend : 0))),
            Math.min(size - 2, Math.max(2, (first[1] + hub[1]) / 2 + (dx ? bend : 0))),
        ];
        return [at, first, middle, hub];
    });
};

/** How far apart the corn's grid of cells stands, in metres. */
const cell = 0.8;

/** Rectangles covering the cells of `filled`, runs along x joined with the like run below. */
const rectsOf = (count: number, filled: (i: number, j: number) => boolean): Rect[] => {
    const rects: Rect[] = [];
    let open: Rect[] = [];
    for (let j = 0; j <= count; j++) {
        const runs: Rect[] = [];
        for (let i = 0; i < count; i++) {
            if (j === count || !filled(i, j)) continue;

            const start = i;
            while (i + 1 < count && filled(i + 1, j)) i++;
            runs.push({ x0: start * cell, z0: j * cell, x1: (i + 1) * cell, z1: (j + 1) * cell });
        }
        const kept = runs.map((run) => {
            const above = open.find((rect) => rect.x0 === run.x0 && rect.x1 === run.x1);
            return above ? { ...above, z1: run.z1 } : run;
        });
        rects.push(...open.filter((rect) => !kept.some((run) => run.x0 === rect.x0 && run.x1 === rect.x1)));
        open = kept;
    }
    return rects;
};

/** Calls `run` with each unbroken stretch of the `count` places where `shows` holds. */
const eachRun = (count: number, shows: (k: number) => boolean, run: (start: number, end: number) => void): void => {
    for (let k = 0; k < count; k++) {
        if (!shows(k)) continue;

        const start = k;
        while (k + 1 < count && shows(k + 1)) k++;
        run(start, k + 1);
    }
};

/** Cards along every side a stand of corn shows, run by run. */
const drawCornFaces = (context: ChunkContext, count: number, stands: (i: number, j: number) => boolean): void => {
    const inside = (i: number, j: number) => i >= 0 && j >= 0 && i < count && j < count;
    const sidesShown: Vec2[] = [
        [0, -1],
        [0, 1],
        [-1, 0],
        [1, 0],
    ];
    for (const out of sidesShown) {
        const [ox, oz] = out;
        const alongX = oz !== 0;
        for (let line = 0; line < count; line++) {
            const shows = (k: number): boolean => {
                const [i, j] = alongX ? [k, line] : [line, k];
                return inside(i, j) && stands(i, j) && inside(i + ox, j + oz) && !stands(i + ox, j + oz);
            };
            const across = (line + (ox + oz > 0 ? 1 : 0)) * cell;
            eachRun(count, shows, (start, end) => {
                const [a, b] = [start * cell, end * cell];
                addCornCards(context, alongX ? [a, across] : [across, a], alongX ? [b, across] : [across, b], out);
            });
        }
    }
};

/** Whether a point of a corn field is left open: a way, a clearing, a swath. */
export type Open = (point: Vec2) => boolean;

/** Open within `half` metres of any of `paths`. */
export const along =
    (paths: readonly (readonly Vec2[])[], half: number): Open =>
    ([x, z]) =>
        paths.some((path) => distanceToPath(path, x, z) < half);

/** Open within `radius` of `centre`. */
export const around =
    (centre: Vec2, radius: number): Open =>
    ([x, z]) =>
        Math.hypot(x - centre[0], z - centre[1]) < radius;

/** How the great circles pressed into the corn lie: one in some squares of the world `metres` across. */
const circles = { metres: 48, odds: 0.55, rings: [4.5, 10, 16], half: 1.05 } as const;

/** The great crop circles: rings far wider than a chunk, pressed flat through many fields at once. */
const cropCircle = (context: ChunkContext): Open => {
    const { worldSeed } = context.info;
    const [ox, oz] = context.origin;
    const { metres, odds, rings, half } = circles;
    return ([x, z]) => {
        const [wx, wz] = [ox + x, oz + z];
        const [px, pz] = [Math.floor(wx / metres), Math.floor(wz / metres)];
        if (hashUnit(worldSeed, 'circle', px, pz) >= odds) return false;

        const [dx, dz] = [wx - (px + 0.5) * metres, wz - (pz + 0.5) * metres];
        const distance = Math.hypot(dx, dz);
        // A spoke through each ring to the next, so the rings can be walked between.
        const spoke = Math.abs(dx) < half && dz > 0 && distance < rings[rings.length - 1];
        return distance < 1.8 || spoke || rings.some((ring) => Math.abs(distance - ring) < half);
    };
};

/**
 * Fills the chunk with corn over head height but for what `opens` leave open, the ways from every opening and
 * whatever the great crop circles press flat. The corn stops a body and hides what lies round the next bend.
 */
export const plantCorn = (context: ChunkContext, opens: readonly Open[], half = 1.05): void => {
    const { size, random } = context;
    const count = Math.round(size / cell);
    const gates = gatesOf(context);
    const all = [...opens, cropCircle(context), ...gates.map(({ at }) => around(at, 1.5))];
    // Room left for the stand along a bordered side, which the shell raises itself.
    const margin = 1;
    const bordered = (x: number, z: number) =>
        (context.bordered('w') && x < margin) ||
        (context.bordered('n') && z < margin) ||
        (context.bordered('e') && x > size - margin) ||
        (context.bordered('s') && z > size - margin);
    const stands: boolean[] = [];
    for (let j = 0; j < count; j++)
        for (let i = 0; i < count; i++) {
            const point: Vec2 = [(i + 0.5) * cell, (j + 0.5) * cell];
            stands.push(
                !bordered(...point) && !all.some((open) => open(point)) && context.isClear(rectAround(point, cell / 2)),
            );
        }
    const at = (i: number, j: number) => stands[j * count + i];
    for (const rect of rectsOf(count, at)) {
        context.addBoxCollider(rect);
        context.placement.reserve(rect);
    }
    const deep = (i: number, j: number) =>
        at(i, j) &&
        [-1, 0, 1].every((dj) =>
            [-1, 0, 1].every((di) => {
                const [a, b] = [i + di, j + dj];
                return a < 0 || b < 0 || a >= count || b >= count || at(a, b);
            }),
        );
    for (const { x0, z0, x1, z1 } of rectsOf(count, deep))
        context.mesh.box('cornShade', [x0, 0, z0], [x1, 1.75, z1], ['bottom']);
    drawCornFaces(context, count, at);
    // Tassels ragged over the tops.
    const spacing = 1.35;
    for (let x = 0.6; x < size - 0.4; x += spacing)
        for (let z = 0.6; z < size - 0.4; z += spacing) {
            const spot: Vec2 = [x + random.range(-0.3, 0.3), z + random.range(-0.3, 0.3)];
            if (!at(Math.floor(spot[0] / cell), Math.floor(spot[1] / cell))) continue;

            const angle = random.range(0, Math.PI);
            const [dx, dz] = [Math.cos(angle) * 0.55, Math.sin(angle) * 0.55];
            addCornCard(context, [spot[0] - dx, spot[1] - dz], [spot[0] + dx, spot[1] + dz], random.range(2.4, 3.05));
        }
};

/** How the great rings of standing doors lie on the downs: one in some squares of the world `metres` across. */
const doorRings = { metres: 48, odds: 0.4, radius: 15, doors: 20 } as const;

/**
 * Whatever of the great ring of white doorframes falls in this chunk: a ring wider than two fields, so a
 * walker comes on one door, then its neighbour over the next rise, and only then sees what they are.
 */
export const addDoorRing = (context: ChunkContext): void => {
    const { worldSeed } = context.info;
    const [ox, oz] = context.origin;
    const { metres, odds, radius, doors } = doorRings;
    const [px, pz] = [Math.floor((ox + 8) / metres), Math.floor((oz + 8) / metres)];
    for (const [sx, sz] of [
        [px, pz],
        [px - 1, pz],
        [px, pz - 1],
        [px + 1, pz],
        [px, pz + 1],
        [px - 1, pz - 1],
    ]) {
        if (hashUnit(worldSeed, 'doorRing', sx, sz) >= odds) continue;

        for (let door = 0; door < doors; door++) {
            const angle = (door / doors) * Math.PI * 2;
            const x = (sx + 0.5) * metres + Math.cos(angle) * radius - ox;
            const z = (sz + 0.5) * metres + Math.sin(angle) * radius - oz;
            if (x < 1.2 || z < 1.2 || x > context.size - 1.2 || z > context.size - 1.2) continue;
            if (!context.placement.claim(rectAround([x, z], 0.75), { borderMargin: 0.3 })) continue;

            // Each turned to face the middle of the ring.
            context.withRandom(context.random, () =>
                addLoneDoorframe(context, {
                    position: [x, z],
                    turns: 0,
                    pose: { yaw: Math.atan2(-Math.cos(angle), -Math.sin(angle)) },
                    decay: 'whole',
                }),
            );
        }
    }
};
