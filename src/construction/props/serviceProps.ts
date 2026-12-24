import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { raisedFrame, stud } from '../elements/fixings';
import { addPropDoor, doorwayOnFace } from '../elements/paintedDoors';
import { addPuddle } from '../elements/puddles';
import type { MeshBatcher } from '../MeshBatcher';
import { axisQuad } from '../quads';
import { addSmallThing } from './smallThings';

/**
 * The locker `width` wide from `x0` with its door swung open: its dark inside, two shelves, a rail. Its
 * walls stand a hair inside the carcass, whose end panels would otherwise show through them.
 */
const addOpenLocker = (mesh: MeshBatcher, x0: number, width: number, height: number, swing = 1.1): void => {
    const [left, right] = [x0 + 0.002, x0 + width - 0.002];
    mesh.quad('metalDark', axisQuad('z', -0.46, [x0, 0.1, 0], [x0 + width, height, 0]), [0, 0, 1]);
    mesh.quad('metalDark', axisQuad('x', left, [left, 0.1, -0.46], [left, height, 0]), [1, 0, 0]);
    mesh.quad('metalDark', axisQuad('x', right, [right, 0.1, -0.46], [right, height, 0]), [-1, 0, 0]);
    mesh.quad('metalDark', axisQuad('y', height - 0.02, [x0, 0, -0.46], [x0 + width, 0, 0]), [0, -1, 0]);
    for (const y of [0.1, 1.55]) mesh.box('metalPaint', [x0 + 0.01, y, -0.46], [x0 + width - 0.01, y + 0.015, -0.02]);
    mesh.tube('chrome', [x0 + 0.03, 1.5, -0.25], [x0 + width - 0.03, 1.5, -0.25], 0.008, 6);
    mesh.withFrame({ position: [x0 + width, 0], turns: 0 }, () => {
        mesh.orientedBox(
            'locker',
            [-Math.cos(swing) * width * 0.5, 1, Math.sin(swing) * width * 0.5],
            [width - 0.01, height - 0.1, 0.012],
            [0, swing, 0],
        );
    });
};

/** What the doors of a bank of lockers may be painted. */
const lockerLeaves = ['locker', 'locker', 'locker', 'metalPaint', 'laminate', 'metalDark'] as const;

/**
 * A row of steel lockers `length` long along x, doors facing +z: painted doors with handles and number
 * plates on a dark plinth. Tall or short, with a sloping top or a flat one to leave things on, whole doors or
 * two to a column, louvred or plain, now and then one hanging open or padlocked.
 */
export const addLockerBank = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const height = random.pick([1.7, 1.8, 1.9, 1.9, 2]);
        const flat = height <= 1.8 && random.chance(0.5);
        const tiered = random.chance(0.3);
        const vented = random.chance(0.4);
        const leaf = random.pick(lockerLeaves);
        const carcass = random.pick(['metalPaint', 'metalPaint', 'metalDark', 'laminate'] as const);
        const doors = Math.max(1, Math.round(length / random.pick([0.3, 0.4, 0.4, 0.5])));
        const doorWidth = length / doors;
        const open = new Map<number, number>();
        if (!tiered && doors > 2 && random.chance(0.5))
            for (let n = random.integer(1, 2); n > 0; n--)
                open.set(random.integer(0, doors - 1), random.range(0.2, 1.5));
        mesh.box(carcass, [-half, 0, -0.5], [half, height, -0.02], ['bottom', 's']);
        mesh.box(carcass, [-half - 0.01, 0.1, -0.5], [half + 0.01, height, -0.48], ['bottom', 'top']);
        for (const x of [-half - 0.01, half])
            mesh.box(carcass, [x, 0.1, -0.5], [x + 0.01, height, 0.005], ['bottom', 'top']);
        if (flat) {
            mesh.box(carcass, [-half - 0.01, height, -0.5], [half + 0.01, height + 0.025, 0.01]);
            context.addSurface({ x0: -half + 0.04, z0: -0.45, x1: half - 0.04, z1: -0.04 }, height + 0.025, 'shelf');
        } else {
            mesh.orientedBox(carcass, [0, height + 0.06, -0.24], [length + 0.02, 0.025, 0.54], [0.22, 0, 0]);
        }

        for (let door = 0; door < doors; door++) {
            const x0 = -half + door * doorWidth;
            const u = (door % 4) / 4;
            const uvs: [[number, number], [number, number], [number, number], [number, number]] = [
                [u, 0],
                [u + 0.25, 0],
                [u + 0.25, 1],
                [u, 1],
            ];
            const swing = open.get(door);
            if (swing !== undefined) {
                addOpenLocker(mesh, x0, doorWidth, height, swing);
                continue;
            }
            const material = random.chance(0.05) ? random.pick(lockerLeaves) : leaf;
            const handleX = x0 + doorWidth * 0.85;
            const middle = x0 + doorWidth / 2;
            const rows: Vec2[] = tiered
                ? [
                      [0.1, height / 2 - 0.01],
                      [height / 2 + 0.01, height],
                  ]
                : [[0.1, height]];
            for (const [bottom, top] of rows) {
                mesh.quad(material, axisQuad('z', 0, [x0, bottom, 0], [x0 + doorWidth, top, 0]), [0, 0, 1], uvs);
                const grip = bottom + (top - bottom) * (tiered ? 0.5 : 0.47);
                mesh.roundedBox(
                    'chrome',
                    [handleX - 0.012, grip - 0.07, 0],
                    [handleX + 0.012, grip + 0.07, 0.03],
                    0.008,
                    1,
                );
                mesh.box('chrome', [handleX - 0.02, grip - 0.04, 0.03], [handleX + 0.02, grip + 0.04, 0.035], ['n']);
                mesh.box('brass', [middle - 0.035, top - 0.2, 0], [middle + 0.035, top - 0.165, 0.004], ['n']);
                if (random.chance(0.12))
                    mesh.box('brass', [handleX - 0.02, grip - 0.17, 0], [handleX + 0.02, grip - 0.12, 0.03], ['n']);
            }
            for (const [bottom, top] of rows)
                for (const y of [bottom + 0.12, top - 0.12])
                    mesh.box('metalDark', [x0 + 0.004, y - 0.03, 0], [x0 + 0.02, y + 0.03, 0.01], ['n']);
            context.withDetail(
                `lockerSlot${door}`,
                () => {
                    for (const [, top] of rows) {
                        mesh.box(
                            'plasticWhite',
                            [middle - 0.05, top - 0.14, 0],
                            [middle + 0.05, top - 0.1, 0.003],
                            ['n'],
                        );
                        mesh.box('darkPaint', [middle - 0.035, top - 0.13, 0.003], [middle + 0.035, top - 0.11, 0.004]);
                    }
                },
                true,
            );
            for (const [, top] of rows)
                if (top > height - 0.01)
                    for (let slit = 0; slit < 3; slit++)
                        mesh.box(
                            'metalDark',
                            [x0 + 0.06, top - 0.09 - slit * 0.02, 0],
                            [x0 + doorWidth - 0.06, top - 0.082 - slit * 0.02, 0.004],
                            ['n'],
                        );
            if (vented)
                for (let slit = 0; slit < 3; slit++) {
                    const y = height - 0.32 - slit * 0.05;
                    mesh.box('metalDark', [x0 + 0.05, y, 0], [x0 + doorWidth - 0.05, y + 0.015, 0.004], ['n']);
                }
            if (random.chance(0.06)) {
                const hang = random.pick(['linen', 'fabric', 'plasticRed', 'plasticYellow'] as const);
                mesh.box(hang, [middle - 0.08, 0.5, 0.004], [middle + 0.06, 0.62, 0.012]);
                mesh.box(hang, [middle - 0.08, 0.5, -0.004], [middle + 0.06, 0.62, 0.004], ['n']);
            }
        }
        for (let n = 0; n < 2; n++) {
            if (random.chance(0.12)) {
                const x = random.range(-half + 0.2, half - 0.2);
                mesh.orientedBox('rubber', [x, 0.012, 0.25], [0.1, 0.024, 0.26], [0, random.range(-1, 1), 0]);
            }
        }
        // A hair short of the carcass's ends, so its own ends never lie in their plane.
        mesh.box('metalDark', [-half + 0.002, 0, -0.04], [half - 0.002, 0.1, 0.0], ['bottom']);
        for (const x of [-half + 0.04, half - 0.04]) mesh.box('rubber', [x - 0.03, 0, -0.46], [x + 0.03, 0.015, -0.06]);
        context.addBoxCollider({ x0: -half, z0: -0.5, x1: half, z1: 0 });
    });

/** What a bather left in the stall: a soap, a dropped towel, a bottle, a pair of sandals, or nothing. */
const addShowerLitter = (context: ChunkContext, half: number): void => {
    const { mesh, random } = context;
    const litter = random.pick(['soap', 'towel', 'bottle', 'sandals', 'puddle', 'none', 'none'] as const);
    if (litter === 'soap')
        mesh.orientedBox(
            random.pick(['plasticBeige', 'plasticWhite', 'plasticYellow'] as const),
            [random.range(-0.3, 0.3), 0.02, random.range(0.5, 1)],
            [0.09, 0.035, 0.06],
            [0, random.range(0, 3), 0],
            0.012,
        );
    else if (litter === 'towel')
        mesh.orientedBox(
            random.pick(['linen', 'fabric', 'plasticBeige'] as const),
            [random.range(-0.2, 0.2), 0.015, random.range(0.6, 1)],
            [0.6, 0.03, 0.4],
            [0, random.range(-0.6, 0.6), 0],
            0.012,
        );
    else if (litter === 'bottle')
        mesh.cylinder(
            random.pick(['plasticYellow', 'bottle', 'plasticRed', 'plasticWhite'] as const),
            [half * random.pick([-1, 1]) * 0.7, random.range(0.2, 0.5)],
            random.range(0.03, 0.045),
            [0, random.range(0.16, 0.24)],
            { segments: 8 },
        );
    else if (litter === 'sandals') {
        for (const dx of [-0.07, 0.07])
            mesh.orientedBox(
                'plasticRed',
                [dx + random.range(-0.15, 0.15), 0.012, 0.8],
                [0.1, 0.024, 0.26],
                [0, random.range(-0.5, 0.5), 0],
            );
    } else if (litter === 'puddle') {
        const [x, z] = [random.range(-0.25, 0.25), random.range(0.4, 0.9)];
        addPuddle(context, [x, z], [0.2, 0.15], { material: 'darkWater', height: 0.005 });
    }
};

