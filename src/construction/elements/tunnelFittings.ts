import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { SheetCell } from '../../materials/wallSheets';
import { distanceBetween, lerp2, quarterTurned, turnAt, yawTo } from '../../shared/geometry';
import { lerp, sagAt } from '../../shared/math';
import { raised } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import type { SlotInput } from '../MeshBatcher';
import { addGlow } from './lighting';
import { pathsAlong, type Tunnel } from './tunnel';
import { roofAt, wallPointAt } from './tunnelSections';

/**
 * What runs along a way's walls and roof, bending wherever it bends: pipes on brackets, looms of cable slack
 * between their clips, cable trays and handrails; and the hoops that ring a tunnel. Each follows the
 * way's own section, so the same run fits a round tube, a vault or a square corridor (`squareLining`).
 */
export type Lining = Pick<Tunnel, 'points' | 'depthAt' | 'inPorch'>;

/** Where a run goes: so many metres up the wall, or so many in from the wall under the roof. */
export type RunPlace = { height: number } | { inset: number };

export type RunKind =
    | { kind: 'pipe'; material: MaterialKey; radius: number }
    | { kind: 'cables'; count: number }
    | { kind: 'tray' }
    | { kind: 'rail'; material: MaterialKey };

export type LiningRun = RunKind & {
    at: RunPlace;
    /** On every wall of the way, or only along the longest. */
    sides?: 'both' | 'one';
};

const size = worldConfig.chunkSize;

/** The lining of a square way `height` tall: upright walls under a level ceiling. */
export const squareLining = (depthAt: (point: Vec2) => number, height: number): Lining => ({
    points: [
        [0, 0],
        [0, height],
        [size, height],
    ],
    depthAt,
    inPorch: () => false,
});

/** How far a run's middle stands off the lining, clear of its brackets. */
const standOff = (run: RunKind): number => {
    switch (run.kind) {
        case 'pipe':
            return run.radius + 0.04;
        case 'tray':
            return 0.22;
        case 'rail':
            return 0.075;
        default:
            return 0.035;
    }
};

/** Where on the section a run's middle lies, and the point of the lining behind it. */
const placeOf = (points: readonly Vec2[], place: RunPlace, out: number): { middle: Vec2; behind: Vec2 } => {
    if ('height' in place) {
        const { at, normal } = wallPointAt(points, place.height);
        return { middle: [at[0] + normal[0] * out, at[1] + normal[1] * out], behind: at };
    }
    const { inset } = place;
    const behind: Vec2 = [inset, roofAt(points, inset)];
    const slope = (roofAt(points, inset + 0.05) - roofAt(points, inset - 0.05)) / 0.1;
    const length = Math.hypot(slope, 1);
    return { middle: [inset + (slope / length) * out, behind[1] - out / length], behind };
};

type Mark = { at: Vec2; heading: Vec2 };

/** How long `path` is, and where on it a distance from its start falls. */
const measure = (path: readonly Vec2[]): { total: number; markAt: (distance: number) => Mark } => {
    const starts = [0];
    for (let i = 1; i < path.length; i++) starts.push(starts[i - 1] + distanceBetween(path[i - 1], path[i]));
    return {
        total: starts[starts.length - 1],
        markAt: (distance) => {
            let piece = 0;
            while (piece < path.length - 2 && starts[piece + 1] < distance) piece++;
            const [a, b] = [path[piece], path[piece + 1]];
            const length = starts[piece + 1] - starts[piece] || 1;
            return {
                at: lerp2(a, b, (distance - starts[piece]) / length),
                heading: [(b[0] - a[0]) / length, (b[1] - a[1]) / length],
            };
        },
    };
};

/** Points along `path` every `spacing` metres, evenly spread, each with the way it heads there. */
const markAlong = (path: readonly Vec2[], spacing: number): Mark[] => {
    const { total, markAt } = measure(path);
    const count = Math.max(1, Math.round(total / spacing));
    return Array.from({ length: count }, (_, mark) => markAt(((mark + 0.5) * total) / count));
};

/** A bar along `path` at height `y`, an elbow wherever it turns enough to gape. */
const barAlong = (
    context: ChunkContext,
    slot: SlotInput,
    path: readonly Vec2[],
    y: number,
    radius: number,
    segments: number,
): void => {
    for (let i = 0; i + 1 < path.length; i++)
        context.mesh.tube(slot, raised(path[i], y), raised(path[i + 1], y), radius, segments);
    for (let i = 1; i + 1 < path.length; i++) {
        const [a, b, c] = [path[i - 1], path[i], path[i + 1]];
        const turn = turnAt(a, b, c);
        if (turn * radius > 0.006) context.mesh.sphere(slot, raised(b, y), radius * 1.02, segments);
    }
};

