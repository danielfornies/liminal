import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, Matrix4 } from 'three';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { RockSpot } from '../elements/caveHollow';
import { addBulb, addGlow, behaviorOf, type FixtureState, glowColorOf } from '../elements/lighting';
import { addEdgeGuard, orientedRect } from '../elements/organic';
import { ragged } from '../elements/rock';
import type { SlotInput } from '../MeshBatcher';
import { capsule, displace, ellipsoid, type Solid, smoothUnion, valueNoise } from '../sculpt/sdf';
import { drawBeastSkull } from './skulls';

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
    subdivisions = 2,
): void => {
    const geometry = new IcosahedronGeometry(1, subdivisions);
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
    drawBoulderDetail(context, position, radius, material);
    context.addCircleCollider(position, radius * 0.9);
};

/** The look of rock a stone's size and kind give it: scree at its foot, a strata ledge, a cap of lichen, a half-buried neighbour. */
const drawBoulderDetail = (context: ChunkContext, [x, z]: Vec2, radius: number, material: MaterialKey): void =>
    context.withDetail(`boulder:${x.toFixed(2)}:${z.toFixed(2)}`, () => {
        const { random, mesh } = context;
        const ground = context.groundHeight([x, z]);
        const layered = material.startsWith('canyon') || material === 'caveLimestone';
        const mossy = !layered && !material.startsWith('cave') && !material.startsWith('frost');
        for (let pebble = random.integer(3, 6) + Math.round(radius * 3); pebble > 0; pebble--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = radius * random.range(1.05, 1.9);
            const at: Vec2 = [x + Math.cos(angle) * reach, z + Math.sin(angle) * reach];
            const small = radius * random.range(0.04, 0.11);
            addRockBlob(
                context,
                [at[0], context.groundHeight(at) + small * 0.15, at[1]],
                [small, small * 0.65, small * 0.9],
                material,
                0.3,
                1,
            );
        }
        if (layered) {
            // A hard bed standing out from the face where the softer rock round it has worn back.
            const f = random.range(0.15, 0.45);
            const flat = Math.sqrt(1 - f * f);
            mesh.ellipsoid(
                material,
                [x, ground + radius * (0.3 + 0.8 * f * 0.8), z],
                [radius * flat * 1.08, radius * 0.045, radius * flat * 0.95],
                [0, 1, 0],
                random.range(0, 3),
                10,
            );
        }
        if (mossy) drawBoulderMoss(context, [x, z], radius, ground);
        if (radius > 0.5 && random.chance(0.6)) drawLeaningStone(context, [x, z], radius, material);
    });

/** A few flat patches of moss on the crown of a boulder. */
const drawBoulderMoss = (context: ChunkContext, [x, z]: Vec2, radius: number, ground: number): void => {
    const { random, mesh } = context;
    for (let patch = random.integer(1, 3); patch > 0; patch--) {
        const angle = random.range(0, Math.PI * 2);
        const reach = radius * random.range(0.1, 0.5);
        mesh.ellipsoid(
            'moss',
            [
                x + Math.cos(angle) * reach,
                ground + radius * 0.62 + radius * 0.2 * (1 - reach / radius),
                z + Math.sin(angle) * reach,
            ],
            [radius * random.range(0.15, 0.3), radius * 0.04, radius * random.range(0.12, 0.25)],
            [0, 1, 0],
            random.range(0, 3),
            6,
        );
    }
};

/** A second stone, mostly sunk, leaning against a boulder. */
const drawLeaningStone = (context: ChunkContext, [x, z]: Vec2, radius: number, material: MaterialKey): void => {
    const { random } = context;
    const angle = random.range(0, Math.PI * 2);
    const at: Vec2 = [x + Math.cos(angle) * radius * 0.95, z + Math.sin(angle) * radius * 0.95];
    const big = radius * random.range(0.35, 0.55);
    addRockBlob(
        context,
        [at[0], context.groundHeight(at) + big * 0.1, at[1]],
        [big, big * 0.7, big],
        material,
        0.26,
        1,
    );
};

/** The height of the rock at a point of the floor plane, where there is any. */
type RockHeight = (point: Vec2) => number | undefined;

/** How a growth of rock runs from its root to its tip. */
type GrowthShape = {
    /** Where its root sits, and how far from it the tip is: up where positive, down where negative. */
    root: Vec3;
    rise: number;
    radius: number;
    material: MaterialKey;
    /** Any number from 0 to 1, for how it leans, swells and flutes. */
    seed: number;
    /** Lava that ran and set: bent, ringed and blunt, where dripstone is straight and drawn to a point. */
    slumped: boolean;
    /** The rock it springs from, which its root spreads over; level, if not said. */
    rock?: RockHeight;
};

/** How thick a growth is `along` it, from 1 at its root to 0 at its tip, flaring where it springs from the rock. */
const growthAt = (along: number, seed: number, slumped: boolean): number => {
    const body = slumped ? Math.sqrt(1 - along ** 3) * (1 - 0.55 * along) : (1 - along) ** 0.85 * 0.92 + 0.05;
    const rings = Math.sin(along * (slumped ? 17 : 23) + seed * 40) * (slumped ? 0.13 : 0.07) * (1 - along);
    return (body + rings) * 0.85 + 0.95 * Math.exp(-along * 11);
};

/**
 * One growth of rock from a roof or a floor: fluted down its sides, ringed where it grew in spurts, off true by a little,
 * its root spread over the rock it springs from.
 */
const drawGrowth = (context: ChunkContext, shape: GrowthShape): void => {
    const { root, rise, radius, seed, slumped, rock } = shape;
    const { mesh } = context;
    const around = mesh.segments(radius < 0.09 ? 5 : 8, 5);
    const rows = [0, 0.05, 0.13, 0.27, 0.45, 0.64, 0.82, 0.94, 1];
    const lean = seed * Math.PI * 14;
    const bend = Math.abs(rise) * (slumped ? 0.12 : 0.035);
    const positions: number[] = [];
    for (const along of rows) {
        const off = bend * along * along;
        const across = radius * growthAt(along, seed, slumped);
        for (let side = 0; side <= around; side++) {
            const angle = ((side % around) / around) * Math.PI * 2;
            const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
            const flute = 1 + 0.2 * valueNoise(dx * 1.8 + seed * 90, along * 2.6, dz * 1.8) * (1 - along);
            const x = root[0] + Math.cos(lean) * off + dx * across * flute;
            const z = root[2] + Math.sin(lean) * off + dz * across * flute;
            const seat = along === 0 ? rock?.([x, z]) : undefined;
            const near = seat === undefined ? 0 : Math.max(-0.4, Math.min(0.4, seat - root[1]));
            const sunk = along === 0 ? -Math.sign(rise) * 0.16 : 0;
            positions.push(x, root[1] + rise * along + near + sunk, z);
        }
    }
    const index: number[] = [];
    for (let row = 0; row + 1 < rows.length; row++)
        for (let side = 0; side < around; side++) {
            const [a, b] = [row * (around + 1) + side, (row + 1) * (around + 1) + side];
            index.push(...(rise > 0 ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1]));
        }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    // The seam's two columns of corners lie on one another and must shade as one.
    const normal = geometry.attributes.normal;
    for (let row = 0; row < rows.length; row++) {
        const [first, last] = [row * (around + 1), row * (around + 1) + around];
        const sum = [0, 1, 2].map((axis) => normal.getComponent(first, axis) + normal.getComponent(last, axis));
        const length = Math.hypot(...sum) || 1;
        for (const corner of [first, last]) normal.setXYZ(corner, sum[0] / length, sum[1] / length, sum[2] / length);
    }
    mesh.geometry(shape.material, geometry, new Matrix4(), 'planar');
};

/** Whether a growth of `material` is rock that ran molten and set, rather than stone that water laid down. */
const isSlumped = (material: MaterialKey): boolean => material.startsWith('hell');

/** A growth of rock standing on the floor, thick at the foot: a stalagmite, or in hell a spire of spatter. */
export const addStalagmite = (
    context: ChunkContext,
    [x, z]: Vec2,
    height: number,
    radius: number,
    material: MaterialKey = 'dripstone',
): void => {
    const slumped = isSlumped(material);
    drawGrowth(context, {
        root: [x, context.groundHeight([x, z]), z],
        rise: height,
        radius,
        material,
        seed: context.random.next(),
        slumped,
    });
    if (!slumped) drawDripstoneFoot(context, [x, z], radius);
    if (radius > 0.18) context.addCircleCollider([x, z], radius * 0.85);
};

