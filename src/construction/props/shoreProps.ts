import { boardHolds, holdsOut } from '../../design/shoreGives';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp2 } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { lerp3, onCircle } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { flickeringLight, type LightBehavior, steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addPaintedDoor, doorwayOnFace } from '../elements/paintedDoors';
import type { MeshBatcher } from '../MeshBatcher';
import { capsule, displace, ellipsoid, type Solid, smoothUnion, subtract, valueNoise } from '../sculpt/sdf';
import { drawCurio } from './curios';
import { addChandelier } from './grandProps';

/**
 * What people built out in the water, and what the water came up over: a fort on legs, an outfall, a tenement, a
 * bandstand, a hotel's corridor, a stair down into it all, and a cave the sea made for itself.
 */

/** Half the width of a fort's house, how high it stands from its floor to its roof, and how far its legs are splayed. */
const fort = { half: 3.1, high: 4.2, splay: 4.9, leg: 0.5 } as const;

/** The house of a fort: plates of rusting iron, a band of windows round it with one lamp lit, and a railing round its roof. */
const drawFortHouse = (context: ChunkContext, floor: number): void => {
    const { mesh, random } = context;
    const { half, high } = fort;
    const outline = (reach: number): Vec2[] => {
        const cut = reach * 0.42;
        return [
            [cut, -reach],
            [reach, -cut],
            [reach, cut],
            [cut, reach],
            [-cut, reach],
            [-reach, cut],
            [-reach, -cut],
            [-cut, -reach],
        ];
    };
    const [walls, deck] = [outline(half), outline(half + 0.75)];
    const lit = random.integer(0, 7);
    const band = (from: Vec2, to: Vec2, low: number, top: number, material: MaterialKey): void => {
        const normal: Vec3 = [from[0] + to[0], 0, from[1] + to[1]];
        mesh.quad(
            material,
            [
                [from[0], low, from[1]],
                [to[0], low, to[1]],
                [to[0], top, to[1]],
                [from[0], top, from[1]],
            ],
            normal,
        );
    };
    mesh.polygon('seaConcrete', deck, floor, 'up');
    mesh.polygon('seaConcrete', deck, floor - 0.45, 'down');
    mesh.polygon('wreckIron', walls, floor + high, 'up');
    walls.forEach((from, side) => {
        const to = walls[(side + 1) % walls.length];
        const [near, far] = [deck[side], deck[(side + 1) % deck.length]];
        band(near, far, floor - 0.45, floor, 'seaConcrete');
        band(from, to, floor, floor + 1.5, 'wreckIron');
        band(from, to, floor + 2.5, floor + high, 'wreckIron');
        if (side === lit)
            addGlow(
                context,
                'lampWindow',
                {
                    lightPosition: [(from[0] + to[0]) * 0.72, floor + 2, (from[1] + to[1]) * 0.72],
                    candela: 14,
                },
                (slot) =>
                    mesh.quad(
                        slot,
                        [
                            [from[0] * 0.98, floor + 1.5, from[1] * 0.98],
                            [to[0] * 0.98, floor + 1.5, to[1] * 0.98],
                            [to[0] * 0.98, floor + 2.5, to[1] * 0.98],
                            [from[0] * 0.98, floor + 2.5, from[1] * 0.98],
                        ],
                        [from[0] + to[0], 0, from[1] + to[1]],
                    ),
            );
        else band(from, to, floor + 1.5, floor + 2.5, 'darkWindow');
        for (const t of [0, 1 / 3, 2 / 3]) {
            const [x, z] = lerp2(from, to, t);
            mesh.tube('seaRust', [x, floor, z], [x, floor + high + 0.95, z], t ? 0.045 : 0.08, 5);
        }
        for (const [height, a, b] of [
            [floor + high + 0.92, from, to],
            [floor + high + 0.5, from, to],
            [floor + 0.95, near, far],
            [floor + 0.5, near, far],
        ] as const)
            if (!random.chance(0.16)) mesh.tube('seaRust', [a[0], height, a[1]], [b[0], height, b[1]], 0.028, 5);
        mesh.tube('seaRust', [near[0], floor, near[1]], [near[0], floor + 0.97, near[1]], 0.03, 5);
    });
};

/**
 * A fort in the sea: a house of iron on four splayed legs of concrete that stand on the bed, its floor `clear` metres
 * over the water, which lies `depth` over the bed. A mast leans on its roof, and a ladder hangs down as far as the
 * waves have left it. Somebody has a lamp on.
 */
