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
    /** Half the width of a pillar between panes, along the car. */
    pillarHalf?: number;
};

/** `twin` is a dream's car: a bonnet, a windscreen and headlamps at both ends, and no back. */
export type CarModel = 'saloon' | 'estate' | 'twin';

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
    twin: {
        top: [
            [-2.27, 0.64],
            [-2.18, 0.82],
            [-2.0, 0.9],
            [-0.95, 0.96],
            [-0.2, 1.4],
            [0.2, 1.4],
            [0.95, 0.96],
            [2.0, 0.9],
            [2.18, 0.82],
            [2.27, 0.64],
        ],
        cabin: { rear: -0.95, rearRoof: -0.2, frontRoof: 0.2, front: 0.95 },
        sideGlass: [-0.88, 0.88],
        pillars: [0],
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
        const half = body.pillarHalf ?? 0.05;
        return body.pillars.some((pillar) => Math.abs(z - pillar) < half) ? 'paint' : 'glass';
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
    const half = body.pillarHalf ?? 0.05;
    for (const z of [...sideGlass, ...pillars.flatMap((p) => [p - half, p + half])]) add(z);
    for (const z of [-2.3, -2.26, 2.24, 2.27]) add(z);
    const last = body.top[body.top.length - 1][0];
    const first = body.top[0][0];
    return [...marks].filter((z) => z >= first && z <= last).sort((a, b) => a - b);
};

type Loft = { stations: number[]; sections: Vec3[][]; normals: Vec3[][] };

/**
 * How a body is bent out of true: its cabin drawn out `stretch` times its length, and its `end` (+1 the
 * front, -1 the back) slumped `melt` of the way into a puddle on the ground.
 */
type Warp = { stretch: number; melt: number; end: number };

const straight: Warp = { stretch: 1, melt: 0, end: 1 };

/** The part of the car a stretch draws out: the cabin between the front and back doors' outer edges. */
const stretchFrom = -0.9;
const stretchTo = 0.5;

/** How far a stretch pushes each end of the car out, front forward and back backward. */
const stretchShift = (stretch: number): number => ((stretch - 1) * (stretchTo - stretchFrom)) / 2;

/** Where a point at `z` along a straight car lies along one drawn out `stretch` times. */
const stretchedZ = (z: number, stretch: number): number => {
    const shift = stretchShift(stretch);
    if (z < stretchFrom) return z - shift;
    if (z > stretchTo) return z + shift;
    return stretchFrom - shift + (z - stretchFrom) * stretch;
};

/** A body with its cabin drawn out: more pillars along it, each as narrow as before once stretched. */
const stretchedBody = (body: Body, stretch: number): Body => {
    if (stretch === 1) return body;
    const panes = Math.max(1, Math.round(((stretchTo - stretchFrom) * stretch) / 0.95));
    const inside = Array.from({ length: panes + 1 }, (_, i) => stretchFrom + ((stretchTo - stretchFrom) * i) / panes);
    const outside = body.pillars.filter((pillar) => pillar < stretchFrom - 0.1 || pillar > stretchTo + 0.1);
    return { ...body, pillars: [...outside, ...inside], pillarHalf: 0.05 / stretch };
};

/** A point of a straight car where the warp puts it: along the stretch, then slumped toward the ground. */
const warped = ([x, y, z]: Vec3, warp: Warp, length: number): Vec3 => {
    const along = stretchedZ(z, warp.stretch);
    if (!warp.melt) return [x, y, along];
    const t = Math.min(1, Math.max(0, ((along * warp.end) / length + 0.35) / 1.2));
    const slump = warp.melt * t * t * (3 - 2 * t);
    const ripple = slump * 0.035 * Math.sin(along * 7 + x * 5);
    // It spreads as it sinks, but no further than the car stood: it shrinks back as much as it flows out.
    return [
        x * (1 + 0.1 * slump),
        Math.max(0.02, y * (1 - 0.9 * slump) + ripple),
        along * (1 - 0.13 * slump) + warp.end * slump * 0.3 * (1 - Math.min(1, y / 1.5)),
    ];
};

const lofts = new Map<string, Loft>();

/** The body's skin as rings of points, one ring per station, with a smooth normal at every point. */
const loftOf = (model: CarModel, drape: Drape, warp: Warp = straight): Loft => {
    const key = `${model}:${drape ? `${drape.inflate}:${drape.folds}` : ''}:${warp.stretch}:${warp.melt}:${warp.end}`;
    const cached = lofts.get(key);
    if (cached) return cached;
    const body = stretchedBody(bodies[model], warp.stretch);
    const stations = stationsOf(body);
    const length = stretchedZ(stations[stations.length - 1], warp.stretch);
    const sections = stations.map((z) => {
        const half = halfSection(body, z, drape);
        const right = half.map(([x, y]): Vec3 => [x, y, z]);
        const left = half
            .slice(1, -1)
            .reverse()
            .map(([x, y]): Vec3 => [-x, y, z]);
        return [...right, ...left].map((point) => warped(point, warp, length));
    });
    const count = sections[0].length;
    const normals = sections.map((ring, s) => {
        const middle = ring.reduce((sum, [, y]) => sum + y, 0) / count;
        return ring.map((point, j) => {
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
            const outward = point[0] * n[0] + (point[1] - middle) * n[1] < 0;
            if (outward) n = [-n[0], -n[1], -n[2]];
            const length = Math.hypot(...n) || 1;
            return [n[0] / length, n[1] / length, n[2] / length] as Vec3;
        });
    });
    const loft = { stations, sections, normals };
    lofts.set(key, loft);
    return loft;
};

