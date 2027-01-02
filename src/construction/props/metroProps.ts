import type { MaterialKey } from '../../materials/materialCatalog';
import { directionTo, distanceBetween } from '../../shared/geometry';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow, behaviorOf, type FixtureState } from '../elements/lighting';
import { addStruckPane } from './shatteredGlass';

/** What a metro leaves behind it: the track, the signs that say nothing, the gates, and what people carried down there. */

/** Half the distance between the running rails, and how high their heads stand off the floor. */
const track = { half: 0.72, railTop: 0.15, sleepers: 0.64 } as const;

/** A bar of `size` (across and up) along the straight from `a` to `b`, `aside` metres to its left, its foot at `foot`. */
const barAlong = (
    context: ChunkContext,
    material: MaterialKey,
    [a, b]: readonly [Vec2, Vec2],
    { aside, foot, size: [wide, tall] }: { aside: number; foot: number; size: Vec2 },
): void => {
    const { mesh } = context;
    const length = distanceBetween(a, b);
    const [ux, uz] = directionTo(a, b);
    const [from, to] = [context.groundHeight(a), context.groundHeight(b)];
    mesh.orientedBox(
        material,
        [(a[0] + b[0]) / 2 - uz * aside, (from + to) / 2 + foot + tall / 2, (a[1] + b[1]) / 2 + ux * aside],
        [Math.hypot(length, to - from) + 0.01, tall, wide],
        [0, -Math.atan2(uz, ux), Math.atan2(to - from, length)],
    );
};

/**
 * A line of track along `points`: two running rails bright with use on sleepers half sunk in the floor, and a pair of rails
 * for the current on white pots, one between them and one outside, unless its current comes by a wire overhead. Whoever walks it
 * steps over them. It lies on the floor as that lies, down under the water of a flooded tunnel and up out of it, or on a bed
 * `raised` over it.
 */
export const addTrack = (
    context: ChunkContext,
    points: readonly Vec2[],
    {
        raised = 0,
        isWired = false,
        sleeper = 'minePlank',
    }: { raised?: number; isWired?: boolean; sleeper?: MaterialKey } = {},
): void => {
    const powerRails = isWired ? [] : [0, track.half + 0.38];
    let next = track.sleepers / 2;
    for (let index = 0; index + 1 < points.length; index++) {
        const [a, b] = [points[index], points[index + 1]];
        const length = distanceBetween(a, b);
        if (length < 1e-4) continue;

        for (const side of [-1, 1]) {
            const aside = side * track.half;
            // A rail as it is rolled: a broad foot, a thin web and a head, its top bright with use.
            barAlong(context, 'railIron', [a, b], { aside, foot: raised + 0.05, size: [0.13, 0.014] });
            barAlong(context, 'railIron', [a, b], { aside, foot: raised + 0.064, size: [0.022, track.railTop - 0.1] });
            barAlong(context, 'railIron', [a, b], { aside, foot: raised + track.railTop - 0.036, size: [0.07, 0.03] });
            barAlong(context, 'railBright', [a, b], {
                aside,
                foot: raised + track.railTop - 0.006,
                size: [0.042, 0.006],
            });
        }
        for (const aside of powerRails)
            barAlong(context, 'railIron', [a, b], { aside, foot: 0.11, size: [0.09, 0.07] });

        const [ux, uz] = directionTo(a, b);
        const yaw = -Math.atan2(uz, ux);
        for (; next < length; next += track.sleepers) {
            const [x, z] = [a[0] + ux * next, a[1] + uz * next];
            const ground = context.groundHeight([x, z]) + raised;
            context.mesh.orientedBox(sleeper, [x, ground + 0.02, z], [0.24, 0.06, 2.1], [0, yaw, 0]);
        }
        next -= length;
        for (const aside of powerRails) {
            const [x, z] = [(a[0] + b[0]) / 2 - uz * aside, (a[1] + b[1]) / 2 + ux * aside];
            const ground = context.groundHeight([x, z]);
            context.mesh.cylinder('limestone', [x, z], 0.045, [ground + 0.03, ground + 0.11], { segments: 6 });
        }
    }
};

/** A place on a line, and the way it goes on from there, as a unit vector over the floor. */
type OnLine = { at: Vec2; heading: Vec2 };

const alongLine = ({ at, heading }: OnLine): PropPlacement => ({
    position: at,
    turns: 0,
    pose: { yaw: Math.atan2(heading[0], heading[1]) },
    elevation: 0,
    decay: 'whole',
});