export const addSeaFort = (context: ChunkContext, placement: PropPlacement, depth: number, clear: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const floor = depth + clear;
        const at = (corner: number, y: number): Vec3 => {
            const t = y / floor;
            const reach = lerp(fort.splay, fort.half * 0.78, t);
            const turn = Math.PI / 4 + (corner * Math.PI) / 2;
            return [Math.cos(turn) * reach * Math.SQRT1_2 * 1.4, y, Math.sin(turn) * reach * Math.SQRT1_2 * 1.4];
        };
        for (let corner = 0; corner < 4; corner++) {
            const foot = at(corner, 0);
            mesh.taperedTube(
                'seaConcrete',
                [foot[0], -0.8, foot[2]],
                at(corner, floor),
                [fort.leg, fort.leg * 0.8],
                14,
            );
            mesh.cylinder('seaConcrete', [foot[0], foot[2]], 1.1, [-0.8, 0.35], { segments: 14, topRadius: 0.8 });
            // A collar of weed and shell where the tide goes up and down it.
            const [low, high] = [depth - random.range(1.1, 1.6), depth + random.range(0.35, 0.6)];
            const furred = (y: number): number => fort.leg * (1 - (0.2 * y) / floor) * 1.03;
            mesh.taperedTube('tideFur', at(corner, low), at(corner, high), [furred(low), furred(high)], 14);
            context.addCircleCollider([foot[0], foot[2]], 0.95);
            for (const share of [0.3, 0.72]) {
                const y = floor * share;
                mesh.tube('seaRust', at(corner, y), at((corner + 1) % 4, y), 0.09, 6);
                if (random.chance(0.8))
                    mesh.tube('seaRust', at(corner, y), at((corner + 1) % 4, floor * (share + 0.26)), 0.05, 5);
            }
        }
        drawFortHouse(context, floor);
        const roof = floor + fort.high;
        const lean = random.range(-0.9, 0.9);
        mesh.taperedTube('seaRust', [0.6, roof, 0.4], [0.6 + lean, roof + 5, 0.4], [0.09, 0.03], 6);
        for (const share of [0.55, 0.8])
            mesh.tube(
                'seaRust',
                [0.6 + lean * share - 0.7, roof + 5 * share, 0.4],
                [0.6 + lean * share + 0.7, roof + 5 * share, 0.4],
                0.025,
                4,
            );
        const reaches = depth - random.range(0.5, 2.5);
        const side = fort.half + 0.85;
        for (const x of [-0.25, 0.25]) mesh.tube('seaRust', [x, reaches, side], [x, floor + 0.9, side], 0.03, 5);
        for (let rung = reaches + 0.2; rung < floor; rung += 0.36)
            if (!random.chance(0.12)) mesh.tube('seaRust', [-0.25, rung, side], [0.25, rung, side], 0.02, 4);
    });

/** A length of concrete pipe along z, `long` metres, its bore `radius` wide with its middle `up` over the frame's floor. */
const drawPipe = (mesh: MeshBatcher, { radius, up, long }: { radius: number; up: number; long: number }): void => {
    const [segments, wall] = [mesh.segments(28, 14), 0.32];
    const point = (index: number, reach: number, z: number): Vec3 => {
        const angle = (index / segments) * Math.PI * 2;
        return [Math.cos(angle) * reach, up + Math.sin(angle) * reach, z];
    };
    const facing = (index: number, way: 1 | -1): Vec3 => {
        const angle = (index / segments) * Math.PI * 2;
        return [Math.cos(angle) * way, Math.sin(angle) * way, 0];
    };
    const [near, far] = [-long / 2, long / 2];
    for (let index = 0; index < segments; index++) {
        for (const [reach, way] of [
            [radius, -1],
            [radius + wall, 1],
        ] as const)
            mesh.smoothQuad(
                'seaConcrete',
                [
                    point(index, reach, near),
                    point(index + 1, reach, near),
                    point(index + 1, reach, far),
                    point(index, reach, far),
                ],
                [facing(index, way), facing(index + 1, way), facing(index + 1, way), facing(index, way)],
            );
        for (const [z, way] of [
            [near, -1],
            [far, 1],
        ] as const)
            mesh.quad(
                'seaConcrete',
                [
                    point(index, radius, z),
                    point(index + 1, radius, z),
                    point(index + 1, radius + wall, z),
                    point(index, radius + wall, z),
                ],
                [0, 0, way],
            );
    }
    mesh.torus('seaConcrete', [0, up, far - 0.3], radius + wall, 0.16, { axis: 'z' });
};

/**
 * A great outfall lying along z, in two lengths that have come apart where the bed gave under them, its mouth to +z
 * and half its grating torn away. It is wide enough to walk through standing up, and one lamp in it still works.
 */
export const addOutfall = (context: ChunkContext, placement: PropPlacement, radius: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        // Sunk so its silted floor, a third of the way up the bore, lies level with the bed.
        const up = radius * 0.62;
        const half = Math.sqrt(radius ** 2 - up ** 2);
        const long = 5.6;
        const kick = random.range(0.05, 0.12) * random.pick([-1, 1]);
        for (const [z, yaw] of [
            [-long / 2 - 0.45, kick],
            [long / 2 + 0.45, 0],
        ] as const)
            mesh.withFrame({ position: [0, z], turns: 0, pose: { yaw } }, () => {
                drawPipe(mesh, { radius, up, long });
                mesh.level('seaSilt', { x0: -half, z0: -long / 2, x1: half, z1: long / 2 }, 0.03);
                for (const side of [-1, 1]) {
                    const [a, b] = [side * (half - 0.05), side * (radius + 0.3)];
                    context.addBoxCollider({ x0: Math.min(a, b), z0: -long / 2, x1: Math.max(a, b), z1: long / 2 });
                }
            });
        const mouth = long + 0.4;
        for (let bar = -4; bar <= 4; bar++) {
            const x = (bar / 4.5) * radius;
            const reach = Math.sqrt(radius ** 2 - x ** 2);
            // Whatever came out of it bent the middle bars, and took those that would have stopped it.
            if (Math.abs(x) < 1) {
                mesh.tube('seaRust', [x, up + reach, mouth], [x * 1.4, up + reach - 0.6, mouth + 0.5], 0.045, 5);
                continue;
            }
            mesh.tube('seaRust', [x, up - reach, mouth], [x, up + reach, mouth], 0.045, 5);
            context.addCircleCollider([x, mouth], 0.08);
        }
        const behavior: LightBehavior = flickeringLight;
        const lamp: Vec3 = [0, up + radius - 0.22, -long * 0.55];
        addGlow(context, 'bulbWarm', { behavior, lightPosition: [0, lamp[1] - 0.25, lamp[2]], candela: 12 }, (slot) =>
            mesh.ellipsoid(slot, lamp, [0.1, 0.08, 0.16]),
        );
        for (const z of [-0.14, 0, 0.14]) mesh.torus('seaRust', [0, lamp[1], lamp[2] + z], 0.13, 0.012, { axis: 'z' });
        context.addSight([0, 0], 3, 'dreadful');
    });

