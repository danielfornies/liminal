import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

/**
 * Cars, lofted rather than boxed: the body is a run of cross-sections from tail to nose, each a rounded
 * outline of sill, flank, shoulder, glasshouse and roof, joined into one smooth skin. Glass and pillars
 * fall between sections, so where paint gives way to glass the line runs clean.
 */

/** Paints a parked car may come in: the faded colours of cars from a few decades ago. */
export const carPaints = [
    'carOxblood',
    'carCream',
    'carTeal',
    'carSilver',
    'carBlack',
    'carMustard',
    'carBrown',
    'carPowderBlue',
] as const satisfies readonly MaterialKey[];

/** The shape of a body: the line of its top, seen from the side, and where its glasshouse runs. */
type Body = {
    /** `[z, y]` along the top of the car from tail to nose: boot, rear screen, roof, windscreen, bonnet. */
    top: readonly Vec2[];
    /** Where the glasshouse starts and ends, and where the roof starts and ends over it. */
    cabin: { rear: number; rearRoof: number; frontRoof: number; front: number };
    /** Where the side glass runs, and the middle of each door pillar between the panes. */
    sideGlass: Vec2;
    pillars: readonly number[];
};

export type CarModel = 'saloon' | 'estate';

const bodies: Record<CarModel, Body> = {
    saloon: {
        top: [
            [-2.27, 0.7],
            [-2.2, 0.86],
            [-2.05, 0.93],
            [-1.5, 0.96],
            [-0.95, 1.38],
            [-0.4, 1.42],
            [0.2, 1.4],
            [0.95, 0.96],
            [2.0, 0.9],
            [2.18, 0.82],
            [2.27, 0.64],
        ],
        cabin: { rear: -1.5, rearRoof: -0.95, frontRoof: 0.2, front: 0.95 },
        sideGlass: [-1.12, 0.88],
        pillars: [-0.36],
    },
    estate: {
        top: [
            [-2.3, 0.72],
            [-2.26, 0.9],
            [-2.2, 1.3],
            [-2.05, 1.39],
            [-0.4, 1.42],
            [0.2, 1.4],
            [0.95, 0.96],
            [2.0, 0.9],
            [2.18, 0.82],
            [2.27, 0.64],
        ],
        cabin: { rear: -2.24, rearRoof: -2.05, frontRoof: 0.2, front: 0.95 },
        sideGlass: [-2.0, 0.88],
        pillars: [-0.36, -1.25],
    },
};

const axle = 1.4;
const wheelRadius = 0.32;
const archRadius = 0.41;
const halfWidth = 0.86;
const roofHalfWidth = 0.66;
const belt = 0.94;

const interpolate = (points: readonly Vec2[], z: number): number => {
    if (z <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
        const [z1, y1] = points[i];
        if (z <= z1) {
            const [z0, y0] = points[i - 1];
            return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
        }
    }
    return points[points.length - 1][1];
};

/** How a cover changes a car's outline: none, or a sheet over it falling to the ground in folds. */
type Drape = { inflate: number; folds: number } | null;

/**
 * Half the outline of a section at `z`, from the middle of the underside up the right flank to the middle
 * of the roof, as `[x, y]`: sill, the flank's swell, beltline, shoulder, the side glass, the roof's edge.
 */
const halfSection = (body: Body, z: number, drape: Drape): Vec2[] => {
    const top = interpolate(body.top, z);
    const ends = Math.max(0, Math.abs(z) - 1.95) / 0.32;
    const bottom = 0.3 + ends * ends * 0.12;
    const narrow = 1 - ends * ends * 0.16;
    const width = halfWidth * narrow;
    const { cabin } = body;
    const inCabin = z >= cabin.rear && z <= cabin.front;
    // The arch over each wheel lifts the sill into a curve.
    const fromAxle = Math.min(Math.abs(z - axle), Math.abs(z + axle));
    const arch = !drape && fromAxle < archRadius ? wheelRadius + Math.sqrt(archRadius ** 2 - fromAxle ** 2) : 0;
    const sill = Math.max(bottom, arch);
    const beltY = Math.min(belt, top - 0.05);
    const lower: Vec2[] = [
        [0, bottom],
        [width - 0.2, arch ? sill : bottom],
        [width - 0.02, sill + (arch ? 0.03 : 0.1)],
        [width + 0.012, Math.max(sill + 0.12, (sill + beltY) / 2)],
        [width, beltY],
    ];
    const upper: Vec2[] = inCabin
        ? [
              [width - 0.07, beltY + 0.03],
              [roofHalfWidth + 0.05, Math.max(beltY + 0.035, top - 0.07)],
              [roofHalfWidth - 0.06, Math.max(beltY + 0.04, top - 0.005)],
              [0, Math.max(beltY + 0.04, top + 0.012)],
          ]
        : [
              [width - 0.05, top - 0.015],
              [width - 0.2, top],
              [width * 0.5, top + 0.006],
              [0, top + 0.01],
          ];
    const outline = [...lower, ...upper];
    if (!drape) return outline;
    // Under a cover: everything swells by the cloth and its folds, and the cloth falls to the ground.
    const fold = Math.sin(z * drape.folds) * 0.025;
    return outline.map(([x, y], index): Vec2 => {
        const hang = 1 - Math.min(1, (y - 0.1) / 1.2);
        const out = x > 0.1 ? drape.inflate + fold * hang : 0;
        if (index <= 2) return [x + (x > 0.1 ? 0.12 : 0), 0.04];
        return [x + out, y + drape.inflate * 0.8];
    });
};

