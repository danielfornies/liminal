import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { buildInteriorWall } from '../walls';
import { addArcade } from './vaults';

/**
 * What was built in the desert to last: a temple's pylon gate and its hall of papyrus columns, after Karnak
 * and Edfu, and a caravanserai round its court with a windcatcher on the roof, after those of the silk road.
 */

/** A row of cut signs across a wall's face, spelling nothing. */
const cutSigns = (context: ChunkContext, [x0, x1]: Vec2, y: number, z: number): void => {
    const { mesh, random } = context;
    for (let x = x0; x < x1 - 0.2; x += random.range(0.16, 0.27)) {
        const [width, height] = random.pick([
            [0.025, 0.26],
            [0.13, 0.035],
            [0.07, 0.1],
            [0.12, 0.04],
            [0.04, 0.2],
        ]);
        const rise = random.range(0, 0.28 - height);
        mesh.box('streakedConcrete', [x, y + rise, z], [x + width, y + rise + height, z + 0.012], ['n']);
    }
};

/** The hollow cornice that crowns Egyptian walls, over a roll moulding: along x, `reach` deep either side of z 0. */
const addCavetto = (
    context: ChunkContext,
    stone: MaterialKey,
    [x0, x1]: Vec2,
    foot: number,
    reach: number,
    scale = 1,
): void => {
    const { mesh } = context;
    const flare: Vec2[] = [
        [reach, 0],
        [reach + 0.05 * scale, 0.22 * scale],
        [reach + 0.16 * scale, 0.4 * scale],
        [reach + 0.32 * scale, 0.5 * scale],
        [reach + 0.32 * scale, 0.62 * scale],
    ];
    const outline = [...flare, ...flare.map(([z, y]): Vec2 => [-z, y]).reverse()].map(([z, y]): Vec2 => [z, foot + y]);
    mesh.extrudeSide(stone, outline, [x0 - 0.1, x1 + 0.1]);
    for (const side of [-1, 1])
        mesh.tube(stone, [x0 - 0.05, foot, side * reach], [x1 + 0.05, foot, side * reach], 0.075 * scale, 8, true);
};

/** How much ground a pylon gate takes, along its width and through it. */
export const templeGateSize: Vec2 = [11, 2.4];

/** Half the way through a temple's gate, and out to where its towers begin. */
const gateway = { door: 1.2, inner: 1.75 } as const;

/** The doorway between a gate's towers: jambs and a lintel under a cavetto, and a winged disc on either face. */
const addTempleDoorway = (context: ChunkContext, stone: MaterialKey): void => {
    const { mesh } = context;
    const deep = templeGateSize[1] / 2;
    const [door, inner] = [gateway.door, gateway.inner];
    const head = 3.5;
    for (const side of [-1, 1]) {
        const [a, b] = side < 0 ? [-inner, -door] : [door, inner];
        mesh.box(stone, [a, -0.5, -deep + 0.35], [b, head, deep - 0.35], ['bottom']);
        context.addBoxCollider({ x0: a, z0: -deep + 0.35, x1: b, z1: deep - 0.35 });
    }
    mesh.box(stone, [-inner, head, -deep + 0.35], [inner, head + 0.75, deep - 0.35]);
    addCavetto(context, stone, [-inner + 0.12, inner - 0.12], head + 0.75, deep - 0.4, 0.8);
    // The winged disc over the door.
    for (const front of [-1, 1]) {
        const z = front * (deep - 0.33);
        mesh.sphere('bronze', [0, head + 0.36, z], 0.17, 12);
        for (const side of [-1, 1])
            for (let feather = 0; feather < 3; feather++)
                mesh.orientedBox(
                    'bronze',
                    [side * (0.55 + feather * 0.06), head + 0.44 - feather * 0.1, z],
                    [0.8 - feather * 0.18, 0.07, 0.03],
                    [0, 0, side * -0.06],
                );
    }
    mesh.level(stone, { x0: -door, z0: -deep, x1: door, z1: deep }, 0.03);
};