/**
 * A fence right across a tunnel the track goes on through: wire on posts from wall to wall and up into the crown, a gate in it that
 * has been chained since anybody remembers, and a red lamp. `half` is how far it reaches to either side of the track.
 */
export const addLineFence = (
    context: ChunkContext,
    line: OnLine,
    { half, crown }: { half: number; crown: number },
): void =>
    context.withFrame(alongLine(line), () => {
        const { mesh } = context;
        const gate = 0.62;
        // Down to the bed, where the tunnel is flooded.
        const foot = context.groundHeight(line.at) + 0.06;
        const wire: Vec3[] = [
            [half, foot, 0],
            [-half, foot, 0],
            [-half, crown, 0],
            [half, crown, 0],
        ];
        mesh.quad('chainLink', [wire[0], wire[1], wire[2], wire[3]], [0, 0, -1]);
        for (const x of [-half + 0.5, -gate - 0.95, gate + 0.95, half - 0.5])
            mesh.tube('metalPaint', [x, foot - 0.06, 0], [x, crown, 0], 0.032, 8);
        for (const y of [0.1, 1.2, 2.3, 3.2])
            if (y < crown) mesh.tube('metalPaint', [-half, y, 0], [half, y, 0], 0.024, 6);
        for (const x of [-gate, gate]) mesh.tube('metalPaint', [x, foot, 0], [x, 2.3, 0], 0.03, 8);
        for (const face of [-1, 1]) {
            mesh.torus('metalRust', [gate + 0.02, 1.12, face * 0.05], 0.085, 0.012, { axis: 'x' });
            mesh.box('brass', [gate - 0.03, 0.94, face * 0.06 - 0.018], [gate + 0.05, 1.03, face * 0.06 + 0.018]);
        }
        mesh.box('metalDark', [-0.07, 2.32, -0.07], [0.07, 2.5, 0.07]);
        addGlow(context, 'signalRed', { lightPosition: [0, 2.4, -0.45], candela: 2.6 }, (slot) =>
            mesh.sphere(slot, [0, 2.41, -0.09], 0.06, 10),
        );
        context.addBoxCollider({ x0: -half, x1: half, z0: -0.06, z1: 0.06 });
    });

/** Where nobody can see a tunnel go on any further: the dark it goes on into, right across it. */
export const addLineCap = (
    context: ChunkContext,
    line: OnLine,
    { half, crown }: { half: number; crown: number },
): void =>
    context.withFrame(alongLine(line), () =>
        context.mesh.box('tunnelDark', [-half, -1, 0], [half, crown + 0.3, 0.04], ['s', 'e', 'w', 'top', 'bottom']),
    );

/** A twin tube in an enamel trough, hung level at `height` on two rods from a roof `roof` metres up, along its frame's x. */
export const addPlatformLamp = (
    context: ChunkContext,
    placement: PropPlacement,
    { height, roof, state }: { height: number; roof: number; state: FixtureState },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('enamelCream', [-0.75, height, -0.16], [0.75, height + 0.05, 0.16]);
        for (const z of [-0.16, 0.13]) mesh.box('enamelCream', [-0.75, height - 0.05, z], [0.75, height, z + 0.03]);
        for (const x of [-0.55, 0.55]) mesh.tube('metalDark', [x, height + 0.05, 0], [x, roof, 0], 0.012, 5);
        const tubes = (slot: Parameters<typeof mesh.tube>[0]) => {
            for (const z of [-0.07, 0.07])
                mesh.tube(slot, [-0.7, height - 0.02, z], [0.7, height - 0.02, z], 0.02, 6, true);
        };
        if (state === 'dead') tubes('metalPaint');
        else
            addGlow(
                context,
                'tube',
                { behavior: behaviorOf(state), lightPosition: [0, height - 0.25, 0], candela: 15 },
                tubes,
            );
    });

/**
 * A small green lamp in an iron box on an arm out of the wall, shown both ways along a tunnel: there is a door here. Its
 * wall stands behind it, towards -z.
 */
