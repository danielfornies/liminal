import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addSlackCable, slung } from '../../construction/elements/cables';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { groundDistance } from '../../shared/geometry';
import { lerp, sagAt } from '../../shared/math';
import { hashUnit, type SeededRandom } from '../../shared/random';
import { rectCenter } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';

/**
 * What the megastructure's faces carry far out of reach: glass with a light somewhere behind it, balconies,
 * masts and dishes, stairs up the outside, lines of light, and cables slung from one face to another. All of it is
 * drawn from streams of its own (`ChunkContext.withDetail`), so none of it moves anything else in a room.
 */

/**
 * A flat face somewhere in the room, for dressing with windows: `at` gives the point `along` it from its
 * start, `height` up and `out` metres off it into the air, `normal` the way it faces, `length` its width.
 */
export type Face = { at: (along: number, height: number, out: number) => Vec3; normal: Vec3; length: number };

/** The four faces of `rect`, facing out from a solid block or, with `in`, into a hole cut in the floor. */
export const rectFaces = (rect: Rect, direction: 'out' | 'in'): Face[] => {
    const sign = direction === 'out' ? 1 : -1;
    const [width, depth] = [rect.x1 - rect.x0, rect.z1 - rect.z0];
    return [
        { at: (a, y, o) => [rect.x0 + a, y, rect.z0 - sign * o], normal: [0, 0, -sign], length: width },
        { at: (a, y, o) => [rect.x0 + a, y, rect.z1 + sign * o], normal: [0, 0, sign], length: width },
        { at: (a, y, o) => [rect.x0 - sign * o, y, rect.z0 + a], normal: [-sign, 0, 0], length: depth },
        { at: (a, y, o) => [rect.x1 + sign * o, y, rect.z0 + a], normal: [sign, 0, 0], length: depth },
    ];
};

/** The inner face of the chunk's edge wall at `side`. */
export const wallFaceOf = (context: ChunkContext, side: Side): Face => ({
    at: (along, height, out) => wallFacePoint(side, along, height, out),
    normal: wallFaceNormal(side),
    length: context.size,
});

/** Translucent glass with a lamp somewhere behind it: cold for most, and lamplight where someone lives. */
export const veiledLight = (random: SeededRandom): MaterialKey => (random.chance(0.68) ? 'veiledPale' : 'veiledWarm');

/** The same for a window whose place is given, for windows laid by a room's own stream: it draws nothing. */
export const veiledLightAt = ([x, y, z]: Vec3): MaterialKey =>
    hashUnit(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)) < 0.68 ? 'veiledPale' : 'veiledWarm';

type Patch = { along: Vec2; heights: Vec2 };

/** A flat pane on `face`, `out` metres off it. */
const pane = (context: ChunkContext, face: Face, material: MaterialKey, { along, heights }: Patch, out: number): void =>
    context.mesh.quad(
        material,
        [
            face.at(along[0], heights[1], out),
            face.at(along[1], heights[1], out),
            face.at(along[1], heights[0], out),
            face.at(along[0], heights[0], out),
        ],
        face.normal,
    );

/**
 * A bay of translucent glass standing out of the face between slabs, storey over storey, held in steel bars: most
 * of its storeys lit from somewhere inside, each its own colour, the rest dark glass.
 */