/** The signs on both faces of a gate's tower over `span`, and on the front its flagstaff in a slot. */
const dressTower = (
    context: ChunkContext,
    [a, b]: Vec2,
    { top, height, lean }: { top: number; height: number; lean: (y: number) => number },
): void => {
    const { mesh, random } = context;
    for (const front of [-1, 1])
        mesh.withFrame({ position: [0, 0], turns: front < 0 ? 2 : 0 }, () => {
            const [x0, x1] = front < 0 ? [-b, -a] : [a, b];
            for (let y = 1.1; y < top - 0.5; y += 0.62) cutSigns(context, [x0 + 0.35, x1 - 0.3], y, lean(y));
            if (front < 0) return;

            const staff = (x0 + x1) / 2;
            const foot = lean(0);
            mesh.box('streakedDark', [staff - 0.17, 0, foot - 0.04], [staff + 0.17, 3, foot + 0.02], ['n']);
            mesh.taperedTube('plankOld', [staff, 0, foot + 0.05], [staff, height + 1.5, foot - 0.1], [0.09, 0.05], 7);
            if (random.chance(0.6))
                mesh.box('linen', [staff, height + 0.7, foot - 0.09], [staff + 0.9, height + 1.35, foot - 0.08]);
        });
};

/**
 * A pylon gate: two battered towers of sandstone cut with rows of signs, a flagstaff in the slot of each, and
 * between them a lower doorway under a winged disc. The way through runs along z.
 */
export const addTempleGate = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const stone: MaterialKey = 'sandstone';
        const [half, deep] = [templeGateSize[0] / 2, templeGateSize[1] / 2];
        const { inner } = gateway;
        const broken = random.chance(0.45) ? random.pick([-1, 1]) : 0;
        for (const side of [-1, 1]) {
            const [a, b] = side < 0 ? [-half, -inner] : [inner, half];
            const top = side === broken ? height * random.range(0.62, 0.8) : height;
            const lean = (y: number) => deep - (y / height) * 0.5;
            const outline: Vec2[] = [
                [-deep, -0.5],
                [deep, -0.5],
                [lean(top), top],
                [-lean(top), top],
            ];
            mesh.extrudeSide(stone, outline, [a, b]);
            context.addBoxCollider({ x0: a, z0: -deep, x1: b, z1: deep });
            if (side !== broken) addCavetto(context, stone, [a, b], top, lean(top));
            dressTower(context, [a, b], { top, height, lean });
        }
        addTempleDoorway(context, stone);
    });

/** A papyrus column: a stem swelling from its sheath, bound under a capital open like a flower or shut like a bud. */
const addPapyrusColumn = (context: ChunkContext, [x, z]: Vec2, radius: number, height: number, open: boolean): void => {
    const { mesh } = context;
    const capital = open ? height - 0.75 : height - 0.95;
    mesh.cylinder('sandstone', [x, z], radius * 1.45, [-0.3, 0.16], { segments: 16 });
    mesh.lathe(
        'sandstone',
        [x, 0.16, z],
        [
            [radius * 0.82, 0],
            [radius, 0.35],
            [radius * 0.98, height * 0.35],
            [radius * 0.84, capital - 0.2],
            ...(open
                ? ([
                      [radius * 0.86, capital],
                      [radius * 1.05, capital + 0.3],
                      [radius * 1.6, height - 0.36],
                      [radius * 1.6, height - 0.3],
                  ] satisfies Vec2[])
                : ([
                      [radius * 1.12, capital + 0.1],
                      [radius * 0.98, capital + 0.45],
                      [radius * 0.74, height - 0.3],
                  ] satisfies Vec2[])),
        ],
        16,
    );
    for (let band = 0; band < 4; band++)
        mesh.cylinder(
            'streakedDark',
            [x, z],
            radius * 0.87,
            [capital - 0.12 - band * 0.09, capital - 0.08 - band * 0.09],
            {
                segments: 14,
            },
        );
    mesh.box(
        'sandstone',
        [x - radius * 0.72, height - 0.14, z - radius * 0.72],
        [x + radius * 0.72, height, z + radius * 0.72],
    );
    context.addCircleCollider([x, z], radius * 1.2);
};