/** Where a point of the skin lies on a textured paint, which runs along the car and over it, in metres a repeat. */
const skinUv = ([x, y, z]: Vec3): Vec2 => [z / 1.7, (y + Math.abs(x)) / 1.7];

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
            const corners = [sections[s][j], sections[s][k], sections[s + 1][k], sections[s + 1][j]] as const;
            mesh.smoothQuad(
                material,
                [...corners],
                [normals[s][j], normals[s][k], normals[s + 1][k], normals[s + 1][j]],
                [skinUv(corners[0]), skinUv(corners[1]), skinUv(corners[2]), skinUv(corners[3])],
            );
        }
    }
    for (const [s, facing] of [
        [0, -1],
        [stations.length - 1, 1],
    ] as const) {
        const ring = sections[s];
        const center = [0, 1, 2].map((axis) => ring.reduce((sum, point) => sum + point[axis], 0) / count) as Vec3;
        const normal: Vec3 = [0, 0, facing];
        for (let j = 0; j < count; j++)
            mesh.smoothTriangle(paint, [center, ring[j], ring[(j + 1) % count]], [normal, normal, normal]);
    }
};

/** The face of a chrome wheel trim: a rim lip, vents round the middle, and a domed centre cap. */
const drawHub = (mesh: MeshBatcher, center: Vec3, side: number, y: number, z: number): void => {
    const faceX = center[0] + side * 0.1;
    mesh.shapedLathe(
        'chrome',
        [faceX + side * 0.004, y, z],
        [
            [0, 0.026],
            [0.022, 0.022],
            [0.04, 0.008],
            [0.044, 0],
        ],
        { rotation: [0, 0, -side * (Math.PI / 2)], segments: 10 },
    );
    if (!mesh.showsFineParts) return;

    for (let vent = 0; vent < 6; vent++) {
        const angle = (vent / 6) * Math.PI * 2;
        mesh.orientedBox(
            'metalDark',
            [faceX + side * 0.003, y + Math.sin(angle) * 0.135, z + Math.cos(angle) * 0.135],
            [0.004, 0.05, 0.014],
            [Math.PI / 2 - angle, 0, 0],
        );
    }
};

/**
 * A wheel whose outer face is at `x` on the car's `side` (±1): a rounded tyre and a dished chrome trim, with
 * four wheel nuts round its middle where the trim is chrome.
 */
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
        { rotation: turn, segments: 14 },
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
    if (trim !== 'chrome') return;

    drawHub(mesh, center, side, y, z);
    for (let nut = 0; nut < 4; nut++) {
        const angle = (nut * Math.PI) / 2 + Math.PI / 4;
        const [nutY, nutZ] = [y + Math.sin(angle) * 0.06, z + Math.cos(angle) * 0.06];
        mesh.box(
            'metalDark',
            [center[0] + side * 0.09, nutY - 0.01, nutZ - 0.01],
            [center[0] + side * 0.11, nutY + 0.01, nutZ + 0.01],
        );
    }
};

/** The rest of one flank: mirror, door handles, door seams, a rubbing strip, and the wheels. */
const drawFlank = (
    mesh: MeshBatcher,
    paint: MaterialKey,
    side: number,
    body: Body,
    plain: boolean,
    stretch: number,
    twin: boolean,
) => {
    const chrome = plain ? paint : 'chrome';
    const dark = plain ? paint : 'rubber';
    const along = (z: number) => stretchedZ(z, stretch);
    const x = side * halfWidth;
    // A twin's mirrors face both ways, as it does.
    for (const end of twin ? [-1, 1] : [1]) {
        const [z0, z1] = [along(end * 0.72), along(end * 0.84)].sort((a, b) => a - b);
        mesh.roundedBox(paint, [x - side * 0.02, 1.0, z0], [x + side * 0.13, 1.1, z1], 0.03, 1);
        if (!plain) mesh.box('carGlass', [x + side * 0.125, 1.01, z0 + 0.015], [x + side * 0.132, 1.09, z1 - 0.015]);
    }
    const skin = side * (halfWidth + 0.013);
    const doors = [body.sideGlass[0] + 0.05, ...body.pillars, body.cabin.front - 0.05].map(along);
    for (const z of doors) mesh.box(dark, [skin - 0.004, 0.42, z - 0.003], [skin + 0.002, belt - 0.01, z + 0.003]);
    for (const z of doors.slice(1))
        mesh.box(chrome, [skin - 0.01, 0.8, z - 0.22], [skin + side * 0.012, 0.825, z - 0.1]);
    mesh.box(dark, [skin - 0.01, 0.52, along(-1.0)], [skin + side * 0.012, 0.56, along(1.0)]);
    // A bright strip along the sill of the side windows.
    const [glassFrom, glassTo] = body.sideGlass.map(along);
    mesh.box(chrome, [skin - 0.01, belt - 0.015, glassFrom], [skin + side * 0.01, belt + 0.003, glassTo]);
    drawFlankFittings(mesh, paint, side, body, plain, along, twin);
    for (const z of [-axle, axle])
        drawWheel(mesh, [side * 0.83, wheelRadius, along(z)], side, plain ? paint : 'rubber', chrome);
};

/**
 * The fittings of one flank: a mirror's stalk, a recess and a keyhole behind each door handle, the rain
 * channel along the roof, an indicator repeater on the wing and a fuel flap on the right-hand quarter.
 */
const drawFlankFittings = (
    mesh: MeshBatcher,
    paint: MaterialKey,
    side: number,
    body: Body,
    plain: boolean,
    along: (z: number) => number,
    twin: boolean,
): void => {
    const chrome = plain ? paint : 'chrome';
    const dark = plain ? paint : 'metalDark';
    const skin = side * (halfWidth + 0.013);
    for (const end of twin ? [-1, 1] : [1]) {
        const z = along(end * 0.78);
        mesh.tube(dark, [side * halfWidth - side * 0.01, 0.97, z], [side * halfWidth + side * 0.05, 1.04, z], 0.011, 5);
    }
    const doors = [body.sideGlass[0] + 0.05, ...body.pillars, body.cabin.front - 0.05].map(along);
    for (const z of doors.slice(1)) {
        mesh.box(dark, [skin - 0.002, 0.775, z - 0.245], [skin + side * 0.002, 0.85, z - 0.075]);
        mesh.box(dark, [skin - 0.002, 0.83, z - 0.045], [skin + side * 0.004, 0.845, z - 0.03]);
    }
    const roofLine = (z: number): Vec3 => [side * 0.665, interpolate(body.top, z) - 0.04, along(z)];
    const { rearRoof, frontRoof } = body.cabin;
    const stations = [rearRoof + 0.06, (rearRoof + frontRoof) / 2, frontRoof - 0.02];
    for (let step = 1; step < stations.length; step++)
        mesh.tube(chrome, roofLine(stations[step - 1]), roofLine(stations[step]), 0.007, 4);
    mesh.box(
        plain ? paint : 'plasticYellow',
        [skin - 0.002, 0.66, along(1.78)],
        [skin + side * 0.008, 0.7, along(1.86)],
    );
    if (side < 0) return;

    mesh.box(dark, [skin - 0.002, 0.74, along(-1.72) - 0.05], [skin + side * 0.003, 0.82, along(-1.72) + 0.05]);
};