/** Brackets from the lining to a run at `middle`, `spacing` metres apart along `path`. */
const bracketsAlong = (
    context: ChunkContext,
    path: readonly Vec2[],
    { middle, behind }: { middle: Vec2; behind: Vec2 },
    spacing: number,
    [material, thickness]: [MaterialKey, number],
): void => {
    for (const { at, heading } of markAlong(path, spacing)) {
        const inward = quarterTurned(heading);
        const back = behind[0] - middle[0];
        const foot: Vec2 = [at[0] + inward[0] * back, at[1] + inward[1] * back];
        context.mesh.tube(material, raised(foot, behind[1]), raised(at, middle[1]), thickness, 4);
    }
};

const drawPipe = (
    context: ChunkContext,
    run: RunKind & { kind: 'pipe' },
    path: readonly Vec2[],
    place: { middle: Vec2; behind: Vec2 },
): void => {
    const { mesh } = context;
    const y = place.middle[1];
    barAlong(context, run.material, path, y, run.radius, 9);
    bracketsAlong(context, path, place, 1.7, ['metalDark', 0.012]);
    // A flanged joint every few metres, and now and then a valve's wheel standing out of one.
    for (const { at, heading } of markAlong(path, 2.9)) {
        const end = (offset: number): Vec3 => [at[0] + heading[0] * offset, y, at[1] + heading[1] * offset];
        mesh.tube(run.material, end(-0.035), end(0.035), run.radius * 1.3, 9, true);
        if (run.radius < 0.035 || !context.random.chance(0.12)) continue;

        const inward = quarterTurned(heading);
        const out = run.radius + 0.09;
        const wheel: Vec3 = [at[0] + inward[0] * out, y, at[1] + inward[1] * out];
        mesh.tube('metalDark', end(0), wheel, 0.011, 5);
        mesh.tube('paintRed', wheel, [wheel[0] + inward[0] * 0.018, y, wheel[2] + inward[1] * 0.018], 0.075, 12, true);
    }
};

/** A loom of black cables hung from clips under a metre apart, each sagging as it likes between them. */
const drawCables = (
    context: ChunkContext,
    count: number,
    path: readonly Vec2[],
    place: { middle: Vec2; behind: Vec2 },
): void => {
    const { mesh, random } = context;
    const y = place.middle[1];
    const { total, markAt } = measure(path);
    const clips = markAlong(path, 0.95);
    const stops = [0, ...clips.map((_, clip) => ((clip + 0.5) * total) / clips.length), total];
    for (const { at } of clips)
        mesh.box('metalDark', [at[0] - 0.02, y - 0.02, at[1] - 0.02], [at[0] + 0.02, y + 0.035, at[1] + 0.02]);
    for (let cable = 0; cable < count; cable++) {
        const radius = random.range(0.008, 0.017);
        const drop = cable * 0.012;
        for (let i = 0; i + 1 < stops.length; i++) {
            const sag = random.range(0.015, 0.09);
            const at = (share: number): Vec3 =>
                raised(markAt(lerp(stops[i], stops[i + 1], share)).at, y - drop - sagAt(sag, share));
            for (const [from, to] of [
                [0, 0.3],
                [0.3, 0.7],
                [0.7, 1],
            ])
                mesh.tube(cable === 2 ? 'metalPaint' : 'rubber', at(from), at(to), radius, 4);
        }
    }
};

/** A ladder tray, two rails with rungs between, a loom of cable lying along it. */
const drawTray = (context: ChunkContext, path: readonly Vec2[], place: { middle: Vec2; behind: Vec2 }): void => {
    const { mesh } = context;
    const y = place.middle[1];
    const half = 0.15;
    for (let i = 0; i + 1 < path.length; i++) {
        const [a, b] = [path[i], path[i + 1]];
        const length = distanceBetween(a, b);
        const yaw = yawTo(a, b);
        mesh.withFrame({ position: lerp2(a, b, 0.5), turns: 0, pose: { yaw } }, () => {
            for (const side of [-half, half])
                mesh.box('metalPaint', [side - 0.008, y - 0.03, -length / 2], [side + 0.008, y + 0.03, length / 2]);
            for (const [across, radius] of [
                [-0.09, 0.024],
                [-0.03, 0.018],
                [0.05, 0.03],
            ])
                mesh.tube('rubber', [across, y + radius, -length / 2], [across, y + radius, length / 2], radius, 5);
        });
    }
    for (const { at, heading } of markAlong(path, 0.42)) {
        const [x, z] = quarterTurned(heading);
        mesh.tube(
            'metalPaint',
            [at[0] - x * half, y - 0.02, at[1] - z * half],
            [at[0] + x * half, y - 0.02, at[1] + z * half],
            0.008,
            4,
        );
    }
    for (const { at, heading } of markAlong(path, 1.9)) {
        const [x, z] = quarterTurned(heading);
        for (const side of [-half, half])
            mesh.tube(
                'metalDark',
                [at[0] + x * side, y, at[1] + z * side],
                [at[0] + x * side, place.behind[1] + 0.05, at[1] + z * side],
                0.007,
                4,
            );
    }
};

