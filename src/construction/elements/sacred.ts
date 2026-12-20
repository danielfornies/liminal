import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { archHead, extrudeOutline } from './facadeSite';

/**
 * The stonework of holy places: clustered piers, pointed arcades and the ribs of a vault, and the lantern
 * that lets coloured light down a tower. Used by the cathedral's rooms and the golden spires.
 */

/** How far a pointed arch rises over half its span (`archHead`'s `pointed`: radius 1.6 times the half span). */
export const pointedRise = Math.sqrt(1.6 ** 2 - 0.6 ** 2);

/** The colour of the light behind each kind of coloured glass. */
export const glassLight = (glass: MaterialKey): number =>
    ({ stainedRuby: 0xff6a5a, stainedAmber: 0xffc46a, spireCloud: 0xfff1cf })[glass as string] ?? 0x6a8cff;

export type PierOptions = {
    /** The height of the capital's top. */
    height: number;
    radius?: number;
    material: MaterialKey;
    capital?: MaterialKey;
};

/**
 * A pier of a core of stone ringed by eight slender shafts, on a stepped plinth, banded halfway and crowned
 * by a flared capital. Skips a spot that stairs climb through, and says whether it stood.
 */
export const addClusteredPier = (context: ChunkContext, center: Vec2, options: PierOptions): boolean => {
    const radius = options.radius ?? 0.55;
    if (!context.clearOfStairs(rectAround(center, radius + 0.4))) return false;

    const { mesh } = context;
    const [x, z] = center;
    const { height, material } = options;
    const capital = options.capital ?? material;
    const crown = height - 0.7;
    mesh.cylinder(material, center, radius * 1.22, [0, 0.3], { segments: 12 });
    mesh.cylinder(material, center, radius * 1.1, [0.3, 0.55], { segments: 12 });
    mesh.cylinder(material, center, radius * 0.64, [0.55, crown], { segments: 12, capped: false });
    for (let shaft = 0; shaft < 8; shaft++) {
        const angle = (shaft / 8) * Math.PI * 2;
        mesh.cylinder(
            material,
            [x + Math.cos(angle) * radius * 0.8, z + Math.sin(angle) * radius * 0.8],
            radius * 0.21,
            [0.55, crown],
            { segments: 8, capped: false },
        );
    }
    for (const at of [0.5, 0.82])
        mesh.torus(capital, [x, 0.55 + (crown - 0.55) * at, z], radius * 0.88, 0.05, { axis: 'y' });
    mesh.lathe(
        capital,
        [x, crown, z],
        [
            [radius * 0.82, 0],
            [radius * 1.02, 0.12],
            [radius * 1.28, 0.38],
            [radius * 1.48, 0.62],
            [radius * 1.48, 0.7],
            [0, 0.7],
        ],
        12,
    );
    context.addCircleCollider(center, radius * 1.2, { top: height });
    context.placement.reserve(rectAround(center, radius * 1.4));
    return true;
};

/**
 * A rib: a bar of `width` along the pointed arch from `from` to `to` on the floor plane, springing at
 * `springing` and peaking a pointed arch's rise above it, with a boss at the crown.
 */
export const addArchRib = (
    context: ChunkContext,
    [from, to]: [Vec2, Vec2],
    springing: number,
    options: { material: MaterialKey; width?: number; boss?: MaterialKey },
): void => {
    const { mesh } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const yaw = Math.atan2(-(to[1] - from[1]), to[0] - from[0]);
    const width = options.width ?? 0.34;
    const head = archHead('pointed', [0, length], springing, mesh.segments(14, 6));
    mesh.withFrame({ position: from, turns: 0, pose: { yaw } }, () => {
        for (let index = 0; index + 1 < head.length; index++) {
            const [a, b] = [head[index], head[index + 1]];
            const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
            mesh.orientedBox(
                options.material,
                [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0],
                [Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.04, width, width],
                [0, 0, angle],
            );
        }
        const crown = head.reduce((highest, point) => (point[1] > highest[1] ? point : highest), head[0]);
        if (options.boss) mesh.sphere(options.boss, [crown[0], crown[1] - width * 0.4, 0], width * 0.95, 8);
    });
};

export type ArcadeOptions = {
    bays: number;
    pierRadius?: number;
    /** Where the arches spring, and the top of the wall over them. */
    springHeight: number;
    wallTop: number;
    /** The height of the piers' capitals, above the wall's top where ribs spring from them. */
    pierHeight: number;
    material: MaterialKey;
    capital?: MaterialKey;
    /** Lancets of this glass let into the wall over each arch. */
    glass?: MaterialKey;
    thickness?: number;
};

/** The quarter turns that carry a frame's +x along `from`→`to`, which runs along one axis. */
const turnsAlong = ([ax, az]: Vec2, [bx, bz]: Vec2): 0 | 1 | 2 | 3 => {
    if (Math.abs(bx - ax) >= Math.abs(bz - az)) return bx >= ax ? 0 : 2;
    return bz >= az ? 3 : 1;
};

/** One bay of an arcade's wall in its frame, from `a` to `b` along it: the arch, the wall over it and its lancets. */
const drawArcadeBay = (context: ChunkContext, [a, b]: Vec2, inset: number, options: ArcadeOptions): void => {
    const { mesh } = context;
    const half = (options.thickness ?? 0.5) / 2;
    const { springHeight, wallTop, material } = options;
    const arch = archHead('pointed', [a + inset, b - inset], springHeight, mesh.segments(14, 6));
    extrudeOutline(
        mesh,
        material,
        [[a, springHeight], ...arch, [b, springHeight], [b, wallTop], [a, wallTop]],
        [-half, half],
    );
    if (!options.glass) return;

    const sill = springHeight + ((b - a - inset * 2) / 2) * pointedRise + 0.5;
    if (wallTop - 0.2 - sill < 1.4) return;

    for (const offset of [-0.55, 0.55]) {
        const middle = (a + b) / 2 + offset;
        const head = archHead('pointed', [middle - 0.32, middle + 0.32], wallTop - 1.3, 8);
        extrudeOutline(
            mesh,
            options.glass,
            [[middle - 0.32, sill], ...head, [middle + 0.32, sill]],
            [-half - 0.02, half + 0.02],
        );
    }
};