/** A number plate facing `facing` (+1 front, -1 back) at `z`: its rim and the seven characters on it. */
const drawPlate = (mesh: MeshBatcher, plain: boolean, z: number, facing: 1 | -1, paint: MaterialKey): void => {
    mesh.box(plain ? paint : 'plasticWhite', [-0.25, 0.48, z - 0.004], [0.25, 0.6, z + 0.004]);
    if (plain || !mesh.showsFineParts) return;

    const face = z + facing * 0.004;
    const ink = (x0: number, x1: number, y0: number, y1: number) =>
        mesh.box('metalDark', [x0, y0, face], [x1, y1, face + facing * 0.0015]);
    ink(-0.25, 0.25, 0.48, 0.486);
    ink(-0.25, 0.25, 0.594, 0.6);
    ink(-0.25, -0.244, 0.48, 0.6);
    ink(0.244, 0.25, 0.48, 0.6);
    const heights = [0.058, 0.05, 0.058, 0.054, 0.058, 0.05, 0.056];
    for (const [index, height] of heights.entries()) {
        const x = -0.215 + index * 0.062 + (index > 2 ? 0.02 : 0);
        ink(x, x + 0.034, 0.51, 0.51 + height);
    }
};

/** A round headlamp at `x`: a chrome bezel, a domed lens with a bulb behind it, and a ring round the lens. */
const drawHeadlamp = (mesh: MeshBatcher, plain: boolean, paint: MaterialKey, x: number): void => {
    const chrome = plain ? paint : 'chrome';
    mesh.roundedBox(chrome, [x - 0.17, 0.58, 2.2], [x + 0.17, 0.74, 2.26], 0.04, 1);
    mesh.roundedBox(plain ? paint : 'plasticWhite', [x - 0.14, 0.6, 2.24], [x + 0.14, 0.72, 2.275], 0.03, 1);
    mesh.shapedLathe(
        plain ? paint : 'plasticWhite',
        [x, 0.66, 2.272],
        [
            [0, 0.012],
            [0.045, 0.01],
            [0.075, 0.002],
            [0.09, 0],
        ],
        { rotation: [Math.PI / 2, 0, 0], segments: 14 },
    );
    mesh.box(
        plain ? paint : 'plasticYellow',
        [x + (x > 0 ? 0.06 : -0.15), 0.5, 2.22],
        [x + (x > 0 ? 0.15 : -0.06), 0.555, 2.268],
    );
};

/** The seams of a bonnet or a boot lid, as thin dark grooves, over the top line from `from` to `to`. */
const drawLidSeams = (
    mesh: MeshBatcher,
    model: CarModel,
    from: number,
    to: number,
    plain: boolean,
    paint: MaterialKey,
): void => {
    const groove = plain ? paint : 'metalDark';
    const lift = (z: number): number => interpolate(bodies[model].top, z) + 0.0085;
    for (const x of [-0.34, 0.34]) mesh.tube(groove, [x, lift(from), from], [x, lift(to), to], 0.003, 3);
    for (const z of [from, to]) mesh.tube(groove, [-0.34, lift(z), z], [0.34, lift(z), z], 0.003, 3);
};

/** The front of a car, towards +z: bumper, number plate, headlamps and grille. */
const drawFront = (mesh: MeshBatcher, paint: MaterialKey, plain: boolean, model: CarModel): void => {
    const chrome = plain ? paint : 'chrome';
    mesh.roundedBox(chrome, [-0.88, 0.32, 2.16], [0.88, 0.46, 2.32], 0.05, 1);
    for (const x of [-0.56, 0.56]) mesh.box(chrome, [x - 0.03, 0.26, 2.2], [x + 0.03, 0.52, 2.35]);
    mesh.box(plain ? paint : 'rubber', [-0.8, 0.325, 2.318], [0.8, 0.345, 2.328]);
    drawPlate(mesh, plain, 2.264, 1, paint);
    for (const x of [-0.62, 0.62]) drawHeadlamp(mesh, plain, paint, x);
    mesh.roundedBox(plain ? paint : 'metalDark', [-0.38, 0.52, 2.2], [0.38, 0.74, 2.262], 0.02, 1);
    // The chrome frame of the grille, its centre bar, and the badge on it.
    for (const y of [0.52, 0.728]) mesh.box(chrome, [-0.4, y, 2.2], [0.4, y + 0.012, 2.268]);
    for (const x of [-0.4, 0.388]) mesh.box(chrome, [x, 0.52, 2.2], [x + 0.012, 0.74, 2.268]);
    if (plain) return;

    for (let slat = 0; slat < 4; slat++) {
        const y = 0.55 + slat * 0.05;
        mesh.box('chrome', [-0.37, y, 2.258], [0.37, y + 0.012, 2.266]);
    }
    mesh.box('chrome', [-0.008, 0.53, 2.255], [0.008, 0.73, 2.268]);
    mesh.shapedLathe(
        'chrome',
        [0, 0.635, 2.266],
        [
            [0, 0.01],
            [0.04, 0.006],
            [0.046, 0],
        ],
        { rotation: [Math.PI / 2, 0, 0], segments: 12 },
    );
    mesh.shapedLathe(
        'plasticRed',
        [0, 0.635, 2.277],
        [
            [0, 0.004],
            [0.026, 0.002],
            [0.03, 0],
        ],
        { rotation: [Math.PI / 2, 0, 0], segments: 10 },
    );
    drawLidSeams(mesh, model, 1.02, 2.1, plain, paint);
    mesh.taperedTube('chrome', [0, 0.855, 2.12], [0, 0.915, 2.13], [0.016, 0.005], 6);
};