/** A skirt of flowstone round the foot of a stalagmite, and a few baby stalagmites beside it. */
const drawDripstoneFoot = (context: ChunkContext, [x, z]: Vec2, radius: number): void =>
    context.withDetail(`foot:${x.toFixed(2)}:${z.toFixed(2)}`, () => {
        const { mesh, random } = context;
        const ground = context.groundHeight([x, z]);
        mesh.ellipsoid(
            'flowstone',
            [x, ground, z],
            [radius * 1.7, 0.035, radius * 1.5],
            [0, 1, 0],
            random.range(0, 3),
            9,
        );
        for (let baby = random.integer(1, 3); baby > 0; baby--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = radius * random.range(1.6, 2.4);
            const small = radius * random.range(0.2, 0.35);
            mesh.lathe(
                'dripstone',
                [x + Math.cos(angle) * reach, ground - 0.02, z + Math.sin(angle) * reach],
                [
                    [small, 0],
                    [small * 0.7, small * 1.2],
                    [small * 0.3, small * 2.2],
                    [0, small * 3.2],
                ],
                6,
            );
        }
    });

/** A stalactite hanging from the roof at `top`, `length` long, its root spread over the `rock` it hangs from. */
export const addStalactite = (
    context: ChunkContext,
    [x, z]: Vec2,
    top: number,
    length: number,
    radius: number,
    material: MaterialKey = 'dripstone',
    rock?: RockHeight,
): void => {
    const slumped = isSlumped(material);
    const seed = context.random.next();
    drawGrowth(context, { root: [x, top, z], rise: -length, radius, material, seed, slumped, rock });
    if (!slumped) drawStalactiteDetail(context, [x, z], top, length, radius);
};

/** A bead of water hanging from the tip of a stalactite, and a few thin straws growing beside it. */
const drawStalactiteDetail = (context: ChunkContext, [x, z]: Vec2, top: number, length: number, radius: number): void =>
    context.withDetail(
        `drip:${x.toFixed(2)}:${z.toFixed(2)}:${top.toFixed(2)}`,
        () => {
            const { mesh, random } = context;
            mesh.sphere('flowstone', [x, top - length - 0.01, z], 0.012, 5);
            for (let straw = random.integer(1, 3); straw > 0; straw--) {
                const angle = random.range(0, Math.PI * 2);
                const [sx, sz] = [x + Math.cos(angle) * radius * 1.1, z + Math.sin(angle) * radius * 1.1];
                mesh.taperedTube(
                    'dripstone',
                    [sx, top, sz],
                    [sx, top - length * random.range(0.15, 0.35), sz],
                    [0.012, 0.004],
                    4,
                );
            }
        },
        true,
    );

/** A stalagmite and a stalactite that have met: one pillar of dripstone, pinched at its waist, floor to roof. */
export const addDripstoneColumn = (context: ChunkContext, [x, z]: Vec2, top: number, radius: number): void => {
    const [r, h] = [radius, top];
    const ground = context.groundHeight([x, z]);
    const seed = context.random.next();
    const growth = { radius: r * 1.1, material: 'dripstone', slumped: false } as const;
    // Each grows on past where they met, so the pillar is never a thread at its waist.
    drawGrowth(context, { ...growth, root: [x, ground, z], rise: (h - ground) * 0.95, seed });
    drawGrowth(context, { ...growth, root: [x, h, z], rise: -h * 0.95, seed: 1 - seed });
    context.withDetail(`column:${x.toFixed(2)}:${z.toFixed(2)}`, () => {
        // Flowstone sheeting down its flank from the roof to the floor, in two ribs.
        for (const side of [-1, 1])
            context.mesh.taperedTube(
                'flowstone',
                [x + side * r * 0.62, h * 0.85, z + r * 0.35],
                [x + side * r * 0.5, h * 0.15, z + r * 0.45],
                [r * 0.1, r * 0.16],
                5,
            );
        context.mesh.ellipsoid('flowstone', [x, ground, z], [r * 2.3, 0.04, r * 2], [0, 1, 0], 0, 9);
    });
    context.addCircleCollider([x, z], r * 1.2);
};

/**
 * A tongue of lava that crept out from the foot of the rock at `from` along the unit `out`, `reach` long, and set: low
 * and blunt, its skin rucked into ropes bowed the way it went. Low enough to step over.
 */
export const addLavaToe = (
    context: ChunkContext,
    from: Vec2,
    out: Vec2,
    reach: number,
    material: MaterialKey,
): void => {
    const { mesh, random } = context;
    const [rows, columns] = [mesh.segments(11, 6), mesh.segments(8, 5)];
    const half = reach * random.range(0.3, 0.42);
    const height = Math.min(0.17, reach * 0.12);
    const [seed, sway] = [random.range(0, 90), random.range(-0.25, 0.25)];
    const positions: number[] = [];
    for (let row = 0; row <= rows; row++)
        for (let column = 0; column <= columns; column++) {
            const [along, across] = [row / rows, (column / columns) * 2 - 1];
            const width =
                half * Math.sqrt(Math.max(0, 1 - along ** 3.2)) * (0.85 + 0.2 * valueNoise(seed, along * 4, 0.5));
            const side = across * width + sway * reach * along * along;
            const ahead = reach * (along - 0.12 * across * across) - 0.25;
            const crown = Math.sqrt(Math.max(0, (1 - across * across) * (1 - along ** 4)));
            // The ropes bow forward in the middle, where it ran fastest.
            const rope = 0.5 + 0.5 * Math.sin((along - 0.2 * across * across) * reach * 21 + seed);
            const lump = valueNoise(side * 3 + seed, along * 5, 2.2);
            positions.push(
                from[0] + out[0] * ahead - out[1] * side,
                height * crown * (0.78 + 0.22 * rope + 0.2 * lump) - 0.015,
                from[1] + out[1] * ahead + out[0] * side,
            );
        }
    const index: number[] = [];
    for (let row = 0; row < rows; row++)
        for (let column = 0; column < columns; column++) {
            const [a, b] = [row * (columns + 1) + column, (row + 1) * (columns + 1) + column];
            index.push(a, a + 1, b, b, a + 1, b + 1);
        }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    mesh.geometry(material, geometry, new Matrix4(), 'planar');
};