/** How a drowned tenement stands: its bays across the front and down the side, and the height of a floor. */
export type Tenement = { across: number; deep: number; floors: number; storey: number };

const bay = 1.9;

/** One wall of a tenement along x at `z`, `bays` wide, facing +z: a window to every bay of every floor but the `door`'s. */
const drawTenementWall = (
    context: ChunkContext,
    { bays, floors, storey, door }: { bays: number; floors: number; storey: number; door?: number },
): void => {
    const { mesh, random } = context;
    const [half, thick] = [(bays * bay) / 2, 0.3];
    const [sill, head] = [0.85, 2.3];
    for (let floor = 0; floor < floors; floor++) {
        const base = floor * storey;
        for (let index = 0; index < bays; index++) {
            const [x0, x1] = [-half + index * bay, -half + (index + 1) * bay];
            const [left, right] = [x0 + 0.45, x1 - 0.45];
            const isDoor = floor === 0 && index === door;
            // The top of it has begun to come down.
            if (floor === floors - 1 && random.chance(0.3)) {
                mesh.box('brickDark', [x0, base, -thick], [x1, base + random.range(0.3, 1.2), 0]);
                continue;
            }
            mesh.box('brickDark', [x0, base, -thick], [left, base + head, 0]);
            mesh.box('brickDark', [right, base, -thick], [x1, base + head, 0]);
            mesh.box('brickDark', [x0, base + head, -thick], [x1, base + storey, 0]);
            mesh.box('seaConcrete', [left - 0.1, base + head, -0.02], [right + 0.1, base + head + 0.2, 0.05]);
            if (isDoor) continue;

            mesh.box('brickDark', [left, base, -thick], [right, base + sill, 0]);
            mesh.box('seaConcrete', [left - 0.08, base + sill - 0.08, -thick], [right + 0.08, base + sill, 0.09]);
            mesh.box(
                'bleachedWood',
                [(left + right) / 2 - 0.02, base + sill, -0.2],
                [(left + right) / 2 + 0.02, base + head, -0.15],
            );
            mesh.box('bleachedWood', [left, base + 1.6, -0.2], [right, base + 1.64, -0.15]);
        }
        mesh.box('seaConcrete', [-half, base + storey - 0.12, -0.02], [half, base + storey, 0.07]);
    }
};

/**
 * The corner of a tenement the sea came up over, its front to +z: its walls stand with their windows empty, its lowest
 * floor can be walked into, and on some floor above, where nobody can get to, there is still a light in a window.
 */
export const addTenement = (context: ChunkContext, placement: PropPlacement, shape: Tenement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { across, deep, floors, storey } = shape;
        const [half, back] = [(across * bay) / 2, (deep * bay) / 2];
        const door = random.integer(0, across - 1);
        const walls = [
            { position: [0, back], turns: 0, bays: across, door },
            { position: [half, 0], turns: 1, bays: deep, door: undefined },
            { position: [0, -back], turns: 2, bays: across, door: random.integer(0, across - 1) },
            { position: [-half, 0], turns: 3, bays: deep, door: undefined },
        ] as const;
        for (const wall of walls)
            context.withFrame({ position: [...wall.position], turns: wall.turns }, () => {
                drawTenementWall(context, { bays: wall.bays, floors, storey, door: wall.door });
                const reach = (wall.bays * bay) / 2;
                const gap = wall.door === undefined ? undefined : -reach + (wall.door + 0.5) * bay;
                const runs: Vec2[] =
                    gap === undefined
                        ? [[-reach, reach]]
                        : [
                              [-reach, gap - 0.5],
                              [gap + 0.5, reach],
                          ];
                for (const [x0, x1] of runs) if (x1 > x0) context.addBoxCollider({ x0, z0: -0.3, x1, z1: 0.02 });
            });
        const [x, z] = [half - 0.3, back - 0.3];
        mesh.box('drownedPaving', [-x, -0.5, -z], [x, 0.04, z], ['bottom']);
        for (let floor = 1; floor < floors; floor++) {
            // Each floor has a hole in it, over the one below: the day comes down through the house.
            const y = floor * storey;
            const hole = -x + (0.3 + floor * 0.12) * 2 * x;
            mesh.box('seaConcrete', [-x, y - 0.22, -z], [hole, y, z]);
            mesh.box('seaConcrete', [hole + 1.8, y - 0.22, -z], [x, y, z]);
            mesh.box('seaConcrete', [hole, y - 0.22, -z], [hole + 1.8, y, -z * 0.2]);
        }
        const lit = random.integer(1, Math.max(1, floors - 2));
        const window = (random.integer(0, across - 1) + 0.5) * bay - half;
        const y = lit * storey;
        addGlow(context, 'lampWindow', { lightPosition: [window, y + 1.6, back + 0.9], candela: 18 }, (slot) =>
            mesh.box(slot, [window - 0.52, y + 0.86, back - 0.27], [window + 0.52, y + 2.29, back - 0.24]),
        );
    });

/** The bandstand's posts, how far out they stand and how high, and how much higher its crown is. */
const bandstand = { posts: 8, radius: 4.1, high: 3.9, crown: 2.3 } as const;

/**
 * The bandstand of a grand hotel, on a round floor of tiles: iron posts with brackets, and the bare ribs of a dome that
 * has lost its glass, a chandelier hanging from its crown, `lit` whatever the water thinks.
 */