export const addEscapeLamp = (context: ChunkContext, placement: PropPlacement, height = 2.3): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('metalDark', [-0.04, height - 0.02, -0.02], [0.04, height + 0.26, 0.5]);
        mesh.tube('metalDark', [0, height + 0.22, -0.55], [0, height + 0.22, 0.1], 0.016, 5);
        addGlow(context, 'ledGreen', { lightPosition: [0, height - 0.1, 0.25], candela: 3.2 }, (slot) => {
            for (const side of [-1, 1])
                mesh.box(slot, [side * 0.04, height + 0.01, 0.02], [side * 0.046, height + 0.23, 0.47]);
        });
        for (const side of [-1, 1]) {
            // A doorway, and nothing in it.
            mesh.box('plasticWhite', [side * 0.046, height + 0.04, 0.17], [side * 0.05, height + 0.2, 0.195]);
            mesh.box('plasticWhite', [side * 0.046, height + 0.04, 0.3], [side * 0.05, height + 0.2, 0.325]);
            mesh.box('plasticWhite', [side * 0.046, height + 0.18, 0.17], [side * 0.05, height + 0.205, 0.325]);
        }
    });

/** The sign that would be a station's name: a lozenge of enamel with a bar across it, and nothing on the bar. */
export const addStationSign = (context: ChunkContext, placement: PropPlacement, paint: MaterialKey, height = 2): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const lozenge = (reach: number): Vec2[] => [
            [-reach, height],
            [0, height + reach * 0.8],
            [reach, height],
            [0, height - reach * 0.8],
        ];
        const face = (material: MaterialKey, reach: number, z: number) => {
            const [a, b, c, d] = lozenge(reach).map(([x, y]): Vec3 => [x, y, z]);
            mesh.quad(material, [a, b, c, d], [0, 0, 1]);
        };
        face('metalDark', 0.68, 0.012);
        face(paint, 0.64, 0.016);
        face('enamelCream', 0.4, 0.02);
        mesh.box('metalDark', [-0.92, height - 0.15, -0.28], [0.92, height + 0.15, 0.03], ['n']);
        mesh.box(paint, [-0.9, height - 0.13, 0.03], [0.9, height + 0.13, 0.036], ['n']);
    });

/**
 * A hoarding in an iron frame `width` wide: bare and brown with old paste, with a sheet still hanging from it, or blank white. Where it is
 * `struck`, the glass it had over it is mostly gone.
 */
export const addPosterFrame = (
    context: ChunkContext,
    placement: PropPlacement,
    { width, bottom, tall, struck }: { width: number; bottom: number; tall: number; struck?: SeededRandom },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const top = bottom + tall;
        if (struck)
            addStruckPane(context, { across: [-half, half], up: [bottom, top], out: 0.03, state: 'broken' }, struck);
        mesh.box('shroudLinen', [-half, bottom, -0.14], [half, top, 0.01], ['n']);
        for (const [x0, y0, x1, y1] of [
            [-half - 0.05, bottom - 0.05, half + 0.05, bottom],
            [-half - 0.05, top, half + 0.05, top + 0.05],
            [-half - 0.05, bottom, -half, top],
            [half, bottom, half + 0.05, top],
        ])
            mesh.box('metalDark', [x0, y0, -0.14], [x1, y1, 0.035], ['n']);
        const left = random.weighted({ bare: 2, strips: 2, blank: 1.5 });
        if (left === 'blank')
            mesh.box('paintCream', [-half + 0.06, bottom + 0.06, 0.01], [half - 0.06, top - 0.06, 0.014]);
        if (left !== 'strips') return;

        let at = -half + 0.04;
        while (at < half - 0.3) {
            const [wide, long] = [random.range(0.2, 0.55), random.range(0.3, 0.95) * tall];
            const paint = random.pick(['paintCream', 'paintCream', 'paintYellow', 'paintBlue', 'paintRed'] as const);
            if (random.chance(0.75))
                mesh.box(paint, [at, top - long, 0.01], [Math.min(at + wide, half - 0.04), top - 0.02, 0.013], ['n']);
            at += wide + random.range(0.02, 0.2);
        }
    });

/** How wide a gate's cabinet is and how long, along its frame's z. */
export const ticketGateSize: Vec2 = [0.24, 1.5];

/** One side of a ticket gate: a steel cabinet with a slot and a lamp, its flap folded back into it. */
export const addTicketGate = (context: ChunkContext, placement: PropPlacement, lamp: 'green' | 'red' | 'dead'): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [half, long] = [ticketGateSize[0] / 2, ticketGateSize[1] / 2];
        mesh.roundedBox('metalPaint', [-half, 0.08, -long], [half, 0.98, long], 0.03, 1);
        mesh.box('metalDark', [-half + 0.02, 0, -long + 0.05], [half - 0.02, 0.08, long - 0.05]);
        mesh.box('rubber', [-half + 0.02, 0.98, -long + 0.06], [half - 0.02, 0.995, long - 0.06]);
        mesh.box('paintRed', [half, 0.3, -0.18], [half + 0.012, 0.88, 0.02]);
        for (const end of [-1, 1]) {
            mesh.box('metalDark', [-0.05, 0.86, end * long], [0.05, 0.9, end * (long + 0.008)]);
            const [y0, y1] = [0.62, 0.74];
            const face: [Vec3, Vec3] = [
                [-0.05, y0, end * long],
                [0.05, y1, end * (long + 0.012)],
            ];
            if (lamp === 'dead') mesh.box('metalDark', ...face);
            else mesh.box(lamp === 'green' ? 'ledGreen' : 'signalRed', ...face);
        }
        context.addBoxCollider({ x0: -half, x1: half, z0: -long, z1: long });
    });