/** Which material each band of a section takes, by the index of the outline point it starts at. */
type Band = 'paint' | 'glass';

const bandOf = (body: Body, z: number, point: number): Band => {
    const { cabin } = body;
    if (z < cabin.rear || z > cabin.front) return 'paint';
    // Upper outline points: 5 the shoulder, 6 the top of the side glass, 7 the roof's edge, 8 the middle.
    if (point === 5) {
        const [from, to] = body.sideGlass;
        if (z < from || z > to) return 'paint';
        return body.pillars.some((pillar) => Math.abs(z - pillar) < 0.05) ? 'paint' : 'glass';
    }
    if (point === 7) {
        const screen = z > cabin.frontRoof + 0.06 || z < cabin.rearRoof - 0.06;
        return screen && z < cabin.front - 0.04 && z > cabin.rear + 0.04 ? 'glass' : 'paint';
    }
    return 'paint';
};

/** Where sections are taken: close together over the arches and the ends, and on every edge of glass. */
const stationsOf = (body: Body): number[] => {
    const marks = new Set<number>();
    const add = (z: number) => marks.add(Math.round(z * 1000) / 1000);
    for (let z = -2.2; z <= 2.2; z += 0.3) add(z);
    for (const center of [-axle, axle]) for (let step = -4; step <= 4; step++) add(center + (step / 4) * archRadius);
    for (const [z] of body.top) add(z);
    const { cabin, sideGlass, pillars } = body;
    for (const z of [cabin.rear, cabin.rearRoof, cabin.frontRoof, cabin.front])
        [-0.06, 0, 0.06].forEach((d) => add(z + d));
    for (const z of [...sideGlass, ...pillars.flatMap((p) => [p - 0.05, p + 0.05])]) add(z);
    for (const z of [-2.3, -2.26, 2.24, 2.27]) add(z);
    const last = body.top[body.top.length - 1][0];
    const first = body.top[0][0];
    return [...marks].filter((z) => z >= first && z <= last).sort((a, b) => a - b);
};

type Loft = { stations: number[]; sections: Vec3[][]; normals: Vec3[][] };

const lofts = new Map<string, Loft>();

/** The body's skin as rings of points, one ring per station, with a smooth normal at every point. */
const loftOf = (model: CarModel, drape: Drape): Loft => {
    const key = `${model}:${drape ? `${drape.inflate}:${drape.folds}` : ''}`;
    const cached = lofts.get(key);
    if (cached) return cached;
    const body = bodies[model];
    const stations = stationsOf(body);
    const sections = stations.map((z) => {
        const half = halfSection(body, z, drape);
        const right = half.map(([x, y]): Vec3 => [x, y, z]);
        const left = half
            .slice(1, -1)
            .reverse()
            .map(([x, y]): Vec3 => [-x, y, z]);
        return [...right, ...left];
    });
    const count = sections[0].length;
    const normals = sections.map((ring, s) =>
        ring.map((point, j) => {
            const before = sections[Math.max(0, s - 1)][j];
            const after = sections[Math.min(sections.length - 1, s + 1)][j];
            const [prev, next] = [ring[(j - 1 + count) % count], ring[(j + 1) % count]];
            const along: Vec3 = [after[0] - before[0], after[1] - before[1], after[2] - before[2]];
            const around: Vec3 = [next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]];
            let n: Vec3 = [
                around[1] * along[2] - around[2] * along[1],
                around[2] * along[0] - around[0] * along[2],
                around[0] * along[1] - around[1] * along[0],
            ];
            // Point away from the middle of the section.
            const outward = point[0] * n[0] + (point[1] - 0.7) * n[1] < 0;
            if (outward) n = [-n[0], -n[1], -n[2]];
            const length = Math.hypot(...n) || 1;
            return [n[0] / length, n[1] / length, n[2] / length] as Vec3;
        }),
    );
    const loft = { stations, sections, normals };
    lofts.set(key, loft);
    return loft;
};