/**
 * A shower stall: tiled side partitions with rounded fronts, a mixer, a riser and a rose that may be round,
 * a flat rain head or gone. Some hang a curtain, some keep a rubber mat. Open towards +z.
 */
export const addShowerStall = (context: ChunkContext, placement: PropPlacement, width = 1.2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const tile = random.pick(['serviceWall', 'serviceWall', 'grimeTile', 'laminate'] as const);
        const depth = random.range(1.15, 1.3);
        for (const x of [-half, half]) {
            mesh.box(tile, [x - 0.05, 0, -0.1], [x + 0.05, 2, depth], ['bottom', 'top']);
            mesh.cylinder('coping', [x, depth], 0.05, [0, 2], { segments: 12 });
            mesh.roundedBox('coping', [x - 0.06, 2, -0.1], [x + 0.06, 2.04, depth + 0.06], 0.015, 1);
            context.addBoxCollider({ x0: x - 0.05, z0: -0.1, x1: x + 0.05, z1: depth + 0.05 });
        }
        const pipe = random.pick(['chrome', 'chrome', 'brass', 'metalRust'] as const);
        mesh.tube(pipe, [0, 1.15, 0.05], [0, 2.1, 0.05], 0.016, 10);
        mesh.torus(pipe, [0, 2.1, 0.09], 0.04, 0.016, { axis: 'x', arc: Math.PI / 2 });
        mesh.tube(pipe, [0, 2.14, 0.09], [0, 2.14, 0.3], 0.016, 10);
        const head = random.pick(['round', 'round', 'rain', 'hand', 'gone'] as const);
        if (head === 'round')
            mesh.lathe(
                pipe,
                [0, 2.02, 0.32],
                [
                    [0, 0],
                    [0.085, 0],
                    [0.09, 0.02],
                    [0.06, 0.06],
                    [0.025, 0.1],
                    [0.02, 0.12],
                    [0, 0.12],
                ],
                16,
            );
        else if (head === 'rain') {
            mesh.cylinder(pipe, [0, 0.3], 0.16, [2.1, 2.125], { segments: 14 });
            mesh.disc('metalDark', [0, 0.3], [0, 0.15], 2.099, 'down');
        } else if (head === 'hand') {
            mesh.box('chrome', [-0.02, 1.9, 0.04], [0.02, 1.96, 0.07]);
            mesh.tube('plasticWhite', [0, 1.9, 0.06], [0.05, 1.5, 0.1], 0.025, 8);
            mesh.tube('chrome', [0.05, 1.5, 0.1], [0.12, 1.2, 0.16], 0.012, 6);
        }
        if (head === 'round') mesh.disc('metalDark', [0, 0.32], [0, 0.08], 2.019, 'down');
        mesh.cylinder(pipe, [0, 0.045], 0.05, [1.08, 1.22], { segments: 14 });
        mesh.box(pipe, [-0.014, 1.14, 0.045], [0.014, 1.16, 0.15]);
        mesh.sphere(pipe, [0, 1.15, 0.15], 0.018, 8);
        if (random.chance(0.7)) mesh.roundedBox('chrome', [0.25, 1.25, 0], [0.4, 1.27, 0.1], 0.008, 1);
        if (random.chance(0.5)) {
            mesh.disc('chrome', [0, 0.6], [0.05, 0.08], 0.004);
            mesh.disc('metalDark', [0, 0.6], [0, 0.05], 0.003);
        } else {
            mesh.box('metalDark', [-0.09, 0, 0.51], [0.09, 0.006, 0.69], ['bottom']);
        }
        if (random.chance(0.35)) {
            // A rail across the front and a curtain drawn back to one side.
            mesh.tube('chrome', [-half, 1.95, depth - 0.05], [half, 1.95, depth - 0.05], 0.01, 6);
            const drawn = random.range(0.25, 0.6) * width;
            const from = random.chance(0.5) ? -half + 0.05 : half - 0.05 - drawn;
            mesh.box(
                random.pick(['plasticWhite', 'linen', 'plasticYellow', 'fabric'] as const),
                [from, 0.3, depth - 0.06],
                [from + drawn, 1.93, depth - 0.04],
            );
        }
        mesh.cylinder('chrome', [0, 0.6], 0.07, [0, 0.003], { segments: 12 });
        for (const y of [0.5, 1.0, 1.5])
            for (const x of [-half, half])
                mesh.box(
                    'grimeTile',
                    [x - 0.052, y - 0.006, -0.098],
                    [x + 0.052, y + 0.006, depth - 0.002],
                    ['bottom', 'top'],
                );
        mesh.box('serviceWall', [-half + 0.05, 0, -0.1], [half - 0.05, 0.06, -0.02], ['bottom']);
        mesh.box('laminate', [half - 0.2, 1.0, -0.1], [half - 0.05, 1.03, 0.15]);
        mesh.cylinder('plasticYellow', [half - 0.12, 0.02], 0.035, [1.03, 1.18], { segments: 8 });
        mesh.box('chrome', [-0.012, 1.17, 0.14], [0.012, 1.19, 0.2]);
        for (const x of [-0.1, 0.1]) mesh.sphere(pipe, [x, 1.16, 0.06], 0.022, 6);
        addShowerLitter(context, half);
    });

/** A bucket's colour: the yellow of a cleaner's, or one gone to grey, red or blue. */
const bucketColours = ['plasticYellow', 'plasticYellow', 'plasticRed', 'metalPaint', 'plasticWhite'] as const;

/** A mop, a broom or a squeegee leant in, a wet floor sign set by it, or the bucket left alone. */
export const addMopBucket = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const colour = random.pick(bucketColours);
        const state = random.pick(['mop', 'mop', 'broom', 'squeegee', 'empty', 'spilt'] as const);
        if (state === 'spilt') {
            // Knocked over on its side, a dark spill running from it.
            mesh.tube(colour, [-0.17, 0.2, 0], [0.17, 0.2, 0], 0.19, 10, true);
            addPuddle(context, [0.42, 0], [0.34, 0.22], { material: 'darkWater', height: 0.004 });
            mesh.tube('woodPanel', [-0.25, 0.04, 0.1], [-0.9, 0.04, 0.5], 0.014, 6);
            context.addBoxCollider({ x0: -0.3, z0: -0.22, x1: 0.3, z1: 0.22 });
            return;
        }
        mesh.cylinder(colour, [0, 0], 0.17, [0.02, 0.36], { topRadius: 0.21, segments: 12 });
        mesh.cylinder(colour, [0, 0], 0.215, [0.34, 0.37], { segments: 12 });
        mesh.cylinder('metalDark', [0, 0], 0.19, [0.12, 0.14], { segments: 12 });
        mesh.box('plasticWhite', [-0.06, 0.2, 0.185], [0.06, 0.28, 0.19], ['n']);
        for (const [x, z] of [
            [-0.12, -0.12],
            [0.12, -0.12],
            [-0.12, 0.12],
            [0.12, 0.12],
        ])
            mesh.cylinder('rubber', [x, z], 0.025, [0, 0.03], { segments: 6 });
        mesh.tube('chrome', [-0.2, 0.34, 0], [0, 0.5, 0], 0.006, 4);
        mesh.tube('chrome', [0.2, 0.34, 0], [0, 0.5, 0], 0.006, 4);
        mesh.disc('darkWater', [0, 0], [0, 0.2], random.range(0.2, 0.3));
        if (state === 'mop' || state === 'empty') mesh.box('metalPaint', [-0.2, 0.36, -0.12], [0.2, 0.4, 0.12]);
        const lean = random.range(0.1, 0.25);
        if (state === 'mop') {
            mesh.tube('woodPanel', [0, 0.3, 0], [lean, 1.5, 0.05], 0.014, 6);
            mesh.cylinder('linen', [0, 0], 0.07, [0.38, 0.5], { topRadius: 0.1, segments: 8 });
        } else if (state === 'broom') {
            mesh.tube('woodPanel', [0.05, 0.35, 0.1], [0.05 + lean, 1.45, 0.14], 0.013, 6);
            mesh.orientedBox('plasticBeige', [0.2, 0.2, 0.28], [0.3, 0.1, 0.05], [0.9, 0.3, 0]);
        } else if (state === 'squeegee') {
            mesh.tube('metalPaint', [-0.05, 0.3, 0.05], [-0.05 - lean, 1.3, 0.1], 0.012, 6);
            mesh.box('rubber', [-0.3, 0.02, 0.22], [0.1, 0.06, 0.25]);
        }
        if (random.chance(0.3)) {
            // The yellow A-frame sign, set beside it.
            for (const side of [-1, 1])
                mesh.orientedBox('plasticYellow', [0.5, 0.28, side * 0.07], [0.28, 0.54, 0.012], [side * 0.2, 0, 0]);
        }
        context.addCircleCollider([0, 0], 0.24);
    });

/**
 * A cleaner's trolley: a frame on casters, a bin bag hung on one side under the top shelf, and racks of
 * bottles, rags and rolls. The top shelf is often bare, and anything left on it stays.
 */