/** The back of a car, towards -z: bumper, number plate and tail lamps in their clusters. */
const drawBack = (mesh: MeshBatcher, paint: MaterialKey, plain: boolean, model: CarModel): void => {
    const chrome = plain ? paint : 'chrome';
    mesh.roundedBox(chrome, [-0.88, 0.32, -2.32], [0.88, 0.46, -2.16], 0.05, 1);
    for (const x of [-0.56, 0.56]) mesh.box(chrome, [x - 0.03, 0.26, -2.35], [x + 0.03, 0.52, -2.2]);
    mesh.box(plain ? paint : 'rubber', [-0.8, 0.325, -2.328], [0.8, 0.345, -2.318]);
    drawPlate(mesh, plain, -2.264, -1, paint);
    for (const x of [-0.62, 0.62]) {
        mesh.roundedBox(plain ? paint : 'plasticRed', [x - 0.19, 0.64, -2.305], [x + 0.17, 0.8, -2.22], 0.03, 1);
        // The cluster: a chrome frame, an amber indicator over the red, a white reversing lamp at the bottom.
        mesh.box(chrome, [x - 0.2, 0.63, -2.31], [x + 0.18, 0.65, -2.22]);
        mesh.box(chrome, [x - 0.2, 0.79, -2.31], [x + 0.18, 0.81, -2.22]);
        mesh.box(plain ? paint : 'plasticYellow', [x - 0.17, 0.735, -2.312], [x + 0.15, 0.78, -2.3]);
        mesh.box(plain ? paint : 'plasticWhite', [x - 0.17, 0.655, -2.312], [x - 0.02, 0.69, -2.3]);
        mesh.box(chrome, [x - 0.005, 0.64, -2.312], [x + 0.005, 0.79, -2.3]);
    }
    if (plain) return;

    mesh.box('chrome', [-0.14, 0.655, -2.272], [0.14, 0.672, -2.262]);
    if (model === 'saloon') drawLidSeams(mesh, model, -2.12, -1.6, plain, paint);
};

/** Both ends of a car, each pushed out by its stretch; a twin has a front at its back too. */
const drawEnds = (mesh: MeshBatcher, paint: MaterialKey, plain: boolean, model: CarModel, stretch: number) => {
    const shift = stretchShift(stretch);
    const twin = model === 'twin';
    mesh.withFrame({ position: [0, shift], turns: 0 }, () => drawFront(mesh, paint, plain, model));
    mesh.withFrame({ position: [0, -shift], turns: twin ? 2 : 0 }, () =>
        twin ? drawFront(mesh, paint, plain, model) : drawBack(mesh, paint, plain, model),
    );
};

/**
 * How a car is found: `parked` as its owner left it, `covered` under a dust sheet, `cast` whole in one
 * material, glass and tyres and all, like a statue of a car, or `wrecked`, its glass gone and its trim rusted.
 */
export type CarState = 'parked' | 'covered' | 'cast' | 'wrecked';

/**
 * What a dream makes of a car: the car itself, `stretched` into a limousine that goes on too long,
 * `twoFaced` with a front at both ends, `melted` with one end slumped into a puddle of itself,
 * `upended`, stood on its tail with its nose to the sky, or `planted`, driven nose first into the ground.
 */
export type CarForm = 'whole' | 'stretched' | 'twoFaced' | 'melted' | 'upended' | 'planted';

/** How long a stretched car's cabin is drawn out, a few lengths so the same few bodies are lofted. */
const stretches = [2.2, 2.8] as const;

/** What shapes one car: its body, how it is found, its paint, and how the dream has bent it. */
type CarSpec = { model: CarModel; state: CarState; paint: MaterialKey; warp: Warp; folds: number };

/** Draws a car in its own frame, its bonnet towards +z and its wheels on the ground. */
const drawCar = (mesh: MeshBatcher, { model, state, paint, warp, folds }: CarSpec) => {
    const { stretch } = warp;
    const body = stretchedBody(bodies[model], stretch);
    if (state === 'covered') {
        drawLoft(mesh, body, loftOf(model, { inflate: 0.05, folds }, warp), 'carCover', 'carCover');
        for (const side of [-1, 1])
            for (const z of [-axle, axle])
                drawWheel(mesh, [side * 0.83, wheelRadius, stretchedZ(z, stretch)], side, 'rubber', 'rubber');
        return;
    }
    const plain = state === 'cast' || state === 'wrecked';
    const glass = { parked: 'carGlass', cast: paint, wrecked: 'greasyIron' } as const;
    drawLoft(mesh, body, loftOf(model, null, warp), paint, glass[state]);
    if (warp.melt) {
        // The trim has run with the paint; only the wheels at the end still standing keep their shape.
        for (const side of [-1, 1])
            drawWheel(
                mesh,
                [side * 0.83, wheelRadius, -warp.end * axle],
                side,
                plain ? paint : 'rubber',
                plain ? paint : 'chrome',
            );
        return;
    }
    mesh.box(
        plain ? paint : 'metalDark',
        [-0.8, 0.22, stretchedZ(-1.95, stretch)],
        [0.8, 0.31, stretchedZ(1.95, stretch)],
        ['top'],
    );
    const trim = state === 'wrecked' ? 'sootyIron' : paint;
    for (const side of [-1, 1]) drawFlank(mesh, trim, side, body, plain, stretch, model === 'twin');
    drawEnds(mesh, trim, plain, model, stretch);
};

/** Which of a car's doors: the long front door, or the one behind it. */
export type CarDoor = 'front' | 'rear';

/** Doors left open on one `side` (±1) of a car, swung out `angle` radians on their hinges. */
export type OpenDoors = { side: 1 | -1; doors: readonly CarDoor[]; angle: number };