/** Draws a lofted skin, paint and glass, closing its two ends. */
const drawLoft = (mesh: MeshBatcher, body: Body, loft: Loft, paint: MaterialKey, glass: MaterialKey) => {
    const { stations, sections, normals } = loft;
    const count = sections[0].length;
    for (let s = 0; s < stations.length - 1; s++) {
        const middle = (stations[s] + stations[s + 1]) / 2;
        for (let j = 0; j < count; j++) {
            const k = (j + 1) % count;
            // The left half mirrors the right: its band starts at the mirrored point.
            const point = j < count / 2 ? j : count - 1 - j;
            const material = bandOf(body, middle, point) === 'glass' ? glass : paint;
            mesh.smoothQuad(
                material,
                [sections[s][j], sections[s][k], sections[s + 1][k], sections[s + 1][j]],
                [normals[s][j], normals[s][k], normals[s + 1][k], normals[s + 1][j]],
            );
        }
    }
    for (const [s, facing] of [
        [0, -1],
        [stations.length - 1, 1],
    ] as const) {
        const ring = sections[s];
        const center: Vec3 = [0, ring.reduce((sum, [, y]) => sum + y, 0) / count, stations[s]];
        const normal: Vec3 = [0, 0, facing];
        for (let j = 0; j < count; j++)
            mesh.smoothTriangle(paint, [center, ring[j], ring[(j + 1) % count]], [normal, normal, normal]);
    }
};

/** A wheel whose outer face is at `x` on the car's `side` (±1): a rounded tyre and a dished chrome trim. */
const drawWheel = (mesh: MeshBatcher, [x, y, z]: Vec3, side: number, tyre: MaterialKey, trim: MaterialKey) => {
    const turn: Vec3 = [0, 0, -side * (Math.PI / 2)];
    const center: Vec3 = [x - side * 0.1, y, z];
    mesh.shapedLathe(
        tyre,
        center,
        [
            [0.19, -0.1],
            [0.29, -0.104],
            [0.325, -0.05],
            [0.325, 0.05],
            [0.29, 0.104],
            [0.19, 0.1],
            [0.19, -0.1],
        ],
        { rotation: turn, segments: 16 },
    );
    mesh.shapedLathe(
        trim,
        center,
        [
            [0, 0.085],
            [0.1, 0.1],
            [0.19, 0.105],
            [0.2, 0.09],
        ],
        { rotation: turn, segments: 12 },
    );
};

/** The rest of one flank: mirror, door handles, door seams, a rubbing strip, and the wheels. */
const drawFlank = (mesh: MeshBatcher, paint: MaterialKey, side: number, body: Body, plain: boolean) => {
    const chrome = plain ? paint : 'chrome';
    const dark = plain ? paint : 'rubber';
    const x = side * halfWidth;
    mesh.roundedBox(paint, [x - side * 0.02, 1.0, 0.72], [x + side * 0.13, 1.1, 0.84], 0.03, 1);
    if (!plain) mesh.box('carGlass', [x + side * 0.125, 1.01, 0.735], [x + side * 0.132, 1.09, 0.825]);
    const skin = side * (halfWidth + 0.013);
    const doors = [body.sideGlass[0] + 0.05, ...body.pillars, body.cabin.front - 0.05];
    for (const z of doors) mesh.box(dark, [skin - 0.004, 0.42, z - 0.003], [skin + 0.002, belt - 0.01, z + 0.003]);
    for (const z of body.pillars.concat([body.cabin.front - 0.05]))
        mesh.box(chrome, [skin - 0.01, 0.8, z - 0.22], [skin + side * 0.012, 0.825, z - 0.1]);
    mesh.box(dark, [skin - 0.01, 0.52, -1.0], [skin + side * 0.012, 0.56, 1.0]);
    for (const z of [-axle, axle])
        drawWheel(mesh, [side * 0.83, wheelRadius, z], side, plain ? paint : 'rubber', chrome);
};