export const addCleaningTrolley = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const frame = random.pick(['metalPaint', 'metalPaint', 'plasticYellow', 'plasticRed', 'metalDark'] as const);
        const handle = random.chance(0.5);
        for (const x of [-0.4, 0.4])
            for (const z of [-0.2, 0.2]) {
                mesh.cylinder('rubber', [x, z], 0.04, [0, 0.08], { segments: 6 });
                mesh.tube('chrome', [x, 0.08, z], [x, handle && z < 0 ? 1.0 : 0.95, z], 0.014, 6);
            }
        for (const y of [0.3, 0.62]) mesh.box(frame, [-0.44, y, -0.24], [0.44, y + 0.03, 0.24]);
        mesh.box(frame, [-0.44, 0.95, -0.24], [0.44, 0.97, -0.2]);
        if (handle) mesh.tube('chrome', [-0.4, 1.0, -0.2], [0.4, 1.0, -0.2], 0.014, 6);
        for (const y of [0.3, 0.62]) {
            mesh.box('metalDark', [-0.45, y - 0.01, -0.25], [0.45, y + 0.05, -0.23]);
            mesh.box('metalDark', [-0.45, y - 0.01, 0.23], [0.45, y + 0.05, 0.25]);
            mesh.box('metalDark', [-0.45, y - 0.01, -0.25], [-0.43, y + 0.05, 0.25]);
            mesh.box('metalDark', [0.43, y - 0.01, -0.25], [0.45, y + 0.05, 0.25]);
        }
        for (const x of [-0.4, 0.4])
            for (const z of [-0.2, 0.2]) mesh.cylinder('metalDark', [x, z], 0.03, [0.07, 0.09], { segments: 6 });
        for (const x of [-0.4, 0.4]) mesh.tube('chrome', [x, 0.9, -0.2], [x, 0.9, 0.2], 0.01, 4);
        mesh.box('plasticWhite', [-0.1, 0.72, -0.21], [0.1, 0.82, -0.2], ['s']);
        const side = random.pick([-1, 1] as const);
        const bag = random.pick(['plasticBeige', 'plasticBeige', 'metalDark', 'plasticWhite'] as const);
        mesh.cylinder(bag, [side * 0.2, 0], 0.18, [0.1, 0.62], { segments: 8 });
        if (random.chance(0.25)) mesh.cylinder(bag, [-side * 0.25, 0], 0.13, [0.1, 0.3], { segments: 8 });
        const bottles = random.integer(1, 3);
        for (let n = 0; n < bottles; n++) {
            const kind = random.pick(['bottle', 'plasticRed', 'plasticYellow', 'plasticWhite'] as const);
            mesh.cylinder(kind, [random.range(-0.38, 0.38), random.range(-0.14, 0.14)], 0.045, [0.33, 0.52], {
                segments: 6,
            });
        }
        // The top shelf holds supplies on one half, or linen, or nothing; what is not covered is offered.
        const top = 0.65;
        const used = random.pick(['bare', 'bare', 'supplies', 'linen'] as const);
        const covered = -side * 0.22;
        if (used === 'supplies')
            for (let n = random.integer(2, 4); n > 0; n--) {
                const kind = random.pick(['bottle', 'plasticRed', 'linen', 'plasticYellow'] as const);
                const x = covered + random.range(-0.17, 0.17);
                mesh.cylinder(kind, [x, random.range(-0.14, 0.14)], 0.045, [top, top + random.range(0.12, 0.22)], {
                    segments: 6,
                });
            }
        else if (used === 'linen')
            mesh.orientedBox(
                random.pick(['linen', 'fabric', 'plasticBeige'] as const),
                [covered, top + 0.08, 0],
                [0.34, 0.16, 0.3],
                [0, random.range(-0.4, 0.4), 0],
                0.02,
            );
        const [x0, x1] = used === 'bare' ? [-0.42, 0.42] : side > 0 ? [-0.42, -0.05] : [0.05, 0.42];
        context.addSurface({ x0, z0: -0.18, x1, z1: 0.22 }, top, 'shelf');
        context.addBoxCollider({ x0: -0.46, z0: -0.26, x1: 0.46, z1: 0.26 });
    });

/**
 * A changing cabin `width` wide and `depth` deep, its back to the wall: the placement is the middle of its
 * back, facing out. Partitions either side on short legs, a bench across the back (slats, slab or plank), a
 * hook with a towel, now and then a shelf or a mirror, and a curtain on a rail or a half door across the front.
 */
export const addChangingCabin = (context: ChunkContext, placement: PropPlacement, width = 1.1, depth = 1.3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const partition = random.pick(['laminate', 'laminate', 'metalPaint', 'woodPanel', 'plasticBeige'] as const);
        for (const x of [-half + 0.02, half - 0.02]) {
            mesh.box(partition, [x - 0.015, 0.15, 0], [x + 0.015, 2, depth]);
            mesh.cylinder('chrome', [x, depth - 0.04], 0.018, [0, 0.15], { segments: 6 });
            context.addBoxCollider({ x0: x - 0.02, z0: 0, x1: x + 0.02, z1: depth });
        }
        const front = random.pick(['curtain', 'curtain', 'door', 'open'] as const);
        if (front === 'curtain') {
            mesh.tube('chrome', [-half + 0.02, 1.96, depth - 0.04], [half - 0.02, 1.96, depth - 0.04], 0.01, 6);
            const drawn = random.range(0.18, 0.5) * width;
            const from = random.chance(0.5) ? -half + 0.04 : half - 0.04 - drawn;
            const cloth = random.pick(['fabric', 'fabric', 'linen', 'fabricDark', 'plasticYellow'] as const);
            mesh.box(cloth, [from, 0.4, depth - 0.07], [from + drawn, 1.93, depth - 0.03]);
            context.withDetail('curtain', () => {
                const folds = Math.max(3, Math.round(drawn / 0.07));
                for (let fold = 0; fold < folds; fold++) {
                    const x = from + ((fold + 0.5) * drawn) / folds;
                    mesh.taperedTube(cloth, [x, 1.92, depth - 0.05], [x, 0.38, depth - 0.05], [0.026, 0.036], 6);
                    mesh.box('chrome', [x - 0.004, 1.925, depth - 0.055], [x + 0.004, 1.975, depth - 0.025]);
                }
            });
        } else if (front === 'door') {
            // A louvred half door, hinged on one side, shut or standing a little ajar.
            const swing = random.range(0, 0.7);
            const hinge = random.pick([-1, 1] as const);
            const reach = half - 0.05;
            const doorway = doorwayOnFace([-reach, reach], [0.25, 1.75], depth - 0.04, hinge > 0);
            addPropDoor(context, doorway, { style: 'plank', stands: swing }, () =>
                mesh.orientedBox(partition, [0, 1, depth - 0.04], [reach * 2, 1.5, 0.025], [0, 0, 0]),
            );
        }
        const bench = random.pick(['teak', 'teak', 'laminate', 'woodPanel', 'plasticBeige'] as const);
        const seat = random.range(0.42, 0.48);
        const slabbed = random.chance(0.4);
        if (slabbed) mesh.box(bench, [-half + 0.05, seat - 0.05, 0.02], [half - 0.05, seat, 0.44]);
        else
            for (const z of [0.02, 0.16, 0.3])
                mesh.box(bench, [-half + 0.05, seat - 0.04, z], [half - 0.05, seat, z + 0.12]);
        const legs = random.chance(0.5);
        for (const x of [-half + 0.08, half - 0.12])
            if (legs) mesh.tube('chrome', [x + 0.02, 0, 0.1], [x + 0.02, seat - 0.04, 0.1], 0.014, 6);
            else mesh.box('metalDark', [x, 0, 0.06], [x + 0.04, seat - 0.04, 0.38]);
        const hooks = random.integer(1, 3);
        for (let n = 0; n < hooks; n++) {
            const x = -half + 0.2 + ((width - 0.4) * (n + 0.5)) / hooks;
            mesh.tube('chrome', [x, 1.65, 0], [x, 1.68, 0.09], 0.008, 6);
            if (random.chance(0.35))
                mesh.box(
                    random.pick(['linen', 'fabric', 'plasticRed'] as const),
                    [x - 0.09, 1.1, 0.02],
                    [x + 0.09, 1.65, 0.05],
                );
        }
        const shelf = random.chance(0.3);
        if (shelf) {
            mesh.box('woodPanel', [-half + 0.06, 1.45, 0], [half - 0.06, 1.475, 0.22]);
            context.addSurface({ x0: -half + 0.08, z0: 0.02, x1: half - 0.08, z1: 0.2 }, 1.475, 'shelf');
        }
        if (!shelf && random.chance(0.35)) mesh.box('chrome', [-0.25, 1.1, 0], [0.25, 1.75, 0.01], ['s']);
        context.addBoxCollider({ x0: -half + 0.05, z0: 0, x1: half - 0.05, z1: 0.46 });
        context.addSeat([0, seat, 0.22], { span: Math.max(0, half - 0.4), backless: true });
        context.addSurface({ x0: -half + 0.07, z0: 0.04, x1: half - 0.07, z1: 0.42 }, seat, 'seat');
        context.withDetail('cabin', () => {
            for (const x of [-half + 0.02, half - 0.02]) {
                mesh.box('chrome', [x - 0.02, 2, 0], [x + 0.02, 2.018, depth]);
                mesh.box('chrome', [x - 0.021, 0.15, depth - 0.012], [x + 0.021, 2, depth + 0.006]);
                mesh.cylinder('chrome', [x, depth - 0.04], 0.034, [0, 0.014], { segments: 8 });
            }
        });
    });

/** How a washstand's body and top come out: tiled or painted below, stone, teak or laminate above. */
const washstandBodies = ['serviceWall', 'serviceWall', 'laminate', 'metalPaint', 'grimeTile'] as const;

/**
 * A washstand `length` long, its back to the wall: the placement is the middle of its back, facing out. A top
 * with a round or square basin and a pillar tap or a lever every 0.8 to 1 m, soap here and there; the stone
 * between the basins is free to leave things on.
 */