const glassBay = (context: ChunkContext, face: Face, { along: [from, to], heights: [bottom, top] }: Patch): void => {
    const { random, mesh } = context;
    const depth = random.range(0.35, 1.1);
    const storey = random.range(2.4, 3.2);
    const storeys = Math.max(1, Math.floor((top - bottom) / storey));
    const lit = random.range(0.45, 0.9);
    const light = veiledLight(random);
    const columns = Math.max(1, Math.round((to - from) / random.range(0.7, 1.3)));
    for (let level = 0; level < storeys; level++) {
        const [low, high] = [bottom + level * storey, bottom + (level + 1) * storey];
        const glass = random.chance(lit) ? (random.chance(0.8) ? light : veiledLight(random)) : 'darkWindow';
        mesh.box(glass, face.at(from, low + 0.2, 0), face.at(to, high, depth), ['top', 'bottom']);
        mesh.box('megaConcrete', face.at(from - 0.12, low, 0), face.at(to + 0.12, low + 0.24, depth + 0.16));
    }
    const head = bottom + storeys * storey;
    mesh.box('megaConcrete', face.at(from - 0.2, head, 0), face.at(to + 0.2, head + 0.4, depth + 0.3));
    for (let column = 0; column <= columns; column++) {
        const at = from + ((to - from) * column) / columns;
        mesh.box('metalDark', face.at(at - 0.03, bottom, depth - 0.02), face.at(at + 0.03, head, depth + 0.06), [
            'top',
            'bottom',
        ]);
    }
};

/** Narrow balconies one over another, each with its rail and the lit or dark door behind it. */
const balconyStack = (context: ChunkContext, face: Face, { along: [from, to], heights }: Patch): void => {
    const { random, mesh } = context;
    const depth = random.range(0.7, 1.2);
    const storey = random.range(2.7, 3.2);
    for (let y = heights[0]; y + storey < heights[1]; y += storey) {
        mesh.box('megaConcrete', face.at(from, y - 0.16, 0), face.at(to, y, depth));
        const glass = random.chance(0.4) ? veiledLight(random) : 'darkWindow';
        pane(context, face, glass, { along: [from + 0.3, to - 0.3], heights: [y + 0.02, y + 2.1] }, 0.03);
        for (const up of [0.5, 1])
            mesh.box('metalDark', face.at(from, y + up - 0.025, depth - 0.05), face.at(to, y + up + 0.025, depth));
        const posts = Math.max(2, Math.round((to - from) / 0.8));
        for (let post = 0; post <= posts; post++) {
            const at = from + ((to - from - 0.04) * post) / posts;
            mesh.box('metalDark', face.at(at, y, depth - 0.05), face.at(at + 0.04, y + 1, depth), ['top', 'bottom']);
        }
    }
};

/** One mast at `at` up from `foot`: a pole in two lengths, crossed by aerials, a red beacon burning at its tip. */
const addMast = (context: ChunkContext, [x, foot, z]: Vec3, height: number): void => {
    const { random, mesh } = context;
    const top = foot + height;
    mesh.tube('metalDark', [x, foot, z], [x, foot + height * 0.6, z], 0.07, 5);
    mesh.tube('metalDark', [x, foot + height * 0.6, z], [x, top, z], 0.03, 4);
    const alongX = random.chance(0.5);
    for (let arm = random.integer(2, 5); arm > 0; arm--) {
        const y = foot + height * random.range(0.35, 0.92);
        const reach = random.range(0.25, 0.8);
        const [dx, dz] = alongX ? [reach, 0] : [0, reach];
        mesh.tube('metalDark', [x - dx, y, z - dz], [x + dx, y, z + dz], 0.016, 3);
        for (const end of [-1, -0.33, 0.33, 1])
            mesh.tube(
                'metalDark',
                [x + dx * end, y - 0.16, z + dz * end],
                [x + dx * end, y + 0.16, z + dz * end],
                0.012,
                3,
            );
    }
    mesh.box('beaconRed', [x - 0.06, top, z - 0.06], [x + 0.06, top + 0.14, z + 0.06]);
};

/** A dish on an arm, `radius` across, looking up and out along `normal`. */
const addDish = (context: ChunkContext, face: Face, along: number, y: number): void => {
    const { random, mesh } = context;
    const radius = random.range(0.35, 0.9);
    const out = radius + random.range(0.4, 0.8);
    mesh.tube('metalDark', face.at(along, y, 0), face.at(along, y, out), 0.05, 5);
    const [nx, , nz] = face.normal;
    const aim: Vec3 = [nx * 0.8, 0.6, nz * 0.8];
    const centre = face.at(along, y, out);
    mesh.ellipsoid('megaPaleConcrete', centre, [radius, radius * 0.22, radius], aim, 0, 12);
    const feed = centre.map((value, axis) => value + aim[axis] * radius * 0.9) as Vec3;
    mesh.tube('metalDark', centre, feed, 0.02, 4);
};