/** Two unit vectors lying in the surface whose normal is `normal`, at right angles to each other. */
const wallBasis = (normal: Vec3): [Vec3, Vec3] => {
    const helper: Vec3 = Math.abs(normal[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (a: Vec3, b: Vec3): Vec3 => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
    const first = cross(normal, helper);
    const length = Math.hypot(...first) || 1;
    const along: Vec3 = [first[0] / length, first[1] / length, first[2] / length];
    return [along, cross(normal, along)];
};

/**
 * A patch of glowing moss stuck to a surface at `point`, facing `normal` (a unit vector): a few cushions
 * in the middle and a scatter of specks thinning out round them, and the faint light they cast over the
 * rock. One light for the whole patch.
 */
export const addMossPatch = (context: ChunkContext, point: Vec3, normal: Vec3, size: number): void => {
    const { random, mesh } = context;
    const [along, across] = wallBasis(normal);
    const tuft = (slot: SlotInput, [u, v]: Vec2, radius: number, segments: number) =>
        mesh.ellipsoid(
            slot,
            [
                point[0] + along[0] * u + across[0] * v + normal[0] * 0.01,
                point[1] + along[1] * u + across[1] * v + normal[1] * 0.01,
                point[2] + along[2] * u + across[2] * v + normal[2] * 0.01,
            ],
            [radius, Math.min(0.03, radius * 0.5), radius * random.range(0.6, 1)],
            normal,
            random.range(0, Math.PI),
            segments,
        );
    addGlow(
        context,
        'glowMoss',
        {
            lightPosition: [point[0] + normal[0] * 0.7, point[1] + normal[1] * 0.7, point[2] + normal[2] * 0.7],
            candela: 1.6 * size,
        },
        (slot) => {
            for (let cushion = random.integer(2, 3); cushion > 0; cushion--)
                tuft(
                    slot,
                    [random.range(-1, 1) * size * 0.2, random.range(-1, 1) * size * 0.15],
                    size * random.range(0.1, 0.2),
                    6,
                );
            for (let speck = random.integer(8, 12); speck > 0; speck--) {
                const heading = random.range(0, Math.PI * 2);
                const reach = size * Math.sqrt(random.next()) * 0.7;
                tuft(
                    slot,
                    [Math.cos(heading) * reach, Math.sin(heading) * reach * 0.7],
                    size * random.range(0.025, 0.07) * (1.2 - reach / size),
                    4,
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
    addBulb(context, [x + 0.3, height - 0.08, z], { material: 'workLamp', candela: workLampCandela, state });
    context.addCircleCollider([x, z], 0.1);
};

/** A work lamp at `position`, hung from a cable `drop` above it. */
export const addHungLamp = (context: ChunkContext, [x, y, z]: Vec3, state: FixtureState, drop = 0.3): void =>
    addBulb(context, [x, y, z], { material: 'workLamp', candela: workLampCandela, state, cableTop: y + drop });

/** A work lamp bolted to the rock at `spot`, standing out from it on a short bracket: lit, failing, or dead. */
export const addWallLamp = (context: ChunkContext, { position, normal }: RockSpot, state: FixtureState): void => {
    const out = Math.hypot(normal[0], normal[2]) || 1;
    const [x, y, z] = position;
    const bulb: Vec3 = [x + (normal[0] / out) * 0.28, y - 0.08, z + (normal[2] / out) * 0.28];
    context.mesh.tube(
        'metalDark',
        [x - (normal[0] / out) * 0.05, y, z - (normal[2] / out) * 0.05],
        [bulb[0], y, bulb[2]],
        0.014,
        4,
    );
    addBulb(context, bulb, { material: 'workLamp', candela: workLampCandela, state, cableTop: y });
};

/** How much light a work floodlight throws down its beam while it still works. */
const floodLampCandela = 160;

/** What holds a floodlight up: a tripod stood on the floor at `foot`, or a bracket bolted to the rock. */
export type FloodMount = { kind: 'tripod'; foot: Vec2; height: number } | { kind: 'bracket'; rock: RockSpot };

/** The stand under a floodlight's head, drawn as `mount` says, and the point its head turns on. */
const addFloodMount = (context: ChunkContext, mount: FloodMount): Vec3 => {
    const { mesh, random } = context;
    if (mount.kind === 'bracket') {
        const { position, normal } = mount.rock;
        const head: Vec3 = [
            position[0] + normal[0] * 0.3,
            position[1] + normal[1] * 0.3,
            position[2] + normal[2] * 0.3,
        ];
        mesh.tube(
            'metalDark',
            [position[0] - normal[0] * 0.05, position[1] - normal[1] * 0.05, position[2] - normal[2] * 0.05],
            head,
            0.02,
            4,
        );
        return head;
    }
    const [x, z] = mount.foot;
    const { height } = mount;
    const turn = random.range(0, Math.PI * 2);
    for (let leg = 0; leg < 3; leg++) {
        const angle = turn + (leg / 3) * Math.PI * 2;
        mesh.tube(
            'metalDark',
            [x, height * 0.55, z],
            [x + Math.cos(angle) * 0.42, 0, z + Math.sin(angle) * 0.42],
            0.016,
            4,
        );
    }
    mesh.tube('metalDark', [x, height * 0.55, z], [x, height - 0.1, z], 0.022, 5);
    context.addCircleCollider([x, z], 0.3);
    return [x, height, z];
};

/**
 * A work floodlight held up by `mount`, its hooded head aimed at `target`, throwing a patch of light onto
 * the rock there: lit, failing, or dead.
 */
export const addFloodLamp = (
    context: ChunkContext,
    mount: FloodMount,
    target: Vec3,
    state: FixtureState,
    glass: MaterialKey = 'workLamp',
): void => {
    const { mesh } = context;
    const head = addFloodMount(context, mount);
    const offset: Vec3 = [target[0] - head[0], target[1] - head[1], target[2] - head[2]];
    const range = Math.hypot(...offset) || 1;
    const axis: Vec3 = [offset[0] / range, offset[1] / range, offset[2] / range];
    const along = (metres: number): Vec3 => [
        head[0] + axis[0] * metres,
        head[1] + axis[1] * metres,
        head[2] + axis[2] * metres,
    ];
    mesh.taperedTube('metalDark', along(-0.12), along(0.1), [0.1, 0.15], 10);
    const lens = along(0.105);
    if (state === 'dead') {
        mesh.ellipsoid('glass', lens, [0.13, 0.01, 0.13], axis, 0, 10);
        return;
    }
    const behavior = behaviorOf(state);
    addGlow(context, glass, { behavior }, (slot) => mesh.ellipsoid(slot, lens, [0.13, 0.01, 0.13], axis, 0, 10));
    context.addFloodlight(along(0.2), target, {
        spread: 0.32,
        color: glowColorOf(glass),
        candela: floodLampCandela,
        behavior,
    });
};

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
    drawBranchDetail(context, foot, tip);
};

/** Twigs along a dead branch, the knot of a broken limb, and the flare of its foot where it came from the trunk. */
const drawBranchDetail = (context: ChunkContext, foot: Vec3, tip: Vec3): void =>
    context.withDetail(
        `branch:${foot.map((value) => value.toFixed(2)).join(':')}`,
        () => {
            const { mesh, random } = context;
            const direction: Vec3 = [tip[0] - foot[0], tip[1] - foot[1], tip[2] - foot[2]];
            mesh.ellipsoid('bleachedWood', foot, [0.1, 0.06, 0.1], [0, 1, 0], 0, 6);
            for (let twig = random.integer(4, 7); twig > 0; twig--) {
                const t = random.range(0.2, 1);
                const start: Vec3 = [
                    foot[0] + direction[0] * t,
                    foot[1] + direction[1] * t,
                    foot[2] + direction[2] * t,
                ];
                const length = random.range(0.12, 0.3);
                mesh.taperedTube(
                    'bleachedWood',
                    start,
                    [
                        start[0] + random.range(-1, 1) * length,
                        start[1] + random.range(0, 1) * length,
                        start[2] + random.range(-1, 1) * length,
                    ],
                    [0.012, 0.003],
                    3,
                );
            }
            const knot: Vec3 = [
                foot[0] + direction[0] * 0.5,
                foot[1] + direction[1] * 0.5,
                foot[2] + direction[2] * 0.5,
            ];
            mesh.sphere('bleachedWood', knot, 0.045, 6);
        },
        true,
    );

/** A low drift of `sand` heaped against the foot of a wall, sunk into the ground. */
export const addSandDrift = (
    context: ChunkContext,
    position: Vec2,
    length: number,
    yaw: number,
    sand: MaterialKey = 'canyonSand',
): void => {
    const { random } = context;
    const ground = context.groundHeight(position);
    context.mesh.ellipsoid(
        sand,
        [position[0], ground, position[1]],
        [length, random.range(0.2, 0.4), length * random.range(0.35, 0.55)],
        [0, 1, 0],
        yaw,
        10,
    );
    drawDriftRipples(context, position, length, yaw);
};

/** Wind ripples in the sand across a drift: low, thin crests side by side, and a few stones it has half buried. */
const drawDriftRipples = (context: ChunkContext, position: Vec2, length: number, yaw: number): void =>
    context.withDetail(
        `drift:${position[0].toFixed(2)}:${position[1].toFixed(2)}`,
        () => {
            const { mesh, random } = context;
            const ground = context.groundHeight(position);
            const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
            for (let crest = -2; crest <= 2; crest++) {
                const across = crest * length * 0.1;
                const [x, z] = [position[0] - s * across, position[1] + c * across];
                mesh.ellipsoid(
                    'canyonSand',
                    [x, ground + 0.16 - Math.abs(crest) * 0.03, z],
                    [length * 0.8, 0.03, 0.05],
                    [0, 1, 0],
                    yaw + random.range(-0.08, 0.08),
                    6,
                );
            }
            for (let stone = random.integer(2, 4); stone > 0; stone--) {
                const [x, z] = [
                    position[0] + random.range(-1, 1) * length * 0.7,
                    position[1] + random.range(-1, 1) * length * 0.3,
                ];
                mesh.ellipsoid(
                    'canyonRock',
                    [x, context.groundHeight([x, z]) + 0.01, z],
                    [0.06, 0.035, 0.05],
                    [0, 1, 0],
                    random.range(0, 3),
                    5,
                );
            }
        },
        true,
    );

/** How far past each end of a bridge the floor is kept free, for whoever steps off it. */
const bridgeLanding = 1;

/**
 * A planked bridge over a crack from `from` to `to`, `width` wide at the floor plane, with a rope strung
 * along each side on stakes and a stringer slung under it. `iron` is hung with chain on posts of iron, its
 * deck bars of it. It is walked on like the floor, and nothing is set down where it lands.
 */
export const addPlankBridge = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    width: number,
    style: 'planks' | 'rope' | 'iron' = 'planks',
): void => {
    const { mesh, random } = context;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dz, dx);
    const [ux, uz] = [dx / length, dz / length];
    const [nx, nz] = [-uz, ux];
    const deck = orientedRect(from, angle, length, width);
    context.addFloorPolygon(deck.map(([x, z]): Vec3 => [x, 0, z]));
    const landing: Vec2 = [from[0] - ux * bridgeLanding, from[1] - uz * bridgeLanding];
    context.placement.reserve(boundsOf(orientedRect(landing, angle, length + bridgeLanding * 2, width)));
    const roped = style !== 'planks';
    const [barMaterial, cord, post] =
        style === 'iron'
            ? (['hellIron', 'hellIron', 'hellIron'] as const)
            : (['bleachedWood', 'rope', 'minePlank'] as const);
    const [pitch, slat] = roped ? [0.34, 0.15] : [0.26, 0.22];
    const planks = Math.floor(length / pitch);
    for (let plank = 0; plank < planks; plank++) {
        const t = ((plank + 0.5) / planks) * length;
        const [cx, cz] = [from[0] + ux * t, from[1] + uz * t];
        mesh.orientedBox(
            roped ? barMaterial : 'plankOld',
            [cx, -0.035, cz],
            [slat, 0.07, width],
            [0, -angle + random.range(-0.04, 0.04), 0],
        );
        if (!roped)
            context.withDetail(
                `nails:${plank}`,
                () => {
                    for (const side of [-1, 1])
                        mesh.sphere(
                            'railIron',
                            [cx + nx * side * (width / 2 - 0.08), 0.002, cz + nz * side * (width / 2 - 0.08)],
                            0.01,
                            4,
                        );
                },
                true,
            );
    }
    if (roped) {
        // Two bearer ropes under the slats, and a post at each end with its rope wound round it.
        for (const side of [-1, 1]) {
            const offset = side * (width / 2 - 0.12);
            mesh.tube(
                cord,
                [from[0] + nx * offset, -0.1, from[1] + nz * offset],
                [to[0] + nx * offset, -0.1, to[1] + nz * offset],
                0.03,
                5,
            );
            for (const end of [from, to]) {
                const [px, pz] = [end[0] + nx * (side * (width / 2 + 0.12)), end[1] + nz * (side * (width / 2 + 0.12))];
                mesh.taperedTube(post, [px, -0.4, pz], [px, 1.25, pz], [0.1, 0.075], 6);
                mesh.torus(cord, [px, 1.0, pz], 0.1, 0.02, { axis: 'y' });
                context.addCircleCollider([px, pz], 0.1);
            }
        }
    }
    for (const side of [-1, 1]) {
        const offset = side * (width / 2 - 0.04);
        const [a, b]: [Vec2, Vec2] = [
            [from[0] + nx * offset, from[1] + nz * offset],
            [to[0] + nx * offset, to[1] + nz * offset],
        ];
        mesh.tube(cord, [a[0], -0.16, a[1]], [b[0], -0.16, b[1]], 0.035, 5);
        addEdgeGuard(context, a, b, 0, { style: 'railing', material: cord, height: 1 });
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

/** Which light a crystal cluster is: glowing from within, cold or violet, or clear quartz that only catches light. */
export type CrystalKind = 'ice' | 'violet' | 'quartz';

const crystalBody = { ice: 'crystalGlow', violet: 'crystalViolet', quartz: 'crystalClear' } as const;

/**
 * A cluster of crystals grown from a lump of rock: hexagonal prisms of different lengths, leaning out of
 * one another, each ending in a point. The glowing kinds give a faint light of their own.
 */
export const addCrystalCluster = (
    context: ChunkContext,
    placement: PropPlacement,
    size = 1,
    kind: CrystalKind = 'ice',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const body = crystalBody[kind];
        mesh.ellipsoid('caveRockWet', [0, 0.03 * size, 0], [0.42 * size, 0.1 * size, 0.42 * size], [0, 1, 0], 0, 7);
        const crystals = random.integer(4, 8);
        const draw = (slot: SlotInput) => {
            for (let crystal = 0; crystal < crystals; crystal++) {
                const heading = random.range(0, Math.PI * 2);
                const lean = crystal === 0 ? random.range(0, 0.15) : random.range(0.15, 0.6);
                const length = size * random.range(0.35, 1.0) * (crystal === 0 ? 1.5 : 1);
                const radius = size * random.range(0.04, 0.09);
                const reach = crystal === 0 ? 0 : size * random.range(0.05, 0.28);
                const foot: Vec3 = [Math.cos(heading) * reach, 0.04, Math.sin(heading) * reach];
                const [dx, dy, dz] = [
                    Math.cos(heading) * Math.sin(lean),
                    Math.cos(lean),
                    Math.sin(heading) * Math.sin(lean),
                ];
                const shoulder: Vec3 = [foot[0] + dx * length, foot[1] + dy * length, foot[2] + dz * length];
                mesh.taperedTube(slot, foot, shoulder, [radius, radius * 0.92], 6);
                mesh.taperedTube(
                    slot,
                    shoulder,
                    [shoulder[0] + dx * radius * 2.4, shoulder[1] + dy * radius * 2.4, shoulder[2] + dz * radius * 2.4],
                    [radius * 0.92, 0.004],
                    6,
                );
            }
        };
        context.withDetail(
            'crystalFoot',
            () => {
                // Chips of host rock and tiny crystals round the cluster's foot.
                for (let chip = context.random.integer(3, 6); chip > 0; chip--) {
                    const angle = context.random.range(0, Math.PI * 2);
                    const reach = size * context.random.range(0.35, 0.6);
                    const small = size * context.random.range(0.03, 0.07);
                    mesh.orientedBox(
                        'caveRockWet',
                        [Math.cos(angle) * reach, small * 0.4, Math.sin(angle) * reach],
                        [small * 1.4, small, small],
                        [context.random.range(-0.4, 0.4), context.random.range(0, 3), context.random.range(-0.4, 0.4)],
                        small * 0.2,
                    );
                }
            },
            true,
        );
        if (kind === 'quartz') draw(body);
        else
            addGlow(context, body, { lightPosition: [0, size * 0.7, 0], candela: 2.2 + size * 1.2 }, (slot) =>
                draw(slot),
            );
        context.addCircleCollider([0, 0], size * 0.35);
    });

/** Rails and sleepers laid along the polyline `points` at `gauge` apart, worn brown and half out of the floor, down under the water where the floor goes. */
export const addMineRails = (context: ChunkContext, points: readonly Vec2[], gauge = 0.62): void => {
    const { mesh, random } = context;
    const spacing = 0.62;
    let next = 0;
    for (let index = 0; index + 1 < points.length; index++) {
        const [a, b] = [points[index], points[index + 1]];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (length < 1e-4) continue;

        const [ux, uz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
        const [nx, nz] = [-uz, ux];
        const [from, to] = [context.groundHeight(a), context.groundHeight(b)];
        const groundAt = (along: number) => lerp(from, to, along / length);
        for (const side of [-1, 1])
            mesh.tube(
                'railIron',
                [a[0] + nx * side * gauge * 0.5, from + 0.09, a[1] + nz * side * gauge * 0.5],
                [b[0] + nx * side * gauge * 0.5, to + 0.09, b[1] + nz * side * gauge * 0.5],
                0.022,
                5,
            );
        const yaw = -Math.atan2(uz, ux);
        for (const side of [-1, 1])
            for (let joint = 3; joint < length; joint += 6) {
                const [px, pz] = [
                    a[0] + ux * joint + nx * side * gauge * 0.5,
                    a[1] + uz * joint + nz * side * gauge * 0.5,
                ];
                mesh.orientedBox('metalRust', [px, groundAt(joint) + 0.09, pz], [0.02, 0.07, 0.3], [0, yaw, 0]);
            }
        let at = next;
        for (; at < length; at += spacing) {
            if (random.chance(0.12)) continue;

            const [x, z] = [a[0] + ux * at, a[1] + uz * at];
            const ground = groundAt(at);
            const sleeperYaw = yaw + random.range(-0.05, 0.05);
            mesh.orientedBox('minePlank', [x, ground + 0.04, z], [0.12, 0.08, gauge + 0.4], [0, sleeperYaw, 0]);
            context.withDetail(
                `spikes:${x.toFixed(2)}:${z.toFixed(2)}`,
                () => {
                    for (const side of [-1, 1])
                        mesh.cylinder(
                            'railIron',
                            [x + nx * side * gauge * 0.5, z + nz * side * gauge * 0.5],
                            0.012,
                            [ground + 0.08, ground + 0.1],
                            { segments: 4 },
                        );
                },
                true,
            );
        }
        next = at - length;
    }
};

/** What a mine cart holds. */
export type CartLoad = 'ore' | 'empty' | 'spoil';

/** An ore cart on four small wheels, its tub rust-brown and dented, standing along z: heaped with rock, empty, or full of spoil. */
export const addMineCart = (context: ChunkContext, placement: PropPlacement, load: CartLoad = 'ore'): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, long] = [0.4, 0.62];
        mesh.roundedBox('railIron', [-half, 0.28, -long], [half, 0.86, long], 0.03, 1);
        mesh.box(
            'metalDark',
            [-half + 0.05, 0.4, -long + 0.05],
            [half - 0.05, 0.9, long - 0.05],
            ['bottom', 'e', 'w', 's', 'n'],
        );
        for (const z of [-long, long])
            mesh.box('metalRust', [-half - 0.02, 0.6, z - 0.03], [half + 0.02, 0.66, z + 0.03]);
        for (const x of [-0.31, 0.31])
            for (const z of [-0.4, 0.4]) {
                mesh.torus('metalDark', [x, 0.14, z], 0.13, 0.025, { axis: 'x' });
                mesh.tube('metalDark', [x - Math.sign(x) * 0.03, 0.14, z], [x - Math.sign(x) * 0.12, 0.14, z], 0.02, 5);
            }
        mesh.tube('metalDark', [0, 0.3, -long], [0, 0.34, -long - 0.22], 0.025, 5);
        mesh.torus('metalDark', [0, 0.34, -long - 0.22], 0.03, 0.008, { axis: 'z' });
        for (const x of [-half, half])
            mesh.box('metalRust', [x - 0.015, 0.3, -long * 0.9], [x + 0.015, 0.84, -long * 0.9 + 0.04]);
        for (const x of [-0.31, 0.31]) mesh.box('metalDark', [x - 0.03, 0.2, -0.45], [x + 0.03, 0.28, 0.45]);
        context.withDetail(
            'rivets',
            () => {
                for (const z of [-0.45, -0.15, 0.15, 0.45])
                    for (const side of [-1, 1]) mesh.sphere('metalRust', [side * (half + 0.012), 0.74, z], 0.012, 4);
            },
            true,
        );
        if (load === 'ore')
            for (let rock = random.integer(5, 9); rock > 0; rock--) {
                const [rx, rz] = [random.range(-0.28, 0.28), random.range(-0.5, 0.5)];
                const r = random.range(0.08, 0.17);
                mesh.ellipsoid('caveRock', [rx, 0.9 + r * 0.3, rz], [r, r * 0.8, r], [0, 1, 0], random.range(0, 3), 6);
            }
        else if (load === 'spoil') mesh.ellipsoid('caveSand', [0, 0.9, 0], [0.34, 0.14, 0.55], [0, 1, 0], 0, 8);
        context.addBoxCollider({ x0: -half - 0.05, z0: -long - 0.05, x1: half + 0.05, z1: long + 0.05 });
    });

/** The shape a prop of timber has been left in. */
export type TimberState = 'sound' | 'leaning' | 'broken';

/** A set of mine timbers across a passage, along x: two posts and a cap, sound, leaning or snapped. */
export const addMineTimber = (
    context: ChunkContext,
    placement: PropPlacement,
    width: number,
    height: number,
    state: TimberState = 'sound',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const lean = state === 'leaning' ? random.range(0.08, 0.2) : 0;
        for (const side of [-1, 1]) {
            const top = state === 'broken' && side > 0 ? height * random.range(0.35, 0.6) : height;
            mesh.taperedTube('minePlank', [side * half, -0.1, 0], [side * (half - lean), top, 0], [0.075, 0.07], 6);
            context.addCircleCollider([side * half, 0], 0.09);
        }
        if (state === 'broken') {
            mesh.orientedBox(
                'minePlank',
                [-half * 0.2, height - 0.05, 0],
                [width * 0.85, 0.14, 0.16],
                [0, 0, random.range(0.2, 0.4)],
            );
            mesh.box('minePlank', [half * 0.6, 0.1, -0.08], [half * 0.9 + 0.5, 0.2, 0.08]);
        } else mesh.box('minePlank', [-half - 0.2, height - 0.1, -0.09], [half + 0.2 - lean, height + 0.04, 0.09]);
        for (const side of [-1, 1])
            mesh.box('minePlank', [side * half - 0.1, -0.01, -0.1], [side * half + 0.1, 0.03, 0.1]);
        if (state !== 'broken')
            for (const side of [-1, 1])
                mesh.box(
                    'railIron',
                    [side * (half - lean) - 0.02, height - 0.14, -0.1],
                    [side * (half - lean) + 0.02, height - 0.1, 0.1],
                );
        if (state !== 'broken') {
            for (const side of [-1, 1])
                mesh.tube(
                    'minePlank',
                    [side * half, height - 0.55, 0.06],
                    [side * (half - 0.45), height - 0.08, 0.06],
                    0.04,
                    5,
                );
        }
    });

/** A pick and a shovel left leaning on whatever is near, head down in the dust. */
export const addLeaningTools = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.tube('minePlank', [0, 0.02, 0], [0.08, 1.05, -0.38], 0.02, 5);
        mesh.box('railIron', [-0.18, 1.0, -0.4], [0.3, 1.06, -0.36]);
        mesh.tube('minePlank', [0.28, 0.02, 0.05], [0.34, 1.0, -0.38], 0.02, 5);
        mesh.box('metalRust', [0.27, 0.02, 0.0], [0.4, 0.3, 0.08]);
        mesh.taperedTube('railIron', [-0.18, 1.03, -0.38], [-0.34, 0.98, -0.38], [0.025, 0.004], 4);
        mesh.taperedTube('railIron', [0.3, 1.03, -0.38], [0.44, 1.0, -0.38], [0.025, 0.004], 4);
        mesh.box('metalDark', [0.26, 0.28, -0.01], [0.41, 0.31, 0.09]);
    });