export const addDrownedBandstand = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { posts, radius, high, crown } = bandstand;
        const on = (turn: number, reach: number, y: number): Vec3 => onCircle(turn, reach, y);
        mesh.cylinder('drownedStone', [0, 0], radius + 0.75, [-0.7, 0.14], { segments: 32, capped: false });
        mesh.ring('drownedStone', [0, 0], radius + 0.75, [-0.7, 0.14], 'outward');
        mesh.disc('drownedTile', [0, 0], [0, radius + 0.75], 0.14);
        context.addFloorPolygon(
            Array.from({ length: 16 }, (_, index) => on((index / 16) * Math.PI * 2, radius + 0.7, 0.14)),
        );
        const dome = (t: number): Vec2 => [
            radius * Math.cos((t * Math.PI) / 2),
            high + crown * Math.sin((t * Math.PI) / 2),
        ];
        for (let post = 0; post < posts; post++) {
            const turn = (post / posts) * Math.PI * 2;
            const next = ((post + 1) / posts) * Math.PI * 2;
            const foot = on(turn, radius, 0);
            mesh.cylinder('seaRust', [foot[0], foot[2]], 0.17, [0.1, 0.5], { segments: 10, topRadius: 0.1 });
            mesh.tube('seaRust', on(turn, radius, 0.4), on(turn, radius, high), 0.075, 8);
            context.addCircleCollider([foot[0], foot[2]], 0.16);
            mesh.tube('seaRust', on(turn, radius, high), on(next, radius, high), 0.09, 6);
            mesh.tube('seaRust', on(turn, radius, high - 0.45), on(next, radius, high - 0.45), 0.03, 5);
            for (const way of [turn + 0.14, turn - 0.14])
                mesh.tube('seaRust', on(turn, radius, high - 0.95), on(way, radius, high - 0.45), 0.028, 5);
            for (let step = 0; step < 7; step++) {
                const [[r0, y0], [r1, y1]] = [dome(step / 7), dome((step + 1) / 7)];
                mesh.tube('seaRust', on(turn, r0, y0), on(turn, r1, y1), 0.05, 5);
            }
            for (const share of [0.33, 0.66])
                if (!random.chance(0.15)) {
                    const [reach, y] = dome(share);
                    mesh.tube('seaRust', on(turn, reach, y), on(next, reach, y), 0.03, 4);
                }
            if (post % 4 !== 0 && !random.chance(0.2)) {
                for (const y of [0.45, 0.95]) mesh.tube('seaRust', on(turn, radius, y), on(next, radius, y), 0.028, 5);
                context.addSegmentCollider([foot[0], foot[2]], [on(next, radius, 0)[0], on(next, radius, 0)[2]], 0.06, {
                    top: 1,
                });
            }
        }
        mesh.sphere('seaRust', [0, high + crown + 0.1, 0], 0.26, 10);
        addChandelier(context, [0, 0], 2.75, 0.95, high + crown);
        context.addSight([0, 0], 3.4, 'wondrous');
    });

/** The rock of a sea cave: a great lump with a way through it from -z to +z that bends, a side mouth and a hole in its roof. */
const caveSolid = (radius: number, seed: number, bend: number): Solid => {
    const rock = smoothUnion(
        1.1,
        ellipsoid([0, 0.9, 0], [radius, 4.3, radius * 0.95]),
        ellipsoid([radius * 0.35, 2.2, -radius * 0.3], [radius * 0.5, 4.2, radius * 0.45]),
        ellipsoid([-radius * 0.45, 1.2, radius * 0.35], [radius * 0.5, 3.1, radius * 0.5]),
    );
    const rough = (x: number, y: number, z: number): number =>
        0.75 * valueNoise(x * 0.5 + seed, y * 0.7, z * 0.5) + 0.22 * valueNoise(x * 1.7, y * 1.3 + seed, z * 1.7);
    const reach = radius + 2;
    const way = smoothUnion(
        0.8,
        capsule([-bend, 1.15, -reach], [bend, 1.4, 0], 1.55),
        capsule([bend, 1.4, 0], [-bend * 0.4, 1.15, reach], 1.6),
        ellipsoid([bend * 0.6, 1.5, 0], [2.4, 2.1, 2.5]),
        capsule([bend * 0.6, 2, 0], [bend * 1.6, 8, -1], 0.75),
    );
    return subtract(displace(rock, rough, 1), way, 0.35);
};

/** The points along the middle of a sea cave's way through, for whatever lies down it. */
const caveWay = (radius: number, bend: number): Vec2[] => [
    [-bend, -radius],
    [0, -radius / 2],
    [bend, 0],
    [bend * 0.3, radius / 2],
    [-bend * 0.4, radius],
];

/**
 * A cave the sea has bored through a stack of `material`, `radius` metres from its middle to its foot, with a way
 * through it along z to walk and a hole in its roof. Down its floor runs a crack with fire at the bottom of it.
 */