/** A ledge bristling with masts, and a dish or two under it. */
const antennaLedge = (context: ChunkContext, face: Face, { along: [from, to], heights: [y] }: Patch): void => {
    const { random, mesh } = context;
    const depth = random.range(0.9, 1.5);
    mesh.box('megaConcrete', face.at(from, y, 0), face.at(to, y + 0.35, depth));
    mesh.box('megaRivetedPlate', face.at(from + 0.2, y + 0.35, 0), face.at(from + 1.1, y + 1.3, depth * 0.7));
    for (let mast = random.integer(2, 4); mast > 0; mast--)
        addMast(
            context,
            face.at(random.range(from + 0.3, to - 0.2), y + 0.35, random.range(0.3, depth - 0.15)),
            random.range(2.6, 7.5),
        );
    for (let dish = random.integer(1, 2); dish > 0; dish--)
        addDish(context, face, random.range(from + 0.4, to - 0.4), y - random.range(0.9, 2));
};

/** A steel stair zigzagging up the outside of the face, a lamp by every other landing, from nowhere to nowhere. */
const outerStair = (context: ChunkContext, face: Face, { along: [from, to], heights: [bottom, top] }: Patch): void => {
    const { random, mesh } = context;
    const width = 0.9;
    const storey = random.range(2.8, 3.3);
    const steps = 9;
    const [low, high] = [from + 0.9, to - 0.9];
    for (let flight = 0, y = bottom; y + storey < top; flight++, y += storey) {
        const [start, end] = flight % 2 ? [high, low] : [low, high];
        for (let step = 0; step < steps; step++) {
            const [a, b] = [step, step + 1].map((count) => start + ((end - start) * count) / steps);
            const tread = y + ((step + 1) / steps) * storey;
            mesh.box(
                'metalDark',
                face.at(Math.min(a, b), tread - 0.05, 0.1),
                face.at(Math.max(a, b), tread, 0.1 + width),
            );
        }
        for (const out of [0.1, 0.1 + width]) {
            mesh.tube('metalDark', face.at(start, y - 0.05, out), face.at(end, y + storey - 0.05, out), 0.05, 4);
            if (out > 0.5)
                mesh.tube('metalDark', face.at(start, y + 1, out), face.at(end, y + storey + 1, out), 0.025, 4);
        }
        const landing: Vec2 = end > start ? [end, to] : [from, end];
        mesh.box(
            'megaConcrete',
            face.at(landing[0], y + storey - 0.12, 0),
            face.at(landing[1], y + storey, 0.2 + width),
        );
        if (flight % 2 === 0)
            pane(
                context,
                face,
                random.chance(0.7) ? 'veiledWarm' : 'veiledPale',
                {
                    along: [landing[0] + 0.15, landing[1] - 0.1],
                    heights: [y + storey + 0.05, y + storey + 2],
                },
                0.03,
            );
    }
};

/** Conduits running up the face from bottom to top on brackets, one of them a line of cold light. */
const risers = (context: ChunkContext, face: Face, { along: [from], heights: [bottom, top] }: Patch): void => {
    const { random, mesh } = context;
    const lines = random.integer(2, 5);
    for (let line = 0; line < lines; line++) {
        const radius = random.range(0.05, 0.16);
        const at = from + 0.2 + line * 0.38;
        mesh.tube(
            random.pick(['metalDark', 'metalRust', 'cable'] as const),
            face.at(at, bottom, radius + 0.1),
            face.at(at, top, radius + 0.1),
            radius,
            6,
        );
    }
    for (let y = bottom + 1.5; y < top; y += 4.5)
        mesh.box('metalDark', face.at(from, y, 0), face.at(from + lines * 0.38 + 0.1, y + 0.12, 0.34));
    if (random.chance(0.6))
        mesh.box(
            'lightSeam',
            face.at(from - 0.12, bottom, 0),
            face.at(from - 0.05, lerp(bottom, top, random.range(0.5, 1)), 0.05),
            ['top', 'bottom'],
        );
};