/**
 * A ladder up a wall, `height` high: of old wood, or of rope with wooden rungs, its foot on the ground and
 * its top leaning back against what is behind it (-z). Iron pitons hold its head, and now and then a plank
 * platform is wedged there.
 */
export const addLadder = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    kind: 'wood' | 'rope' = 'wood',
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const lean = kind === 'rope' ? 0 : height * 0.1;
        const rails = kind === 'rope' ? 'rope' : 'plankOld';
        const [wide, pull] = [0.24, kind === 'rope' ? 0.02 : 0.025];
        for (const side of [-1, 1]) {
            const [foot, top]: [Vec3, Vec3] =
                kind === 'rope'
                    ? [
                          [side * wide, 0.3, -0.02],
                          [side * wide, height, -0.02],
                      ]
                    : [
                          [side * wide, 0, 0],
                          [side * wide, height, -lean],
                      ];
            mesh.tube(rails, foot, top, pull, 5);
        }
        drawLadderRungs(context, kind, height, wide, lean);
        drawLadderHead(context, height, wide, lean);
        if (kind === 'wood') context.addBoxCollider({ x0: -wide - 0.05, z0: -0.15, x1: wide + 0.05, z1: 0.1 });
    });

/** The rungs of a ladder, now and then one missing, each pinned to the rails with a bead. */
const drawLadderRungs = (
    context: ChunkContext,
    kind: 'wood' | 'rope',
    height: number,
    wide: number,
    lean: number,
): void => {
    const { mesh, random } = context;
    const rungs = Math.floor(height / 0.32);
    for (let rung = 1; rung <= rungs; rung++) {
        if (random.chance(0.07)) continue;

        const t = rung / (rungs + 0.5);
        mesh.tube('plankOld', [-wide, height * t, -lean * t], [wide, height * t, -lean * t], 0.022, 5);
        for (const side of [-1, 1])
            mesh.sphere(
                kind === 'rope' ? 'rope' : 'railIron',
                [side * wide, height * t, -lean * t + 0.02],
                kind === 'rope' ? 0.03 : 0.012,
                5,
            );
    }
};