/**
 * A row of clustered piers from `from` to `to`, their pointed arches springing between them under a wall
 * that rises to `wallTop`, each bay's wall set with a pair of lancets. Only the piers stop a body: the arches
 * are above its head. Piers that find no free floor are left out, their arches kept.
 */
export const addPointedArcade = (context: ChunkContext, from: Vec2, to: Vec2, options: ArcadeOptions): void => {
    const radius = options.pierRadius ?? 0.55;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const bay = length / options.bays;
    const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    for (let index = 0; index <= options.bays; index++) {
        const center: Vec2 = [from[0] + dx * bay * index, from[1] + dz * bay * index];
        if (context.placement.claim(rectAround(center, radius * 1.5), { borderMargin: 0 }))
            addClusteredPier(context, center, {
                height: options.pierHeight,
                radius,
                material: options.material,
                capital: options.capital,
            });
    }
    const half = (options.thickness ?? 0.5) / 2;
    context.mesh.withFrame({ position: from, turns: turnsAlong(from, to) }, () => {
        for (let index = 0; index < options.bays; index++)
            drawArcadeBay(context, [index * bay, (index + 1) * bay], radius * 1.05, options);
        context.mesh.box(
            options.material,
            [0, options.wallTop, -half - 0.1],
            [length, options.wallTop + 0.3, half + 0.1],
            ['top'],
        );
    });
};

/**
 * A lantern tower over `rect`: a shaft carried up through the ceiling for `rise` metres, its four walls
 * a ring of lancets of coloured glass lit from behind, and the day coming down it as a coloured beam onto
 * the floor.
 */
export const addLantern = (
    context: ChunkContext,
    rect: Rect,
    options: { rise: number; glass: readonly MaterialKey[]; beam: MaterialKey; stone: MaterialKey; light: number },
): void => {
    const { mesh, random } = context;
    const bottom = context.ceilingHeight;
    const top = bottom + options.rise;
    context.ceilingHoles.push(rect);
    const corners: Vec2[] = [
        [rect.x0, rect.z0],
        [rect.x1, rect.z0],
        [rect.x1, rect.z1],
        [rect.x0, rect.z1],
    ];
    for (let wall = 0; wall < 4; wall++) {
        const [a, b] = [corners[wall], corners[(wall + 1) % 4]];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
        const glass = random.pick(options.glass);
        mesh.withFrame({ position: a, turns: 0, pose: { yaw } }, () => {
            extrudeOutline(
                mesh,
                options.stone,
                [
                    [0, bottom],
                    [length, bottom],
                    [length, top],
                    [0, top],
                ],
                [0, 0.4],
            );
            const lancets = Math.max(2, Math.floor(length / 1.1));
            for (let lancet = 0; lancet < lancets; lancet++) {
                const middle = ((lancet + 0.5) * length) / lancets;
                const half = Math.min(0.4, length / lancets / 2 - 0.12);
                const head = archHead('pointed', [middle - half, middle + half], top - 1.7, 8);
                extrudeOutline(
                    mesh,
                    glass,
                    [[middle - half, bottom + 0.9], ...head, [middle + half, bottom + 0.9]],
                    [-0.02, 0.45],
                );
            }
        });
    }
    mesh.box(options.stone, [rect.x0 - 0.2, top, rect.z0 - 0.2], [rect.x1 + 0.2, top + 0.5, rect.z1 + 0.2], ['bottom']);
    const middle: Vec3 = [(rect.x0 + rect.x1) / 2, bottom + options.rise * 0.5, (rect.z0 + rect.z1) / 2];
    context.addLight(middle, {
        color: glassLight(options.glass[0]),
        candela: options.light,
        behavior: steadyLight,
        fill: true,
    });
    context.addBeam(rect, bottom, options.beam);
};

/**
 * A rose window in the edge wall at `side`, `radius` across and centred `height` up and `along` the wall: a
 * wheel of coloured glass lit from behind, in a ring of stone, with a coloured light before it. Says whether
 * the wall had room for it.
 */
export const addRoseWindow = (
    context: ChunkContext,
    side: Side,
    along: number,
    height: number,
    radius: number,
    ring: MaterialKey,
): boolean => {
    if (
        !context.mountOnWall(
            side,
            [along - radius - 0.3, along + radius + 0.3],
            [height - radius - 0.3, height + radius + 0.3],
        )
    )
        return false;

    const [nx, , nz] = wallFaceNormal(side);
    const [x, , z] = wallFacePoint(side, along, 0, 0);
    const { mesh } = context;
    mesh.withFrame({ position: [x, z], turns: 0, pose: { yaw: Math.atan2(nx, nz) } }, () => {
        mesh.quad(
            'stainedRose',
            [
                [-radius, height - radius, 0.03],
                [radius, height - radius, 0.03],
                [radius, height + radius, 0.03],
                [-radius, height + radius, 0.03],
            ],
            [0, 0, 1],
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
            ],
        );
        mesh.torus(ring, [0, height, 0.1], radius, 0.12, { axis: 'z' });
        mesh.torus(ring, [0, height, 0.1], radius * 0.18, 0.08, { axis: 'z' });
        context.addLight([0, height, 1.8], { color: 0xff7a7a, candela: 40, behavior: steadyLight, fill: true });
    });
    return true;
};