type Piece = { width: Vec2; height: Vec2; draw: (context: ChunkContext, face: Face, patch: Patch) => void };

/** The kinds of thing a face carries: how wide each is and how tall, and what builds it. */
const pieces = {
    glassBay: { width: [1.8, 4.6], height: [5, 14], draw: glassBay },
    balconies: { width: [1.6, 3.2], height: [6, 16], draw: balconyStack },
    antennas: { width: [1.8, 3.6], height: [9, 11], draw: antennaLedge },
    stair: { width: [4.4, 5.6], height: [10, 26], draw: outerStair },
    risers: { width: [1.4, 2.4], height: [12, 40], draw: risers },
} satisfies Record<string, Piece>;

/** The odds of each kind of piece. */
const pieceOdds = { glassBay: 5, balconies: 2.4, antennas: 1.8, stair: 1.3, risers: 2 } as const satisfies Record<
    keyof typeof pieces,
    number
>;

/**
 * Dresses `face` between `bottom` and `top` with what a face of the megastructure carries, `share` of its area
 * at most, each piece clear of the others. `part` names the face, so each is dressed its own way.
 */
export const dressFace = (
    context: ChunkContext,
    face: Face,
    [bottom, top]: Vec2,
    { part, share = 0.4 }: { part: string; share?: number },
): void =>
    context.withDetail(`facade:${part}`, () => {
        const { random } = context;
        const taken: Patch[] = [];
        const wanted = face.length * (top - bottom) * share;
        let area = 0;
        for (let attempt = 0; attempt < 26 && area < wanted; attempt++) {
            const { width, height, draw }: Piece = pieces[random.weighted(pieceOdds)];
            const [wide, tall] = [
                random.range(width[0], width[1]),
                Math.min(top - bottom, random.range(height[0], height[1])),
            ];
            const room = face.length - wide - 0.8;
            if (room <= 0 || tall < height[0] * 0.7) continue;

            const [along, foot] = [0.4 + random.range(0, room), bottom + random.range(0, top - bottom - tall)];
            const patch: Patch = { along: [along, along + wide], heights: [foot, foot + tall] };
            const meets = taken.some(
                (other) =>
                    patch.along[0] < other.along[1] + 0.3 &&
                    patch.along[1] > other.along[0] - 0.3 &&
                    patch.heights[0] < other.heights[1] + 0.4 &&
                    patch.heights[1] > other.heights[0] - 0.4,
            );
            if (meets) continue;

            taken.push(patch);
            area += wide * tall;
            draw(context, face, patch);
        }
    });

/** The curve of a cable from `from` to `to`, `sag` metres deep in the middle, `share` of the way along. */
const onCable = (from: Vec3, to: Vec3, sag: number, share: number): Vec3 => [
    lerp(from[0], to[0], share),
    lerp(from[1], to[1], share) - sagAt(sag, share),
    lerp(from[2], to[2], share),
];

/** Cables slung between two points, sagging into a catenary `sag` metres deep. */
export const slungCable = (context: ChunkContext, from: Vec3, to: Vec3, sag: number, radius: number): void =>
    addSlackCable(context.mesh, from, to, { sag, radius, round: true });