/** Where a door's leading edge (its hinge) and trailing edge run along the car, before any stretch. */
const doorSpan = (body: Body, door: CarDoor): Vec2 =>
    door === 'front'
        ? [body.cabin.front - 0.05, body.pillars[0]]
        : [body.pillars[0], body.pillars[1] ?? body.sideGlass[0] + 0.05];

/** The outside of the skin along the flank, where the doors hang. */
const doorSkin = halfWidth + 0.013;

/** The tip of a door's trailing edge, swung out `angle` from its hinge on `side`, in the car's frame. */
export const openDoorTip = (model: CarModel, door: CarDoor, side: 1 | -1, angle: number): [Vec2, Vec2] => {
    const [hinge, trailing] = doorSpan(bodies[model], door);
    const width = hinge - trailing;
    const from: Vec2 = [side * doorSkin, hinge];
    return [from, [from[0] + side * width * Math.sin(angle), hinge - width * Math.cos(angle)]];
};

/** The seat showing through an open door: a cushion, a backrest and a headrest, standing out of the dark of the opening. */
const drawSeatRelief = (mesh: MeshBatcher, side: 1 | -1, door: CarDoor, trailing: number, hinge: number): void => {
    const [x0, x1] = [side * (halfWidth - 0.005), side * (halfWidth + 0.03)].sort((a, b) => a - b);
    const middle = door === 'front' ? hinge - 0.62 : hinge - 0.4;
    const reach = door === 'front' ? 0.3 : 0.28;
    mesh.roundedBox('fabric', [x0, 0.4, middle - reach], [x1, 0.52, middle + reach], 0.03, 1);
    mesh.roundedBox('fabric', [x0, 0.5, middle - reach - 0.02], [x1, 0.92, middle - reach + 0.1], 0.04, 1);
    mesh.roundedBox('fabric', [x0, 0.84, middle - reach - 0.02], [x1, 0.98, middle - reach + 0.1], 0.04, 1);
    if (trailing > hinge) return;

    mesh.box('fabric', [x0, 0.52, middle - reach + 0.08], [x1, 0.54, middle + reach - 0.02]);
};

/** What is on the inside of a swung door in its own frame: a pull, a window winder, a map pocket, a speaker grille. */
const drawDoorCard = (mesh: MeshBatcher, across: (a: number, b: number) => [number, number], width: number): void => {
    const [px0, px1] = across(-0.13, -0.076);
    mesh.box('chrome', [px0, 0.64, -width * 0.78], [px1, 0.66, -width * 0.62]);
    const [wx0, wx1] = across(-0.09, -0.076);
    mesh.tube('chrome', [wx0, 0.74, -width + 0.2], [wx1, 0.74, -width + 0.2], 0.012, 5);
    mesh.box('metalDark', [wx0, 0.72, -width + 0.2 - 0.04], [wx0 + (wx1 - wx0) * 0.4, 0.74, -width + 0.2 + 0.04]);
    const [mx0, mx1] = across(-0.1, -0.076);
    mesh.box('fabric', [mx0, 0.4, -width * 0.8], [mx1, 0.5, -width * 0.15]);
    for (let slot = 0; slot < 4; slot++)
        mesh.box('metalDark', [mx0, 0.56 + slot * 0.014, -width * 0.38], [mx1, 0.567 + slot * 0.014, -width * 0.2]);
};

/**
 * A door swung open on its hinge at the front of its opening: the painted skin, the trim and armrest
 * inside it, its handle, and the frame of its window, the glass up or wound down. The opening it left
 * shows dark on the flank.
 */
const drawOpenDoor = (
    mesh: MeshBatcher,
    body: Body,
    paint: MaterialKey,
    door: CarDoor,
    side: 1 | -1,
    angle: number,
    windowDown: boolean,
) => {
    const [hinge, trailing] = doorSpan(body, door);
    const width = hinge - trailing;
    const across = (a: number, b: number): [number, number] => [
        Math.min(side * a, side * b),
        Math.max(side * a, side * b),
    ];
    const [gx0, gx1] = across(halfWidth - 0.005, doorSkin + 0.003);
    mesh.box('fabricDark', [gx0, 0.33, trailing + 0.02], [gx1, belt - 0.02, hinge - 0.02]);
    drawSeatRelief(mesh, side, door, trailing, hinge);

    mesh.withFrame({ position: [side * doorSkin, hinge], turns: 0, pose: { yaw: -side * angle } }, () => {
        const [sx0, sx1] = across(-0.07, 0);
        mesh.box(paint, [sx0, 0.32, -width], [sx1, belt, 0]);
        const [tx0, tx1] = across(-0.076, -0.07);
        mesh.box('fabricDark', [tx0, 0.36, -width + 0.05], [tx1, belt - 0.04, -0.05]);
        const [ax0, ax1] = across(-0.13, -0.076);
        mesh.box('rubber', [ax0, 0.62, -width * 0.72], [ax1, 0.67, -width * 0.2]);
        const [hx0, hx1] = across(0, 0.012);
        mesh.box('chrome', [hx0, 0.8, -width + 0.1], [hx1, 0.825, -width + 0.22]);
        drawDoorCard(mesh, across, width);

        // The window frame: a post at the trailing edge, a rail along the top, and on a front door a
        // rail sloping down the windscreen pillar to the hinge.
        const x = -side * 0.03;
        const rail = (material: MaterialKey, [z0, y0]: Vec2, [z1, y1]: Vec2) => {
            const length = Math.hypot(z1 - z0, y1 - y0);
            const tilt = Math.atan2(y1 - y0, z1 - z0);
            mesh.orientedBox(material, [x, (y0 + y1) / 2, (z0 + z1) / 2], [0.03, 0.03, length], [-tilt, 0, 0]);
        };
        const top = door === 'front' ? 1.34 : 1.3;
        const slope = door === 'front' ? -0.4 : 0;
        rail(paint, [-width + 0.02, belt], [-width + 0.02, top]);
        rail(paint, [-width + 0.02, top], [slope, top]);
        if (door === 'front') rail(paint, [slope, top], [-0.02, belt + 0.02]);
        else rail(paint, [-0.02, belt], [-0.02, top]);
        if (!windowDown) {
            const [wx0, wx1] = across(-0.033, -0.027);
            mesh.box('carGlass', [wx0, belt, -width + 0.04], [wx1, top - 0.02, slope - 0.02]);
        }
    });
};