/**
 * A hypostyle hall on `rect` with its nave along the frame's z: two rows of tall open papyrus columns, a row
 * of lower buds either side, architraves along each row and the few roof slabs that have not come down. At
 * the far end the shrine, a doorless box of dark stone with something bronze still in it.
 */
export const addHypostyleHall = (context: ChunkContext, placement: PropPlacement, [width, depth]: Vec2): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [half, deep] = [width / 2, depth / 2];
        mesh.level('sandstone', { x0: -half, z0: -deep, x1: half, z1: deep }, 0.03);
        const rows = 3;
        const rowAt = (row: number) => -deep + 0.75 + (row * (depth - 1.5)) / (rows - 1);
        const [nave, aisle] = [1.55, half - 0.7];
        const [tall, low] = [4.9, 3.6];
        for (const side of [-1, 1]) {
            for (let row = 0; row < rows; row++) {
                addPapyrusColumn(context, [side * nave, rowAt(row)], 0.42, tall, true);
                // A lower column has fallen now and then, and left its base.
                if (random.chance(0.8)) addPapyrusColumn(context, [side * aisle, rowAt(row)], 0.34, low, false);
                else mesh.cylinder('sandstone', [side * aisle, rowAt(row)], 0.5, [-0.3, 0.16], { segments: 16 });
            }
            mesh.box('sandstone', [side * nave - 0.32, tall, -deep], [side * nave + 0.32, tall + 0.5, deep]);
            mesh.box('sandstone', [side * aisle - 0.28, low, -deep], [side * aisle + 0.28, low + 0.42, deep]);
        }
        for (let slab = 0; slab < 6; slab++) {
            const z = -deep + (slab + 0.5) * (depth / 6);
            const reach = depth / 12 - 0.01;
            if (random.chance(0.62))
                mesh.box('sandstone', [-nave - 0.45, tall + 0.5, z - reach], [nave + 0.45, tall + 0.78, z + reach]);
            for (const side of [-1, 1]) {
                if (random.chance(0.45)) continue;

                const [a, b] = [side * (nave - 0.1), side * (aisle + 0.4)];
                mesh.box('sandstone', [a, low + 0.42, z - reach], [b, low + 0.66, z + reach]);
            }
        }
    });

/** The dark shrine at the end of a temple's way, open towards +z: a cavetto over a doorway, and an offering bowl. */
export const addShrine = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const stone: MaterialKey = 'amberDarkStone';
        const [half, deep, height] = [0.95, 0.75, 2.5];
        for (const side of [-1, 1]) {
            const [a, b] = side < 0 ? [-half, -half + 0.3] : [half - 0.3, half];
            mesh.box(stone, [a, -0.2, -deep], [b, height, deep]);
        }
        mesh.box(stone, [-half, -0.2, -deep], [half, height, -deep + 0.3]);
        mesh.box(stone, [-half, height - 0.3, -deep], [half, height, deep]);
        mesh.box(stone, [-half, -0.2, -deep], [half, 0.55, deep - 0.1]);
        addCavetto(context, stone, [-half + 0.05, half - 0.05], height, deep, 0.7);
        mesh.lathe(
            'bronze',
            [0, 0.55, 0.05],
            [
                [0.16, 0],
                [0.06, 0.12],
                [0.09, 0.3],
                [0.36, 0.52],
                [0.33, 0.52],
                [0, 0.34],
            ],
            16,
        );
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep });
        context.addSight([0, 0], 0.8);
    });

