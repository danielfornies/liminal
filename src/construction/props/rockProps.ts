import { IcosahedronGeometry, Matrix4 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hashUnit } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addBareBulb, addGlow, type FixtureState } from '../elements/lighting';
import { addEdgeGuard, orientedRect } from '../elements/organic';
import { capsule, displace, ellipsoid, type Solid, smoothUnion, valueNoise } from '../sculpt/sdf';

/**
 * What lies about in rock country: boulders and blocks, the dripstone of caves, the glow of moss on a
 * wall, a miner's lamp on its post, a branch bleached white, a bridge of old planks over a crack.
 */

/** A lump of rock of `radii`, faceted and uneven, its middle at `center`. */
export const addRockBlob = (
    context: ChunkContext,
    center: Vec3,
    radii: Vec3,
    material: MaterialKey,
    lumpiness = 0.22,
): void => {
    const geometry = new IcosahedronGeometry(1, 2);
    const seed = context.random.integer(0, 2 ** 30);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        // Hashed on the vertex itself, so the copies of a shared corner move together and faces stay closed.
        const key = [x, y, z].map((value) => Math.round(value * 1e4));
        const bump = 1 - lumpiness + lumpiness * 1.8 * hashUnit(seed, ...key);
        position.setXYZ(i, x * bump * radii[0], y * bump * radii[1], z * bump * radii[2]);
    }
    geometry.computeVertexNormals();
    context.mesh.geometry(material, geometry, new Matrix4().makeTranslation(...center), 'planar');
};

/** A boulder `radius` across, sunk in the ground and stopping the player, a stone or two broken off beside it. */
export const addBoulder = (
    context: ChunkContext,
    position: Vec2,
    radius: number,
    material: MaterialKey = 'canyonRock',
): void => {
    const { random } = context;
    const [x, z] = position;
    const ground = context.groundHeight(position);
    addRockBlob(
        context,
        [x, ground + radius * random.range(0.2, 0.45), z],
        [radius * random.range(0.95, 1.2), radius * random.range(0.7, 0.9), radius * random.range(0.85, 1.1)],
        material,
    );
    for (let stone = random.integer(0, 2); stone > 0; stone--) {
        const angle = random.range(0, Math.PI * 2);
        const [reach, small] = [radius * random.range(1.1, 1.5), radius * random.range(0.12, 0.25)];
        const at: Vec2 = [x + Math.cos(angle) * reach, z + Math.sin(angle) * reach];
        addRockBlob(
            context,
            [at[0], context.groundHeight(at) + small * 0.1, at[1]],
            [small, small * 0.7, small],
            material,
        );
    }
    context.addCircleCollider(position, radius * 0.9);
};

/** A cone of dripstone standing on the floor, thick at the foot and drawn to a point. */
export const addStalagmite = (context: ChunkContext, [x, z]: Vec2, height: number, radius: number): void => {
    const [r, h] = [Math.round(radius * 20) / 20, Math.round(height * 10) / 10];
    context.mesh.lathe(
        'dripstone',
        [x, -0.05, z],
        [
            [r * 1.25, 0],
            [r, h * 0.12],
            [r * 0.78, h * 0.4],
            [r * 0.5, h * 0.68],
            [r * 0.22, h * 0.9],
            [0.015, h + 0.05],
        ],
        9,
    );
    if (radius > 0.18) context.addCircleCollider([x, z], radius * 0.85);
};

/** A stalactite hanging from the roof at `top`, `length` long. */
export const addStalactite = (
    context: ChunkContext,
    [x, z]: Vec2,
    top: number,
    length: number,
    radius: number,
): void => {
    const [r, h] = [Math.round(radius * 20) / 20, Math.round(length * 10) / 10];
    context.mesh.lathe(
        'dripstone',
        [x, top - h, z],
        [
            [0.015, 0],
            [r * 0.25, h * 0.1],
            [r * 0.55, h * 0.32],
            [r * 0.85, h * 0.6],
            [r * 1.05, h * 0.88],
            [r * 1.2, h + 0.1],
        ],
        9,
    );
};

/** A stalagmite and a stalactite that have met: one pillar of dripstone, pinched at its waist, floor to roof. */
export const addDripstoneColumn = (context: ChunkContext, [x, z]: Vec2, top: number, radius: number): void => {
    const [r, h] = [Math.round(radius * 20) / 20, Math.round(top * 10) / 10 + 0.1];
    context.mesh.lathe(
        'dripstone',
        [x, -0.05, z],
        [
            [r * 1.6, 0],
            [r, h * 0.15],
            [r * 0.7, h * 0.4],
            [r * 0.6, h * 0.52],
            [r * 0.72, h * 0.64],
            [r, h * 0.85],
            [r * 1.7, h],
        ],
        10,
    );
    context.addCircleCollider([x, z], r * 1.2);
};