/** The head of a ladder: iron hooks over the rock behind it and, now and then, a plank platform wedged there. */
const drawLadderHead = (context: ChunkContext, height: number, wide: number, lean: number): void => {
    const { mesh, random } = context;
    for (const side of [-1, 1]) {
        const top: Vec3 = [side * wide, height - 0.05, -lean - 0.02];
        mesh.tube('railIron', top, [top[0], top[1], top[2] - 0.2], 0.014, 4);
        mesh.torus('railIron', [top[0], top[1], top[2] - 0.02], 0.045, 0.01, { axis: 'z' });
    }
    if (random.chance(0.35)) {
        const y = height - 0.1;
        mesh.box('plankOld', [-0.45, y, -lean - 1.0], [0.45, y + 0.06, -lean + 0.05]);
        mesh.tube('plankOld', [-0.4, y, -lean - 0.9], [-0.4, y - 0.6, -lean - 0.15], 0.03, 4);
    }
};

/** Iron pitons driven into a wall with a loop of rope hanging from the highest, in a line up from `foot`. */
export const addPitons = (context: ChunkContext, foot: Vec3, facing: Vec3, count: number): void => {
    const { mesh, random } = context;
    let last: Vec3 = foot;
    for (let piton = 0; piton < count; piton++) {
        const at: Vec3 = [
            foot[0] + random.range(-0.15, 0.15),
            foot[1] + piton * random.range(0.5, 0.9),
            foot[2] + random.range(-0.15, 0.15),
        ];
        mesh.tube('railIron', at, [at[0] + facing[0] * 0.12, at[1], at[2] + facing[2] * 0.12], 0.012, 4);
        mesh.torus('railIron', [at[0] + facing[0] * 0.13, at[1], at[2] + facing[2] * 0.13], 0.03, 0.007, {
            axis: Math.abs(facing[0]) > Math.abs(facing[2]) ? 'x' : 'z',
        });
        mesh.box('metalRust', [at[0] - 0.03, at[1] - 0.012, at[2] - 0.03], [at[0] + 0.03, at[1] + 0.012, at[2] + 0.03]);
        last = at;
    }
    mesh.tube(
        'rope',
        [last[0] + facing[0] * 0.13, last[1], last[2] + facing[2] * 0.13],
        [last[0] + facing[0] * 0.2, last[1] - 2.2, last[2] + facing[2] * 0.2],
        0.018,
        4,
    );
};