/** Spots on the lining every `spacing` metres along each wall, `out` metres off it, for lamps to be fixed at. */
export const spotsOnLining = (lining: Lining, at: RunPlace, spacing: number, out: number): Vec3[] => {
    const { middle } = placeOf(lining.points, at, out);
    return pathsAlong(lining, middle[0]).flatMap((path) =>
        markAlong(path, spacing).map((mark) => raised(mark.at, middle[1])),
    );
};

/** A sheet laid on the lining of a way: what it is cut from, how wide and high it is, how high its middle is up the wall, and along which path of `pathsAlong`, by what share of it. */
type LaidSheet = { material: MaterialKey; cell: SheetCell; size: Vec2; height: number; path: number; along: number };

/** How many pieces a sheet is laid in along a wall and up it, to follow the way it curves. */
const sheetPieces = [6, 4] as const;

/** Lays a piece of a sheet (`materials/wallSheets.ts`) over the lining of a way, curved as that is, as paint lies on it. Returns whether the wall was long enough. */
export const layOnLining = (context: ChunkContext, lining: Lining, sheet: LaidSheet): boolean => {
    const {
        material,
        cell,
        size: [wide, tall],
        height,
    } = sheet;
    const [inset] = wallPointAt(lining.points, height).at;
    const paths = pathsAlong(lining, inset);
    if (!paths.length) return false;

    const { total, markAt } = measure(paths[sheet.path % paths.length]);
    if (total < wide + 0.4) return false;

    const start = lerp(0.2, total - wide - 0.2, sheet.along);
    const [across, up] = sheetPieces;
    const rows = Array.from({ length: up + 1 }, (_, row) => {
        const { at, normal } = wallPointAt(lining.points, height + tall * (row / up - 0.5));
        return Array.from({ length: across + 1 }, (_, column) => {
            const mark = markAt(start + (wide * column) / across);
            const inward = quarterTurned(mark.heading);
            const out = at[0] - inset + normal[0] * 0.008;
            return {
                at: [mark.at[0] + inward[0] * out, at[1] + normal[1] * 0.008, mark.at[1] + inward[1] * out] as Vec3,
                normal: [inward[0] * normal[0], normal[1], inward[1] * normal[0]] as Vec3,
                uv: [lerp(...cell.u, column / across), lerp(...cell.v, row / up)] as Vec2,
            };
        });
    });
    for (let row = 0; row < up; row++)
        for (let column = 0; column < across; column++) {
            const corners = [
                rows[row][column],
                rows[row][column + 1],
                rows[row + 1][column + 1],
                rows[row + 1][column],
            ] as const;
            const each = <T>(part: (corner: (typeof corners)[number]) => T): [T, T, T, T] => [
                part(corners[0]),
                part(corners[1]),
                part(corners[2]),
                part(corners[3]),
            ];
            context.mesh.smoothQuad(
                material,
                each(({ at }) => at),
                each(({ normal }) => normal),
                each(({ uv }) => uv),
            );
        }
    return true;
};

/** Runs `run` along `lining` from one end of the way to the other. */
export const runAlong = (context: ChunkContext, lining: Lining, run: LiningRun): void => {
    const place = placeOf(lining.points, run.at, standOff(run));
    const paths = pathsAlong(lining, place.middle[0]);
    const longest = [...paths].sort((a, b) => measure(b).total - measure(a).total);
    for (const path of run.sides === 'one' ? longest.slice(0, 1) : longest) {
        if (run.kind === 'pipe') drawPipe(context, run, path, place);
        else if (run.kind === 'cables') drawCables(context, run.count, path, place);
        else if (run.kind === 'tray') drawTray(context, path, place);
        else if (run.kind === 'rail') {
            barAlong(context, run.material, path, place.middle[1], 0.021, 8);
            bracketsAlong(context, path, place, 1.3, [run.material, 0.009]);
        }
    }
};

export type Hoop =
    /** A band standing `drop` out of the lining, `width` along the tunnel. */
    | { kind: 'rib'; material: MaterialKey; width: number; drop: number }
    /** A glowing tube, lighting the tunnel in its own colour with `candela`. */
    | { kind: 'light'; material: MaterialKey; candela: number; behavior?: LightBehavior };

