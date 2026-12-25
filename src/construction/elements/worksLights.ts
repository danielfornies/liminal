import type { MaterialKey } from '../../materials/materialCatalog';
import { rectCenter } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type LightBehavior, steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { insideEdgeWalls } from '../walls';
import { addGlow, glowColorOf } from './lighting';
import { addLightCone } from './lightVolumes';

/** The two lights of a works: old sodium, and the cold white hung over whatever is being made. */
export type LampTone = 'sodium' | 'cold';

const tones = {
    sodium: { lens: 'sodiumLamp', haze: 'worksHazeWarm', color: 0xffa648 },
    cold: { lens: 'tube', haze: 'worksHazeCold', color: 0xc8e4ff },
} as const satisfies Record<LampTone, { lens: MaterialKey; haze: MaterialKey; color: number }>;

const plus = (from: Vec3, along: Vec3, metres: number): Vec3 => [
    from[0] + along[0] * metres,
    from[1] + along[1] * metres,
    from[2] + along[2] * metres,
];

const crossed = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

const unit = (a: Vec3): Vec3 => {
    const length = Math.hypot(...a) || 1;
    return [a[0] / length, a[1] / length, a[2] / length];
};

/** Lit air from `from`, `radii[0]` across, to `to`, where it is `radii[1]` across and has faded away. It stops at walls. */
const addLitAir = (
    context: ChunkContext,
    material: MaterialKey,
    from: Vec3,
    to: Vec3,
    radii: Vec2,
    behavior: LightBehavior = steadyLight,
): void => {
    const axis = unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
    const tangent = unit(crossed(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const bitangent = crossed(axis, tangent);
    const outward = (angle: number): Vec3 =>
        plus(
            [tangent[0] * Math.cos(angle), tangent[1] * Math.cos(angle), tangent[2] * Math.cos(angle)],
            bitangent,
            Math.sin(angle),
        );
    const segments = 16;
    const ring = (center: Vec3, radius: number, angle: number) =>
        insideEdgeWalls(context, plus(center, outward(angle), radius));
    for (let step = 0; step < segments; step++) {
        const [a, b] = [step, step + 1].map((at) => (at / segments) * Math.PI * 2);
        context.mesh.smoothQuad(
            { material, animation: behavior },
            [ring(to, radii[1], a), ring(to, radii[1], b), ring(from, radii[0], b), ring(from, radii[0], a)],
            [outward(a), outward(b), outward(b), outward(a)],
            [
                [0.5, 0],
                [0.5, 0],
                [0.5, 1],
                [0.5, 1],
            ],
        );
    }
};

/**
 * A lamp in a deep steel shade on a rod let down from `hungFrom`, its light a narrow cone on the work below and next to
 * nothing outside it: `radius` across where it meets `bottom`.
 */
export const addTaskLamp = (
    context: ChunkContext,
    [x, y, z]: Vec3,
    hungFrom: number,
    {
        radius = 1.25,
        bottom = 0,
        candela = 150,
        tone = 'cold',
    }: { radius?: number; bottom?: number; candela?: number; tone?: LampTone } = {},
): void => {
    const { mesh, random } = context;
    const behavior: LightBehavior = random.chance(0.14) ? { kind: 'flicker' } : steadyLight;
    mesh.tube('greasyIron', [x, y + 0.42, z], [x, hungFrom, z], 0.022, 5);
    mesh.cylinder('sootyIron', [x, z], 0.27, [y, y + 0.3], { segments: 12, topRadius: 0.13, capped: false });
    mesh.cylinder('sootyIron', [x, z], 0.13, [y + 0.3, y + 0.44], { segments: 10 });
    mesh.disc({ material: tones[tone].lens, animation: behavior }, [x, z], [0, 0.2], y + 0.08, 'down');
    addLightCone(context, [x, y, z], radius, {
        material: tones[tone].haze,
        behavior,
        topRadius: 0.22,
        bottom,
        candela,
    });
};

/**
 * A caged lamp bolted to the floor, aimed up at `target`, so that whatever stands over it is lit from below and its
 * shadows climb the walls. It is too low to walk into: claim its floor.
 */
export const addFloorLamp = (
    context: ChunkContext,
    [x, z]: Vec2,
    target: Vec3,
    { tone = 'sodium', candela = 420 }: { tone?: LampTone; candela?: number } = {},
): void => {
    const { mesh, random } = context;
    const behavior: LightBehavior = random.chance(0.12) ? { kind: 'flicker' } : steadyLight;
    const heart: Vec3 = [x, 0.3, z];
    const axis = unit([target[0] - x, target[1] - 0.3, target[2] - z]);
    const { lens, haze, color } = tones[tone];
    mesh.box('sootyIron', [x - 0.24, 0, z - 0.24], [x + 0.24, 0.06, z + 0.24], ['bottom']);
    for (const side of [-1, 1]) mesh.box('sootyIron', [x + side * 0.24, 0, z - 0.04], [x + side * 0.2, 0.36, z + 0.04]);
    mesh.taperedTube('hazardYellow', plus(heart, axis, -0.16), plus(heart, axis, 0.12), [0.12, 0.2], 10);
    mesh.ellipsoid({ material: lens, animation: behavior }, plus(heart, axis, 0.125), [0.17, 0.015, 0.17], axis, 0, 10);
    const across = unit(crossed(axis, [0, 0, 1]));
    for (const bar of [-0.08, 0, 0.08]) {
        const middle = plus(plus(heart, axis, 0.17), across, bar);
        mesh.tube('greasyIron', plus(middle, [0, 0, 1], -0.17), plus(middle, [0, 0, 1], 0.17), 0.012, 4);
    }
    context.addFloodlight(plus(heart, axis, 0.24), target, { spread: 0.4, color, candela, behavior, hooded: true });
    addLitAir(context, haze, plus(heart, axis, 0.16), plus(heart, axis, 4.6), [0.16, 1.5], behavior);
    context.addCircleCollider([x, z], 0.28);
};

/**
 * A tall window of small steel panes high in the edge wall at `side`, from `heights[0]` to `heights[1]` and `width`
 * across, black with soot but for the light behind it, and a beam of that light slanting down to the floor.
 */
export const addSootyWindow = (
    context: ChunkContext,
    side: Side,
    along: number,
    width: number,
    [low, high]: Vec2,
): void => {
    const { mesh, random } = context;
    const [nx, , nz] = wallFaceNormal(side);
    const at = (offset: number, height: number, out: number) => wallFacePoint(side, along + offset, height, out);
    const half = width / 2;
    const glass = 'sootyGlass';
    mesh.quad(
        glass,
        [at(-half, low, 0.03), at(half, low, 0.03), at(half, high, 0.03), at(-half, high, 0.03)],
        [nx, 0, nz],
        [
            [0, 0],
            [width, 0],
            [width, high - low],
            [0, high - low],
        ],
    );
    const bar = (from: Vec3, to: Vec3, thick: number) =>
        mesh.box(
            'greasyIron',
            [
                from[0] - Math.abs(nz) * thick - Math.abs(nx) * 0.05,
                from[1] - thick,
                from[2] - Math.abs(nx) * thick - Math.abs(nz) * 0.05,
            ],
            [
                to[0] + Math.abs(nz) * thick + Math.abs(nx) * 0.05,
                to[1] + thick,
                to[2] + Math.abs(nx) * thick + Math.abs(nz) * 0.05,
            ],
        );
    const columns = Math.round(width / 0.55);
    const rows = Math.round((high - low) / 0.75);
    for (let column = 0; column <= columns; column++) {
        const offset = -half + (width * column) / columns;
        const isJamb = column % columns === 0;
        bar(at(offset, low, 0.06), at(offset, high, 0.06), isJamb ? 0.07 : 0.018);
    }
    for (let row = 0; row <= rows; row++) {
        const height = low + ((high - low) * row) / rows;
        bar(at(-half, height, 0.06), at(half, height, 0.06), row % rows === 0 ? 0.07 : 0.018);
    }
    // Panes painted black or patched with plate, so no two windows let in the same light.
    for (let column = 0; column < columns; column++)
        for (let row = 0; row < rows; row++) {
            if (!random.chance(0.24)) continue;

            const [left, foot] = [-half + (width * column) / columns, low + ((high - low) * row) / rows];
            mesh.quad(
                'greasyIron',
                [
                    at(left, foot, 0.04),
                    at(left + width / columns, foot, 0.04),
                    at(left + width / columns, foot + (high - low) / rows, 0.04),
                    at(left, foot + (high - low) / rows, 0.04),
                ],
                [nx, 0, nz],
            );
        }
    const middle = (low + high) / 2;
    const reach = middle * random.range(0.75, 1);
    const lean = random.range(-1.4, 1.4);
    const [from, to] = [at(0, middle, 0.2), at(lean, 0, reach)];
    const color = glowColorOf(glass);
    context.addFloodlight(from, to, { spread: 0.2, color, candela: 380, behavior: steadyLight, hooded: true });
    addLitAir(context, 'worksHazeCold', from, to, [half * 0.9, half * 1.25]);
};

/** A roof light of the same black glass over `rect`, its day falling the whole height of the hall in one pale column. */
export const addSootyRoofLight = (context: ChunkContext, rect: Rect): void => {
    const { mesh, ceilingHeight } = context;
    const glass = 'sootyGlass';
    const [x, z] = rectCenter(rect);
    const half = Math.min(rect.x1 - rect.x0, rect.z1 - rect.z0) / 2;
    mesh.level(glass, rect, ceilingHeight - 0.03, 'down');
    for (let step = 0; step <= 4; step++) {
        const [across, deep] = [rect.x0 + ((rect.x1 - rect.x0) * step) / 4, rect.z0 + ((rect.z1 - rect.z0) * step) / 4];
        const thick = step % 4 ? 0.03 : 0.12;
        const [low, high] = [ceilingHeight - 0.14, ceilingHeight - 0.02];
        mesh.box('greasyIron', [across - thick, low, rect.z0], [across + thick, high, rect.z1]);
        mesh.box('greasyIron', [rect.x0, low, deep - thick], [rect.x1, high, deep + thick]);
    }
    const from: Vec3 = [x, ceilingHeight - 0.3, z];
    const to: Vec3 = [x, 0, z];
    context.addFloodlight(from, to, {
        spread: 0.13,
        color: glowColorOf(glass),
        candela: 1500,
        behavior: steadyLight,
        hooded: true,
    });
    addLitAir(context, 'worksHazeCold', from, to, [half * 0.95, half * 1.5]);
};

/**
 * An iron grating let into the floor over `length` metres along the current frame's x: a slot too dark to see into, or,
 * `lit`, a fire somewhere far under it that throws the shadows of the bars up at whatever stands there.
 */
export const addFloorGrate = (context: ChunkContext, length: number, lit: boolean): void => {
    const { mesh, random } = context;
    const [half, wide] = [length / 2, 0.34];
    const behavior: LightBehavior = { kind: 'pulse', periodSeconds: random.range(5, 9), minimum: 0.55 };
    if (lit)
        addGlow(context, 'underfloorFire', { behavior, lightPosition: [0, 0.35, 0], candela: 9 }, (slot) =>
            mesh.level(slot, { x0: -half, z0: -wide, x1: half, z1: wide }, 0.004),
        );
    else mesh.level('greasyIron', { x0: -half, z0: -wide, x1: half, z1: wide }, 0.004);
    const bars = Math.round(length / 0.16);
    for (let index = 0; index <= bars; index++) {
        const x = -half + (length * index) / bars;
        mesh.box('sootyIron', [x - 0.022, 0.004, -wide], [x + 0.022, 0.016, wide], ['bottom']);
    }
    for (const z of [-wide, 0, wide])
        mesh.box('sootyIron', [-half, 0.004, z - 0.03], [half, 0.02, z + 0.03], ['bottom']);
};