/** A machine that sold tickets, its back to -z: a slanting face of buttons, a slot, and a small window lit or not. */
export const addTicketMachine = (context: ChunkContext, placement: PropPlacement, lit: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.roundedBox('paintBlue', [-0.42, 0, -0.3], [0.42, 1.9, 0.3], 0.03, 1);
        mesh.box('metalPaint', [-0.36, 0.95, 0.3], [0.36, 1.45, 0.315], ['n']);
        for (let row = 0; row < 3; row++)
            for (let column = 0; column < 5; column++)
                mesh.box(
                    (row * 5 + column) % 4 ? 'plasticWhite' : 'plasticYellow',
                    [-0.31 + column * 0.13, 1.02 + row * 0.13, 0.315],
                    [-0.22 + column * 0.13, 1.1 + row * 0.13, 0.33],
                    ['n'],
                );
        mesh.box('metalDark', [-0.2, 0.55, 0.3], [0.2, 0.72, 0.31], ['n']);
        mesh.box('metalDark', [-0.38, 1.54, 0.3], [0.38, 1.78, 0.31], ['n']);
        if (lit)
            addGlow(context, 'lampWindow', { lightPosition: [0, 1.66, 0.7], candela: 3 }, (slot) =>
                mesh.box(slot, [-0.35, 1.57, 0.31], [0.35, 1.75, 0.316], ['n']),
            );
        context.addBoxCollider({ x0: -0.42, x1: 0.42, z0: -0.3, z1: 0.3 });
    });

/**
 * The map of the lines on a wall, `width` wide: coloured ways that turn only by halves of a right angle, a white ring at every
 * change, no name anywhere, and one line that goes off the edge.
 */
export const addLineMap = (context: ChunkContext, placement: PropPlacement, width = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, bottom, tall] = [width / 2, 0.85, 1.5];
        mesh.box('metalDark', [-half - 0.05, bottom - 0.05, -0.02], [half + 0.05, bottom + tall + 0.05, 0.03], ['n']);
        mesh.box('enamelCream', [-half, bottom, 0.03], [half, bottom + tall, 0.034], ['n']);
        const paints = ['paintRed', 'paintBlue', 'paintYellow', 'paintGreen', 'darkPaint'] as const;
        for (const [line, paint] of paints.entries()) {
            let at: Vec2 = [-half + 0.12, bottom + 0.2 + ((line * 2) % 5) * 0.27];
            const z = 0.036 + line * 0.001;
            while (at[0] < half - 0.15) {
                const rise = random.pick([0, 0, 1, -1] as const);
                const run = random.range(0.2, 0.5);
                const y = at[1] + rise * run;
                const isIn = y > bottom + 0.12 && y < bottom + tall - 0.12;
                const last = line === 2 ? half : half - 0.12;
                const to: Vec2 = [Math.min(last, at[0] + run), at[1]];
                if (isIn) to[1] += rise * (to[0] - at[0]);
                const length = distanceBetween(at, to);
                const [nx, ny] = [(-(to[1] - at[1]) / length) * 0.018, ((to[0] - at[0]) / length) * 0.018];
                mesh.quad(
                    paint,
                    [
                        [at[0] - nx, at[1] - ny, z],
                        [to[0] - nx, to[1] - ny, z],
                        [to[0] + nx, to[1] + ny, z],
                        [at[0] + nx, at[1] + ny, z],
                    ],
                    [0, 0, 1],
                );
                if (random.chance(0.5))
                    mesh.box(
                        'plasticWhite',
                        [to[0] - 0.03, to[1] - 0.03, z],
                        [to[0] + 0.03, to[1] + 0.03, 0.046],
                        ['n'],
                    );
                at = to;
            }
        }
    });

/** The floor a rack of relays takes. */
export const relayRackSize: Vec2 = [1.1, 0.5];