/** What may be left on or fixed to a parked car, in its own frame. */
export type CarExtra = 'ticket' | 'roofBox' | 'leaflets' | 'roofRack' | 'taxiSign' | 'bonnetCone' | 'wipers';

/** Extras that fill the roof, leaving no flat of it to leave things on. */
const crowdsRoof: readonly CarExtra[] = ['roofBox', 'roofRack', 'taxiSign'];

/** A lidded box strapped across the roof of a car. */
const drawRoofBox = (mesh: MeshBatcher): void => {
    mesh.roundedBox('metalDark', [-0.4, 1.42, -0.8], [0.4, 1.55, 0.0], 0.03, 1);
    mesh.box('metalDark', [-0.395, 1.5, -0.402], [0.395, 1.505, -0.398]);
    for (const x of [-0.3, 0.3]) mesh.box('rubber', [x - 0.025, 1.415, -0.78], [x + 0.025, 1.425, -0.02]);
    for (const z of [-0.65, -0.15]) mesh.box('rubber', [-0.42, 1.43, z - 0.012], [0.42, 1.46, z + 0.012]);
};

/** A roof rack on its rubber feet, with a plank, a pipe, a crate or nothing tied to it. */
const drawRoofRack = (mesh: MeshBatcher, random: SeededRandom): void => {
    for (const z of [-0.75, -0.05]) mesh.box('metalDark', [-0.55, 1.42, z - 0.02], [0.55, 1.455, z + 0.02]);
    for (const x of [-0.5, 0.5]) mesh.box('metalDark', [x - 0.015, 1.455, -0.78], [x + 0.015, 1.47, -0.02]);
    for (const [x, z] of [
        [-0.55, -0.75],
        [0.55, -0.75],
        [-0.55, -0.05],
        [0.55, -0.05],
    ] as const)
        mesh.box('rubber', [x - 0.025, 1.41, z - 0.03], [x + 0.025, 1.445, z + 0.03]);
    const load = random.pick(['plank', 'pipe', 'crate', 'bare'] as const);
    if (load === 'plank')
        mesh.orientedBox(
            'teak',
            [random.range(-0.2, 0.2), 1.5, -0.4],
            [0.2, 0.04, 2.4],
            [0, random.range(-0.1, 0.1), 0],
        );
    else if (load === 'pipe') mesh.tube('metalRust', [0.2, 1.5, -1.5], [0.2, 1.5, 0.6], 0.05, 8);
    else if (load === 'crate') mesh.box('cardboard', [-0.35, 1.47, -0.7], [0.3, 1.8, -0.1]);
};

/** A cab's lit sign on two feet on the roof. */
const drawTaxiSign = (mesh: MeshBatcher): void => {
    mesh.roundedBox('plasticWhite', [-0.25, 1.42, -0.42], [0.25, 1.54, -0.24], 0.03, 1);
    mesh.box('plasticYellow', [-0.2, 1.46, -0.241], [0.2, 1.51, -0.239], ['n']);
    mesh.box('plasticYellow', [-0.2, 1.46, -0.421], [0.2, 1.51, -0.419], ['s']);
    mesh.box('metalDark', [-0.14, 1.475, -0.2405], [0.14, 1.495, -0.2395], ['n']);
    for (const x of [-0.2, 0.2]) mesh.box('chrome', [x - 0.012, 1.405, -0.4], [x + 0.012, 1.425, -0.26]);
};

/** A traffic cone on a car's bonnet: someone put it there for a reason, and no one remembers what. */
const drawBonnetCone = (mesh: MeshBatcher, random: SeededRandom): void => {
    mesh.lathe(
        'signOrange',
        [random.range(-0.2, 0.2), 0.94, random.range(1.3, 1.7)],
        [
            [0, 0],
            [0.1, 0],
            [0.1, 0.02],
            [0.05, 0.03],
            [0.015, 0.3],
            [0, 0.31],
        ],
        8,
    );
};

/** Both wipers stood up off the glass, as if someone meant to clear it and never did. */
const drawStoodUpWipers = (mesh: MeshBatcher): void => {
    for (const x of [-0.35, 0.3]) {
        mesh.orientedBox('metalDark', [x, 1.12, 0.78], [0.012, 0.012, 0.45], [0.53, 0, x > 0 ? -0.5 : 0.5]);
        mesh.orientedBox('rubber', [x, 1.12, 0.78], [0.006, 0.006, 0.43], [0.53, 0, x > 0 ? -0.5 : 0.5]);
    }
};

/** Something left on a car in its own frame: a ticket under the wiper, a box, a rack or a cab sign on the roof, a cone on the bonnet. */
const drawExtra = (mesh: MeshBatcher, extra: CarExtra, random: SeededRandom): void => {
    if (extra === 'roofBox') {
        drawRoofBox(mesh);
        return;
    }
    if (extra === 'roofRack') {
        drawRoofRack(mesh, random);
        return;
    }
    if (extra === 'taxiSign') {
        drawTaxiSign(mesh);
        return;
    }
    if (extra === 'bonnetCone') {
        drawBonnetCone(mesh, random);
        return;
    }
    if (extra === 'wipers') {
        drawStoodUpWipers(mesh);
        return;
    }
    // The windscreen falls from the roof at z 0.2 to the bonnet at z 0.95.
    const wide = extra === 'leaflets' ? 0.3 : 0.16;
    mesh.orientedBox(
        extra === 'ticket' ? 'paintYellow' : 'plasticWhite',
        [0.3, 1.2, 0.6],
        [wide, 0.008, 0.11],
        [0.53, 0, 0.1],
    );
};