export const addWashstand = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const body = random.pick(washstandBodies);
        const slab = random.pick(['coping', 'coping', 'teak', 'laminate'] as const);
        mesh.box(body, [-half, 0, 0], [half, 0.82, 0.55], ['bottom']);
        mesh.box(slab, [-half - 0.02, 0.82, 0], [half + 0.02, 0.86, 0.58], ['bottom']);
        if (random.chance(0.4)) mesh.box(slab, [-half - 0.02, 0.86, 0], [half + 0.02, 0.95, 0.03]);
        const square = random.chance(0.4);
        const lever = random.chance(0.4);
        const pitch = random.pick([0.8, 0.9, 1]);
        const basins = Math.max(1, Math.floor(length / pitch));
        const centres: number[] = [];
        for (let k = 0; k < basins; k++) {
            const x = -half + ((k + 0.5) * length) / basins;
            centres.push(x);
            if (square) {
                mesh.box('plasticWhite', [x - 0.2, 0.86, 0.12], [x + 0.2, 0.885, 0.52]);
                mesh.box('metalDark', [x - 0.15, 0.885, 0.17], [x + 0.15, 0.886, 0.47], ['bottom']);
                mesh.box('metalDark', [x - 0.02, 0.885, 0.3], [x + 0.02, 0.8855, 0.34], ['bottom']);
            } else {
                mesh.disc('plasticWhite', [x, 0.32], [0, 0.19], 0.862);
                mesh.ring('plasticWhite', [x, 0.32], 0.19, [0.86, 0.885], 'outward');
                mesh.disc('plasticWhite', [x, 0.32], [0.16, 0.19], 0.885);
                mesh.disc('metalDark', [x, 0.32], [0, 0.025], 0.864);
            }
            if (random.chance(0.1)) continue;

            mesh.tube('chrome', [x, 0.86, 0.06], [x, 1.04, 0.06], 0.014, 8);
            if (lever) {
                mesh.tube('chrome', [x, 1.04, 0.06], [x, 1.0, 0.2], 0.012, 8);
                mesh.box('chrome', [x - 0.01, 0.92, 0.05], [x + 0.01, 0.94, 0.14]);
            } else {
                mesh.tube('chrome', [x, 1.04, 0.06], [x, 1.02, 0.17], 0.012, 8);
            }
            if (random.chance(0.3)) {
                mesh.box('plasticWhite', [x - 0.22, 0.86, 0.02], [x - 0.16, 0.95, 0.08]);
                mesh.box('chrome', [x - 0.21, 0.95, 0.03], [x - 0.17, 0.97, 0.07]);
            }
        }
        // The stone between the basins, and either end of the run.
        const edges = [-half + 0.04, ...centres.flatMap((x) => [x - 0.17, x + 0.17]), half - 0.04];
        for (let k = 0; k < edges.length; k += 2) {
            const [a, b] = [edges[k], edges[k + 1]];
            if (b - a < 0.2) continue;
            context.addSurface({ x0: a + 0.04, z0: 0.1, x1: b - 0.04, z1: 0.5 }, 0.86, 'counter');
        }
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.58 });
        context.withDetail('washstand', () => {
            const doors = Math.max(2, Math.round(length / 0.5));
            mesh.box('metalDark', [-half + 0.01, 0, 0.54], [half - 0.01, 0.08, 0.554], ['n']);
            for (let door = 0; door < doors; door++) {
                const x0 = -half + (door * length) / doors + 0.008;
                const x1 = -half + ((door + 1) * length) / doors - 0.008;
                raisedFrame(mesh, body, [x0, 0.1], [x1, 0.8], 0.55, { width: 0.04 });
                stud(mesh, 'chrome', [door % 2 ? x0 + 0.02 : x1 - 0.02, 0.62, 0.57], 0.026);
            }
            for (const x of centres)
                if (!square) {
                    mesh.cylinder('plasticWhite', [x, 0.32], 0.194, [0.858, 0.884], { segments: 24, capped: false });
                    stud(mesh, 'chrome', [x, 0.866, 0.32], 0.03);
                }
        });
    });

/**
 * A changing-room bench `length` long along x, facing +z: teak slats, a laminate slab, tubular slats or a
 * plank on blocks, now and then a rack for shoes below. Wherever it stands, someone sat here.
 */
export const addServiceBench = (context: ChunkContext, placement: PropPlacement, length = 1.8): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const style = random.pick(['slats', 'slab', 'tubular', 'plank'] as const);
        const depth = random.range(0.3, 0.42);
        const height = random.range(0.42, 0.47);
        const [d, inset] = [depth / 2, 0.22];
        if (style === 'slats') {
            const wood = random.pick(['teak', 'woodPanel', 'laminate'] as const);
            for (const x of [-half + inset, half - inset]) {
                mesh.box('metalDark', [x - 0.02, 0, -d], [x + 0.02, height - 0.04, -d + 0.04]);
                mesh.box('metalDark', [x - 0.02, 0, d - 0.04], [x + 0.02, height - 0.04, d]);
                mesh.box('metalDark', [x - 0.03, height - 0.05, -d], [x + 0.03, height - 0.04, d]);
            }
            const slats = random.integer(3, 4);
            for (let n = 0; n < slats; n++) {
                const w = (depth - 0.02 * (slats - 1)) / slats;
                const z = -d + n * (w + 0.02);
                mesh.box(wood, [-half, height - 0.04, z], [half, height, z + w]);
            }
        } else if (style === 'slab') {
            mesh.roundedBox(
                random.pick(['laminate', 'plasticBeige', 'woodPanel'] as const),
                [-half, height - 0.05, -d],
                [half, height, d],
                0.012,
                1,
            );
            for (const x of [-half + inset, half - inset])
                mesh.box('metalPaint', [x - 0.02, 0, -d + 0.03], [x + 0.02, height - 0.05, d - 0.03]);
        } else if (style === 'tubular') {
            for (const x of [-half + inset, half - inset]) {
                mesh.tube('chrome', [x, 0, -d + 0.03], [x, height - 0.03, -d + 0.03], 0.015, 6);
                mesh.tube('chrome', [x, 0, d - 0.03], [x, height - 0.03, d - 0.03], 0.015, 6);
                mesh.tube('chrome', [x, 0.05, -d + 0.03], [x, 0.05, d - 0.03], 0.012, 6);
            }
            for (const z of [-d + 0.02, -0.04, d - 0.1])
                mesh.box('plasticBeige', [-half, height - 0.035, z], [half, height, z + 0.1]);
        } else {
            for (const x of [-half + inset, half - inset])
                mesh.box('concreteBlock', [x - 0.12, 0, -d + 0.02], [x + 0.12, height - 0.05, d - 0.02], ['bottom']);
            mesh.box('woodPanel', [-half, height - 0.05, -d], [half, height, d]);
        }
        if (style !== 'plank' && random.chance(0.3)) {
            mesh.box('metalDark', [-half + inset, 0.1, -d + 0.03], [half - inset, 0.115, d - 0.03]);
            if (random.chance(0.5))
                addSmallThing(
                    context,
                    { position: [random.range(-half + 0.5, half - 0.5), 0], turns: 0, elevation: 0.115 },
                    'flipFlops',
                    random,
                );
        }
        context.addBoxCollider({ x0: -half, z0: -d, x1: half, z1: d });
        context.addSeat([0, height, 0], { span: Math.max(0, half - 0.3), backless: true });
        context.addSurface({ x0: -half + 0.04, z0: -d + 0.03, x1: half - 0.04, z1: d - 0.03 }, height, 'seat');
    });

/**
 * A workbench `length` long against a wall: the placement is the middle of its back, facing out. A
 * plank, steel or laminate top on a frame, a pegboard of tools above, a vice at one end, drawers or a low
 * shelf below, a toolbox left by the vice. The rest of the top is bare.
 */
export const addWorkbench = (context: ChunkContext, placement: PropPlacement, length = 1.8): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const depth = random.range(0.6, 0.75);
        const height = random.range(0.85, 0.95);
        const top = random.pick(['woodPanel', 'teak', 'metalPaint', 'laminate'] as const);
        const frame = random.pick(['metalDark', 'metalPaint', 'woodPanel'] as const);
        mesh.box(top, [-half, height - 0.05, 0], [half, height, depth]);
        const end = random.pick([-1, 1] as const);
        mesh.box(frame, [-half, height - 0.1, 0.02], [half, height - 0.05, depth - 0.02]);
        mesh.box('metalDark', [-half - 0.005, height - 0.045, 0], [half + 0.005, height - 0.04, depth]);
        mesh.box(top, [-half, height, depth - 0.03], [half, height + 0.015, depth]);
        for (const x of [-half + 0.05, half - 0.05])
            for (const z of [0.05, depth - 0.05])
                mesh.box(frame, [x - 0.04, 0, z - 0.04], [x + 0.04, height - 0.05, z + 0.04], ['bottom']);
        const below = random.pick(['shelf', 'drawers', 'both'] as const);
        if (below !== 'drawers') mesh.box(frame, [-half + 0.05, 0.2, 0.03], [half - 0.05, 0.225, depth - 0.03]);
        if (below !== 'shelf') {
            const [a, b] = end > 0 ? [-half + 0.05, -half + 0.6] : [half - 0.6, half - 0.05];
            mesh.box(frame, [a, 0.1, 0.03], [b, height - 0.05, depth - 0.03], ['bottom']);
            for (let n = 0; n < 3; n++) {
                const y = 0.15 + n * ((height - 0.3) / 3);
                mesh.box('metalDark', [a + 0.04, y, depth - 0.03], [b - 0.04, y + 0.015, depth - 0.02], ['n']);
                mesh.box(
                    'chrome',
                    [(a + b) / 2 - 0.06, y + 0.15, depth - 0.02],
                    [(a + b) / 2 + 0.06, y + 0.165, depth - 0.005],
                    ['n'],
                );
            }
        }
        // A pegboard of tools on the wall above it.
        if (random.chance(0.7)) {
            mesh.box('woodPanel', [-half + 0.1, height + 0.3, 0], [half - 0.1, height + 0.95, 0.02]);
            for (let n = random.integer(3, 6); n > 0; n--) {
                const x = random.range(-half + 0.25, half - 0.25);
                const y = height + random.range(0.4, 0.85);
                if (random.chance(0.5)) {
                    mesh.tube('metalDark', [x, y - 0.18, 0.05], [x, y, 0.05], 0.01, 5);
                    mesh.box('chrome', [x - 0.05, y, 0.03], [x + 0.05, y + 0.04, 0.07]);
                } else
                    mesh.box(
                        random.pick(['plasticRed', 'plasticYellow', 'metalDark'] as const),
                        [x - 0.04, y - 0.12, 0.02],
                        [x + 0.04, y, 0.06],
                    );
            }
        }
        const vice = random.chance(0.7);
        const clutter = end * (half - 0.55);
        if (vice) {
            mesh.box(
                'metalDark',
                [end * (half - 0.2) - 0.07, height, 0.06],
                [end * (half - 0.2) + 0.07, height + 0.1, 0.2],
            );
            mesh.tube(
                'chrome',
                [end * (half - 0.2), height + 0.05, 0.2],
                [end * (half - 0.2), height + 0.05, 0.4],
                0.01,
                6,
            );
        }
        const toolbox = random.chance(0.5);
        if (toolbox)
            addSmallThing(context, { position: [clutter, depth / 2], turns: 0, elevation: height }, 'toolbox', random);
        const free = vice || toolbox ? [half - 0.8] : [half - 0.05];
        const [x0, x1] = end > 0 ? [-half + 0.05, free[0]] : [-free[0], half - 0.05];
        context.addSurface({ x0, z0: 0.06, x1, z1: depth - 0.06 }, height, 'table');
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: depth });
    });

/**
 * A roll cage trolley: a steel base on four castors, mesh on three sides and a hinged bar across the open
 * front, linen stacked in it to any height, a label holder on the side.
 */