export const addSeaCave = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey,
    radius: number,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const seed = random.integer(0, 40);
        const bend = random.pick([-1, 1]) * 0.9;
        mesh.sculpture(material, `sea cave:${radius}:${seed}:${bend}`, 0.34, () => caveSolid(radius, seed, bend));
        const way = caveWay(radius, bend);
        // Stood on by nobody: a wall of stones either side of the way, as thick as the rock is there.
        for (const side of [-1, 1])
            for (let index = 0; index + 1 < way.length; index++)
                for (const t of [0, 0.5]) {
                    const z = lerp(way[index][1], way[index + 1][1], t);
                    const middle = lerp(way[index][0], way[index + 1][0], t);
                    const out = Math.sqrt(Math.max(0, 1 - (z / radius) ** 2)) * radius;
                    const [near, far] = [
                        Math.abs(z) < 1.6 ? 2.2 : 1.45,
                        out - Math.abs(middle) * side * Math.sign(middle),
                    ];
                    if (far - near < 0.3) continue;

                    const thick = Math.min(1.1, (far - near) / 2);
                    context.addSegmentCollider(
                        [middle + side * (near + thick), z],
                        [middle + side * Math.max(near + thick, far - thick), z],
                        thick,
                    );
                }
        for (let index = 0; index + 1 < way.length; index++) {
            const [a, b] = [way[index], way[index + 1]];
            const wide = random.range(0.08, 0.16);
            const jog = random.range(-0.25, 0.25);
            const middle: Vec2 = [(a[0] + b[0]) / 2 + jog, (a[1] + b[1]) / 2];
            for (const [from, to] of [
                [a, middle],
                [middle, b],
            ])
                mesh.quad(
                    'lavaBank',
                    [
                        [from[0] - wide, 0.05, from[1]],
                        [from[0] + wide, 0.05, from[1]],
                        [to[0] + wide, 0.05, to[1]],
                        [to[0] - wide, 0.05, to[1]],
                    ],
                    [0, 1, 0],
                );
        }
        for (const [x, z] of [way[1], way[3]])
            context.addLight([x, 0.5, z], { color: 0xff5a1e, candela: 16, behavior: steadyLight });
        context.addSight([0, 0], 4, 'dreadful');
    });

/** How a jetty is built, in metres: half its width, its ramp, how much of its far end is gone, and from one pair of posts to the next. */
const jettyBuilt = { half: 1.15, ramp: 3.6, lost: 2.2, bay: 2.1 } as const;

/** How high the bed lies under a point of a frame on the chunk's own floor plane. */
const bedUnder = (context: ChunkContext, [x, z]: Vec2): number => {
    const [cx, , cz] = context.mesh.toChunk([x, 0, z]);
    return context.groundHeight([cx, cz]);
};

type JettySize = { long: number; height: number; foot: number };

/** A jetty as it is drawn in its own frame: where along z it starts, its deck begins, its last good bay begins and ends and it ends, and how high it is there. */
type Jetty = {
    near: number;
    deck: number;
    lastBay: number;
    last: number;
    far: number;
    at: (z: number) => number;
    /** When what lies at `z` goes before the great wave, by a `luck` of its own. */
    holdsAt: (z: number, luck: number) => number;
    /** The luck of one part of it, drawn from no stream of the room's. */
    luckOf: (...part: (string | number)[]) => number;
};

const measureJetty = (context: ChunkContext, { long, height, foot }: JettySize): Jetty => {
    const { ramp, lost, bay } = jettyBuilt;
    const [near, far] = [-long / 2, long / 2];
    const [deck, last] = [near + ramp, far - lost];
    const lastBay = last - bay * 1.45;
    const place = context.mesh.toChunk([0, 0, 0]).map(Math.round);
    return {
        near,
        deck,
        lastBay,
        last,
        far,
        at: (z) => (z < deck ? foot + ((height - foot) * (z - near)) / ramp : height),
        holdsAt: (z, luck) =>
            z > lastBay && z < last ? holdsOut : boardHolds(z < last ? (z - near) / (lastBay - near) : 2, luck),
        luckOf: (...part) => hashUnit(context.info.worldSeed, ...place, ...part),
    };
};

const layBoards = (context: ChunkContext, { near, deck, last, far, at, holdsAt, luckOf }: Jetty): void => {
    const { mesh, random } = context;
    const { half, ramp } = jettyBuilt;
    for (let z = near + 0.1, board = 0; z < far; z += 0.235, board++) {
        const past = z - last;
        // Towards the end more of the boards have gone, and those that are left have worked loose.
        if (random.chance(past > 0 ? 0.35 + past * 0.28 : 0.025)) continue;

        const loose = past > 0 ? 0.12 : 0.015;
        const wood = random.chance(0.3) ? 'deadwood' : 'bleachedWood';
        const pivot: Vec3 = [random.range(-0.05, 0.05), at(z) - 0.03, z];
        const phase = luckOf('board', board);
        mesh.driven({ kind: 'torn', pivot, holds: holdsAt(z, phase), phase }, () =>
            mesh.orientedBox(
                wood,
                pivot,
                [half * 2 + random.range(-0.06, 0.14), 0.05, 0.205],
                [
                    z < deck ? -Math.atan2(at(deck) - at(near), ramp) : 0,
                    random.range(-loose, loose),
                    random.range(-loose, loose) * 0.4,
                ],
            ),
        );
    }
};

/** The two beams its boards lie on, a length from each pair of posts to the next. */
const layBearers = ({ mesh }: ChunkContext, { near, deck, last, at, holdsAt, luckOf }: Jetty): void => {
    const { half, bay } = jettyBuilt;
    const ends = [near];
    for (let z = deck; z < last; z += bay) ends.push(z);
    ends.push(last);
    for (const x of [-half + 0.15, half - 0.15])
        for (const [index, to] of ends.slice(1).entries()) {
            const [a, b] = [ends[index], to].map((z): Vec3 => [x, at(z) - 0.15, z]);
            const pivot = lerp3(a, b, 0.5);
            const phase = luckOf('bearer', x < 0 ? 0 : 1, index);
            mesh.driven({ kind: 'torn', pivot, holds: holdsAt(pivot[2], phase), phase }, () =>
                mesh.tube('deadwood', a, b, 0.08, 6),
            );
        }
};