/** Both wipers lying at rest along the foot of the windscreen, which slopes from the bonnet at z 0.95. */
const drawRestingWipers = (mesh: MeshBatcher): void => {
    for (const x of [-0.28, 0.24]) mesh.orientedBox('metalDark', [x, 1.035, 0.85], [0.46, 0.012, 0.016], [0.53, 0, 0]);
};

/** The small wear of a car that has been left: an aerial, rust at the sills, mud flaps, a loose exhaust. */
const drawWear = (mesh: MeshBatcher, random: SeededRandom, roofFree: boolean): void => {
    if (roofFree && random.chance(0.25)) {
        const lean = random.range(-0.05, 0.05);
        mesh.tube('metalDark', [0.5, 1.4, -0.3], [0.52 + lean, 2.1, -0.35], 0.006, 4);
        mesh.cylinder('metalDark', [0.5, -0.3], 0.02, [1.4, 1.43], { segments: 6 });
        mesh.sphere('chrome', [0.52 + lean, 2.1, -0.35], 0.012, 6);
    }
    for (const side of [-1, 1])
        if (random.chance(0.25)) {
            const z = random.range(-1.9, 1.9);
            mesh.box(
                'metalRust',
                [side * (halfWidth + 0.004) - 0.012, 0.36, z - random.range(0.08, 0.3)],
                [side * (halfWidth + 0.004) + 0.012, random.range(0.45, 0.6), z + random.range(0.08, 0.3)],
            );
        }
    if (random.chance(0.2))
        for (const x of [-0.74, 0.74]) mesh.box('rubber', [x - 0.12, 0.1, -1.83], [x + 0.12, 0.36, -1.815]);
    if (random.chance(0.4)) {
        mesh.tube('chrome', [random.pick([-0.5, 0.5]), 0.26, -2.0], [-0.5, 0.26, -2.38], 0.035, 6);
        mesh.torus('chrome', [-0.5, 0.26, -2.378], 0.037, 0.008, { axis: 'z' });
    }
};

/** A car, its bonnet towards +z, in `paint`: lofted body, glass, bumpers, lamps, mirrors and wheels. */
export const addCar = (
    context: ChunkContext,
    placement: PropPlacement,
    paint: MaterialKey,
    options: {
        model?: CarModel;
        state?: CarState;
        form?: CarForm;
        stretch?: number;
        end?: number;
        /** A small thing left on a parked car: a ticket under the wiper, or a box strapped to the roof. */
        extra?: CarExtra;
        /** Whether to wear the small marks of age: an aerial, rust, mud flaps. */
        worn?: boolean;
        /** Doors left standing open, on a parked car that is whole. */
        open?: OpenDoors;
    } = {},
): void =>
    context.withFrame(placement, () => {
        const form = options.form ?? 'whole';
        const stretch = form === 'stretched' ? (options.stretch ?? stretches[0]) : 1;
        const spec: CarSpec = {
            model: form === 'twoFaced' ? 'twin' : (options.model ?? 'saloon'),
            state: options.state ?? 'parked',
            paint,
            warp: { stretch, melt: form === 'melted' ? 1 : 0, end: options.end ?? 1 },
            folds: 9 + (Math.abs(placement.position[0] * 7 + placement.position[1] * 3) % 5),
        };
        if (form === 'upended') {
            // Stood on its back bumper, belly towards -z, filling a square of ground under its own height.
            const pose = { pitch: -Math.PI / 2 };
            context.mesh.withFrame({ position: [0, 0.7], turns: 0, pose }, () => drawCar(context.mesh, spec), 2.32);
            context.addBoxCollider({ x0: -0.95, z0: -0.78, x1: 0.95, z1: 0.5 });
            return;
        }
        if (form === 'planted') {
            // Driven nose first into the ground, its tail in the air, filling the ground under it.
            const pose = { pitch: 1.05 };
            context.mesh.withFrame({ position: [0, 0], turns: 0, pose }, () => drawCar(context.mesh, spec), 0.95);
            context.addBoxCollider({ x0: -0.95, z0: -1.4, x1: 0.95, z1: 0.75 });
            return;
        }
        drawCar(context.mesh, spec);
        const plain = spec.state === 'parked' && form === 'whole';
        if (plain && options.extra !== 'wipers' && spec.model !== 'twin') drawRestingWipers(context.mesh);
        if (options.extra && plain) drawExtra(context.mesh, options.extra, context.random);
        const roofFree = !options.extra || !crowdsRoof.includes(options.extra);
        if (options.worn && plain && spec.model !== 'twin') drawWear(context.mesh, context.random, roofFree);
        // A parked car's roof and bonnet are flat enough to leave things on.
        if (spec.state === 'parked' && (form === 'whole' || form === 'twoFaced')) {
            if (roofFree && spec.model !== 'twin') {
                const tail = spec.model === 'estate' ? -1.85 : -0.7;
                context.addSurface({ x0: -0.4, z0: tail, x1: 0.4, z1: 0.05 }, 1.415, 'table');
            }
            if (options.extra !== 'bonnetCone')
                for (const end of spec.model === 'twin' ? [-1, 1] : [1])
                    context.addSurface(
                        { x0: -0.4, z0: Math.min(end * 1.35, end * 1.7), x1: 0.4, z1: Math.max(end * 1.35, end * 1.7) },
                        0.935,
                        'table',
                    );
        }
        const { open } = options;
        if (open && spec.state === 'parked' && form === 'whole' && spec.model !== 'twin')
            for (const door of open.doors) {
                const windowDown = context.random.chance(0.4);
                drawOpenDoor(context.mesh, bodies[spec.model], paint, door, open.side, open.angle, windowDown);
                context.addSegmentCollider(...openDoorTip(spec.model, door, open.side, open.angle), 0.06);
            }
        const reach = 2.3 + stretchShift(stretch);
        context.addBoxCollider({ x0: -0.95, z0: -reach, x1: 0.95, z1: reach });
    });

/**
 * A car as a place leaves it, drawn from `random`: in a faded paint, a saloon or now and then an estate,
 * and with odds `coverOdds` under a dust sheet, as if no one were coming back for it. Now and then the
 * dream has got at it: two-faced, or melting where it stands.
 */