/** A tall rack of relays in glass cases, wired by hand, a few small lamps on it still telling where the trains are. */
export const addRelayRack = (context: ChunkContext, placement: PropPlacement, isAwake: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, deep, tall] = [relayRackSize[0] / 2, relayRackSize[1] / 2, 2.35];
        for (const x of [-half, half - 0.05]) mesh.box('metalDark', [x, 0, -deep], [x + 0.05, tall, deep]);
        mesh.box('metalDark', [-half, 0, -0.03], [half, tall, 0.03]);
        for (let shelf = 0; shelf < 7; shelf++) {
            const y = 0.22 + shelf * 0.31;
            mesh.box('metalPaint', [-half, y - 0.02, -deep], [half, y, deep]);
            for (const side of [-1, 1])
                for (let place = 0; place < 6; place++) {
                    if (random.chance(0.14)) continue;

                    const x = -half + 0.14 + place * 0.165;
                    const [z0, z1] = [side * 0.06, side * (deep - 0.03)];
                    // What faces the spine of the rack is never seen, nor are the edges of a pane.
                    const back = side === 1 ? 'n' : 's';
                    mesh.box('serverBlack', [x - 0.065, y, z0], [x + 0.065, y + 0.2, z1], ['bottom', back]);
                    mesh.box(
                        'metalPaint',
                        [x - 0.045, y + 0.03, z1],
                        [x + 0.045, y + 0.17, z1 + side * 0.004],
                        ['top', 'bottom', 'e', 'w', back],
                    );
                    if (isAwake && random.chance(0.12))
                        mesh.box(
                            random.chance(0.7) ? 'ledGreen' : 'signalRed',
                            [x - 0.012, y + 0.18, z1],
                            [x + 0.012, y + 0.195, z1 + side * 0.008],
                        );
                }
        }
        mesh.box('rubber', [-half + 0.1, tall, -0.08], [half - 0.1, tall + 0.07, 0.08]);
        context.addBoxCollider({ x0: -half, x1: half, z0: -deep, z1: deep });
    });

/** The floor a shelter's bunk takes, its long side along x. */
export const shelterBunkSize: Vec2 = [1.95, 0.72];

/** Three bunks of iron and wire, one over another, as were put up along the platforms when people slept there. */
export const addShelterBunk = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, deep] = [shelterBunkSize[0] / 2, shelterBunkSize[1] / 2];
        for (const x of [-half, half])
            for (const z of [-deep, deep]) mesh.tube('metalRust', [x, 0, z], [x, 1.86, z], 0.02, 6);
        for (const y of [0.32, 0.98, 1.64]) {
            for (const z of [-deep, deep]) mesh.tube('metalRust', [-half, y, z], [half, y, z], 0.016, 5);
            for (const x of [-half, half]) mesh.tube('metalRust', [x, y, -deep], [x, y, deep], 0.016, 5);
            mesh.box('grating', [-half, y - 0.004, -deep], [half, y, deep]);
            if (random.chance(0.4)) continue;

            const cloth = random.pick(['fabricDark', 'fabricDark', 'fabric', 'linen'] as const);
            mesh.roundedBox(cloth, [-half + 0.04, y, -deep + 0.03], [half - 0.3, y + 0.09, deep - 0.03], 0.04, 1);
            mesh.roundedBox(
                'linen',
                [half - 0.36, y + 0.02, -deep + 0.1],
                [half - 0.06, y + 0.12, deep - 0.1],
                0.05,
                1,
            );
        }
        context.addBoxCollider({ x0: -half, x1: half, z0: -deep, z1: deep });
    });

/** A wall of sandbags `length` along x and chest high, laid by somebody who had time, a plank along the top of it. */
export const addSandbagWall = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [courses, tall, long] = [6, 0.17, 0.52];
        const count = Math.max(1, Math.round(length / long));
        const pitch = length / count;
        for (let course = 0; course < courses; course++) {
            const isOdd = course % 2 === 1;
            for (let bag = 0; bag < count - (isOdd ? 1 : 0); bag++) {
                const x = -length / 2 + (bag + (isOdd ? 1 : 0.5)) * pitch;
                const cloth = random.pick(['shroudLinen', 'shroudLinen', 'cardboard'] as const);
                mesh.ellipsoid(
                    cloth,
                    [x, course * tall * 0.92 + tall / 2, random.range(-0.03, 0.03)],
                    [pitch * 0.54, tall * 0.62, 0.21],
                    [random.range(-0.05, 0.05), 1, random.range(-0.05, 0.05)],
                    0,
                    8,
                );
            }
        }
        const top = courses * tall * 0.92;
        mesh.box('plankOld', [-length / 2 + 0.05, top, -0.13], [length / 2 - 0.05, top + 0.035, 0.13]);
        context.addBoxCollider({ x0: -length / 2, x1: length / 2, z0: -0.22, z1: 0.22 });
    });