/** Merlons stepped to a point along a parapet from `from` to `to`, on a wall `top` high. */
const addMerlons = (context: ChunkContext, wall: MaterialKey, from: Vec2, to: Vec2, top: number): void => {
    const { mesh } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.max(1, Math.round(length / 1.05));
    const alongX = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]);
    for (let merlon = 0; merlon < count; merlon++) {
        const t = (merlon + 0.5) / count;
        const [x, z] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        for (const [half, foot, head] of [
            [0.33, 0, 0.28],
            [0.18, 0.28, 0.54],
        ]) {
            const [dx, dz] = alongX ? [half, 0.13] : [0.13, half];
            mesh.box(wall, [x - dx, top + foot, z - dz], [x + dx, top + head, z + dz], ['bottom']);
        }
    }
};

/** A windcatcher on a roof at `foot`: a square tower slotted on every side near its top, poles through it. */
const addWindcatcher = (context: ChunkContext, wall: MaterialKey, [x, z]: Vec2, foot: number, top: number): void => {
    const { mesh } = context;
    const half = 0.8;
    mesh.box(wall, [x - half, foot, z - half], [x + half, top, z + half], ['bottom']);
    for (const y of [top - 2, top - 0.12])
        mesh.box(wall, [x - half - 0.08, y, z - half - 0.08], [x + half + 0.08, y + 0.14, z + half + 0.08]);
    for (let turns = 0; turns < 4; turns++)
        mesh.withFrame(
            { position: [x, z], turns: turns as 0 | 1 | 2 | 3 },
            () => {
                for (const slot of [-0.48, -0.16, 0.16, 0.48])
                    mesh.box(
                        'darkPaint',
                        [slot - 0.09, top - 1.7, half - 0.02],
                        [slot + 0.09, top - 0.35, half + 0.012],
                        ['n'],
                    );
            },
            0,
        );
    for (const y of [top - 2.4, top - 0.7])
        for (const offset of [-0.4, 0.4]) {
            mesh.tube('plankOld', [x - half - 0.45, y, z + offset], [x + half + 0.45, y, z + offset], 0.035, 5, true);
            mesh.tube(
                'plankOld',
                [x + offset, y + 0.12, z - half - 0.45],
                [x + offset, y + 0.12, z + half + 0.45],
                0.035,
                5,
                true,
            );
        }
};

/** How far a caravanserai's court reaches from its middle, and its galleries' roof stands over the floor. */
const courtReach = 3.3;
const galleryRoof = 3.7;

/**
 * A caravanserai over `outer`: mud walls with stepped merlons, a tall gate in each of the two walls `gates`
 * lie on, and inside a gallery of arches all round an open court, a dome on one corner of its roof and a
 * windcatcher on another.
 */