/** A run of cables made fast at `from` and `to`: a bundle hanging at different depths, lamps strung along some, ends trailing from others. */
const cableRun = (context: ChunkContext, from: Vec3, to: Vec3): void => {
    const { random, mesh } = context;
    const span = groundDistance(from, to);
    const strands = random.integer(1, 4);
    const sag = span * random.range(0.08, 0.24);
    for (let strand = 0; strand < strands; strand++) {
        const spread = strand * 0.14;
        slungCable(
            context,
            [from[0], from[1] - spread, from[2]],
            [to[0], to[1] - spread, to[2]],
            sag * (1 + strand * 0.22),
            random.range(0.02, 0.06),
        );
    }
    const strung = random.chance(0.45);
    const hangs = strung ? Math.round(span / 2.4) : random.integer(0, 2);
    const lamp = random.chance(0.6) ? 'veiledWarm' : 'veiledPale';
    for (let hang = 1; hang <= hangs; hang++) {
        const share = strung ? hang / (hangs + 1) : random.range(0.2, 0.8);
        const [x, y, z] = onCable(from, to, sag, share);
        const drop = strung ? 0.35 : random.range(1.5, 6);
        // It goes with the cable it hangs from.
        slung(mesh, from, to, sag, () => {
            mesh.tube('cable', [x, y, z], [x, y - drop, z], 0.015, 3);
            if (strung) mesh.box(lamp, [x - 0.07, y - drop - 0.2, z - 0.07], [x + 0.07, y - drop, z + 0.07]);
        });
    }
};

/**
 * Cables slung across the hall from face to face between the heights `low` and `high`, `count` runs of them, each
 * made fast only where there is wall over the openings to hold it.
 */
export const webOfCables = (context: ChunkContext, [low, high]: Vec2, count: number): void =>
    context.withDetail('webOfCables', () => {
        const { random, size, mesh } = context;
        const holds = sides
            .map((side) => ({ side, from: Math.max(low, edgeOpeningTop(context, side) + 1.2) }))
            .filter(({ from }) => from + 2 < high);
        if (holds.length < 2) return;

        for (let run = 0; run < count; run++) {
            const [a, b] = random.shuffle(holds);
            const y = random.range(Math.max(a.from, b.from), high);
            const reach = Math.max(b.from, Math.min(high, y + random.range(-6, 6)));
            const [from, to] = [
                wallFacePoint(a.side, random.range(1, size - 1), y, 0.05),
                wallFacePoint(b.side, random.range(1, size - 1), reach, 0.05),
            ];
            for (const [x, h, z] of [from, to])
                mesh.box('metalDark', [x - 0.18, h - 0.5, z - 0.18], [x + 0.18, h + 0.15, z + 0.18]);
            cableRun(context, from, to);
        }
    });

/**
 * `face` from `from` on down to `to`, pocked with windows ever fewer and further apart: the storeys of a void with no
 * bottom, falling away until only their lights come up through the haze.
 */
export const lightsGoingDown = (context: ChunkContext, face: Face, [from, to]: Vec2, part: string): void =>
    context.withDetail(`down:${part}`, () => {
        const { random } = context;
        for (let y = from; y > to; ) {
            const height = random.range(1.1, 2.2);
            const fallen = (from - y) / (from - to);
            for (let along = random.range(0.4, 2); along < face.length - 1.2; ) {
                const wide = random.range(0.5, 1.6);
                if (along + wide < face.length - 0.3 && random.chance(0.4 - fallen * 0.18))
                    pane(
                        context,
                        face,
                        veiledLight(random),
                        { along: [along, along + wide], heights: [y - height, y] },
                        0.03,
                    );
                along += wide + random.range(0.5, 1.8);
            }
            if (random.chance(0.16))
                context.mesh.box('lightSeam', face.at(0.2, y + 0.3, 0), face.at(face.length - 0.2, y + 0.36, 0.05));
            y -= height + random.range(0.8, 2.6);
        }
    });

/** How far over a hall's roof the towers seen through an opening climb: out past where the haze takes them. */
const towerRise: Vec2 = [46, 70];