const drawRollCage = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const [hw, hd, top] = [0.4, 0.35, 1.7];
    for (const x of [-hw + 0.05, hw - 0.05])
        for (const z of [-hd + 0.05, hd - 0.05]) mesh.cylinder('rubber', [x, z], 0.04, [0, 0.1], { segments: 6 });
    mesh.box('metalPaint', [-hw, 0.1, -hd], [hw, 0.15, hd]);
    for (const [x, z] of [
        [-hw, -hd],
        [hw, -hd],
        [-hw, hd],
        [hw, hd],
    ])
        mesh.tube('metalDark', [x, 0.15, z], [x, top, z], 0.012, 5);
    for (let rail = 0; rail < 6; rail++) {
        const y = 0.45 + rail * 0.25;
        mesh.tube('metalDark', [-hw, y, -hd], [hw, y, -hd], 0.005, 4);
        for (const x of [-hw, hw]) mesh.tube('metalDark', [x, y, -hd], [x, y, hd], 0.005, 4);
    }
    for (const x of [-hw / 3, hw / 3]) mesh.tube('metalDark', [x, 0.15, -hd], [x, top, -hd], 0.005, 4);
    for (const z of [-hd / 3, hd / 3])
        for (const x of [-hw, hw]) mesh.tube('metalDark', [x, 0.15, z], [x, top, z], 0.005, 4);
    mesh.tube('metalDark', [-hw, top, -hd], [hw, top, -hd], 0.012, 5);
    for (const x of [-hw, hw]) mesh.tube('metalDark', [x, top, -hd], [x, top, hd], 0.012, 5);
    mesh.tube('metalDark', [-hw, 0.9, hd], [hw, 0.9, hd], 0.01, 5);
    const stack = random.pick([0.4, 0.8, 1.2, 1.5] as const);
    mesh.roundedBox(
        random.pick(['linen', 'plasticWhite', 'fabric', 'plasticBeige'] as const),
        [-hw + 0.03, 0.15, -hd + 0.03],
        [hw - 0.03, 0.15 + stack, hd - 0.03],
        0.04,
        1,
    );
    mesh.box('plasticWhite', [hw + 0.012, 1.4, -0.1], [hw + 0.02, 1.52, 0.1], ['w']);
    context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
};

/**
 * A laundry cart: a canvas bin on four casters, its linen heaped over the rim, half full, or empty and
 * waiting for the morning; or, as a `cage`, the roll cage trolley the linen travels in.
 */
export const addLaundryCart = (context: ChunkContext, placement: PropPlacement, form: 'bin' | 'cage' = 'bin'): void =>
    context.withFrame(placement, () => {
        if (form === 'cage') {
            drawRollCage(context);
            return;
        }
        const { mesh, random } = context;
        const [w, d] = [random.range(0.6, 0.8), random.range(0.45, 0.55)];
        const [hw, hd] = [w / 2, d / 2];
        const canvas = random.pick(['fabric', 'fabricDark', 'plasticBeige', 'linen'] as const);
        for (const x of [-hw + 0.05, hw - 0.05])
            for (const z of [-hd + 0.05, hd - 0.05]) mesh.cylinder('rubber', [x, z], 0.04, [0, 0.08], { segments: 6 });
        mesh.box('metalDark', [-hw, 0.08, -hd], [hw, 0.12, hd]);
        const wall = random.range(0.72, 0.86);
        mesh.box(canvas, [-hw, 0.12, -hd], [hw, wall, -hd + 0.015]);
        mesh.box(canvas, [-hw, 0.12, hd - 0.015], [hw, wall, hd]);
        mesh.box(canvas, [-hw, 0.12, -hd], [-hw + 0.015, wall, hd]);
        mesh.box(canvas, [hw - 0.015, 0.12, -hd], [hw, wall, hd]);
        const fill = random.pick(['heaped', 'heaped', 'half', 'empty'] as const);
        if (fill === 'heaped')
            mesh.orientedBox(
                random.pick(['linen', 'plasticWhite', 'plasticBeige'] as const),
                [0, wall + 0.02, 0],
                [w - 0.06, 0.26, d - 0.06],
                [random.range(-0.12, 0.12), random.range(-0.3, 0.3), random.range(-0.12, 0.12)],
                0.08,
            );
        else if (fill === 'half')
            mesh.box('linen', [-hw + 0.03, 0.12, -hd + 0.03], [hw - 0.03, wall * 0.6, hd - 0.03], ['bottom']);
        else mesh.box('metalDark', [-hw + 0.03, wall * 0.5, -hd + 0.03], [hw - 0.03, wall * 0.5 + 0.01, hd - 0.03]);
        if (random.chance(0.5)) mesh.tube('chrome', [-hw, 0.8, hd + 0.03], [hw, 0.8, hd + 0.03], 0.01, 6);
        for (const x of [-hw + 0.04, hw - 0.04])
            mesh.tube('metalDark', [x, 0.08, -hd], [x, wall + 0.04, -hd], 0.012, 5);
        for (const [x, z] of [
            [-hw, -hd],
            [hw, -hd],
            [-hw, hd],
            [hw, hd],
        ])
            mesh.tube('metalDark', [x, 0.1, z], [x, wall + 0.02, z], 0.012, 5);
        for (const z of [-hd, hd]) mesh.tube('metalDark', [-hw, wall, z], [hw, wall, z], 0.012, 5);
        for (const x of [-hw, hw]) mesh.tube('metalDark', [x, wall, -hd], [x, wall, hd], 0.012, 5);
        mesh.box('plasticWhite', [-0.08, wall - 0.25, hd], [0.08, wall - 0.12, hd + 0.004], ['s']);
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
    });

/**
 * A steel drum of oil or cleaner, standing with its lid on, or two on a pallet, or lying on its side where
 * it was rolled. A standing one has a flat lid to put things on.
 */
export const addServiceDrum = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const colour = random.pick([
            'metalRust',
            'metalDark',
            'plasticYellow',
            'plasticRed',
            'metalPaint',
            'paintYellow',
        ] as const);
        const state = random.weighted({ one: 3, pallet: 1.4, lying: 1 });
        const radius = 0.29;
        const drawn = (x: number, z: number, floor: number): void => {
            mesh.cylinder(colour, [x, z], radius, [floor, floor + 0.88], { segments: 12 });
            for (const y of [0.2, 0.44, 0.68])
                mesh.cylinder(colour, [x, z], radius + 0.008, [floor + y, floor + y + 0.025], { segments: 12 });
            mesh.cylinder('metalDark', [x, z], radius + 0.012, [floor + 0.88, floor + 0.9], { segments: 12 });
            mesh.cylinder('chrome', [x + 0.14, z + 0.08], 0.03, [floor + 0.9, floor + 0.915], { segments: 6 });
            mesh.cylinder('metalDark', [x - 0.12, z - 0.1], 0.02, [floor + 0.9, floor + 0.912], { segments: 6 });
            mesh.cylinder('metalDark', [x, z], radius + 0.005, [floor + 0.02, floor + 0.05], { segments: 12 });
            mesh.cylinder('metalDark', [x, z], 0.2, [floor + 0.9, floor + 0.903], { segments: 12, capped: false });
            mesh.box(
                'plasticWhite',
                [x - 0.1, floor + 0.34, z + radius - 0.005],
                [x + 0.1, floor + 0.55, z + radius + 0.003],
                ['s'],
            );
            mesh.box(
                'paintYellow',
                [x - 0.07, floor + 0.4, z + radius + 0.003],
                [x + 0.07, floor + 0.5, z + radius + 0.005],
            );
            context.addSurface({ x0: x - 0.2, z0: z - 0.2, x1: x + 0.2, z1: z + 0.2 }, floor + 0.9, 'table');
        };
        if (state === 'lying') {
            context.withoutSeats(() => {
                mesh.tube(colour, [-0.44, radius, 0], [0.44, radius, 0], radius, 12, true);
                for (const x of [-0.3, 0, 0.3])
                    mesh.tube('metalDark', [x - 0.012, radius, 0], [x + 0.012, radius, 0], radius + 0.008, 12, true);
            });
            if (random.chance(0.5))
                addPuddle(context, [0.6, 0.05], [0.26, 0.24], { material: 'darkWater', height: 0.004 });
            context.addBoxCollider({ x0: -0.46, z0: -0.3, x1: 0.46, z1: 0.3 });
        } else if (state === 'pallet') {
            for (const x of [-0.55, 0, 0.55]) mesh.box('woodPanel', [x - 0.06, 0, -0.35], [x + 0.06, 0.12, 0.35]);
            mesh.box('woodPanel', [-0.62, 0.12, -0.35], [0.62, 0.15, 0.35]);
            drawn(-0.31, 0, 0.15);
            if (random.chance(0.7)) drawn(0.31, 0, 0.15);
            context.addBoxCollider({ x0: -0.64, z0: -0.37, x1: 0.64, z1: 0.37 });
        } else {
            drawn(0, 0, 0);
            context.addCircleCollider([0, 0], 0.31);
        }
    });

/** A yellow A-frame wet-floor sign, set where someone once mopped. */
export const addWetFloorSign = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const lean = random.range(0.18, 0.26);
        for (const side of [-1, 1]) {
            mesh.orientedBox('plasticYellow', [0, 0.3, side * 0.08], [0.3, 0.6, 0.012], [side * lean, 0, 0]);
            mesh.box(
                'metalDark',
                [-0.1, 0.38, side * (0.08 + lean * 0.12)],
                [0.1, 0.5, side * (0.08 + lean * 0.12) + side * 0.008],
            );
        }
        mesh.tube('metalDark', [-0.14, 0.58, 0], [0.14, 0.58, 0], 0.01, 4);
        mesh.box('rubber', [-0.15, 0, -0.12], [-0.12, 0.015, 0.12]);
        mesh.box('rubber', [0.12, 0, -0.12], [0.15, 0.015, 0.12]);
        for (const side of [-1, 1]) {
            mesh.box(
                'plasticRed',
                [-0.05, 0.38, side * (0.08 + lean * 0.12) + side * 0.008],
                [0.05, 0.43, side * (0.08 + lean * 0.12) + side * 0.011],
            );
            mesh.box(
                'plasticRed',
                [-0.012, 0.44, side * (0.08 + lean * 0.12) + side * 0.008],
                [0.012, 0.5, side * (0.08 + lean * 0.12) + side * 0.011],
            );
        }
        context.addCircleCollider([0, 0], 0.22);
    });