/** A hoodoo: a tall spire of soft rock eaten thin at its waist, carrying a cap of harder stone that has not yet fallen. */
export const addHoodoo = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    radius: number,
    material: MaterialKey = 'canyonRock',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [r, h] = [Math.round(radius * 20) / 20, Math.round(height * 10) / 10];
        const pinch = random.range(0.45, 0.62);
        mesh.lathe(
            material,
            [0, -0.1, 0],
            [
                [r * 1.5, 0],
                [r * 1.15, h * 0.16],
                [r * 0.85, h * 0.34],
                [r * pinch, h * 0.55],
                [r * (pinch + 0.12), h * 0.7],
                [r * 0.9, h * 0.78],
                [r * 0.92, h * 0.8],
            ],
            10,
        );
        addRockBlob(
            context,
            [random.range(-0.05, 0.05), h * 0.86, random.range(-0.05, 0.05)],
            [r * random.range(1.25, 1.6), h * 0.08, r * random.range(1.2, 1.5)],
            random.chance(0.5) ? 'canyonRockPale' : material,
            0.12,
        );
        context.withDetail('hoodooBands', () => {
            // Hard beds standing out of the soft spire as ridges, and talus at its foot.
            for (const [rise, radius] of [
                [0.22, 1.02],
                [0.4, 0.82],
                [0.64, pinch + 0.1],
            ])
                mesh.torus(material, [0, h * rise, 0], r * radius, h * 0.012 + 0.015, { axis: 'y' });
        });
        scatterTalus(context, material, r);
        context.addCircleCollider([0, 0], r * 1.1);
    });

/**
 * How a keel of rock is bedded, from its foot to its crest: how far up each bed starts, as a share of the height, and
 * how far out it stands, as a share of the width at that place. The wind has eaten its foot back.
 */
const keelBeds: readonly Vec2[] = [
    [0, 0.78],
    [0.12, 0.6],
    [0.2, 0.94],
    [0.36, 1],
    [0.4, 0.84],
    [0.6, 0.86],
    [0.64, 0.66],
    [0.84, 0.5],
    [0.88, 0.32],
    [1, 0],
];

/** How wide and how high a keel stands `t` of the way from its prow to its tail, as shares of its greatest. */
const keelAt = (t: number): { width: number; height: number } => ({
    width: Math.min(1, (t / 0.22) ** 0.6) * (1 - Math.max(0, (t - 0.22) / 0.78) ** 1.5),
    height: Math.min(1, 0.5 + (t / 0.16) * 0.5) * (1 - 0.88 * Math.max(0, (t - 0.16) / 0.84) ** 1.35),
});

/**
 * A yardang: a keel of rock the wind has carved, high and blunt at its prow, which lies towards -x, and running out
 * into the sand behind, its beds standing out of its flanks in ledges. `foot` is how far it goes on below the ground.
 */
export const addWindKeel = (
    context: ChunkContext,
    placement: PropPlacement,
    [length, height, halfWidth]: Vec3,
    material: MaterialKey,
    foot = 1.2,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [sections, seed] = [18, random.integer(0, 2 ** 30)];
        const corner = (section: number, bed: number, side: number): Vec3 => {
            const t = section / sections;
            const [rise, out] = keelBeds[bed];
            const { width, height: crest } = keelAt(t);
            // The two sides of a bed's edge move together, so its ledges run unbroken along the flank.
            const gnaw = 1 + 0.2 * (hashUnit(seed, section, Math.ceil(bed / 2), side) - 0.5);
            const y = bed === 0 ? -foot : rise * crest * height * (1 + 0.05 * (hashUnit(seed, section, bed) - 0.5));
            return [(t - 0.5) * length, y, side * width * out * gnaw * halfWidth];
        };
        for (let bed = 0; bed + 1 < keelBeds.length; bed++)
            for (const side of [-1, 1]) {
                const positions: number[] = [];
                const index: number[] = [];
                for (let section = 0; section <= sections; section++) {
                    positions.push(...corner(section, bed, side), ...corner(section, bed + 1, side));
                    if (section === sections) continue;

                    const [low, high, nextLow, nextHigh] = [0, 1, 2, 3].map((offset) => section * 2 + offset);
                    if (side > 0) index.push(low, nextLow, nextHigh, low, nextHigh, high);
                    else index.push(low, nextHigh, nextLow, low, high, nextHigh);
                }
                const strip = new BufferGeometry();
                strip.setAttribute('position', new Float32BufferAttribute(positions, 3));
                strip.setIndex(index);
                strip.computeVertexNormals();
                mesh.geometry(material, strip, new Matrix4(), 'planar');
            }
        const outline = [0, 0.06, 0.22, 0.5, 0.8, 1].map(
            (t): Vec2 => [(t - 0.5) * length, keelAt(t).width * halfWidth],
        );
        context.addPolygonCollider([...outline, ...outline.map(([x, z]): Vec2 => [x, -z]).reverse()]);
    });

/** Rubble shed from a spire of soft rock: small fragments strewn round its foot, `radius` metres out. */
const scatterTalus = (context: ChunkContext, material: MaterialKey, radius: number): void =>
    context.withDetail('talus', () => {
        const { random } = context;
        for (let piece = random.integer(3, 6); piece > 0; piece--) {
            const angle = random.range(0, Math.PI * 2);
            const small = radius * random.range(0.1, 0.22);
            const reach = radius * random.range(1.5, 2.4);
            addRockBlob(
                context,
                [Math.cos(angle) * reach, small * 0.2, Math.sin(angle) * reach],
                [small, small * 0.7, small * 0.9],
                material,
                0.3,
                1,
            );
        }
    });

/** A boulder balanced on a pillar far too thin for it, as only a dream could leave it. */
export const addBalancedRock = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'canyonRock',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const r = height * 0.22;
        mesh.taperedTube(material, [0, -0.1, 0], [random.range(-0.05, 0.05), height * 0.62, 0], [r * 0.5, r * 0.2], 7);
        addRockBlob(context, [0, height * 0.62 + r * 0.8, 0], [r * 1.4, r, r * 1.3], material, 0.16);
        mesh.torus(material, [0, height * 0.3, 0], r * 0.46, 0.02, { axis: 'y' });
        scatterTalus(context, material, r * 0.8);
        context.addCircleCollider([0, 0], r * 0.55);
    });

/** The skull of a beast long gone from the place, bleached and cracked, horns out: a ram's or a steer's. */
export const addAnimalSkull = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const ram = random.chance(0.5);
        mesh.weighing(ram ? 441.39 : 226.87, () => drawBeastSkull(mesh, 'bleachedWood', ram ? 'ram' : 'steer'));
    });

/** Logs and branches the flood left jammed one against another, bleached, forked and lashed together by silt. */
export const addDriftwoodJam = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        for (let log = random.integer(3, 6); log > 0; log--) {
            const heading = random.range(0, Math.PI);
            const length = random.range(1, 2.3);
            const [dx, dz] = [Math.cos(heading) * length * 0.5, Math.sin(heading) * length * 0.5];
            const [x, y, z] = [random.range(-0.4, 0.4), random.range(0.1, 0.5), random.range(-0.4, 0.4)];
            addDeadBranch(context, [x - dx, y, z - dz], [x + dx, y + random.range(0.1, 0.5), z + dz]);
        }
        context.withDetail('silt', () => {
            const { mesh, random } = context;
            mesh.ellipsoid('canyonSand', [0, 0, 0], [0.8, 0.06, 0.6], [0, 1, 0], random.range(0, 3), 9);
            for (let strand = random.integer(3, 6); strand > 0; strand--)
                mesh.tube(
                    'rope',
                    [random.range(-0.5, 0.5), 0.2, random.range(-0.4, 0.4)],
                    [random.range(-0.5, 0.5), 0.35, random.range(-0.4, 0.4)],
                    0.01,
                    3,
                );
        });
        context.addCircleCollider([0, 0], 0.7);
    });

/**
 * A slab of painted stone let into the face of a wall at `point` facing `normal`: ochre and chalk marks,
 * dots in rows, hands, wavering lines, rings. Never a letter. The slab is thick, so it sits flush however
 * the wall beneath it leans.
 */