/**
 * Towers standing over the slab round the opening `rect`, from `from` up, and climbing out of sight: seen from the
 * hall below as faces of windows going up for ever, masts on their shoulders and cables slung between them.
 */
export const towersOver = (context: ChunkContext, rect: Rect, from: number): void =>
    context.withDetail('towersOver', () => {
        const { random, mesh, size } = context;
        const rims = random.shuffle([
            { x0: rect.x0, x1: rect.x1, z0: 0, z1: rect.z0 },
            { x0: rect.x0, x1: rect.x1, z0: rect.z1, z1: size },
            { x0: 0, x1: rect.x0, z0: rect.z0, z1: rect.z1 },
            { x0: rect.x1, x1: size, z0: rect.z0, z1: rect.z1 },
        ]);
        const standing: Rect[] = [];
        for (const rim of rims.slice(0, random.integer(2, 3))) {
            if (rim.x1 - rim.x0 < 0.9 || rim.z1 - rim.z0 < 0.9) continue;

            standing.push(rim);
            const shoulder = from + random.range(14, 30);
            const top = from + random.range(...towerRise);
            const [cx, cz] = rectCenter(rim);
            const [halfX, halfZ] = [(rim.x1 - rim.x0) / 2, (rim.z1 - rim.z0) / 2];
            const upper = {
                x0: cx - halfX * 0.72,
                x1: cx + halfX * 0.72,
                z0: cz - halfZ * 0.72,
                z1: cz + halfZ * 0.72,
            };
            mesh.box('megaPanel', [rim.x0, from, rim.z0], [rim.x1, shoulder, rim.z1], ['bottom']);
            mesh.box('megaConcrete', [upper.x0, shoulder, upper.z0], [upper.x1, top, upper.z1], ['bottom', 'top']);
            for (const [body, low, high] of [
                [rim, from + 1, shoulder - 1],
                [upper, shoulder + 1, top],
            ] as const)
                for (const face of rectFaces(body, 'out')) towerWindows(context, face, [low, high]);
            for (let mast = random.integer(1, 3); mast > 0; mast--)
                addMast(
                    context,
                    [random.pick([rim.x0 + 0.15, rim.x1 - 0.15]), shoulder, random.range(rim.z0, rim.z1)],
                    random.range(5, 12),
                );
        }
        const [a, b] = standing;
        if (!a || !b) return;

        for (let run = random.integer(3, 6); run > 0; run--) {
            const y = from + random.range(4, 34);
            const middleOf = ({ x0, z0, x1, z1 }: Rect): Vec2 => [
                lerp(x0, x1, random.range(0.2, 0.8)),
                lerp(z0, z1, random.range(0.2, 0.8)),
            ];
            const [p, q] = [middleOf(a), middleOf(b)];
            cableRun(context, [p[0], y, p[1]], [q[0], y + random.range(-3, 3), q[1]]);
        }
    });

/** The windows of a tower seen from far below: bands of them, some storeys glazed right across, a line of light up some. */
const towerWindows = (context: ChunkContext, face: Face, [bottom, top]: Vec2): void => {
    const { random, mesh } = context;
    const light = veiledLight(random);
    for (let y = bottom; y + 2 < top; y += random.range(2.4, 4)) {
        if (random.chance(0.12)) {
            pane(context, face, light, { along: [0.2, face.length - 0.2], heights: [y, y + 1.5] }, 0.04);
            continue;
        }
        for (let along = random.range(0.2, 0.7); along + 0.6 < face.length; along += random.range(0.9, 1.5))
            pane(
                context,
                face,
                random.chance(0.3) ? (random.chance(0.8) ? light : veiledLight(random)) : 'darkWindow',
                { along: [along, along + 0.55], heights: [y, y + 1.2] },
                0.03,
            );
    }
    if (random.chance(0.4))
        mesh.box('lightSeam', face.at(0.05, bottom, 0), face.at(0.13, top, 0.06), ['top', 'bottom']);
};