/**
 * A patch of glowing moss stuck to a surface at `point`, facing `normal` (a unit vector): a few thin
 * discs overlapping, and the faint light they cast. One light for the whole patch.
 */
export const addMossPatch = (context: ChunkContext, point: Vec3, normal: Vec3, size: number): void => {
    const { random, mesh } = context;
    const helper: Vec3 = Math.abs(normal[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (a: Vec3, b: Vec3): Vec3 => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
    const first = cross(normal, helper);
    const length = Math.hypot(...first) || 1;
    const along: Vec3 = [first[0] / length, first[1] / length, first[2] / length];
    const across = cross(normal, along);
    addGlow(
        context,
        'glowMoss',
        {
            lightPosition: [point[0] + normal[0] * 0.6, point[1] + normal[1] * 0.6, point[2] + normal[2] * 0.6],
            candela: 1.3,
        },
        (slot) => {
            for (let disc = random.integer(3, 5); disc > 0; disc--) {
                const [u, v] = [random.range(-1, 1) * size * 0.6, random.range(-1, 1) * size * 0.5];
                const radius = size * random.range(0.25, 0.5);
                mesh.ellipsoid(
                    slot,
                    [
                        point[0] + along[0] * u + across[0] * v + normal[0] * 0.01,
                        point[1] + along[1] * u + across[1] * v + normal[1] * 0.01,
                        point[2] + along[2] * u + across[2] * v + normal[2] * 0.01,
                    ],
                    [radius, 0.035, radius * random.range(0.6, 1)],
                    normal,
                    random.range(0, Math.PI),
                    7,
                );
            }
        },
    );
};

/** How much light a miner's work lamp gives while it still works. */
const workLampCandela = 9;

/** A work lamp on a pole stood on the floor, its caged bulb on an arm: lit, failing, or dead. */
export const addLampPost = (context: ChunkContext, [x, z]: Vec2, state: FixtureState, height = 1.75): void => {
    const { mesh } = context;
    mesh.taperedTube('metalDark', [x, 0, z], [x, height, z], [0.045, 0.025], 6);
    mesh.tube('metalDark', [x, height - 0.05, z], [x + 0.3, height - 0.08, z], 0.018, 5);
    addBareBulb(context, [x + 0.3, height - 0.08, z], { material: 'workLamp', candela: workLampCandela, state });
    context.addCircleCollider([x, z], 0.1);
};

/** A work lamp hung from a cable at `top`, `drop` below it. */
export const addHungLamp = (context: ChunkContext, [x, y, z]: Vec3, state: FixtureState): void =>
    addBareBulb(context, [x, y, z], { material: 'workLamp', candela: workLampCandela, state, cableTop: y + 0.3 });

/** A bleached branch from `foot` to `tip`, forked and broken, as a dead tree leaves them in the desert. */
export const addDeadBranch = (context: ChunkContext, foot: Vec3, tip: Vec3): void => {
    const { mesh, random } = context;
    mesh.taperedTube('bleachedWood', foot, tip, [0.07, 0.02], 6);
    const direction: Vec3 = [tip[0] - foot[0], tip[1] - foot[1], tip[2] - foot[2]];
    for (let fork = random.integer(3, 5); fork > 0; fork--) {
        const t = random.range(0.25, 0.9);
        const start: Vec3 = [foot[0] + direction[0] * t, foot[1] + direction[1] * t, foot[2] + direction[2] * t];
        const length = random.range(0.4, 0.9) * (1.1 - t);
        const end: Vec3 = [
            start[0] + direction[0] * 0.25 + random.range(-0.5, 0.5) * length,
            start[1] + direction[1] * 0.25 + random.range(-0.1, 0.6) * length,
            start[2] + direction[2] * 0.25 + random.range(-0.5, 0.5) * length,
        ];
        mesh.taperedTube('bleachedWood', start, end, [0.03, 0.008], 4);
    }
};

/** A low drift of sand heaped against the foot of a wall, sunk into the ground. */
export const addSandDrift = (context: ChunkContext, position: Vec2, length: number, yaw: number): void => {
    const { random } = context;
    const ground = context.groundHeight(position);
    context.mesh.ellipsoid(
        'canyonSand',
        [position[0], ground, position[1]],
        [length, random.range(0.2, 0.4), length * random.range(0.35, 0.55)],
        [0, 1, 0],
        yaw,
        10,
    );
};

/**
 * A planked bridge over a crack from `from` to `to`, `width` wide at the floor plane, with a rope strung
 * along each side on stakes and a stringer slung under it. It is walked on like the floor.
 */
export const addPlankBridge = (context: ChunkContext, from: Vec2, to: Vec2, width: number): void => {
    const { mesh, random } = context;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dz, dx);
    const [ux, uz] = [dx / length, dz / length];
    const [nx, nz] = [-uz, ux];
    const deck = orientedRect([from[0] + nx * (width / 2), from[1] + nz * (width / 2)], angle, length, width);
    context.addFloorPolygon(deck.map(([x, z]): Vec3 => [x, 0, z]));
    context.placement.reserve({
        x0: Math.min(...deck.map(([x]) => x)),
        z0: Math.min(...deck.map(([, z]) => z)),
        x1: Math.max(...deck.map(([x]) => x)),
        z1: Math.max(...deck.map(([, z]) => z)),
    });
    const planks = Math.floor(length / 0.26);
    for (let plank = 0; plank < planks; plank++) {
        const t = ((plank + 0.5) / planks) * length;
        const [cx, cz] = [from[0] + ux * t, from[1] + uz * t];
        mesh.orientedBox('plankOld', [cx, -0.035, cz], [0.22, 0.07, width], [0, -angle + random.range(-0.04, 0.04), 0]);
    }
    for (const side of [-1, 1]) {
        const offset = side * (width / 2 - 0.04);
        const [a, b]: [Vec2, Vec2] = [
            [from[0] + nx * offset, from[1] + nz * offset],
            [to[0] + nx * offset, to[1] + nz * offset],
        ];
        mesh.tube('rope', [a[0], -0.16, a[1]], [b[0], -0.16, b[1]], 0.035, 5);
        addEdgeGuard(context, a, b, 0, { style: 'railing', material: 'rope', height: 1 });
    }
};

/** A rough arch of rock: three chains of capsules between two points, fattest at the springings, lumpy. */
const archSolid = (
    from: Vec2,
    to: Vec2,
    { height, rise, thick, depth, seed }: { height: number; rise: number; thick: number; depth: number; seed: number },
): Solid => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    const [nx, nz] = [-dz / length, dx / length];
    const steps = 9;
    const parts: Solid[] = [];
    for (const [shift, body] of [
        [-depth * 0.5, 0.8],
        [0, 1],
        [depth * 0.5, 0.85],
    ]) {
        const at = (step: number): { point: Vec3; radius: number } => {
            const t = step / steps;
            const crown = 4 * t * (1 - t);
            return {
                point: [from[0] + dx * t + nx * shift, height + rise * crown, from[1] + dz * t + nz * shift],
                radius: thick * body * (1.3 - 0.6 * crown),
            };
        };
        for (let step = 0; step < steps; step++) {
            const [a, b] = [at(step), at(step + 1)];
            parts.push(
                capsule(a.point, b.point, Math.max(a.radius, b.radius) * 0.5 + Math.min(a.radius, b.radius) * 0.5),
            );
        }
    }
    for (const t of [0, 1])
        parts.push(
            ellipsoid(
                [from[0] + dx * t, height - thick * 0.4, from[1] + dz * t],
                [thick * 1.5, thick * 2.2, thick * 1.5],
            ),
        );
    const lumps = (x: number, y: number, z: number) =>
        0.32 * valueNoise(x * 0.8 + seed, y * 0.8, z * 0.8) + 0.1 * valueNoise(x * 2.4, y * 2.4 + seed, z * 2.4);
    return displace(smoothUnion(0.9, ...parts), lumps, 0.5);
};

/**
 * A natural arch: a bridge of rock thrown over the canyon between two walls, `from` and `to` on the floor
 * plane, springing `height` up and rising `rise` more at its crown, `thick` through and `depth` deep along
 * the canyon. Beyond head height, so it has no collider.
 */
export const addRockArch = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    shape: { height: number; rise: number; thick: number; depth: number },
    material: MaterialKey,
): void => {
    const seed = Math.round((context.random.integer(0, 1000) / 7) * 10) / 10;
    const name = ['arch', ...from, ...to, shape.height, shape.rise, shape.thick, shape.depth, seed]
        .map((part) => (typeof part === 'number' ? Math.round(part * 10) / 10 : part))
        .join(':');
    context.mesh.sculpture(material, name, 0.3, () => archSolid(from, to, { ...shape, seed }));
};