export const addCaravanserai = (
    context: ChunkContext,
    outer: Rect,
    options: { gates: 'x' | 'z'; wall: MaterialKey },
): void => {
    const { mesh, random } = context;
    const { gates, wall } = options;
    const [cx, cz] = [(outer.x0 + outer.x1) / 2, (outer.z0 + outer.z1) / 2];
    const court: Rect = { x0: cx - courtReach, z0: cz - courtReach, x1: cx + courtReach, z1: cz + courtReach };
    const height = 4.5;
    const gate = 1.15;
    mesh.level('sandstone', outer, 0.03);

    const corners: Vec2[] = [
        [outer.x0, outer.z0],
        [outer.x1, outer.z0],
        [outer.x1, outer.z1],
        [outer.x0, outer.z1],
    ];
    corners.forEach((from, index) => {
        const to = corners[(index + 1) % 4];
        const alongX = from[1] === to[1];
        const hasGate = gates === (alongX ? 'z' : 'x');
        const middle = alongX ? cx : cz;
        buildInteriorWall(context, from, to, {
            thickness: 0.44,
            height,
            bottom: -0.6,
            finish: { lower: wall, upper: wall, wainscotHeight: 0 },
            openings: hasGate ? [{ start: middle - gate, end: middle + gate, height: 2.1, arch: { crown: 3.1 } }] : [],
        });
        addMerlons(context, wall, from, to, height);
        if (hasGate) addGatehouse(context, wall, alongX ? [cx, from[1]] : [from[0], cz], alongX ? 0 : 1, gate);
    });

    const inner = [
        [court.x0, court.z0, court.x1, court.z0],
        [court.x0, court.z1, court.x1, court.z1],
        [court.x0, court.z0, court.x0, court.z1],
        [court.x1, court.z0, court.x1, court.z1],
    ];
    for (const [x0, z0, x1, z1] of inner)
        addArcade(context, [x0, z0], [x1, z1], {
            bays: 3,
            springHeight: 1.95,
            top: galleryRoof + 0.55,
            thickness: 0.42,
            pierWidth: 0.55,
            material: wall,
        });
    const roofed = expandRect(outer, -0.2);
    for (const slab of [
        { ...roofed, z1: court.z0 },
        { ...roofed, z0: court.z1 },
        { ...roofed, z0: court.z0, z1: court.z1, x1: court.x0 },
        { ...roofed, z0: court.z0, z1: court.z1, x0: court.x1 },
    ])
        mesh.box(wall, [slab.x0, galleryRoof, slab.z0], [slab.x1, galleryRoof + 0.2, slab.z1]);
    // The poles that carry the roof, showing under it.
    for (let along = outer.x0 + 0.6; along < outer.x1 - 0.4; along += 0.75)
        for (const [z0, z1] of [
            [outer.z0 + 0.2, court.z0],
            [court.z1, outer.z1 - 0.2],
        ])
            mesh.tube('plankOld', [along, galleryRoof - 0.05, z0], [along, galleryRoof - 0.05, z1], 0.06, 5);

    const [sx, sz] = random.pick([
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ]);
    const corner = (outer.x1 - outer.x0) / 2 - 1.35;
    addWindcatcher(context, wall, [cx + sx * corner, cz + sz * corner], galleryRoof, 8.4);
    mesh.lathe(
        'adobeWhite',
        [cx - sx * corner, galleryRoof + 0.2, cz - sz * corner],
        [
            [1.12, 0],
            [1.12, 0.5],
            [1.05, 0.9],
            [0.78, 1.35],
            [0.35, 1.68],
            [0.03, 1.85],
            [0.03, 2.2],
            [0, 2.22],
        ],
        20,
    );
};

/** The tall front round a gate in a wall at `position`, tiled over its arch and proud of the wall on both faces. */
const addGatehouse = (context: ChunkContext, wall: MaterialKey, position: Vec2, turns: 0 | 1, gate: number): void =>
    context.mesh.withFrame(
        { position, turns },
        () => {
            const { mesh } = context;
            const [reach, top] = [0.42, 5.9];
            for (const side of [-1, 1]) {
                const [a, b] = side < 0 ? [-gate - 0.75, -gate - 0.02] : [gate + 0.02, gate + 0.75];
                mesh.box(wall, [a, -0.6, -reach], [b, top, reach], ['bottom']);
                context.addBoxCollider({ x0: a, z0: -reach, x1: b, z1: reach });
            }
            mesh.box(wall, [-gate - 0.02, 3.15, -reach], [gate + 0.02, top, reach]);
            mesh.box(wall, [-gate - 0.85, top, -reach - 0.1], [gate + 0.85, top + 0.22, reach + 0.1]);
            for (const front of [-1, 1]) {
                const [z0, z1] = [front * reach, front * (reach + 0.025)];
                mesh.box('zelligeWall', [-gate, 3.45, z0], [gate, 4.9, z1]);
                for (const y of [3.35, 4.9])
                    mesh.box('zellige', [-gate - 0.1, y, z0], [gate + 0.1, y + 0.1, z1 + front * 0.015]);
                for (const side of [-1, 1])
                    mesh.box('zellige', [side * (gate + 0.3), 0.9, z0], [side * (gate + 0.42), 5.4, z1]);
            }
        },
        0,
    );