/** Its posts, and the rope along the side that is `railed`. The one its lamp is on, at `lampAt` on the other side, holds. */
const standPosts = (context: ChunkContext, jetty: Jetty, railed: number, lampAt: number): void => {
    const { mesh, random } = context;
    const { half, bay } = jettyBuilt;
    const { deck, last, far, at, holdsAt, luckOf } = jetty;
    const height = at(deck);
    for (let z = deck; z <= far; z += bay)
        for (const side of [-1, 1]) {
            const x = side * (half + 0.12);
            const tall = side === railed || z > last ? 1.05 : random.range(0.15, 0.5);
            const phase = luckOf('post', side, Math.round(z * 10));
            const isLamp = side !== railed && z > lampAt - 0.1;
            // A post outlasts the boards on it, and some outlast all of them.
            const holds = isLamp || phase > 0.7 ? holdsOut : holdsAt(z, phase) + 1.2;
            mesh.driven({ kind: 'felled', pivot: [x, bedUnder(context, [x, z]), z], holds, phase }, () => {
                mesh.taperedTube('tideFur', [x, height - 6, z], [x, height - 0.55, z], [0.15, 0.13], 8);
                mesh.taperedTube('bleachedWood', [x, height - 0.55, z], [x, height + tall, z], [0.13, 0.11], 8);
            });
            context.holding(holds, () => context.addCircleCollider([x, z], 0.15));
            if (side !== railed || z + bay > last) continue;

            const middle = z + bay / 2;
            const parts = Math.min(holds, holdsAt(z + bay, phase));
            mesh.driven({ kind: 'torn', pivot: [x, height + 0.85, middle], holds: parts, phase }, () => {
                mesh.tube('rope', [x, height + 0.95, z], [x, height + 0.78, middle], 0.018, 5);
                mesh.tube('rope', [x, height + 0.78, middle], [x, height + 0.95, z + bay], 0.018, 5);
            });
        }
};

/** What is walked on of it, in lengths that go from under whoever is there, one after another. */
const layJettyFloor = (context: ChunkContext, { near, deck, lastBay, far, at, holdsAt }: Jetty): void => {
    const { half, lost } = jettyBuilt;
    context.holding(holdsAt((near + deck) / 2, 0.5), () =>
        context.addFloorPolygon([
            [-half, at(near), near],
            [half, at(near), near],
            [half, at(deck), deck],
            [-half, at(deck), deck],
        ]),
    );
    const lengths = 4;
    const ends = Array.from({ length: lengths + 1 }, (_, index) => lerp(deck, lastBay, index / lengths));
    for (const [index, z1] of [...ends.slice(1), far - lost * 0.7].entries())
        context.holding(index === lengths ? holdsOut : holdsAt((ends[index] + z1) / 2, 0.5), () =>
            context.addFloorRegion({ x0: -half, z0: ends[index], x1: half, z1 }, at(deck)),
        );
};

/**
 * A jetty `long` metres out to sea along +z, its deck at `height` over the frame's floor: boards on posts, a ramp up to
 * it from the shore, a rail down one side, and its far end gone, all but the posts and one lamp. As the great wave comes in it goes
 * board by board, all but its last bay (`design/shoreGives.ts`).
 */
export const addJetty = (context: ChunkContext, placement: PropPlacement, size: JettySize): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const { half, bay } = jettyBuilt;
        const jetty = measureJetty(context, size);
        const { deck, far } = jetty;
        const railed = random.pick([-1, 1]);
        const lampAt = deck + Math.floor((far - deck) / bay) * bay;
        layBoards(context, jetty);
        layBearers(context, jetty);
        standPosts(context, jetty, railed, lampAt);
        layJettyFloor(context, jetty);
        const lamp: Vec3 = [-railed * (half + 0.12), size.height + 1.75, lampAt];
        mesh.tube('seaRust', [lamp[0], size.height + 0.9, lamp[2]], [lamp[0], lamp[1] + 0.2, lamp[2]], 0.03, 6);
        addGlow(context, 'lanternGlow', { lightPosition: lamp, candela: 9 }, (slot) =>
            mesh.sphere(slot, lamp, 0.09, 10),
        );
        mesh.cylinder('seaRust', [lamp[0], lamp[2]], 0.17, [lamp[1] + 0.11, lamp[1] + 0.2], {
            segments: 10,
            topRadius: 0.03,
        });
    });

/** What the great wave has left of a jetty: its posts, snapped off or laid over in the bed, and a few of its boards among them. */
export const addBrokenJetty = (context: ChunkContext, placement: PropPlacement, { long, height }: JettySize): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const { half, ramp, bay } = jettyBuilt;
        for (let z = ramp - long / 2; z <= long / 2; z += bay)
            for (const side of [-1, 1]) {
                const x = side * (half + 0.12);
                const ground = bedUnder(context, [x, z]);
                const isLaid = random.chance(0.35);
                const lean = isLaid ? random.range(1.38, 1.5) : random.range(0.02, 0.22);
                const way = random.range(-0.5, 0.5);
                const tall = (height - ground) * (isLaid ? random.range(0.6, 1) : random.range(0.25, 0.95));
                const point = (along: number): Vec3 => [
                    x + Math.sin(lean) * Math.sin(way) * along,
                    ground + Math.cos(lean) * along + (isLaid ? 0.1 : 0),
                    z + Math.sin(lean) * Math.cos(way) * along,
                ];
                mesh.taperedTube('tideFur', point(-0.5), point(tall * 0.8), [0.15, 0.13], 8);
                mesh.taperedTube('bleachedWood', point(tall * 0.8), point(tall), [0.13, 0.05], 8);
                if (!isLaid) context.addCircleCollider([x, z], 0.15);
            }
        for (let board = random.integer(3, 6); board > 0; board--) {
            const at: Vec2 = [random.range(-2.4, 2.4), random.range(-long / 2, long / 2)];
            mesh.orientedBox(
                random.chance(0.3) ? 'deadwood' : 'bleachedWood',
                [at[0], bedUnder(context, at) + 0.04, at[1]],
                [half * random.range(0.8, 2), 0.05, 0.205],
                [random.range(-0.06, 0.06), random.range(0, Math.PI), random.range(-0.06, 0.06)],
            );
        }
    });

