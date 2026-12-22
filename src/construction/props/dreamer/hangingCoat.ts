import type { MaterialKey } from '../../../materials/materialCatalog';
import { clamp, lerp, smoothstep } from '../../../shared/math';
import type { Vec3 } from '../../../types/geometry';
import type { MeshBatcher } from '../../MeshBatcher';
import { type Solid, smoothUnion } from '../../sculpt/sdf';
import type { SculptedMesh } from '../../sculpt/surfaceNets';
import { cross, minus, plus, times, unit } from '../figures';
import { outsideEllipse, roundedMax, spineLength } from './cloth';
import { collarSolid } from './clothes';
import { bandsSolid, coatSolid } from './coat';
import { type DreamerBody, dreamerBody } from './poses';

/**
 * The statue's coat with nobody in it, hanging by its collar from a hook: the coat of `coat.ts` cut for an
 * upright body with its arms let down, and then fallen in on itself.
 */

/** The cloth of the coat, wherever it is met as a coat and not as stone. */
export const dreamerCloth: MaterialKey = 'fabricDark';

/** The top of the collar at the back, up the spine: where the hook holds the coat. */
const heldAt = 0.53;

/** The body the coat is cut for: standing straight, its arms hanging, its hips at the origin. */
const wearer = (): DreamerBody => {
    const standing = dreamerBody('waiting');
    return {
        ...standing,
        hips: [0, 0, 0],
        neck: [0, spineLength, 0],
        up: [0, 1, 0],
        twist: 0,
        hunch: 0,
        coat: { hem: heldAt - 0.8 },
        legs: standing.legs.map((leg, index) => {
            const x = index ? 0.08 : -0.08;
            return { ...leg, bones: { root: [x, 0, 0], joint: [x, -0.42, 0], end: [x, -0.84, 0] } };
        }),
        arms: standing.arms.map((arm) => ({
            ...arm,
            bones: {
                root: [arm.side * 0.185, 0.43, 0],
                joint: [arm.side * 0.235, 0.16, 0],
                end: [arm.side * 0.235, -0.09, 0.03],
            },
        })),
    };
};

/** How much narrower and flatter the empty coat hangs than it is worn. */
const collapsed = { across: 1.5, through: 2.6 } as const;

/** Deep soft folds that fan out from the hook as the coat widens below it, from -1 to 1. */
const pleatsAt = (u: number, down: number): number =>
    Math.sin(u * 24 + 0.9 + Math.sin(down * 4) * 0.5) * 0.65 + Math.sin(u * 43 + 2.4 + down * 1.8) * 0.35;

/**
 * Where a point of the worn coat, `u` across it, `v` up the spine and `w` out in front, ends up once the coat
 * hangs from a hook at the origin, its front towards +z. The shoulders slide down from the collar and take the
 * sleeves with them, the front of the neck sinks, and the two fronts swing in towards each other.
 */
const fallen = ([u, v, w]: Vec3): Vec3 => {
    const down = heldAt - v;
    const below = smoothstep(0.02, 0.3, down);
    const slope = lerp(u < 0 ? 1.25 : 1.05, 0.25, smoothstep(0.2, 0.75, down));
    const slid = slope * (Math.hypot(Math.max(Math.abs(u) - 0.04, 0), 0.03) - 0.03);
    const sunk = 0.3 * smoothstep(-0.08, 0.14, w) * 0.2 * (1 - below);
    const drawnIn = 0.55 * smoothstep(0, 0.1, w) * below * Math.exp(-((u / 0.11) ** 2));
    const limp = 1 - lerp(0.2, 0.1, smoothstep(0.15, 0.65, down)) * smoothstep(0.12, 0.27, Math.abs(u));
    return [
        (u / lerp(1.15, collapsed.across, below)) * (1 - drawnIn) * limp,
        -down - slid - sunk,
        (w + lerp(0.1, 0.135, below)) / lerp(1.35, collapsed.through, below) +
            lerp(0.012, 0.03, smoothstep(0.1, 0.7, down)) * below * pleatsAt(u, down),
    ];
};