export const addPictographPanel = (context: ChunkContext, point: Vec3, normal: Vec3, [width, height]: Vec2): void => {
    const yaw = Math.atan2(normal[0], normal[2]);
    context.mesh.orientedBox(
        'pictograph',
        [point[0] - normal[0] * 0.22, point[1] + height / 2, point[2] - normal[2] * 0.22],
        [width, height, 0.5],
        [0, yaw, 0],
        0.02,
    );
    context.withDetail(
        'pictographRim',
        () => {
            // A pale rim of scraped rock round the panel, and chalk dust under it.
            const centre: Vec3 = [point[0] + normal[0] * 0.004, point[1] + height / 2, point[2] + normal[2] * 0.004];
            context.mesh.orientedBox('canyonRockPale', centre, [width + 0.1, height + 0.1, 0.02], [0, yaw, 0], 0.01);
            context.mesh.ellipsoid(
                'canyonRockPale',
                [point[0] + normal[0] * 0.1, point[1] + 0.02, point[2] + normal[2] * 0.1],
                [width * 0.4, 0.02, 0.1],
                [0, 1, 0],
                yaw,
                6,
            );
        },
        true,
    );
};

/** The moss patches, hanging strands and arching ferns of a seep garden. */
const drawSeepGrowth = (context: ChunkContext, point: Vec3, normal: Vec3, size: number): void => {
    const { mesh, random } = context;
    const [along, across] = wallBasis(normal);
    for (let patch = random.integer(4, 7); patch > 0; patch--) {
        const [u, v] = [random.range(-1, 1) * size * 0.7, random.range(-0.2, 1.2) * size * 0.5];
        const radius = size * random.range(0.2, 0.45);
        mesh.ellipsoid(
            'seepMoss',
            [
                point[0] + along[0] * u + across[0] * v + normal[0] * 0.03,
                point[1] + along[1] * u + across[1] * v + normal[1] * 0.03,
                point[2] + along[2] * u + across[2] * v + normal[2] * 0.03,
            ],
            [radius, 0.06, radius * random.range(0.6, 1)],
            normal,
            random.range(0, Math.PI),
            7,
        );
    }
    for (let strand = random.integer(5, 9); strand > 0; strand--) {
        const u = random.range(-1, 1) * size * 0.7;
        const top: Vec3 = [
            point[0] + along[0] * u + normal[0] * 0.05,
            point[1] + random.range(0.1, 0.5),
            point[2] + along[2] * u + normal[2] * 0.05,
        ];
        const drop = random.range(0.5, 1.6);
        mesh.taperedTube(
            'seepMoss',
            top,
            [top[0] + normal[0] * 0.12, top[1] - drop, top[2] + normal[2] * 0.12],
            [0.012, 0.004],
            4,
        );
    }
    for (let frond = random.integer(2, 4); frond > 0; frond--) {
        const u = random.range(-1, 1) * size * 0.6;
        const root: Vec3 = [
            point[0] + along[0] * u + normal[0] * 0.05,
            point[1] + random.range(0, 0.4),
            point[2] + along[2] * u + normal[2] * 0.05,
        ];
        for (let blade = 0; blade < 5; blade++) {
            const spread = (blade - 2) * 0.35;
            const tip: Vec3 = [
                root[0] + normal[0] * random.range(0.25, 0.5) + along[0] * Math.sin(spread) * 0.3,
                root[1] + random.range(0.05, 0.3),
                root[2] + normal[2] * random.range(0.25, 0.5) + along[2] * Math.sin(spread) * 0.3,
            ];
            mesh.taperedTube('seepMoss', root, tip, [0.015, 0.003], 4);
        }
    }
};

/**
 * A hanging garden on a wet wall: wet green moss in patches, ferns arching out of it and strands of root
 * and trailing plant hanging down the rock from `point`, facing `normal`.
 */
export const addSeepGarden = (context: ChunkContext, point: Vec3, normal: Vec3, size: number): void => {
    const { mesh } = context;
    context.addEmitter('spout', point);
    const [along] = wallBasis(normal);
    drawSeepGrowth(context, point, normal, size);
    context.withDetail(
        `seep:${point.map((value) => value.toFixed(2)).join(':')}`,
        () => {
            // Water beads at the ends of the trailing strands, and a pale mineral crust where the seep dries.
            for (let bead = context.random.integer(4, 8); bead > 0; bead--) {
                const u = context.random.range(-1, 1) * size * 0.7;
                mesh.sphere(
                    'flowstone',
                    [
                        point[0] + along[0] * u + normal[0] * 0.08,
                        point[1] + context.random.range(-0.8, 0.3),
                        point[2] + along[2] * u + normal[2] * 0.08,
                    ],
                    0.01,
                    4,
                );
            }
            for (let crust = 0; crust < 3; crust++) {
                const u = context.random.range(-1, 1) * size * 0.6;
                mesh.ellipsoid(
                    'flowstone',
                    [
                        point[0] + along[0] * u + normal[0] * 0.02,
                        point[1] + context.random.range(0, 0.3),
                        point[2] + along[2] * u + normal[2] * 0.02,
                    ],
                    [size * 0.12, 0.012, size * 0.08],
                    normal,
                    context.random.range(0, 3),
                    6,
                );
            }
        },
        true,
    );
};

/**
 * Flowstone poured down a wall at `point` facing `normal`: sheets that overlap and run together, each
 * smaller than the one above, the lowest dripping off in a point.
 */
export const addFlowstoneDrape = (context: ChunkContext, point: Vec3, normal: Vec3, size: number): void => {
    const { mesh, random } = context;
    const [along] = wallBasis(normal);
    let [radius, y] = [size * 0.5, point[1]];
    const sway = random.range(-0.2, 0.2);
    for (let sheet = 0; sheet < 4; sheet++) {
        mesh.ellipsoid(
            'flowstone',
            [
                point[0] + along[0] * sway * sheet + normal[0] * 0.02,
                y,
                point[2] + along[2] * sway * sheet + normal[2] * 0.02,
            ],
            [radius, radius * 1.4, radius * 0.4],
            [normal[0] * 0.4, 1, normal[2] * 0.4],
            0,
            8,
        );
        radius *= 0.72;
        y -= radius * 1.6;
    }
    mesh.taperedTube(
        'flowstone',
        [point[0], y + 0.2, point[2]],
        [point[0] + normal[0] * 0.05, y - 0.3, point[2] + normal[2] * 0.05],
        [0.07, 0.01],
        6,
    );
    context.withDetail(
        `drape:${point.map((value) => value.toFixed(2)).join(':')}`,
        () => {
            // Ribs of finer flowstone running down the sheets, and a lip of calcite along the lowest.
            for (const rib of [-0.6, -0.2, 0.25, 0.65]) {
                const top: Vec3 = [
                    point[0] + along[0] * rib * size * 0.5 + normal[0] * 0.07,
                    point[1] + 0.1,
                    point[2] + along[2] * rib * size * 0.5 + normal[2] * 0.07,
                ];
                context.mesh.taperedTube('flowstone', top, [top[0], y + 0.15, top[2]], [0.02, 0.006], 4);
            }
        },
        true,
    );
};

/**
 * A rimstone pool: a basin of water held by a low, rounded wall of flowstone that the water built, its
 * edge scalloped. It stops the player at its rim, which stands `rim` high.
 */
export const addRimstonePool = (context: ChunkContext, center: Vec2, radii: Vec2, rim = 0.3, turn = 0): void => {
    const { mesh } = context;
    context.addEmitter('spout', [center[0], rim, center[1]]);
    const outline = ragged(context, center, radii, { turn, rough: 0.1, corners: 14 });
    mesh.wall('flowstone', outline, [-0.05, rim], 1, { closed: true, smooth: true });
    mesh.wall('flowstone', outline, [-0.05, rim], -1, { closed: true, smooth: true });
    mesh.polygon('caveWater', outline, rim - 0.06, 'up');
    outline.forEach((point, index) => {
        const next = outline[(index + 1) % outline.length];
        mesh.tube('flowstone', [point[0], rim, point[1]], [next[0], rim, next[1]], 0.06, 6);
        context.addSegmentCollider(point, next, 0.12);
    });
    context.withDetail(
        `rimstone:${center[0].toFixed(2)}:${center[1].toFixed(2)}`,
        () => {
            // Cave pearls on the pool's floor, and a scalloped second step of flowstone at the outer foot.
            for (let pearl = context.random.integer(5, 9); pearl > 0; pearl--) {
                const angle = context.random.range(0, Math.PI * 2);
                const reach = context.random.range(0.1, 0.7);
                mesh.sphere(
                    'flowstone',
                    [
                        center[0] + Math.cos(angle) * radii[0] * reach,
                        rim - 0.05,
                        center[1] + Math.sin(angle) * radii[1] * reach,
                    ],
                    0.025,
                    5,
                );
            }
            outline.forEach((point) =>
                mesh.ellipsoid(
                    'flowstone',
                    [point[0] + (point[0] - center[0]) * 0.06, 0, point[1] + (point[1] - center[1]) * 0.06],
                    [0.14, 0.04, 0.14],
                    [0, 1, 0],
                    0,
                    5,
                ),
            );
        },
        true,
    );
};