/** Half the width of a hotel's corridor, how high it is, how far apart its doors are, and how high its dado comes. */
const corridor = { half: 1.3, high: 2.7, bay: 3, dado: 0.95, door: [0.92, 2.08] } as const;

/** A door of the corridor at `x` on the wall this frame faces, locked, with its number; `lit` where somebody is in, standing at it. */
const addRoomDoor = (context: ChunkContext, x: number, lit: boolean): void => {
    const { mesh, random } = context;
    const [wide, high] = corridor.door;
    const [from, to] = [x - wide / 2, x + wide / 2];
    for (const jamb of [from - 0.1, to]) mesh.box('woodPanel', [jamb, 0.04, -0.02], [jamb + 0.1, high + 0.1, 0.05]);
    mesh.box('woodPanel', [from - 0.13, high, -0.02], [to + 0.13, high + 0.13, 0.065]);
    mesh.box('darkPaint', [from, 0.04, -0.03], [to, high, -0.015]);
    const foot = lit ? 0.085 : 0.05;
    const knob: Vec3 = [to - 0.09, 1.02, 0.055];
    addPaintedDoor(
        context,
        doorwayOnFace([from + 0.01, to - 0.01], [foot, high - 0.01], 0.005),
        {
            style: 'panel',
            handle: { at: knob, turn: 0.5, draw: () => mesh.sphere('brass', knob, 0.034, 10) },
        },
        () => {
            mesh.box('teak', [from + 0.01, foot, -0.014], [to - 0.01, high - 0.01, 0.018]);
            for (const [low, top] of [
                [0.24, 0.9],
                [1.12, 1.92],
            ])
                mesh.roundedBox('teak', [from + 0.14, low, 0.012], [to - 0.14, top, 0.032], 0.01);
            mesh.box('brass', [x - 0.07, 1.6, 0.03], [x + 0.07, 1.68, 0.038]);
        },
    );
    if (!lit) return;

    // The light under the door, but for where two feet are.
    const feet = x + random.range(-0.12, 0.12);
    const gaps = [from + 0.01, feet - 0.17, feet - 0.07, feet + 0.05, feet + 0.15, to - 0.01];
    addGlow(context, 'lampWindow', { lightPosition: [x, 0.3, 0.4], candela: 1.6 }, (slot) => {
        for (let gap = 0; gap < gaps.length; gap += 2)
            mesh.box(slot, [gaps[gap], 0.042, -0.012], [gaps[gap + 1], foot, -0.004]);
    });
};

/** A lamp on the corridor's wall in a shade of linen, still burning or not. */
const addCorridorLamp = (context: ChunkContext, x: number, lit: boolean): void => {
    const { mesh } = context;
    const y = 1.72;
    mesh.box('brass', [x - 0.05, y - 0.16, 0], [x + 0.05, y + 0.1, 0.02]);
    mesh.tube('brass', [x, y - 0.08, 0.02], [x, y - 0.08, 0.15], 0.012, 6);
    mesh.cylinder(lit ? 'lampShadeLinen' : 'linen', [x, 0.15], 0.11, [y - 0.03, y + 0.17], {
        segments: 14,
        topRadius: 0.075,
        capped: false,
    });
    if (lit)
        addGlow(context, 'lampWindow', { lightPosition: [x, y + 0.1, 0.42], candela: 7 }, (slot) =>
            mesh.sphere(slot, [x, y + 0.05, 0.15], 0.045, 10),
        );
};

/** The back of a corridor's wall, which was never meant to be seen: plaster, the studs, and the pipes to rooms that are gone. */
const drawTornBack = (context: ChunkContext, reach: number): void => {
    const { mesh, random } = context;
    const { high } = corridor;
    mesh.box('drownedStone', [-reach, -0.6, -0.1], [reach, high, -0.03]);
    for (let x = -reach + 0.05; x < reach; x += 0.75) {
        const top = high + (random.chance(0.3) ? random.range(0.1, 0.8) : 0);
        mesh.box('deadwood', [x - 0.05, -0.5, -0.22], [x + 0.05, top, -0.1]);
    }
    for (const y of [0.3, 1.45]) {
        const [from, to] = [-reach + random.range(-0.5, 1), reach + random.range(-1, 0.5)];
        mesh.tube('seaRust', [from, y, -0.28], [to, y + random.range(-0.12, 0.05), -0.28], 0.045, 7);
        const branch = random.range(-reach + 1, reach - 1);
        mesh.tube('seaRust', [branch, y, -0.28], [branch, y + 0.15, -0.28 - random.range(0.3, 0.9)], 0.04, 7);
    }
};

/**
 * A length of a hotel's corridor `bays` doors long, stood on the bed with both its ends torn open, its carpet down and
 * some of its lamps on. Every door has its number and is locked. Under one of them there is a light, and two feet.
 */