/** A mesh with every point carried by `move`, which bends space smoothly and never turns it inside out. */
const moved = ({ positions, normals }: SculptedMesh, move: (point: Vec3) => Vec3): SculptedMesh => {
    const result = { positions: new Float32Array(positions.length), normals: new Float32Array(normals.length) };
    for (let i = 0; i < positions.length; i += 3) {
        const at: Vec3 = [positions[i], positions[i + 1], positions[i + 2]];
        const [a, b, c] = (
            [
                [0.002, 0, 0],
                [0, 0.002, 0],
                [0, 0, 0.002],
            ] as const
        ).map((step) => minus(move(plus(at, [...step])), move(minus(at, [...step]))));
        // A facing is carried by the planes between the axes, not by the axes themselves.
        const facing = plus(
            plus(times(cross(b, c), normals[i]), times(cross(c, a), normals[i + 1])),
            times(cross(a, b), normals[i + 2]),
        );
        result.positions.set(move(at), i);
        result.normals.set(unit(facing), i);
    }
    return result;
};

/** A mesh without the triangles that lie wholly inside `cover`, where nobody sees them. */
const uncovered = ({ positions, normals }: SculptedMesh, { field }: Solid): SculptedMesh => {
    const seen = (_: number, i: number): boolean => {
        const start = i - (i % 9);
        return [0, 3, 6].some(
            (corner) =>
                field(positions[start + corner], positions[start + corner + 1], positions[start + corner + 2]) > -0.009,
        );
    };
    return { positions: positions.filter(seen), normals: normals.filter(seen) };
};

/** How far a point lies inside the open front, from the neck down to the hem and in to the back of the coat. */
const insideFront = (u: number, v: number, w: number): number =>
    Math.min(lerp(0.088, 0.066, smoothstep(0, 0.3, v)) - Math.abs(u), w + 0.05);

/** What fills the coat where a body would be, so that no hollow is left inside to mesh. */
const filling: Solid = {
    field: (u, v, w) => {
        const upper = smoothstep(0.26, 0.44, v);
        const within = outsideEllipse(u, w, lerp(0.192, 0.14, upper), lerp(0.142, 0.112, upper));
        // Up the back of the neck it rises to the fold of the collar, and slopes down from there to the chest.
        const top = (v - 0.51 + 1.5 * clamp(w + 0.1, 0, 0.06)) / 1.8;
        return roundedMax(0.02, Math.max(within, heldAt - 0.78 - v), top);
    },
    bounds: [
        [-0.2, -0.26, -0.15],
        [0.2, 0.53, 0.15],
    ],
};

const clothSolid = (): Solid => {
    const filled = smoothUnion(0.005, coatSolid(wearer()), filling);
    return { ...filled, field: (u, v, w) => Math.max(filled.field(u, v, w), insideFront(u, v, w)) };
};

/** The collar, a little wider than it is worn so that it stays clear of the shoulders it falls onto. */
const looseCollar: Solid = { ...collarSolid, field: (u, v, w) => collarSolid.field(u / 1.08, v, w / 1.08) };

const parts = {
    cloth: { cell: 0.0305, solid: clothSolid, settle: (worn: SculptedMesh) => moved(worn, fallen) },
    bands: {
        cell: 0.019,
        solid: () => bandsSolid(wearer()),
        settle: (worn: SculptedMesh) => moved(uncovered(worn, clothSolid()), fallen),
    },
    collar: {
        cell: 0.0135,
        solid: () => looseCollar,
        settle: (worn: SculptedMesh) => moved(uncovered(worn, clothSolid()), fallen),
    },
} as const;

/**
 * The empty coat hanging from a hook whose end is `hook`, its front towards +z of the frame it is drawn in. It
 * is meshed as it is worn and let fall afterwards: once fallen, its cloth is too thin to mesh.
 */
export const drawHangingCoat = (mesh: MeshBatcher, hook: Vec3): void =>
    mesh.withFrame(
        { position: [hook[0], hook[2]], turns: 0 },
        () =>
            mesh.withoutRefinement(() => {
                for (const part of ['cloth', 'bands', 'collar'] as const) {
                    const { cell, solid, settle } = parts[part];
                    // The cloth is as fine at the low preset: any coarser and its sheets would break into holes.
                    mesh.sculpture(dreamerCloth, `dreamer:hangingCoat:${part}`, cell * mesh.detail, solid, settle);
                }
            }),
        hook[1],
    );