/** A boiler's lid bolts, control panel, pipe stubs, pressure gauge and sight glass. */
const drawBoilerFittings = (context: ChunkContext, radius: number, height: number): void => {
    const { mesh } = context;
    for (const bolt of [0, 1, 2, 3, 4, 5].map((step) => (step * Math.PI) / 3))
        mesh.cylinder('chrome', [Math.cos(bolt) * 0.13, Math.sin(bolt) * 0.13], 0.012, [height + 0.04, height + 0.06], {
            segments: 5,
        });
    mesh.box('metalDark', [-0.2, 0.32, radius + 0.05], [0.2, 0.36, radius + 0.058], ['n']);
    mesh.box('signalAmber', [-0.04, 0.5, radius + 0.05], [0.04, 0.54, radius + 0.056]);
    mesh.box('metalDark', [0.2, 0.4, radius + 0.04], [0.28, 0.66, radius + 0.075]);
    mesh.box('metalDark', [-0.46, 0.58, radius - 0.05], [-0.34, 0.62, radius + 0.02]);
    mesh.box('metalDark', [-0.46, 1.18, radius - 0.05], [-0.34, 1.22, radius + 0.02]);
    for (const side of [-1, 1]) {
        mesh.tube(
            'metalDark',
            [side * radius * 0.7, 0.5, -radius - 0.4],
            [side * radius * 0.7, 0.5, -radius - 0.46],
            0.075,
            8,
            true,
        );
        mesh.tube(
            'metalDark',
            [side * radius * 0.7, 0.5, -radius * 0.5 - 0.1],
            [side * radius * 0.7, 0.5, -radius * 0.5 - 0.15],
            0.07,
            8,
            true,
        );
    }
    mesh.cylinder('brass', [0.35, radius - 0.06], 0.07, [1.0, 1.04], { segments: 12 });
    mesh.disc('porcelain', [0.35, radius - 0.02], [0, 0.06], 1.041);
    mesh.tube('glass', [-0.4, 0.6, radius - 0.03], [-0.4, 1.2, radius - 0.03], 0.012, 6);
};

/**
 * A boiler standing on a plinth: a fat insulated cylinder under a steel jacket, a gauge, a sight glass, a
 * burner hatch at +z and a flue to the ceiling. Some are lagged in cloth, some in paint, a few leak.
 */
export const addBoiler = (context: ChunkContext, placement: PropPlacement, radius = 0.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('boiler', [0, 1, 0]);
        const jacket = random.pick(['metalPaint', 'metalPaint', 'metalRust', 'chrome', 'serviceWall'] as const);
        const height = random.range(1.5, 1.9);
        mesh.cylinder('concrete', [0, 0], radius + 0.1, [0, 0.15], { segments: 16 });
        mesh.cylinder(jacket, [0, 0], radius, [0.15, height], { segments: 18 });
        mesh.disc(jacket, [0, 0], [0, radius], height + 0.001);
        for (const y of [0.4, 0.9, 1.3]) mesh.torus('metalDark', [0, y, 0], radius + 0.01, 0.015, { axis: 'y' });
        mesh.box('metalDark', [-0.22, 0.3, radius - 0.02], [0.22, 0.75, radius + 0.04], ['n']);
        mesh.box('metalRust', [-0.16, 0.38, radius + 0.04], [0.16, 0.68, radius + 0.05], ['n']);
        mesh.cylinder('metalDark', [0, 0], radius + 0.015, [height - 0.05, height], { segments: 18 });
        mesh.cylinder('metalDark', [0, 0], radius + 0.015, [0.15, 0.2], { segments: 18 });
        mesh.cylinder('metalDark', [0, 0], 0.16, [height, height + 0.04], { segments: 10 });
        drawBoilerFittings(context, radius, height);
        const flue = random.range(0.08, 0.12);
        mesh.cylinder('metalDark', [0, 0], flue, [height, context.ceilingHeight], { segments: 10 });
        for (const side of [-1, 1])
            mesh.tube(
                'metalDark',
                [side * radius * 0.7, 0.5, -radius * 0.5],
                [side * radius * 0.7, 0.5, -radius - 0.45],
                0.05,
                8,
            );
        if (random.chance(0.25))
            addPuddle(context, [-0.05, radius + 0.3], [0.24, 0.26], { material: 'darkWater', height: 0.004 });
        context.addCircleCollider([0, 0], radius + 0.12);
    });

/** A pump on a steel skid: a motor and a snail-shell housing joined, pipes in and out, a pressure dial on top. */
export const addPumpUnit = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('boiler', [0, 0.5, 0]);
        const paint = random.pick(['plasticRed', 'signalGreen', 'fairBlue', 'metalPaint'] as const);
        mesh.box('metalDark', [-0.6, 0, -0.3], [0.6, 0.12, 0.3]);
        mesh.cylinder(paint, [-0.25, 0], 0.2, [0.12, 0.52], { segments: 14 });
        mesh.roundedBox(paint, [-0.5, 0.12, -0.2], [-0.05, 0.45, 0.2], 0.04, 1);
        mesh.sphere('metalPaint', [0.25, 0.32, 0], 0.22, 14);
        mesh.tube('metalPaint', [-0.05, 0.3, 0], [0.25, 0.32, 0], 0.1, 10);
        mesh.tube('metalDark', [0.25, 0.32, 0], [0.25, 1.5, 0], 0.06, 10);
        mesh.tube('metalDark', [0.25, 0.32, 0], [0.7, 0.32, 0], 0.06, 10);
        for (const x of [0.25, 0.7])
            mesh.torus('metalDark', [x, x > 0.5 ? 0.32 : 1.0, 0], 0.075, 0.012, { axis: x > 0.5 ? 'x' : 'y' });
        for (const x of [0.25, 0.7]) {
            const y = x > 0.5 ? 0.32 : 1.0;
            mesh.tube('metalDark', [x, y - 0.03, 0], [x, y + 0.03, 0], 0.09, 10, true);
        }
        mesh.tube('metalDark', [0.25, 0.7, 0], [0.25, 0.76, 0], 0.085, 10, true);
        mesh.box('metalDark', [0.78, 0.3, -0.08], [0.82, 0.34, 0.08]);
        for (const x of [-0.5, 0.5])
            for (const z of [-0.25, 0.25]) mesh.cylinder('metalDark', [x, z], 0.025, [0.12, 0.15], { segments: 5 });
        mesh.box('metalDark', [-0.25, 0.52, -0.1], [-0.05, 0.56, 0.1]);
        mesh.box('plasticWhite', [-0.45, 0.28, 0.2], [-0.25, 0.36, 0.205], ['n']);
        for (const rib of [-0.42, -0.34, -0.26, -0.18])
            mesh.cylinder('metalDark', [rib, 0], 0.205, [0.18, 0.5], { segments: 14, capped: false });
        mesh.cylinder('brass', [0.25, 0.1], 0.05, [0.52, 0.56], { segments: 10 });
        mesh.disc('porcelain', [0.25, 0.1], [0, 0.04], 0.561);
        if (random.chance(0.2)) addPuddle(context, [0.05, 0.55], [0.42, 0.2], { material: 'darkWater', height: 0.004 });
        context.addBoxCollider({ x0: -0.62, z0: -0.32, x1: 0.78, z1: 0.32 });
    });

/** A row of tumble dryers `length` along x, tall steel cabinets with a big round door each and a duct to the ceiling behind. */
const drawTumbleDryers = (context: ChunkContext, length: number): void => {
    const { mesh, random } = context;
    const count = Math.max(1, Math.round(length / 1.1));
    const width = length / count;
    context.addEmitter('washer', [0, 1, 0]);
    const body = random.pick(['metalPaint', 'plasticWhite', 'greyPaint'] as const);
    for (let machine = 0; machine < count; machine++) {
        const x = -length / 2 + (machine + 0.5) * width;
        mesh.roundedBox(body, [x - width / 2 + 0.02, 0, -0.45], [x + width / 2 - 0.02, 1.85, 0.45], 0.02, 1);
        mesh.torus('chrome', [x, 1.05, 0.46], 0.3, 0.035, { axis: 'z' });
        mesh.cylinder(random.chance(0.2) ? 'metalDark' : 'glass', [x, 0.46], 0.27, [1.05 - 0.27, 1.05 + 0.27], {
            segments: 14,
            capped: false,
        });
        mesh.box('metalDark', [x - 0.25, 0.28, 0.45], [x + 0.25, 0.42, 0.462], ['n']);
        mesh.box('screen', [x - 0.2, 1.62, 0.45], [x + 0.2, 1.74, 0.455], ['n']);
        mesh.box('signalAmber', [x + 0.24, 1.66, 0.45], [x + 0.27, 1.7, 0.455]);
        mesh.tube('metalDark', [x, 1.85, -0.35], [x, context.ceilingHeight, -0.35], 0.1, 8, true);
        mesh.box('metalDark', [x - 0.12, 1.78, -0.45], [x + 0.12, 1.85, -0.3]);
    }
    context.addBoxCollider({ x0: -length / 2, z0: -0.45, x1: length / 2, z1: 0.47 });
};

/**
 * A row of industrial washing machines side by side, `length` along x, round doors at +z, each cycle
 * somewhere different; or, as `dryer`, the tall tumble dryers that stand across the aisle from them.
 */