export const addHotelCorridor = (context: ChunkContext, placement: PropPlacement, bays: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const { half, high, bay, dado, door } = corridor;
        const reach = (bays * bay) / 2;
        const inside = random.integer(0, bays * 2 - 1);
        const dark = random.integer(0, bays - 2);
        mesh.box('seaConcrete', [-half - 0.2, -0.6, -reach], [half + 0.2, 0.02, reach]);
        mesh.box('hotelCarpet', [-half, 0.02, -reach + 0.1], [half, 0.045, reach - 0.1]);
        for (const side of [0, 1])
            context.withFrame({ position: [side ? half : -half, 0], turns: side ? 3 : 1 }, () => {
                drawTornBack(context, reach);
                context.addBoxCollider({ x0: -reach, z0: -0.3, x1: reach, z1: 0.03 });
                for (let index = 0; index < bays; index++) {
                    const x = (index + 0.5) * bay - reach;
                    const [from, to] = [x - door[0] / 2 - 0.1, x + door[0] / 2 + 0.1];
                    for (const [x0, x1] of [
                        [x - bay / 2, from],
                        [to, x + bay / 2],
                    ]) {
                        mesh.box('woodPanel', [x0, 0.04, -0.03], [x1, dado, 0.012]);
                        mesh.box('woodPanel', [x0, dado, -0.03], [x1, dado + 0.06, 0.04]);
                        mesh.box('damask', [x0, dado + 0.06, -0.03], [x1, high, 0]);
                    }
                    mesh.box('damask', [from, door[1] + 0.1, -0.03], [to, high, 0]);
                    addRoomDoor(context, x, inside === index + side * bays);
                    const lamp = index + 1;
                    if (lamp < bays && lamp % 2 === side) addCorridorLamp(context, lamp * bay - reach, index !== dark);
                }
            });
        for (let z = -reach; z < reach - 0.01; z += 1.5) {
            const [left, right] = [random.range(0.1, 0.9), random.range(0.1, 0.9)];
            mesh.box('deadwood', [-half - left, high, z], [half + right, high + 0.16, z + 0.09]);
            if (random.chance(0.28)) continue;

            mesh.box('hotelCeiling', [-half, high - 0.03, z + 0.02], [half, high, z + 1.48]);
            if (random.chance(0.7))
                mesh.box('bleachedWood', [-half - 0.15, high + 0.16, z], [half + 0.15, high + 0.2, z + 1.5]);
        }
    });

/** Where a great stair runs: `long` metres down +z, its treads never under `heightAt`, and the water it goes into. */
export type SeaStairShape = { long: number; heightAt: (z: number) => number; surface: number };

/** Half the width of the stair between its walls, how thick they are, and how deep a tread is. */
const seaStair = { half: 2.3, wall: 0.85, tread: 0.42, block: 2.1 } as const;

/**
 * A stair as wide as a street down from the land into the sea between two walls of concrete, slots of light in them, the
 * last of those under the water. On the last dry step people have left their shoes.
 */
export const addSeaStair = (
    context: ChunkContext,
    placement: PropPlacement,
    { long, heightAt, surface }: SeaStairShape,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const { half, wall, tread, block } = seaStair;
        const near = -long / 2;
        const count = Math.round(long / tread);
        // The last tread over where the waves run up to.
        let dry: Vec2 | undefined;
        for (let step = 0; step < count; step++) {
            const [from, to] = [near + step * tread, near + (step + 1) * tread];
            const y = heightAt((from + to) / 2) + 0.03;
            mesh.box(y > surface - 0.3 ? 'seaConcrete' : 'drownedPaving', [-half, y - 1, from], [half, y, to]);
            context.addFloorRegion({ x0: -half, z0: from, x1: half, z1: to }, y);
            if (y > surface + 0.6) dry = [(from + to) / 2, y];
        }
        const blocks = Math.floor(long / block);
        const lamps = new Set([1, 3, blocks - 1]);
        for (const side of [-1, 1]) {
            const [inner, outer] = [side * half, side * (half + wall)];
            const [x0, x1] = [Math.min(inner, outer), Math.max(inner, outer)];
            for (let index = 0; index < blocks; index++) {
                const [from, to] = [near + index * block, near + (index + 1) * block];
                const top = heightAt(from) + 0.8;
                mesh.roundedBox('seaConcrete', [x0, heightAt(to) - 1.4, from], [x1, top, to], 0.03);
                if (!lamps.has(index) || (index % 2 === 0) === side > 0) continue;

                const middle = (from + to) / 2;
                const y = heightAt(middle) + 0.38;
                const face = inner - side * 0.006;
                addGlow(
                    context,
                    'lampWindow',
                    { lightPosition: [inner - side * 0.5, y + 0.1, middle], candela: 7 },
                    (slot) =>
                        mesh.box(
                            slot,
                            [Math.min(face, inner), y - 0.05, middle - 0.5],
                            [Math.max(face, inner), y + 0.05, middle + 0.5],
                        ),
                );
            }
            context.addBoxCollider({ x0, z0: near, x1, z1: near + blocks * block });
        }
        for (let index = 0; index < blocks; index++) {
            const [from, to] = [near + (index + 0.5) * block, near + (index + 1.5) * block];
            const [high, low] = [heightAt(from), heightAt(Math.min(to, -near))];
            mesh.tube('seaRust', [0, high - 0.1, from], [0, high + 0.95, from], 0.035, 7);
            context.addCircleCollider([0, from], 0.08);
            if (index < blocks - 1) mesh.tube('seaRust', [0, high + 0.95, from], [0, low + 0.95, to], 0.03, 7);
        }
        if (!dry) return;

        const [z, y] = dry;
        const spots = [-1.9, -1.4, -0.9, -0.45, 0.5, 1, 1.45, 1.95].filter(() => random.chance(0.55));
        for (const x of spots)
            mesh.withFrame(
                {
                    position: [x + random.range(-0.08, 0.08), z + random.range(-0.03, 0.03)],
                    turns: 0,
                    pose: { yaw: random.range(-0.08, 0.08) },
                },
                () => drawCurio(mesh, 'shoes', random),
                y,
            );
    });