/** A spray of soda straws: thin hollow tubes of dripstone hanging from the roof at `top` in a cluster. */
export const addSodaStraws = (context: ChunkContext, [x, z]: Vec2, top: number, count: number): void => {
    const { mesh, random } = context;
    for (let straw = 0; straw < count; straw++) {
        const [sx, sz] = [x + random.range(-0.35, 0.35), z + random.range(-0.35, 0.35)];
        const length = random.range(0.3, 1.4);
        mesh.taperedTube(
            'dripstone',
            [sx, top, sz],
            [sx + random.range(-0.03, 0.03), top - length, sz],
            [0.018, 0.006],
            5,
        );
        mesh.sphere('flowstone', [sx, top - length - 0.012, sz], 0.007, 4);
    }
};

/** Bats hanging in a huddle from `point`, `count` of them, folded in their wings and dark. */
export const addBatRoost = (context: ChunkContext, point: Vec3, count: number): void => {
    const { mesh, random } = context;
    context.addEmitter('bats', point);
    for (let bat = 0; bat < count; bat++) {
        const at: Vec3 = [
            point[0] + random.range(-0.3, 0.3),
            point[1] - random.range(0, 0.35),
            point[2] + random.range(-0.3, 0.3),
        ];
        mesh.ellipsoid('darkPaint', at, [0.035, 0.09, 0.035], [0, 1, 0], 0, 5);
        mesh.ellipsoid('rubber', [at[0], at[1] + 0.07, at[2]], [0.025, 0.03, 0.025], [0, 1, 0], 0, 4);
        for (const side of [-1, 1])
            mesh.ellipsoid(
                'darkPaint',
                [at[0] + side * 0.03, at[1] + 0.01, at[2]],
                [0.012, 0.075, 0.03],
                [0, 1, 0],
                0,
                4,
            );
        mesh.sphere('rubber', [at[0] + 0.012, at[1] + 0.105, at[2] + 0.01], 0.008, 3);
    }
};

/** A low mound of droppings and dust under a roost, `radius` across, with the bones of the small things that fell. */
export const addGuanoMound = (context: ChunkContext, placement: PropPlacement, radius: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.ellipsoid(
            'guano',
            [0, 0, 0],
            [radius, random.range(0.12, 0.3), radius * random.range(0.7, 1)],
            [0, 1, 0],
            random.range(0, 3),
            9,
        );
        for (let bone = random.integer(1, 4); bone > 0; bone--) {
            const [x, z] = [random.range(-radius, radius) * 0.7, random.range(-radius, radius) * 0.7];
            mesh.tube(
                'bleachedWood',
                [x, 0.18, z],
                [x + random.range(-0.1, 0.1), 0.2, z + random.range(0.05, 0.15)],
                0.007,
                4,
            );
        }
        context.withDetail(
            'guanoCrust',
            () => {
                for (let pellet = context.random.integer(6, 12); pellet > 0; pellet--) {
                    const angle = context.random.range(0, Math.PI * 2);
                    const reach = radius * context.random.range(0.9, 1.4);
                    mesh.ellipsoid(
                        'guano',
                        [Math.cos(angle) * reach, 0.01, Math.sin(angle) * reach],
                        [0.03, 0.015, 0.022],
                        [0, 1, 0],
                        angle,
                        4,
                    );
                }
                mesh.sphere(
                    'bleachedWood',
                    [context.random.range(-radius, radius) * 0.5, 0.2, context.random.range(-radius, radius) * 0.5],
                    0.03,
                    5,
                );
            },
            true,
        );
    });

/** A rowing boat's hull from its stern to its bow: how far along, half its breadth and the height at the gunwale, and the same at the keel. */
const boatStations: readonly { z: number; beam: number; sheer: number; floor: number; keel: number }[] = [
    { z: -1.3, beam: 0.42, sheer: 0.5, floor: 0.24, keel: 0.1 },
    { z: -0.7, beam: 0.58, sheer: 0.44, floor: 0.34, keel: 0.03 },
    { z: 0, beam: 0.64, sheer: 0.42, floor: 0.36, keel: 0.02 },
    { z: 0.7, beam: 0.55, sheer: 0.45, floor: 0.26, keel: 0.04 },
    { z: 1.2, beam: 0.31, sheer: 0.53, floor: 0.1, keel: 0.12 },
    { z: 1.55, beam: 0.02, sheer: 0.64, floor: 0.01, keel: 0.3 },
];

/** The boat's planking: two strakes a side, bellied out, seen from within and without. */
const addHull = ({ mesh }: ChunkContext, planks: MaterialKey): void => {
    const rib = (index: number, side: number): Vec3[] => {
        const { z, beam, sheer, floor, keel } = boatStations[index];
        return [
            [side * floor, keel, z],
            [side * lerp(floor, beam, 0.78), lerp(keel, sheer, 0.45), z],
            [side * beam, sheer, z],
        ];
    };
    for (const side of [-1, 1])
        for (let station = 0; station + 1 < boatStations.length; station++) {
            const [aft, fore] = [rib(station, side), rib(station + 1, side)];
            for (const strake of [0, 1])
                for (const facing of [1, -1]) {
                    const normal: Vec3 = [side * facing * 0.86, (strake ? -0.2 : -0.5) * facing, 0];
                    mesh.smoothQuad(
                        planks,
                        [aft[strake], fore[strake], fore[strake + 1], aft[strake + 1]],
                        [normal, normal, normal, normal],
                    );
                }
            mesh.tube(planks, aft[2], fore[2], 0.028, 5);
        }
    const stern = boatStations[0];
    mesh.box(planks, [-stern.floor, stern.keel, stern.z - 0.02], [stern.floor, stern.sheer, stern.z + 0.02]);
    for (const side of [-1, 1])
        mesh.orientedBox(planks, [side * 0.3, 0.33, stern.z], [0.16, 0.34, 0.036], [0, 0, side * -0.42]);
};

/** A rowing boat, bow to +z, its oars shipped: drawn up on a shore, or afloat on still water with a lantern lit in its bow. */
export const addRowBoat = (context: ChunkContext, placement: PropPlacement, lantern = false): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const planks = random.pick(['minePlank', 'plankOld'] as const);
        addHull(context, planks);
        mesh.box(planks, [-0.3, 0.08, -1.2], [0.3, 0.12, 0.9]);
        for (const [z, half] of [
            [-0.95, 0.47],
            [-0.1, 0.58],
            [0.65, 0.5],
        ])
            mesh.box(planks, [-half, 0.32, z - 0.12], [half, 0.36, z + 0.12]);
        for (const side of [-1, 1]) {
            mesh.tube(planks, [side * 0.18, 0.4, -0.9], [side * 0.34, 0.44, 0.95], 0.02, 5);
            mesh.box(planks, [side * 0.18 - 0.05, 0.385, -1.25], [side * 0.18 + 0.05, 0.41, -0.85]);
            mesh.torus('metalDark', [side * 0.62, 0.46, 0.1], 0.03, 0.007, { axis: 'y' });
        }
        if (lantern) {
            mesh.box('metalDark', [-0.06, 0.46, 1.06], [0.06, 0.49, 1.18]);
            mesh.box('metalDark', [-0.06, 0.66, 1.06], [0.06, 0.69, 1.18]);
            mesh.torus('metalDark', [0, 0.73, 1.12], 0.04, 0.006, { axis: 'z' });
            addGlow(context, 'workLamp', { lightPosition: [0, 1.1, 1.05], candela: 16 }, (slot) =>
                mesh.box(slot, [-0.045, 0.49, 1.075], [0.045, 0.66, 1.165]),
            );
        }
        context.addBoxCollider({ x0: -0.6, z0: -1.3, x1: 0.6, z1: 1.4 });
    });

/** A flat stepping stone standing a hand above the water, wide enough for a foot. */
export const addSteppingSlab = (context: ChunkContext, [x, z]: Vec2, radius: number): void => {
    const [rx, rz] = [radius * context.random.range(0.8, 1.1), radius * context.random.range(0.7, 1)];
    context.mesh.ellipsoid(
        'caveRockWet',
        [x, worldConfig.waterLevel + 0.02, z],
        [rx, 0.09, rz],
        [0, 1, 0],
        context.random.range(0, 3),
        8,
    );
    context.withDetail(
        `slab:${x.toFixed(2)}:${z.toFixed(2)}`,
        () => {
            // A skin of green weed at one side, and a pale chipped edge.
            context.mesh.ellipsoid(
                'seepMoss',
                [x + rx * 0.35, worldConfig.waterLevel + 0.1, z],
                [rx * 0.35, 0.012, rz * 0.4],
                [0, 1, 0],
                context.random.range(0, 3),
                6,
            );
            context.mesh.ellipsoid(
                'flowstone',
                [x - rx * 0.3, worldConfig.waterLevel + 0.095, z + rz * 0.3],
                [rx * 0.25, 0.01, rz * 0.2],
                [0, 1, 0],
                context.random.range(0, 3),
                6,
            );
        },
        true,
    );
};