export const addLaundryMachines = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    kind: 'washer' | 'dryer' = 'washer',
): void =>
    context.withFrame(placement, () => {
        if (kind === 'dryer') {
            drawTumbleDryers(context, length);
            return;
        }
        const { mesh, random } = context;
        const count = Math.max(1, Math.round(length / 0.85));
        const width = length / count;
        context.addEmitter('washer', [0, 0.6, 0]);
        const body = random.pick(['metalPaint', 'laminate', 'chrome', 'plasticWhite'] as const);
        for (let machine = 0; machine < count; machine++) {
            const x = -length / 2 + (machine + 0.5) * width;
            mesh.roundedBox(body, [x - width / 2 + 0.02, 0, -0.35], [x + width / 2 - 0.02, 1.1, 0.35], 0.02, 1);
            mesh.torus('chrome', [x, 0.55, 0.36], 0.22, 0.03, { axis: 'z' });
            const open = random.chance(0.2);
            mesh.cylinder(open ? 'metalDark' : 'glass', [x, 0.36], 0.19, [0.36, 0.37], { segments: 14 });
            mesh.box('screen', [x - 0.15, 0.95, 0.35], [x + 0.15, 1.05, 0.355], ['n']);
            mesh.box('signalAmber', [x + 0.1, 0.9, 0.35], [x + 0.13, 0.93, 0.355]);
            mesh.torus('metalDark', [x, 0.55, 0.36], 0.25, 0.012, { axis: 'z' });
            mesh.box('metalDark', [x - 0.3, 0.7, 0.35], [x - 0.25, 0.9, 0.358]);
            mesh.box('metalDark', [x + 0.2, 0.6, 0.358], [x + 0.26, 0.64, 0.38]);
            mesh.box('metalDark', [x - 0.2, 0.18, 0.35], [x + 0.2, 0.26, 0.358], ['n']);
            for (const knob of [-1, 0, 1])
                mesh.cylinder('chrome', [x + knob * 0.08, 0.35], 0.018, [1.0, 1.04], { segments: 6 });
            for (const dx of [-width / 2 + 0.08, width / 2 - 0.08])
                mesh.cylinder('rubber', [x + dx, 0.28], 0.03, [-0.0, 0.02], { segments: 6 });
            mesh.box('metalDark', [x - width / 2 + 0.02, 1.1, -0.35], [x + width / 2 - 0.02, 1.115, 0.35]);
        }
        context.addBoxCollider({ x0: -length / 2, z0: -0.35, x1: length / 2, z1: 0.38 });
    });

const towelColours = ['linen', 'fabric', 'plasticBeige', 'fairTeal', 'fairBlue', 'fairCream'] as const;

/**
 * A stack of folded towels at `x` on a shelf at height `y`, most of them in `colour`. Only the top towel is
 * eased, as a store holds thousands and eased they all would break the triangle budget.
 */
const addTowelStack = (context: ChunkContext, colour: (typeof towelColours)[number], x: number, y: number): void => {
    const { mesh, random } = context;
    const folds = random.integer(2, 5);
    for (let fold = 0; fold < folds; fold++)
        mesh.box(
            random.chance(0.85) ? colour : random.pick(towelColours),
            [x - 0.16, y + 0.025 + fold * 0.06, 0.08],
            [x + 0.16 + random.range(-0.01, 0.01), y + 0.085 + fold * 0.06, 0.44],
            fold < folds - 1 ? ['bottom'] : [],
        );
};

/** Open shelving at -z of folded towels in stacks by colour, a ladder-stool by it, some stacks fallen. */
export const addTowelShelf = (context: ChunkContext, placement: PropPlacement, length: number, height = 2.1): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        for (const x of [-half, half]) mesh.box('metalPaint', [x - 0.02, 0, -0.02], [x + 0.02, height, 0.5]);
        for (const x of [-half + 0.02, half - 0.02])
            for (const z of [0.02, 0.46]) mesh.box('rubber', [x - 0.025, 0, z - 0.025], [x + 0.025, 0.012, z + 0.025]);
        mesh.box('metalPaint', [-half, 0.05, 0.46], [half, 0.07, 0.48]);
        for (let brace = 0; brace < Math.floor(length / 0.9); brace++) {
            const x = -half + 0.45 + brace * 0.9;
            mesh.tube('metalPaint', [x, 0.07, 0.47], [x, height - 0.05, 0.47], 0.006, 3);
        }
        const levels = Math.round(height / 0.45);
        for (let level = 0; level < levels; level++) {
            const y = 0.12 + level * ((height - 0.2) / levels);
            mesh.box('woodPanel', [-half, y, 0], [half, y + 0.025, 0.5], ['bottom']);
            mesh.box('woodPanel', [-half, y + 0.025, 0.48], [half, y + 0.05, 0.5]);
            const colour = random.pick(towelColours);
            for (let stack = 0; stack < Math.floor(length / 0.38); stack++) {
                if (!random.chance(0.15)) addTowelStack(context, colour, -half + 0.2 + stack * 0.38, y);
            }
        }
        if (random.chance(0.35))
            mesh.orientedBox(
                random.pick(towelColours),
                [random.range(-half, half) * 0.5, 0.02, 0.8],
                [0.5, 0.03, 0.35],
                [0, random.range(0, 3), 0],
                0.012,
            );
        context.addBoxCollider({ x0: -half, z0: -0.02, x1: half, z1: 0.52 });
        context.addSurface({ x0: -half, z0: 0, x1: half, z1: 0.5 }, 0.145, 'shelf');
    });

/** A wall-mounted hair dryer at -z on a coiled hose, with a push plate and a mirror above, the nozzle hanging. */
export const addHairDryer = (context: ChunkContext, placement: PropPlacement, height = 1.3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('metalPaint', [-0.07, height - 0.1, 0], [0.07, height + 0.1, 0.07], ['n']);
        mesh.box('metalDark', [-0.04, height + 0.12, 0], [0.04, height + 0.17, 0.05]);
        mesh.roundedBox('chrome', [-0.16, height - 0.18, 0.1], [0.12, height - 0.06, 0.2], 0.03, 1);
        mesh.tube('chrome', [0.1, height - 0.12, 0.15], [0.2, height - 0.12 - random.range(0, 0.1), 0.18], 0.035, 8);
        for (let coil = 0; coil < 6; coil++)
            mesh.torus('metalDark', [0.0, height - 0.2 - coil * 0.04, 0.09], 0.03, 0.006, { axis: 'y' });
        mesh.box('chrome', [-0.3, height + 0.25, 0], [0.3, height + 0.95, 0.012], ['s']);
        mesh.box('metalDark', [-0.32, height + 0.23, 0], [0.32, height + 0.25, 0.02]);
        mesh.box('metalDark', [-0.32, height + 0.95, 0], [0.32, height + 0.97, 0.02]);
        mesh.box('metalDark', [-0.32, height + 0.25, 0], [-0.3, height + 0.95, 0.02]);
        mesh.box('metalDark', [0.3, height + 0.25, 0], [0.32, height + 0.95, 0.02]);
        mesh.box('plasticRed', [-0.025, height - 0.03, 0.07], [0.025, height + 0.03, 0.085]);
        mesh.tube('chrome', [-0.16, height - 0.12, 0.2], [-0.2, height - 0.12, 0.22], 0.04, 8, true);
    });

/** A bathroom scale, or a tall medical one with a sliding weight and a height rod, left on the tiles. */
export const addScales = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        if (random.chance(0.5)) {
            mesh.roundedBox(
                random.pick(['plasticWhite', 'chrome', 'metalDark'] as const),
                [-0.15, 0, -0.15],
                [0.15, 0.04, 0.15],
                0.01,
                1,
            );
            mesh.box('screen', [-0.05, 0.041, 0.07], [0.05, 0.044, 0.12]);
            for (const [x, z] of [
                [-0.12, -0.12],
                [0.12, -0.12],
                [-0.12, 0.12],
                [0.12, 0.12],
            ])
                mesh.box('rubber', [x - 0.02, 0.04, z - 0.02], [x + 0.02, 0.043, z + 0.02]);
            context.addBoxCollider({ x0: -0.17, z0: -0.17, x1: 0.17, z1: 0.17 });
            return;
        }
        mesh.box('metalPaint', [-0.25, 0, -0.25], [0.25, 0.1, 0.25]);
        mesh.box('metalPaint', [-0.04, 0.1, -0.2], [0.04, 1.8, -0.12]);
        mesh.box('metalDark', [-0.02, 1.2, -0.12], [0.02, 1.24, 0.1]);
        mesh.box('chrome', [-0.2, 1.5, -0.14], [0.2, 1.54, -0.1]);
        mesh.cylinder('porcelain', [0, -0.16], 0.06, [1.78, 1.8], { segments: 10 });
        for (let tick = 0; tick < 8; tick++)
            mesh.box('darkPaint', [-0.045, 0.3 + tick * 0.16, -0.12], [0.045, 0.31 + tick * 0.16, -0.118]);
        mesh.box('metalDark', [-0.2, 0.1, -0.2], [0.2, 0.2, 0.2]);
        mesh.box('screen', [-0.08, 0.2, 0.0], [0.08, 0.202, 0.12]);
        mesh.box('chrome', [-0.1, 1.2, 0.1], [0.1, 1.24, 0.12]);
        for (const [x, z] of [
            [-0.22, -0.22],
            [0.22, -0.22],
            [-0.22, 0.22],
            [0.22, 0.22],
        ])
            mesh.cylinder('rubber', [x, z], 0.025, [0, 0.01], { segments: 6 });
        context.addBoxCollider({ x0: -0.27, z0: -0.27, x1: 0.27, z1: 0.27 });
    });

/** Pipework up a wall at -z with a row of wheel valves, a header, a gauge, tags hanging, one wheel gone. */
export const addValveManifold = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const pipe = random.pick(['metalRust', 'metalPaint', 'metalDark', 'signalGreen'] as const);
        mesh.tube(pipe, [-half, 1.0, 0.12], [half, 1.0, 0.12], 0.06, 10);
        mesh.tube(pipe, [-half, 1.9, 0.12], [half, 1.9, 0.12], 0.045, 10);
        const valves = Math.max(2, Math.floor(length / 0.45));
        for (let valve = 0; valve < valves; valve++) {
            const x = -half + 0.25 + (valve * (length - 0.5)) / (valves - 1);
            mesh.tube(pipe, [x, 1.0, 0.12], [x, 1.9, 0.12], 0.035, 8);
            mesh.cylinder('metalDark', [x, 0.12], 0.045, [1.35, 1.5], { segments: 8 });
            if (random.chance(0.85)) {
                mesh.torus(
                    random.pick(['plasticRed', 'signalAmber', 'metalRust'] as const),
                    [x, 1.52, 0.12],
                    0.1,
                    0.012,
                    { axis: 'y' },
                );
                mesh.tube('metalDark', [x - 0.1, 1.52, 0.12], [x + 0.1, 1.52, 0.12], 0.008, 4);
            }
            if (random.chance(0.4)) mesh.box('brass', [x - 0.03, 1.15, 0.2], [x + 0.03, 1.25, 0.205], ['n']);
        }
        for (const x of [-half + 0.08, half - 0.08]) {
            mesh.tube(pipe, [x, 1.0, 0.12], [x, 1.9, 0.12], 0.04, 8);
            mesh.tube('metalDark', [x - 0.04, 1.0, 0.12], [x - 0.02, 1.0, 0.12], 0.09, 10, true);
        }
        for (const x of [-half + 0.02, half - 0.02])
            mesh.tube('metalDark', [x - 0.02, 1.0, 0.12], [x + 0.02, 1.0, 0.12], 0.08, 10, true);
        for (const y of [1.0, 1.9])
            for (let clamp = 0; clamp < Math.floor(length / 0.7); clamp++) {
                const x = -half + 0.35 + clamp * 0.7;
                mesh.box('metalDark', [x - 0.03, y - 0.075, 0.02], [x + 0.03, y + 0.075, 0.18]);
            }
        mesh.cylinder('brass', [half - 0.1, 0.12], 0.08, [1.52, 1.6], { segments: 12 });
        mesh.disc('porcelain', [half - 0.1, 0.12], [0, 0.07], 1.601);
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.3 });
    });