/** Bumpers, lamps, grille and number plates, front (+z) and back. */
const drawEnds = (mesh: MeshBatcher, paint: MaterialKey, plain: boolean) => {
    const chrome = plain ? paint : 'chrome';
    for (const end of [-1, 1]) {
        const z = end * 2.24;
        mesh.roundedBox(chrome, [-0.88, 0.32, z - 0.08], [0.88, 0.46, z + 0.08], 0.05, 2);
        mesh.box(plain ? paint : 'plasticWhite', [-0.25, 0.48, z + end * 0.02], [0.25, 0.6, z + end * 0.028]);
    }
    for (const x of [-0.62, 0.62]) {
        mesh.roundedBox(chrome, [x - 0.17, 0.58, 2.2], [x + 0.17, 0.74, 2.26], 0.04, 1);
        mesh.roundedBox(plain ? paint : 'plasticWhite', [x - 0.14, 0.6, 2.24], [x + 0.14, 0.72, 2.275], 0.03, 1);
        mesh.roundedBox(plain ? paint : 'plasticRed', [x - 0.19, 0.64, -2.305], [x + 0.17, 0.8, -2.22], 0.03, 1);
    }
    mesh.roundedBox(plain ? paint : 'metalDark', [-0.38, 0.52, 2.2], [0.38, 0.74, 2.262], 0.02, 1);
    if (!plain)
        for (let slat = 0; slat < 4; slat++) {
            const y = 0.55 + slat * 0.05;
            mesh.box('chrome', [-0.37, y, 2.258], [0.37, y + 0.012, 2.266]);
        }
};

/**
 * How a car is found: `parked` as its owner left it, `covered` under a dust sheet, or `cast` whole in one
 * material, glass and tyres and all, like a statue of a car.
 */
export type CarState = 'parked' | 'covered' | 'cast';

/** A car, its bonnet towards +z, in `paint`: lofted body, glass, bumpers, lamps, mirrors and wheels. */
export const addCar = (
    context: ChunkContext,
    placement: PropPlacement,
    paint: MaterialKey,
    options: { model?: CarModel; state?: CarState } = {},
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const model = options.model ?? 'saloon';
        const state = options.state ?? 'parked';
        const body = bodies[model];
        if (state === 'covered') {
            const folds = 9 + (Math.abs(placement.position[0] * 7 + placement.position[1] * 3) % 5);
            drawLoft(mesh, body, loftOf(model, { inflate: 0.05, folds }), 'carCover', 'carCover');
            for (const side of [-1, 1])
                for (const z of [-axle, axle]) drawWheel(mesh, [side * 0.83, wheelRadius, z], side, 'rubber', 'rubber');
        } else {
            const plain = state === 'cast';
            drawLoft(mesh, body, loftOf(model, null), paint, plain ? paint : 'carGlass');
            mesh.box(plain ? paint : 'metalDark', [-0.8, 0.22, -1.95], [0.8, 0.31, 1.95], ['top']);
            for (const side of [-1, 1]) drawFlank(mesh, paint, side, body, plain);
            drawEnds(mesh, paint, plain);
        }
        context.addBoxCollider({ x0: -0.95, z0: -2.3, x1: 0.95, z1: 2.3 });
    });

/**
 * A car as a place leaves it, drawn from `random`: in a faded paint, a saloon or now and then an estate,
 * and with odds `coverOdds` under a dust sheet, as if no one were coming back for it.
 */
export const addParkedCar = (
    context: ChunkContext,
    placement: PropPlacement,
    random: SeededRandom,
    coverOdds = 0.14,
): void =>
    addCar(context, placement, random.pick(carPaints), {
        model: random.chance(0.3) ? 'estate' : 'saloon',
        state: random.chance(coverOdds) ? 'covered' : 'parked',
    });

/** A car where no car should be: parked, under its sheet, or cast whole in plaster, marble, porcelain or bronze. */
export const addStrayCar = (context: ChunkContext, placement: PropPlacement, random: SeededRandom): void => {
    const state = random.weighted<CarState>({ parked: 1, covered: 1, cast: 1.2 });
    const paint =
        state === 'cast'
            ? random.pick(['plasterCast', 'marbleStatuary', 'porcelain', 'bronze'] as const)
            : random.pick(carPaints);
    addCar(context, placement, paint, { model: random.chance(0.3) ? 'estate' : 'saloon', state });
};