export const addParkedCar = (
    context: ChunkContext,
    placement: PropPlacement,
    random: SeededRandom,
    coverOdds = 0.14,
): void => {
    const form = random.chance(0.08) ? random.pick(['twoFaced', 'melted'] as const) : 'whole';
    // Parked by someone in a hurry: a little askew, and now and then sagging on a flat tyre.
    const flat = random.chance(0.1) ? random.pick([-1, 1]) * 0.03 : 0;
    const pose = { ...placement.pose, yaw: (placement.pose?.yaw ?? 0) + random.range(-0.05, 0.05), roll: flat };
    const askewPlacement: PropPlacement = { ...placement, pose };
    const extra = random.weighted<CarExtra | 'none'>({
        none: 8,
        ticket: 1,
        roofBox: 0.6,
        leaflets: 0.6,
        roofRack: 0.7,
        taxiSign: 0,
        bonnetCone: 0.25,
        wipers: 0.5,
    });
    const model: CarModel = random.chance(0.3) ? 'estate' : 'saloon';
    const state: CarState = form !== 'melted' && random.chance(coverOdds) ? 'covered' : 'parked';
    const open =
        form === 'whole' && state === 'parked' && random.chance(0.12)
            ? openDoorsOf(context, askewPlacement, model, random)
            : undefined;
    // Mostly the faded paints, now and then a cab in yellow, bare primer, a rusted shell or a green one.
    const livery = random.weighted<MaterialKey | 'carPaint'>({
        carPaint: 8,
        paintYellow: 0.5,
        metalPaint: 0.4,
        metalRust: 0.3,
        paintGreen: 0.4,
    });
    const taxi = livery === 'paintYellow' && form === 'whole' && state === 'parked';
    addCar(context, askewPlacement, livery === 'carPaint' ? random.pick(carPaints) : livery, {
        extra: taxi ? 'taxiSign' : extra === 'none' ? undefined : extra,
        worn: random.chance(0.5),
        model,
        state,
        form,
        end: random.chance(0.5) ? 1 : -1,
        open,
    });
};

/** How far out from its middle line a car's claimed footprint, nudged, can reach. */
const outsideFootprint = 1.25;

/**
 * Doors to leave open on a car at `placement`, as if someone had got out and not come back: the front
 * door, now and then the one behind it too, on a side with room to swing them, as wide as that room
 * allows. Claims the floor they sweep; none when neither side has room.
 */
const openDoorsOf = (
    context: ChunkContext,
    placement: PropPlacement,
    model: CarModel,
    random: SeededRandom,
): OpenDoors | undefined => {
    const doors: CarDoor[] = random.chance(0.25) ? ['front', 'rear'] : ['front'];
    const heading = (placement.turns * Math.PI) / 2 + (placement.pose?.yaw ?? 0);
    const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
    const toChunk = ([x, z]: Vec2): Vec2 => [
        placement.position[0] + x * cos + z * sin,
        placement.position[1] - x * sin + z * cos,
    ];
    const first: 1 | -1 = random.chance(0.5) ? 1 : -1;
    for (const side of [first, -first as 1 | -1])
        for (const angle of [random.range(0.9, 1.15), random.range(0.55, 0.75), 0.4]) {
            // Only the floor past the car's own footprint, which its caller claimed along with any nudge.
            const corners = doors.flatMap((door) => {
                const [[, hinge], [tipX, tipZ]] = openDoorTip(model, door, side, angle);
                return [
                    [side * outsideFootprint, hinge],
                    [side * outsideFootprint, tipZ],
                    [tipX, hinge],
                    [tipX, tipZ],
                ] as Vec2[];
            });
            if (corners.every(([x]) => Math.abs(x) <= outsideFootprint)) continue;
            const points = corners.map(toChunk);
            const xs = points.map(([x]) => x);
            const zs = points.map(([, z]) => z);
            const swept = {
                x0: Math.min(...xs) - 0.1,
                z0: Math.min(...zs) - 0.1,
                x1: Math.max(...xs) + 0.1,
                z1: Math.max(...zs) + 0.1,
            };
            if (context.isClear(swept) && context.placement.claim(swept)) return { side, doors, angle };
        }
    return undefined;
};

/**
 * A car where no car should be: parked, under its sheet, or cast whole in plaster, marble, porcelain or
 * bronze; and as often as not bent by the dream, two-faced, melting, or, out under the sky, stood on its
 * tail.
 */
export const addStrayCar = (context: ChunkContext, placement: PropPlacement, random: SeededRandom): void => {
    // Only under the sky: a stray may be lifted off the ground, and a car on its tail is 4.6 metres tall.
    const form = random.weighted<CarForm>({
        whole: 1.2,
        twoFaced: 0.8,
        melted: 0.9,
        upended: context.isOutdoor ? 0.8 : 0,
    });
    const sheeted = form === 'whole' || form === 'twoFaced';
    const state = random.weighted<CarState>({ parked: 1, covered: sheeted ? 1 : 0, cast: 1.2 });
    addCar(context, placement, strayPaint(random, state), {
        model: random.chance(0.3) ? 'estate' : 'saloon',
        state,
        form,
        end: random.chance(0.5) ? 1 : -1,
    });
};

/** A limousine with no end to it, lying in a room that has no use for one: as long as `length` allows. */
export const addStretchedCar = (context: ChunkContext, placement: PropPlacement, random: SeededRandom): void => {
    const state = random.weighted<CarState>({ parked: 2, cast: 1 });
    addCar(context, placement, strayPaint(random, state), {
        state,
        form: 'stretched',
        stretch: random.pick(stretches),
    });
};

/** The length of the longest stretched car, bumper to bumper. */
export const stretchedCarLength = 4.6 + 2 * stretchShift(stretches[stretches.length - 1]);

const strayPaint = (random: SeededRandom, state: CarState): MaterialKey =>
    state === 'cast'
        ? random.pick(['plasterCast', 'marbleStatuary', 'porcelain', 'bronze'] as const)
        : random.pick(carPaints);