/** A grey electrical cabinet at -z, its door ajar on a hinge, breakers in rows, a hazard plate and a padlock on a hasp. */
export const addFuseCabinet = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const body = random.pick(['metalPaint', 'metalDark', 'greyPaint'] as const);
        mesh.box(body, [-0.4, 0.9, 0], [0.4, 2.1, 0.22], ['n']);
        mesh.box('metalDark', [-0.34, 0.96, 0.22], [0.34, 2.04, 0.225], ['n']);
        for (let row = 0; row < 4; row++)
            for (let breaker = 0; breaker < 8; breaker++)
                mesh.box(
                    random.chance(0.15) ? 'signalRed' : 'plasticWhite',
                    [-0.3 + breaker * 0.075, 1.1 + row * 0.2, 0.225],
                    [-0.24 + breaker * 0.075, 1.25 + row * 0.2, 0.25],
                );
        const swing = random.range(0.1, 1.3);
        mesh.withFrame({ position: [0.4, 0.22], turns: 0 }, () => {
            mesh.orientedBox(
                body,
                [-Math.cos(swing) * 0.4, 1.5, Math.sin(swing) * 0.4],
                [0.78, 1.18, 0.02],
                [0, swing, 0],
            );
            const onDoor = (material: MaterialKey, along: number, y: number, out: number, size: Vec3): void =>
                mesh.orientedBox(
                    material,
                    [
                        along * Math.cos(swing) + out * Math.sin(swing),
                        y,
                        -along * Math.sin(swing) + out * Math.cos(swing),
                    ],
                    size,
                    [0, swing, 0],
                );
            onDoor('chrome', -0.62, 1.5, 0.025, [0.04, 0.16, 0.025]);
            onDoor('paintYellow', -0.4, 1.9, 0.012, [0.3, 0.14, 0.004]);
            onDoor('darkPaint', -0.4, 1.9, 0.015, [0.24, 0.02, 0.004]);
            onDoor('plasticWhite', -0.4, 1.25, -0.012, [0.34, 0.2, 0.004]);
            onDoor('metalDark', -0.76, 1.95, 0.02, [0.04, 0.08, 0.02]);
            onDoor('metalDark', -0.76, 1.05, 0.02, [0.04, 0.08, 0.02]);
        });
        for (const y of [1.05, 1.95]) mesh.tube('metalDark', [0.4, y, 0.2], [0.4, y + 0.1, 0.2], 0.012, 5);
        for (let row = 0; row < 4; row++)
            mesh.box('plasticWhite', [-0.31, 1.07 + row * 0.2, 0.225], [0.31, 1.1 + row * 0.2, 0.228]);
        mesh.tube('metalDark', [-0.2, 2.1, 0.08], [-0.2, 2.5, 0.08], 0.025, 6);
        mesh.tube('metalDark', [0, 2.1, 0.08], [0, 2.5, 0.08], 0.025, 6);
        mesh.box('metalDark', [-0.28, 2.1, 0.03], [0.08, 2.14, 0.13]);
        mesh.box('signalAmber', [-0.06, 2.12, 0], [0.06, 2.22, 0.01], ['n']);
        context.addBoxCollider({ x0: -0.4, z0: 0, x1: 0.4, z1: 0.24 }, { bottom: 0, top: 2.2 });
    });

/** A wall of pigeonholes for shoes and keys at -z, a number over each, some holding a pair, a few a single sandal. */
export const addShoeCubbies = (context: ChunkContext, placement: PropPlacement, length = 1.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const wood = random.pick(['woodPanel', 'laminate', 'metalPaint'] as const);
        mesh.box(wood, [-half, 0.1, -0.02], [half, 1.7, 0.02], ['n']);
        const columns = Math.round(length / 0.3);
        const rows = 5;
        for (let column = 0; column <= columns; column++)
            mesh.box(
                wood,
                [-half + (column * length) / columns - 0.01, 0.1, 0],
                [-half + (column * length) / columns + 0.01, 1.7, 0.32],
            );
        for (let row = 0; row <= rows; row++)
            mesh.box(wood, [-half, 0.1 + row * 0.32, 0], [half, 0.12 + row * 0.32, 0.32]);
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++)
                if (random.chance(0.45)) {
                    const x = -half + ((column + 0.5) * length) / columns;
                    mesh.roundedBox(
                        random.pick(['plasticWhite', 'fairTeal', 'plasticRed', 'rubber', 'fabricDark'] as const),
                        [x - 0.1, 0.125 + row * 0.32, 0.05],
                        [x + 0.1, 0.19 + row * 0.32, 0.3],
                        0.02,
                        1,
                    );
                }
        mesh.box('woodPanel', [-half, 0, 0], [half, 0.1, 0.32], ['bottom']);
        context.addBoxCollider({ x0: -half, z0: -0.02, x1: half, z1: 0.34 });
    });

/**
 * A crash rail `length` long along a corridor wall, its back at -z: a pale rail at trolley height on
 * aluminium brackets and a steel kick plate under it. Nothing stops a body, being a hand's width deep.
 */
export const addCrashRail = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const rail = random.pick(['plasticWhite', 'plasticBeige', 'plasticWhite', 'fairCream'] as const);
        mesh.roundedBox(rail, [-half, 0.8, 0.005], [half, 0.98, 0.075], 0.02, 1);
        mesh.box('chrome', [-half, 0.78, 0.005], [half, 0.8, 0.08]);
        mesh.box('chrome', [-half, 0.98, 0.005], [half, 1.0, 0.08]);
        mesh.box('chrome', [-half, 0, 0.003], [half, 0.3, 0.009]);
        for (let post = 0; post <= Math.max(1, Math.round(length / 1.2)); post++) {
            const x = -half + (post * length) / Math.max(1, Math.round(length / 1.2));
            mesh.box('chrome', [x - 0.02, 0.84, 0.0], [x + 0.02, 0.94, 0.012]);
        }
    });

/**
 * The fittings of a doorway in a service corridor, centred on its opening `width` wide and facing +z: a
 * steel angle guard up each jamb, so trolleys glance off the plaster, and a plate over the lintel, white on
 * red or on the staff green.
 */
export const addDoorSurround = (context: ChunkContext, placement: PropPlacement, width = 1): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        for (const side of [-1, 1]) {
            mesh.box('chrome', [side * half, 0, 0.003], [side * (half + 0.06), 1.5, 0.008]);
            mesh.box('chrome', [side * half, 0, -0.07], [side * (half + 0.005), 1.5, 0.003]);
        }
        const plate = random.weighted({ signalRed: 1, signalGreen: 1.4, plasticWhite: 1, darkPaint: 0.8 });
        mesh.box(plate, [-0.2, 2.2, 0.003], [0.2, 2.34, 0.014], ['n']);
        mesh.box(plate === 'plasticWhite' ? 'darkPaint' : 'plasticWhite', [-0.14, 2.25, 0.014], [0.14, 2.29, 0.016]);
    });

const safetyColours = ['paintYellow', 'signalRed', 'fairBlue', 'signalGreen'] as const;

/**
 * A row of `count` safety signs on a wall, facing +z: a yellow warning triangle, a red prohibition, a blue
 * instruction, a green way out. The first of them is always the warning.
 */
export const addSafetySigns = (context: ChunkContext, placement: PropPlacement, count = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let sign = 0; sign < count; sign++) {
            const x = (sign - (count - 1) / 2) * 0.34;
            const colour = sign === 0 ? 'paintYellow' : random.pick(safetyColours);
            mesh.box('plasticWhite', [x - 0.15, 1.45, 0], [x + 0.15, 1.85, 0.008], ['n']);
            mesh.box(colour, [x - 0.13, 1.5, 0.008], [x + 0.13, 1.8, 0.011], ['n']);
            mesh.box('darkPaint', [x - 0.025, 1.58, 0.011], [x + 0.025, 1.72, 0.013], ['n']);
            mesh.box('darkPaint', [x - 0.025, 1.53, 0.011], [x + 0.025, 1.56, 0.013], ['n']);
        }
    });

/**
 * A clocking-in station on a wall, facing +z: a grey time recorder with its slot and a lit window, and a
 * rack of cards in pigeonholes below, most with a card in them.
 */
export const addTimeClock = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('greyPaint', [-0.17, 1.3, 0], [0.17, 1.7, 0.14], ['n']);
        mesh.box('screen', [-0.12, 1.55, 0.14], [0.12, 1.65, 0.145], ['n']);
        mesh.box('metalDark', [-0.08, 1.42, 0.14], [0.08, 1.46, 0.148]);
        mesh.box('signalGreen', [0.1, 1.34, 0.14], [0.13, 1.37, 0.145]);
        mesh.box('plasticBeige', [-0.3, 0.9, 0], [0.3, 1.2, 0.04], ['n']);
        for (let row = 0; row < 2; row++)
            for (let slot = 0; slot < 6; slot++) {
                const [x, y] = [-0.26 + slot * 0.09, 0.93 + row * 0.14];
                mesh.box('metalDark', [x, y, 0.04], [x + 0.08, y + 0.12, 0.06], ['n']);
                if (random.chance(0.6))
                    mesh.box('cardboard', [x + 0.01, y + 0.02, 0.06], [x + 0.07, y + 0.13, 0.065], ['n']);
            }
        context.addBoxCollider({ x0: -0.3, z0: 0, x1: 0.3, z1: 0.14 }, { bottom: 0.9, top: 1.7 });
    });