/**
 * A bench cast in one piece and covered in broken tile, its back rolling over at the top and its front in and out like something
 * that has been in the sea. Its back is to -z.
 */
export const addShardBench = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        const waves = 14;
        const [seat, top] = [0.44, 0.86];
        const frontAt = (x: number): number => 0.24 + Math.sin((x / length) * Math.PI * 3) * 0.05;
        for (let wave = 0; wave < waves; wave++) {
            const [x0, x1] = [-half + (length * wave) / waves, -half + (length * (wave + 1)) / waves];
            const hidden = [...(wave ? ['w' as const] : []), ...(wave < waves - 1 ? ['e' as const] : [])];
            const front = frontAt((x0 + x1) / 2);
            mesh.box('metroShards', [x0, 0, -0.3], [x1, seat, front], ['bottom', ...hidden]);
            mesh.box('metroShards', [x0, seat, -0.3], [x1, top, -0.16], ['bottom', ...hidden]);
        }
        mesh.tube('metroShards', [-half, top, -0.23], [half, top, -0.23], 0.085, 12, true);
        context.addBoxCollider({ x0: -half, x1: half, z0: -0.32, z1: 0.29 });
        context.addSeat([0, seat, 0.02], { span: Math.max(0, half - 0.3), backless: false });
    });

/** How a floodgate hangs over a line: how high its foot is off the track, how thick its leaf is, and where its guides stand. */
const floodgate = { foot: 2.32, thick: 0.34, guide: 2.02 } as const;

/**
 * A gate to shut the river out of a tunnel, let half down and stopped there: a slab of riveted iron as wide as the line in a pair
 * of guides, chained up, its foot striped, and just high enough to walk under. The line runs along z, `half` metres to either
 * side of it and `crown` over it.
 */
export const addFloodgate = (
    context: ChunkContext,
    placement: PropPlacement,
    { half, crown }: { half: number; crown: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { foot, thick, guide } = floodgate;
        const z = thick / 2;
        mesh.box('worksPlateGreen', [-half, foot, -z], [half, crown + 0.1, z], ['top', 'e', 'w']);
        const stripes = 16;
        for (let stripe = 0; stripe < stripes; stripe++) {
            const x0 = -guide + (stripe * guide * 2) / stripes;
            const paint = stripe % 2 ? 'darkPaint' : 'hazardYellow';
            mesh.box(
                paint,
                [x0, foot - 0.012, -z - 0.012],
                [x0 + (guide * 2) / stripes, foot + 0.2, z + 0.012],
                ['e', 'w'],
            );
        }
        for (const face of [-1, 1]) {
            for (const y of [foot + 0.42, foot + 0.9])
                mesh.box(
                    'sootyIron',
                    [-guide, y, face * (z + 0.04) - 0.04],
                    [guide, y + 0.09, face * (z + 0.04) + 0.04],
                );
            for (let rib = -2; rib <= 2; rib++)
                mesh.box(
                    'sootyIron',
                    [rib * 0.8 - 0.05, foot + 0.2, face * (z + 0.03) - 0.03],
                    [rib * 0.8 + 0.05, crown, face * (z + 0.03) + 0.03],
                );
        }
        for (const side of [-1, 1]) {
            const [x0, x1] = [side * guide, side * half].sort((a, b) => a - b);
            for (const face of [-1, 1])
                mesh.box(
                    'metalRust',
                    [x0, 0, face * (z + 0.14) - 0.1],
                    [x1, crown, face * (z + 0.14) + 0.1],
                    ['top', 'bottom'],
                );
            context.addBoxCollider({ x0, x1, z0: -z - 0.24, z1: z + 0.24 });
        }
        addGlow(context, 'signalRed', { lightPosition: [0, foot + 0.3, z + 0.7], candela: 6 }, (slot) => {
            for (const face of [-1, 1])
                mesh.ellipsoid(slot, [guide - 0.3, foot + 0.32, face * (z + 0.07)], [0.06, 0.06, 0.05], [0, 1, 0]);
        });
        context.addSight([0, 0], 1.6, 'sombre');
    });