/** Metres from `at` along `direction` to the way's side, or none within reach. */
const reachOf = ({ depthAt }: Lining, at: Vec2, [dx, dz]: Vec2, furthest: number): number | undefined => {
    const inside = (distance: number) => depthAt([at[0] + dx * distance, at[1] + dz * distance]) > 0;
    let near = 0;
    while (near < furthest && inside(near + 0.1)) near += 0.1;
    if (near >= furthest) return undefined;

    let far = near + 0.1;
    for (let step = 0; step < 8; step++) {
        const middle = (near + far) / 2;
        if (inside(middle)) near = middle;
        else far = middle;
    }
    return near;
};

/** A hoop's outer line against the lining and its inner line `drop` within it, across the tunnel and up. */
type HoopLines = { outer: Vec2[]; inner: Vec2[]; inwards: Vec2[] };

const hoopLines = (points: readonly Vec2[], right: number, left: number, drop: number): HoopLines => {
    const wallOf = (reach: number, sign: number): Vec2[] => [
        ...points
            .filter(([inset]) => inset < reach - 0.02)
            .map(([inset, height]): Vec2 => [sign * (reach - inset), height]),
        [0, roofAt(points, reach)],
    ];
    const outer = [...wallOf(right, 1), ...wallOf(left, -1).slice(0, -1).reverse()];
    const inwards = outer.map((_, index): Vec2 => {
        const [a, b] = [outer[Math.max(0, index - 1)], outer[Math.min(outer.length - 1, index + 1)]];
        const length = distanceBetween(a, b) || 1;
        return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
    });
    const inner = outer.map(
        ([x, y], index): Vec2 => [x + inwards[index][0] * drop, Math.max(0, y + inwards[index][1] * drop)],
    );
    return { outer, inner, inwards };
};

const drawRib = (
    { mesh }: ChunkContext,
    { material, width }: Hoop & { kind: 'rib' },
    { outer, inner, inwards }: HoopLines,
): void => {
    const z = width / 2;
    for (let i = 0; i + 1 < outer.length; i++) {
        const [a, b, c, d] = [inner[i], inner[i + 1], outer[i + 1], outer[i]];
        const [na, nb] = [inwards[i], inwards[i + 1]];
        mesh.smoothQuad(
            material,
            [
                [...a, -z],
                [...a, z],
                [...b, z],
                [...b, -z],
            ],
            [
                [...na, 0],
                [...na, 0],
                [...nb, 0],
                [...nb, 0],
            ],
        );
        for (const face of [-z, z])
            mesh.quad(
                material,
                [
                    [...a, face],
                    [...b, face],
                    [...c, face],
                    [...d, face],
                ],
                [0, 0, Math.sign(face)],
            );
    }
};

/**
 * Rings the tunnel with a hoop at `at`, square to `heading`. False, drawing nothing, where the way is no plain
 * stretch of tunnel `half` metres either side: a hall, a fork, a porch.
 */
export const addHoop = (
    context: ChunkContext,
    lining: Lining,
    { at, heading, half }: { at: Vec2; heading: Vec2; half: number },
    hoop: Hoop,
): boolean => {
    // The frame's x axis, across the tunnel.
    const across: Vec2 = [heading[1], -heading[0]];
    const [right, left] = [1, -1].map((sign) => reachOf(lining, at, [across[0] * sign, across[1] * sign], half * 1.3));
    if (right === undefined || left === undefined || Math.min(right, left) < half * 0.7) return false;

    const margin = hoop.kind === 'rib' ? hoop.width : 0.1;
    for (const offset of [-margin, margin])
        for (const reach of [right - 0.05, 0.05 - left]) {
            const point: Vec2 = [
                at[0] + across[0] * reach + heading[0] * offset,
                at[1] + across[1] * reach + heading[1] * offset,
            ];
            if (lining.inPorch(point) || point.some((value) => value < 0.02 || value > size - 0.02)) return false;
        }

    const lines = hoopLines(lining.points, right, left, hoop.kind === 'rib' ? hoop.drop : 0.03);
    context.mesh.withFrame({ position: at, turns: 0, pose: { yaw: Math.atan2(heading[0], heading[1]) } }, () => {
        if (hoop.kind === 'rib') {
            drawRib(context, hoop, lines);
            return;
        }
        const crown = roofAt(lining.points, Math.min(left, right));
        addGlow(
            context,
            hoop.material,
            { behavior: hoop.behavior, lightPosition: [0, crown - 0.5, 0], candela: hoop.candela },
            (slot) => {
                for (let i = 0; i + 1 < lines.inner.length; i++)
                    context.mesh.tube(slot, [...lines.inner[i], 0], [...lines.inner[i + 1], 0], 0.02, 5);
            },
        );
    });
    return true;
};
