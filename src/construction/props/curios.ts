import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';

/**
 * More small things for the tops of a room: letters and telephones, teapots and flowers, shoes, toys,
 * little animals of china and brass, and the stains and breakages that come after. Drawn like the rest in
 * `smallThings.ts`, standing on the frame's origin; each comes in several makes and colours.
 */

export const curios = [
    'letter',
    'letters',
    'typewriter',
    'telephone',
    'photoFrame',
    'globe',
    'inkwell',
    'scissors',
    'hourglass',
    'metronome',
    'record',
    'cassette',
    'headphones',
    'musicBox',
    'teapot',
    'kettle',
    'jug',
    'decanter',
    'wineGlass',
    'jamJar',
    'breadLoaf',
    'cheeseDome',
    'fruitBowl',
    'cakeStand',
    'flowers',
    'cactus',
    'seashell',
    'figurine',
    'animalFigurine',
    'trophy',
    'snowGlobe',
    'matryoshka',
    'fishBowl',
    'terrarium',
    'tableLamp',
    'lantern',
    'oilLamp',
    'flashlight',
    'candelabra',
    'matchbox',
    'shoes',
    'boots',
    'slippers',
    'necktie',
    'handFan',
    'binoculars',
    'camera',
    'pocketWatch',
    'hammer',
    'wrench',
    'padlock',
    'oilCan',
    'toyBlocks',
    'toyTrain',
    'spinningTop',
    'ball',
    'dice',
    'chessBoard',
    'boardGame',
    'dominoes',
    'jigsaw',
    'toyCar',
    'rubberDuck',
    'paperBoat',
    'tinSoldiers',
    'doll',
    'hatbox',
    'birdhouse',
    'sewingBasket',
    'woolBall',
    'compass',
    'telescope',
    'medal',
    'mask',
    'puppet',
    'crown',
    'shards',
    'spill',
    'cardHouse',
    'birthdayCake',
    'chocolates',
    'eggs',
    'saltAndPepper',
    'pipe',
    'cane',
    'rollingPin',
    'cuttingBoard',
    'hotWaterBottle',
    'hairbrush',
    'handMirror',
    'perfume',
    'soap',
] as const;
export type Curio = (typeof curios)[number];

/** How far each reaches from its middle on the floor plan. */
export const curioReach: Record<Curio, number> = {
    letter: 0.1,
    letters: 0.12,
    typewriter: 0.22,
    telephone: 0.16,
    photoFrame: 0.09,
    globe: 0.13,
    inkwell: 0.07,
    scissors: 0.1,
    hourglass: 0.05,
    metronome: 0.07,
    record: 0.17,
    cassette: 0.07,
    headphones: 0.11,
    musicBox: 0.1,
    teapot: 0.16,
    kettle: 0.16,
    jug: 0.11,
    decanter: 0.07,
    wineGlass: 0.05,
    jamJar: 0.05,
    breadLoaf: 0.15,
    cheeseDome: 0.16,
    fruitBowl: 0.15,
    cakeStand: 0.16,
    flowers: 0.14,
    cactus: 0.1,
    seashell: 0.07,
    figurine: 0.06,
    animalFigurine: 0.1,
    trophy: 0.09,
    snowGlobe: 0.08,
    matryoshka: 0.1,
    fishBowl: 0.14,
    terrarium: 0.16,
    tableLamp: 0.14,
    lantern: 0.09,
    oilLamp: 0.08,
    flashlight: 0.1,
    candelabra: 0.14,
    matchbox: 0.05,
    shoes: 0.17,
    boots: 0.17,
    slippers: 0.15,
    necktie: 0.18,
    handFan: 0.15,
    binoculars: 0.11,
    camera: 0.1,
    pocketWatch: 0.07,
    hammer: 0.14,
    wrench: 0.12,
    padlock: 0.05,
    oilCan: 0.1,
    toyBlocks: 0.11,
    toyTrain: 0.18,
    spinningTop: 0.04,
    ball: 0.05,
    dice: 0.05,
    chessBoard: 0.22,
    boardGame: 0.22,
    dominoes: 0.09,
    jigsaw: 0.16,
    toyCar: 0.09,
    rubberDuck: 0.07,
    paperBoat: 0.08,
    tinSoldiers: 0.08,
    doll: 0.14,
    hatbox: 0.18,
    birdhouse: 0.1,
    sewingBasket: 0.15,
    woolBall: 0.08,
    compass: 0.05,
    telescope: 0.22,
    medal: 0.06,
    mask: 0.11,
    puppet: 0.13,
    crown: 0.08,
    shards: 0.14,
    spill: 0.14,
    cardHouse: 0.1,
    birthdayCake: 0.12,
    chocolates: 0.13,
    eggs: 0.1,
    saltAndPepper: 0.07,
    pipe: 0.09,
    cane: 0.42,
    rollingPin: 0.22,
    cuttingBoard: 0.2,
    hotWaterBottle: 0.14,
    hairbrush: 0.12,
    handMirror: 0.14,
    perfume: 0.05,
    soap: 0.06,
};

type Draw = (mesh: MeshBatcher, random: SeededRandom) => void;

const cm = (value: number) => Math.round(value * 100) / 100;
const pick = <T>(random: SeededRandom, items: readonly T[]): T => random.pick(items) as T;

const woods: readonly MaterialKey[] = [
    'teak',
    'woodPanel',
    'birch',
    'mahogany',
    'walnut',
    'pineWood',
    'oakBleached',
    'ebony',
];
const enamels: readonly MaterialKey[] = [
    'enamelGreen',
    'enamelCream',
    'lacquerRed',
    'bakelite',
    'plasticWhite',
    'fairBlue',
    'carTeal',
];
const chinas: readonly MaterialKey[] = [
    'porcelain',
    'porcelain',
    'celadon',
    'fairTeal',
    'roomSetNavy',
    'roomSetMustard',
    'terracotta',
    'plasticRed',
];
const cloths: readonly MaterialKey[] = [
    'tartan',
    'tartanBlue',
    'ticking',
    'feltGreen',
    'feltRed',
    'plumVelvet',
    'tealVelvet',
    'linen',
    'fabric',
    'chintz',
];
const toyColours: readonly MaterialKey[] = [
    'plasticRed',
    'plasticYellow',
    'fairBlue',
    'fairTeal',
    'leaf',
    'signOrange',
    'plasticWhite',
    'fairRed',
];
const leathers: readonly MaterialKey[] = ['carBrown', 'carBlack', 'carOxblood', 'carCream', 'carMustard', 'rubber'];

const slab = (mesh: MeshBatcher, material: MaterialKey, at: Vec3, size: Vec3, yaw = 0, roll = 0): void =>
    mesh.orientedBox(
        material,
        [at[0], at[1] + size[1] / 2, at[2]],
        [cm(size[0]), cm(size[1]), cm(size[2])],
        [0, yaw, roll],
    );

const cyl = (
    mesh: MeshBatcher,
    material: MaterialKey,
    at: Vec2,
    radius: number,
    heights: Vec2,
    topRadius?: number,
    segments = 8,
): void =>
    mesh.cylinder(material, at, cm(radius), heights, {
        segments,
        topRadius: topRadius === undefined ? undefined : cm(topRadius),
    });

/** Something turned on a lathe: `profile` lists `[radius, height]` from the foot up. */
const turned = (mesh: MeshBatcher, material: MaterialKey, at: Vec2, profile: readonly Vec2[], segments = 10): void =>
    mesh.lathe(
        material,
        [at[0], 0, at[1]],
        [[0, profile[0][1]], ...profile, [0, profile[profile.length - 1][1]]],
        segments,
    );

const hump = (mesh: MeshBatcher, material: MaterialKey, at: Vec3, radii: Vec3, yaw = 0): void =>
    mesh.ellipsoid(material, at, radii, [0, 1, 0], yaw, 8);

const blooms: readonly MaterialKey[] = [
    'plasticRed',
    'plasticYellow',
    'fairRed',
    'signOrange',
    'plasticWhite',
    'plumVelvet',
    'fairBlue',
];

const draws: Record<Curio, Draw> = {
    letter: (mesh, random) => {
        const paper = pick(random, ['plasticWhite', 'parchment', 'plasticBeige'] as const);
        slab(mesh, paper, [0, 0, 0], [0.16, 0.002, 0.11], random.range(-0.2, 0.2));
        if (random.chance(0.5))
            slab(
                mesh,
                pick(random, ['plasticRed', 'fairBlue', 'carBrown'] as const),
                [0.05, 0.002, -0.03],
                [0.025, 0.001, 0.03],
                0,
            );
        else for (const z of [-0.03, 0, 0.03]) slab(mesh, 'inkBlack', [-0.01, 0.002, z], [0.1, 0.001, 0.004], 0);
    },
    letters: (mesh, random) => {
        const count = random.integer(3, 6);
        for (let index = 0; index < count; index++)
            slab(
                mesh,
                index % 3 ? 'plasticWhite' : 'parchment',
                [random.range(-0.01, 0.01), index * 0.002, 0],
                [0.16, 0.002, 0.1],
                random.range(-0.15, 0.15),
            );
        mesh.box(
            pick(random, ['plasticRed', 'fairBlue', 'carBrown'] as const),
            [-0.003, 0, -0.054],
            [0.003, count * 0.002 + 0.002, 0.054],
        );
    },
    typewriter: (mesh, random) => {
        const body = pick(random, ['enamelGreen', 'bakelite', 'enamelCream', 'carSilver', 'lacquerRed'] as const);
        mesh.roundedBox(body, [-0.17, 0.02, -0.12], [0.17, 0.09, 0.14], 0.012);
        mesh.orientedBox(body, [0, 0.12, 0.1], [0.3, 0.07, 0.08], [-0.5, 0, 0]);
        for (const z of [0.03, 0.065, 0.1])
            for (let key = 0; key < 7; key++)
                mesh.box(
                    'chrome',
                    [-0.12 + key * 0.04 + z * 0.1, 0.09, z],
                    [-0.1 + key * 0.04 + z * 0.1, 0.1, z + 0.025],
                );
        mesh.tube('metalDark', [-0.19, 0.2, -0.1], [0.19, 0.2, -0.1], 0.025, 8, true);
        mesh.box('metalDark', [-0.15, 0.09, -0.12], [0.15, 0.2, -0.1]);
        if (random.chance(0.6)) slab(mesh, 'plasticWhite', [0, 0.16, -0.12], [0.2, 0.15, 0.002], 0, 0);
    },
    telephone: (mesh, random) => {
        const shell = pick(random, enamels);
        mesh.roundedBox(shell, [-0.1, 0, -0.08], [0.1, 0.07, 0.1], 0.02);
        cyl(mesh, 'chrome', [0, 0.02], 0.055, [0.07, 0.074]);
        cyl(mesh, shell, [0, 0.02], 0.02, [0.074, 0.08]);
        const off = random.chance(0.15);
        if (off) mesh.tube(shell, [-0.1, 0.04, 0.12], [0.1, 0.04, 0.12], 0.02, 6, true);
        else {
            mesh.tube(shell, [-0.12, 0.1, -0.02], [0.12, 0.1, -0.02], 0.014, 6, true);
            for (const x of [-0.12, 0.12]) mesh.sphere(shell, [x, 0.095, -0.02], 0.03, 7);
        }
        mesh.tube('rubber', [0.1, 0.03, 0.09], [0.14, 0.01, 0.12], 0.004, 4);
    },
    photoFrame: (mesh, random) => {
        const frame = pick(random, [...woods, 'gold', 'brass', 'pewter'] as const);
        const [w, h] = [random.range(0.09, 0.15), random.range(0.11, 0.18)];
        mesh.orientedBox(frame, [0, h / 2 + 0.005, 0], [w, h, 0.012], [-0.15, 0, 0]);
        mesh.orientedBox(
            pick(random, ['cardboard', 'plasticBeige', 'fairBlue', 'carBrown', 'foliageOlive'] as const),
            [0, h / 2 + 0.005, 0.0045],
            [w - 0.025, h - 0.025, 0.004],
            [-0.15, 0, 0],
        );
        mesh.tube(frame, [0, h * 0.7, -0.01], [0, 0.003, -0.07], 0.004, 4);
    },
    globe: (mesh, random) => {
        const sea = pick(random, ['fairBlue', 'celadon', 'carTeal', 'roomSetNavy', 'plasticWhite'] as const);
        mesh.cylinder(pick(random, woods), [0, 0], 0.06, [0, 0.015], { segments: 10 });
        mesh.tube('brass', [0, 0.015, 0], [0, 0.04, 0], 0.008, 5);
        mesh.sphere(sea, [0, 0.1, 0], 0.07, 12);
        mesh.torus('brass', [0, 0.1, 0], 0.085, 0.005, { axis: 'x', arc: Math.PI * 1.2, turn: 0.4 });
        for (let land = 0; land < 3; land++)
            hump(
                mesh,
                pick(random, ['leaf', 'foliageOlive', 'sandstone', 'carMustard'] as const),
                [random.range(-0.04, 0.04), 0.1 + random.range(-0.03, 0.04), 0.06],
                [0.03, 0.03, 0.012],
                random.range(0, 3),
            );
    },
    inkwell: (mesh, random) => {
        const bottle = pick(random, ['glass', 'bottle', 'pewter', 'ebony'] as const);
        mesh.roundedBox(bottle, [-0.035, 0, -0.035], [0.035, 0.04, 0.035], 0.008);
        cyl(mesh, 'inkBlack', [0, 0], 0.014, [0.04, 0.052]);
        mesh.tube(
            pick(random, ['plasticWhite', 'carBrown', 'plasticRed'] as const),
            [0.01, 0.052, 0],
            [0.065, 0.2, 0.01],
            0.003,
            4,
        );
    },
    scissors: (mesh, random) => {
        const steel = pick(random, ['chrome', 'carSilver', 'metalDark', 'brass'] as const);
        const grip = pick(random, ['plasticRed', 'rubber', 'brass', 'fairBlue'] as const);
        for (const side of [-1, 1]) {
            mesh.tube(steel, [0, 0.004, 0], [side * 0.012, 0.004, 0.09], 0.004, 4);
            mesh.torus(grip, [side * 0.02, 0.006, -0.04], 0.022, 0.005, { axis: 'y' });
            mesh.tube(grip, [0, 0.004, 0], [side * 0.012, 0.004, -0.02], 0.004, 4);
        }
    },
    hourglass: (mesh, random) => {
        const frame = pick(random, [...woods, 'brass'] as const);
        for (const y of [0, 0.114]) cyl(mesh, frame, [0, 0], 0.04, [y, y + 0.008], undefined, 8);
        for (const angle of [0, 2.1, 4.2])
            mesh.tube(
                frame,
                [Math.cos(angle) * 0.032, 0.008, Math.sin(angle) * 0.032],
                [Math.cos(angle) * 0.032, 0.114, Math.sin(angle) * 0.032],
                0.003,
                4,
            );
        cyl(mesh, 'glass', [0, 0], 0.03, [0.008, 0.06], 0.004);
        cyl(mesh, 'glass', [0, 0], 0.004, [0.06, 0.062], 0.03);
        cyl(mesh, pick(random, ['sandstone', 'plasticRed', 'carBlack'] as const), [0, 0], 0.024, [0.009, 0.03], 0.003);
    },
    metronome: (mesh, random) => {
        const wood = pick(random, woods);
        cyl(mesh, wood, [0, 0], 0.05, [0, 0.19], 0.014, 4);
        mesh.tube('chrome', [0, 0.03, 0.02], [0.02 * (random.chance(0.5) ? 1 : -1), 0.17, 0.02], 0.003, 4);
        cyl(mesh, 'brass', [0, 0.02], 0.01, [0.1, 0.115], undefined, 5);
    },
    record: (mesh, random) => {
        if (random.chance(0.4)) {
            const sleeve = pick(random, [
                'fairRed',
                'fairBlue',
                'plasticYellow',
                'carTeal',
                'plasticWhite',
                'roomSetMustard',
            ] as const);
            slab(mesh, sleeve, [0, 0, 0], [0.3, 0.003, 0.3], random.range(-0.4, 0.4));
            slab(mesh, 'plasticWhite', [0, 0.003, 0], [0.12, 0.001, 0.12], random.range(0, 1));
            return;
        }
        cyl(mesh, 'rubber', [0, 0], 0.15, [0, 0.003], undefined, 14);
        cyl(
            mesh,
            pick(random, ['plasticRed', 'plasticYellow', 'fairBlue', 'plasticWhite'] as const),
            [0, 0],
            0.05,
            [0.003, 0.0035],
            undefined,
            10,
        );
    },
    cassette: (mesh, random) => {
        const shell = pick(random, ['plasticWhite', 'rubber', 'plasticRed', 'carTeal', 'plasticYellow'] as const);
        slab(mesh, shell, [0, 0, 0], [0.1, 0.015, 0.065], random.range(-1, 1));
        slab(mesh, 'plasticBeige', [0, 0.015, 0], [0.07, 0.001, 0.03], 0);
    },
    headphones: (mesh, random) => {
        const band = pick(random, ['rubber', 'plasticWhite', 'metalDark', 'plasticRed'] as const);
        mesh.torus(band, [0, 0.1, 0], 0.075, 0.007, { axis: 'z', arc: Math.PI, turn: 0 });
        for (const x of [-0.075, 0.075]) mesh.cylinder(band, [x, 0], 0.035, [0, 0.03], { segments: 8 });
        mesh.tube(band, [0.075, 0.015, 0.03], [0.13, 0.004, 0.1], 0.003, 4);
    },
    musicBox: (mesh, random) => {
        const wood = pick(random, woods);
        mesh.roundedBox(wood, [-0.07, 0, -0.05], [0.07, 0.06, 0.05], 0.006);
        const open = random.chance(0.5);
        if (open) {
            mesh.orientedBox(wood, [0, 0.12, -0.065], [0.14, 0.008, 0.1], [-1.9, 0, 0]);
            mesh.box('brass', [-0.05, 0.06, -0.03], [0.05, 0.065, 0.03]);
        } else mesh.roundedBox(wood, [-0.072, 0.06, -0.052], [0.072, 0.07, 0.052], 0.004);
        mesh.tube('brass', [0.07, 0.03, 0], [0.1, 0.03, 0.01], 0.004, 4);
        mesh.sphere('brass', [0.105, 0.03, 0.01], 0.01, 5);
    },
    teapot: (mesh, random) => {
        const material = random.chance(0.7)
            ? pick(random, chinas)
            : pick(random, ['pewter', 'copper', 'carSilver', 'enamelGreen'] as const);
        hump(mesh, material, [0, 0.06, 0], [0.08, 0.06, 0.08]);
        cyl(mesh, material, [0, 0], 0.045, [0.115, 0.125], 0.03);
        mesh.sphere(material, [0, 0.14, 0], 0.014, 6);
        mesh.taperedTube(material, [0.06, 0.06, 0], [0.13, 0.12, 0], [0.018, 0.008], 6);
        mesh.torus(material, [-0.09, 0.07, 0], 0.035, 0.007, { axis: 'z', arc: Math.PI * 1.4, turn: -1.9 });
    },
    kettle: (mesh, random) => {
        const material = pick(random, [
            'enamelGreen',
            'enamelCream',
            'lacquerRed',
            'copper',
            'carSilver',
            'fairBlue',
        ] as const);
        cyl(mesh, material, [0, 0], 0.1, [0, 0.12], 0.07, 10);
        hump(mesh, material, [0, 0.12, 0], [0.07, 0.04, 0.07]);
        mesh.taperedTube(material, [0.08, 0.06, 0], [0.16, 0.14, 0], [0.025, 0.01], 6);
        mesh.torus('rubber', [0, 0.14, 0], 0.075, 0.009, { axis: 'z', arc: Math.PI });
        mesh.sphere('rubber', [0, 0.17, 0], 0.012, 5);
    },
    jug: (mesh, random) => {
        const material = pick(random, chinas);
        turned(
            mesh,
            material,
            [0, 0],
            [
                [0.045, 0],
                [0.065, 0.05],
                [0.06, 0.1],
                [0.04, 0.13],
                [0.052, 0.15],
            ],
        );
        mesh.torus(material, [-0.075, 0.08, 0], 0.035, 0.008, { axis: 'z', arc: Math.PI * 1.2, turn: -1.5 });
        if (random.chance(0.4)) cyl(mesh, 'plasticWhite', [0, 0], 0.052, [0.1, 0.12], undefined, 10);
    },
    decanter: (mesh, random) => {
        const glass = pick(random, ['glass', 'bottle', 'carBrown'] as const);
        turned(
            mesh,
            glass,
            [0, 0],
            [
                [0.05, 0],
                [0.058, 0.04],
                [0.04, 0.11],
                [0.015, 0.17],
                [0.02, 0.2],
            ],
        );
        mesh.sphere(glass, [0, 0.225, 0], 0.025, 7);
        if (random.chance(0.6))
            cyl(
                mesh,
                pick(random, ['carOxblood', 'carMustard', 'signOrange'] as const),
                [0, 0],
                0.052,
                [0.005, 0.07],
                0.04,
                10,
            );
    },
    wineGlass: (mesh, random) => {
        mesh.cylinder('glass', [0, 0], 0.035, [0, 0.004], { segments: 8 });
        mesh.tube('glass', [0, 0.004, 0], [0, 0.08, 0], 0.004, 4);
        mesh.cylinder('glass', [0, 0], 0.003, [0.075, 0.078], { segments: 5, topRadius: 0.03 });
        mesh.cylinder('glass', [0, 0], 0.03, [0.078, 0.14], { segments: 8, topRadius: 0.038 });
        if (random.chance(0.6))
            mesh.cylinder(
                pick(random, ['carOxblood', 'carMustard', 'plasticRed'] as const),
                [0, 0],
                0.031,
                [0.08, 0.08 + random.range(0.015, 0.05)],
                { segments: 8 },
            );
        if (random.chance(0.12)) mesh.tube('glass', [0, 0.005, 0], [0.03, 0.03, 0], 0.003, 3);
    },
    jamJar: (mesh, random) => {
        mesh.cylinder('glass', [0, 0], 0.04, [0, 0.09], { segments: 8 });
        mesh.cylinder(
            pick(random, ['plasticRed', 'carOxblood', 'signOrange', 'foliageOlive', 'plumVelvet'] as const),
            [0, 0],
            0.037,
            [0.004, 0.07 - random.range(0, 0.04)],
            { segments: 8 },
        );
        mesh.cylinder(pick(random, ['gold', 'chrome', 'fairRed', 'fairCream'] as const), [0, 0], 0.042, [0.09, 0.1], {
            segments: 8,
        });
        mesh.cylinder('plasticWhite', [0, 0], 0.041, [0.03, 0.065], { segments: 8 });
    },
    breadLoaf: (mesh, random) => {
        const crust = pick(random, ['carMustard', 'cardboard', 'carBrown', 'terracotta'] as const);
        if (random.chance(0.5)) {
            mesh.box(pick(random, woods), [-0.17, 0, -0.1], [0.17, 0.016, 0.1]);
            hump(mesh, crust, [0, 0.05, 0], [0.13, 0.04, 0.06], random.range(-0.3, 0.3));
            slab(mesh, 'chrome', [0.12, 0.016, 0.06], [0.1, 0.003, 0.012], 0.5);
        } else {
            hump(mesh, crust, [0, 0.04, 0], [0.12, 0.04, 0.055], random.range(-0.5, 0.5));
            for (let slice = 0; slice < 3; slice++)
                slab(mesh, 'plasticBeige', [0.1 + slice * 0.015, 0, 0.1], [0.005, 0.06, 0.1], 0.1 * slice);
        }
    },
    cheeseDome: (mesh, random) => {
        mesh.cylinder(pick(random, woods), [0, 0], 0.14, [0, 0.012], { segments: 12 });
        if (random.chance(0.8)) mesh.cylinder('plasticYellow', [0, 0], 0.06, [0.012, 0.05], { segments: 3 });
        mesh.shapedLathe(
            'glass',
            [0, 0.012, 0],
            [
                [1, 0],
                [0.92, 0.38],
                [0.71, 0.71],
                [0.38, 0.92],
                [0, 1],
            ],
            { scale: [0.13, 0.12, 0.13], segments: 10 },
        );
        mesh.sphere('brass', [0, 0.14, 0], 0.01, 5);
    },
    fruitBowl: (mesh, random) => {
        const bowl = pick(random, chinas);
        mesh.shapedLathe(
            bowl,
            [0, 0.07, 0],
            [
                [1, 0],
                [0.92, 0.38],
                [0.71, 0.71],
                [0.38, 0.92],
                [0, 1],
            ],
            { scale: [0.14, 0.065, 0.14], rotation: [Math.PI, 0, 0], segments: 10 },
        );
        cyl(mesh, bowl, [0, 0], 0.045, [0, 0.01]);
        const count = random.integer(3, 6);
        for (let fruit = 0; fruit < count; fruit++)
            mesh.sphere(
                pick(random, [
                    'leaf',
                    'plasticRed',
                    'signOrange',
                    'plasticYellow',
                    'carMustard',
                    'plumVelvet',
                ] as const),
                [random.range(-0.07, 0.07), 0.08 + random.range(0, 0.04), random.range(-0.07, 0.07)],
                random.range(0.026, 0.036),
                7,
            );
    },
    cakeStand: (mesh, random) => {
        const plate = pick(random, ['porcelain', 'celadon', 'glass', 'pewter'] as const);
        cyl(mesh, plate, [0, 0], 0.07, [0, 0.01], undefined, 10);
        mesh.tube(plate, [0, 0.01, 0], [0, 0.1, 0], 0.01, 5);
        cyl(mesh, plate, [0, 0], 0.15, [0.1, 0.108], undefined, 12);
        const cake = pick(random, ['cardboard', 'carBrown', 'plasticWhite', 'plasticRed'] as const);
        cyl(mesh, cake, [0, 0], 0.085, [0.108, 0.16], undefined, 10);
        cyl(mesh, 'plasticWhite', [0, 0], 0.088, [0.14, 0.15], undefined, 10);
        if (random.chance(0.6)) mesh.sphere('plasticRed', [0, 0.172, 0], 0.014, 5);
    },
    flowers: (mesh, random) => {
        const vase = pick(random, [...chinas, 'glass', 'bottle'] as const);
        turned(
            mesh,
            vase,
            [0, 0],
            [
                [0.04, 0],
                [0.055, 0.06],
                [0.03, 0.14],
                [0.04, 0.17],
            ],
        );
        const kind = random.weighted({ posy: 3, tulips: 2, daisies: 2, dead: 1.5, sunflower: 1 });
        const count = random.integer(4, 7);
        for (let stem = 0; stem < count; stem++) {
            const angle = (stem / count) * Math.PI * 2;
            const lean = kind === 'dead' ? 0.1 : 0.05;
            const top: Vec3 = [
                Math.cos(angle) * lean * (1 + stem * 0.12),
                0.17 + random.range(0.1, 0.22),
                Math.sin(angle) * lean * (1 + stem * 0.12),
            ];
            mesh.tube(kind === 'dead' ? 'carBrown' : 'foliageOlive', [0, 0.14, 0], top, 0.003, 4);
            if (kind === 'tulips')
                mesh.ellipsoid(
                    pick(random, ['plasticRed', 'plasticYellow', 'plumVelvet'] as const),
                    top,
                    [0.015, 0.025, 0.015],
                    [0, 1, 0],
                    0,
                    5,
                );
            else if (kind === 'daisies') {
                mesh.cylinder('plasticWhite', [top[0], top[2]], 0.03, [top[1], top[1] + 0.004], { segments: 8 });
                mesh.cylinder('plasticYellow', [top[0], top[2]], 0.011, [top[1] + 0.004, top[1] + 0.01], {
                    segments: 6,
                });
            } else if (kind === 'sunflower') {
                mesh.cylinder('plasticYellow', [top[0], top[2]], 0.04, [top[1], top[1] + 0.005], { segments: 8 });
                mesh.cylinder('carBrown', [top[0], top[2]], 0.02, [top[1] + 0.005, top[1] + 0.014], { segments: 6 });
            } else if (kind === 'dead')
                mesh.ellipsoid('carBrown', [top[0], top[1] - 0.02, top[2]], [0.016, 0.012, 0.016], [0.3, 1, 0], 0, 5);
            else mesh.sphere(pick(random, blooms), top, 0.022, 6);
        }
    },
    cactus: (mesh, random) => {
        const pot = pick(random, ['terracotta', 'plasticWhite', 'enamelGreen', 'plasticRed'] as const);
        cyl(mesh, pot, [0, 0], 0.045, [0, 0.07], 0.06);
        cyl(mesh, 'carBrown', [0, 0], 0.056, [0.065, 0.071]);
        const plant = pick(random, ['leaf', 'foliageOlive', 'paintGreen'] as const);
        const kind = random.weighted({ barrel: 2, column: 2, paddles: 1.5 });
        if (kind === 'barrel') hump(mesh, plant, [0, 0.11, 0], [0.05, 0.05, 0.05]);
        else if (kind === 'column') {
            mesh.taperedTube(plant, [0, 0.07, 0], [0, 0.22, 0], [0.026, 0.02], 7);
            mesh.taperedTube(plant, [0.02, 0.15, 0], [0.07, 0.19, 0], [0.012, 0.012], 5);
            mesh.sphere(plant, [0, 0.22, 0], 0.02, 6);
        } else
            for (let paddle = 0; paddle < 3; paddle++)
                hump(mesh, plant, [paddle * 0.03 - 0.03, 0.1 + paddle * 0.03, 0], [0.025, 0.04, 0.008], paddle);
        if (random.chance(0.4)) mesh.sphere('signalRed', [0, 0.17, 0], 0.01, 4);
    },
    seashell: (mesh, random) => {
        const shell = pick(random, ['plasticBeige', 'sandstone', 'marbleWhite', 'terracotta'] as const);
        hump(mesh, shell, [0, 0.015, 0], [0.04, 0.016, 0.03], random.range(0, 3));
        hump(mesh, shell, [0.03, 0.012, 0.01], [0.02, 0.012, 0.016], random.range(0, 3));
        if (random.chance(0.5))
            for (let rib = -1; rib <= 1; rib++)
                mesh.tube(shell, [rib * 0.012, 0.02, -0.03], [rib * 0.02, 0.014, 0.03], 0.003, 3);
    },
    figurine: (mesh, random) => {
        const skin = pick(random, ['porcelain', 'plasticWhite', 'celadon', 'gold', 'ebony', 'marbleWhite'] as const);
        const dress = pick(random, ['fairBlue', 'plasticRed', 'roomSetMustard', 'celadon', 'roomSetSage'] as const);
        cyl(mesh, 'woodPanel', [0, 0], 0.035, [0, 0.01]);
        turned(
            mesh,
            dress,
            [0, 0],
            [
                [0.032, 0.01],
                [0.034, 0.03],
                [0.014, 0.1],
            ],
        );
        mesh.sphere(skin, [0, 0.125, 0], 0.017, 7);
        if (random.chance(0.6)) mesh.tube(skin, [0.012, 0.09, 0], [0.035, 0.07, 0.02], 0.007, 4);
    },
    animalFigurine: (mesh, random) => {
        const material = pick(random, [
            'porcelain',
            'brass',
            'ebony',
            'gold',
            'celadon',
            'mossStone',
            'glass',
            'plasticWhite',
            'bronzeBright',
        ] as const);
        const kind = random.weighted({
            cat: 2,
            bird: 2,
            horse: 1.5,
            elephant: 1.5,
            rabbit: 1.5,
            fish: 1,
            dog: 1.5,
            owl: 1,
        });
        cyl(mesh, 'woodPanel', [0, 0], 0.04, [0, 0.008], undefined, 8);
        if (kind === 'cat') {
            hump(mesh, material, [0, 0.05, 0], [0.032, 0.04, 0.04]);
            mesh.sphere(material, [0, 0.105, 0.02], 0.024, 7);
            for (const x of [-0.014, 0.014])
                mesh.cylinder(material, [x, 0.022], 0.007, [0.12, 0.145], { segments: 3, topRadius: 0.001 });
            mesh.tube(material, [0, 0.02, -0.04], [0.04, 0.03, -0.075], 0.007, 4);
        } else if (kind === 'bird') {
            hump(mesh, material, [0, 0.06, 0], [0.03, 0.035, 0.05], 0);
            mesh.sphere(material, [0, 0.105, 0.04], 0.02, 6);
            mesh.cylinder('signOrange', [0, 0.065], 0.005, [0.1, 0.108], { segments: 3, topRadius: 0.001 });
            mesh.orientedBox(material, [0, 0.06, -0.06], [0.03, 0.006, 0.06], [0.4, 0, 0]);
        } else if (kind === 'horse') {
            hump(mesh, material, [0, 0.085, 0], [0.025, 0.035, 0.06]);
            mesh.orientedBox(material, [0, 0.14, 0.05], [0.025, 0.07, 0.03], [-0.5, 0, 0]);
            for (const [x, z] of [
                [-0.012, -0.04],
                [0.012, -0.04],
                [-0.012, 0.04],
                [0.012, 0.04],
            ] as Vec2[])
                mesh.tube(material, [x, 0.07, z], [x, 0.008, z], 0.006, 4);
        } else if (kind === 'elephant') {
            hump(mesh, material, [0, 0.07, 0], [0.04, 0.045, 0.06]);
            mesh.sphere(material, [0, 0.1, 0.06], 0.03, 7);
            mesh.taperedTube(material, [0, 0.09, 0.085], [0, 0.03, 0.11], [0.012, 0.006], 5);
            for (const x of [-0.04, 0.04]) hump(mesh, material, [x, 0.1, 0.055], [0.006, 0.025, 0.02]);
        } else if (kind === 'rabbit') {
            hump(mesh, material, [0, 0.045, 0], [0.03, 0.04, 0.045]);
            mesh.sphere(material, [0, 0.095, 0.03], 0.02, 6);
            for (const x of [-0.008, 0.008]) hump(mesh, material, [x, 0.14, 0.025], [0.005, 0.03, 0.01]);
        } else if (kind === 'fish') {
            mesh.tube(material, [0, 0.01, 0], [0, 0.04, 0], 0.01, 4);
            hump(mesh, material, [0, 0.09, 0], [0.012, 0.04, 0.06], 0);
            mesh.orientedBox(material, [0, 0.09, -0.07], [0.004, 0.05, 0.04], [0, 0, 0]);
        } else if (kind === 'dog') {
            hump(mesh, material, [0, 0.06, 0], [0.025, 0.03, 0.05]);
            mesh.sphere(material, [0, 0.095, 0.05], 0.022, 6);
            for (const [x, z] of [
                [-0.012, -0.03],
                [0.012, -0.03],
                [-0.012, 0.03],
                [0.012, 0.03],
            ] as Vec2[])
                mesh.tube(material, [x, 0.05, z], [x, 0.008, z], 0.006, 4);
            mesh.tube(material, [0, 0.07, -0.05], [0, 0.1, -0.075], 0.005, 4);
        } else {
            mesh.taperedTube(material, [0, 0.008, 0], [0, 0.08, 0], [0.032, 0.026], 8);
            mesh.sphere(material, [0, 0.105, 0], 0.03, 8);
            for (const x of [-0.016, 0.016]) mesh.sphere('gold', [x, 0.11, 0.025], 0.008, 4);
        }
    },
    trophy: (mesh, random) => {
        const metal = pick(random, ['gold', 'gold', 'pewter', 'brass', 'bronzeBright'] as const);
        mesh.box(pick(random, ['ebony', 'mahogany', 'walnut'] as const), [-0.05, 0, -0.04], [0.05, 0.03, 0.04]);
        mesh.tube(metal, [0, 0.03, 0], [0, 0.1, 0], 0.01, 5);
        turned(
            mesh,
            metal,
            [0, 0],
            [
                [0.02, 0.1],
                [0.06, 0.15],
                [0.07, 0.2],
            ],
        );
        for (const x of [-1, 1])
            mesh.torus(metal, [x * 0.075, 0.17, 0], 0.025, 0.004, {
                axis: 'z',
                arc: Math.PI,
                turn: x < 0 ? Math.PI / 2 : -Math.PI / 2,
            });
    },
    snowGlobe: (mesh, random) => {
        mesh.cylinder(pick(random, [...woods, 'plasticRed'] as const), [0, 0], 0.06, [0, 0.04], {
            segments: 10,
            topRadius: 0.05,
        });
        mesh.sphere('glass', [0, 0.1, 0], 0.065, 12);
        mesh.cylinder(
            pick(random, ['leaf', 'plasticWhite', 'carBrown', 'fairRed'] as const),
            [0, 0],
            0.025,
            [0.04, 0.09],
            { segments: 5, topRadius: 0.002 },
        );
        for (let flake = 0; flake < 4; flake++)
            mesh.sphere(
                'plasticWhite',
                [random.range(-0.03, 0.03), random.range(0.07, 0.14), random.range(-0.03, 0.03)],
                0.004,
                3,
            );
    },
    matryoshka: (mesh, random) => {
        const [coat, kerchief] = [
            pick(random, ['plasticRed', 'fairBlue', 'roomSetMustard', 'leaf'] as const),
            pick(random, ['plasticYellow', 'fairRed', 'plasticWhite'] as const),
        ];
        for (const [x, scale] of [
            [-0.05, 1],
            [0.0, 0.8],
            [0.045, 0.62],
        ] as Vec2[]) {
            turned(
                mesh,
                coat,
                [x, 0],
                [
                    [0.03 * scale, 0],
                    [0.04 * scale, 0.04 * scale],
                    [0.03 * scale, 0.1 * scale],
                    [0.025 * scale, 0.12 * scale],
                ],
                9,
            );
            mesh.sphere('plasticBeige', [x, 0.13 * scale, 0.004], 0.022 * scale, 7);
            cyl(mesh, kerchief, [x, 0], 0.024 * scale, [0.14 * scale, 0.15 * scale], 0.014 * scale);
        }
    },
    fishBowl: (mesh, random) => {
        mesh.cylinder(pick(random, woods), [0, 0], 0.06, [0, 0.02], { segments: 10 });
        mesh.sphere('glass', [0, 0.115, 0], 0.095, 12);
        mesh.cylinder(pick(random, ['sandstone', 'plasticBeige', 'celadon'] as const), [0, 0], 0.06, [0.02, 0.03], {
            segments: 8,
        });
        const colour = pick(random, ['signOrange', 'plasticRed', 'plasticYellow', 'plasticWhite'] as const);
        hump(mesh, colour, [random.range(-0.03, 0.03), 0.11 + random.range(-0.02, 0.03), 0], [0.03, 0.016, 0.012]);
        mesh.orientedBox(colour, [-0.035, 0.11, 0], [0.002, 0.03, 0.025], [0, 0, 0.3]);
        if (random.chance(0.5)) mesh.tube('foliageOlive', [0.04, 0.03, 0.01], [0.05, 0.1, 0.01], 0.004, 3);
    },
    terrarium: (mesh, random) => {
        slab(mesh, 'metalDark', [0, 0, 0], [0.3, 0.015, 0.2]);
        mesh.box('glass', [-0.14, 0.015, -0.09], [0.14, 0.17, -0.088]);
        mesh.box('glass', [-0.14, 0.015, 0.088], [0.14, 0.17, 0.09]);
        mesh.box('glass', [-0.14, 0.015, -0.09], [-0.138, 0.17, 0.09]);
        mesh.box('glass', [0.138, 0.015, -0.09], [0.14, 0.17, 0.09]);
        mesh.box('carBrown', [-0.13, 0.015, -0.08], [0.13, 0.04, 0.08]);
        for (let plant = 0; plant < 4; plant++) {
            const [x, z] = [random.range(-0.1, 0.1), random.range(-0.05, 0.05)];
            mesh.taperedTube(
                pick(random, ['leaf', 'foliageOlive', 'paintGreen'] as const),
                [x, 0.04, z],
                [x + random.range(-0.02, 0.02), 0.04 + random.range(0.05, 0.11), z],
                [0.012, 0.004],
                5,
            );
        }
        if (random.chance(0.4)) hump(mesh, 'mossStone', [0.06, 0.05, 0.03], [0.03, 0.02, 0.025]);
    },
    tableLamp: (mesh, random) => {
        const base = pick(random, [...chinas, 'brass', 'ebony', 'glass'] as const);
        turned(
            mesh,
            base,
            [0, 0],
            [
                [0.05, 0],
                [0.065, 0.06],
                [0.03, 0.14],
                [0.022, 0.2],
            ],
        );
        const shade = pick(random, ['linen', 'plasticBeige', 'chintz', 'tartan', 'plumVelvet', 'fabric'] as const);
        mesh.cylinder(shade, [0, 0], 0.07, [0.19, 0.3], { segments: 12, topRadius: 0.12, capped: false });
        if (random.chance(0.15)) mesh.tube(base, [0, 0.19, 0], [0.04, 0.32, 0], 0.003, 3);
    },
    lantern: (mesh, random) => {
        const frame = pick(random, ['metalDark', 'brass', 'enamelGreen', 'lacquerRed'] as const);
        cyl(mesh, frame, [0, 0], 0.045, [0, 0.01], undefined, 6);
        mesh.cylinder('glass', [0, 0], 0.04, [0.01, 0.15], { segments: 6 });
        for (let post = 0; post < 6; post++) {
            const angle = (post / 6) * Math.PI * 2;
            mesh.tube(
                frame,
                [Math.cos(angle) * 0.042, 0.01, Math.sin(angle) * 0.042],
                [Math.cos(angle) * 0.042, 0.15, Math.sin(angle) * 0.042],
                0.003,
                3,
            );
        }
        cyl(mesh, frame, [0, 0], 0.05, [0.15, 0.16], 0.02, 6);
        mesh.torus(frame, [0, 0.185, 0], 0.025, 0.004, { axis: 'z' });
        cyl(mesh, 'plasticWhite', [0, 0], 0.012, [0.01, 0.07]);
    },
    oilLamp: (mesh, random) => {
        const base = pick(random, ['brass', 'copper', 'celadon', 'glass', 'pewter'] as const);
        turned(
            mesh,
            base,
            [0, 0],
            [
                [0.045, 0],
                [0.05, 0.03],
                [0.05, 0.07],
                [0.02, 0.09],
            ],
        );
        turned(
            mesh,
            'glass',
            [0, 0],
            [
                [0.016, 0.09],
                [0.026, 0.13],
                [0.014, 0.19],
                [0.02, 0.21],
            ],
            8,
        );
        if (random.chance(0.4)) mesh.torus(base, [0.055, 0.06, 0], 0.025, 0.004, { axis: 'z', arc: Math.PI });
    },
    flashlight: (mesh, random) => {
        const body = pick(random, ['plasticRed', 'plasticYellow', 'metalDark', 'carSilver', 'fairBlue'] as const);
        mesh.tube(body, [-0.08, 0.02, 0], [0.04, 0.02, 0], 0.016, 7, true);
        mesh.tube('chrome', [0.04, 0.02, 0], [0.1, 0.02, 0], 0.026, 7, true);
        mesh.tube('glass', [0.1, 0.02, 0], [0.101, 0.02, 0], 0.024, 7, true);
        mesh.box('rubber', [-0.02, 0.03, -0.004], [0.01, 0.038, 0.004]);
    },
    candelabra: (mesh, random) => {
        const metal = pick(random, ['brass', 'pewter', 'gold', 'bronzeBright', 'carSilver'] as const);
        turned(
            mesh,
            metal,
            [0, 0],
            [
                [0.06, 0],
                [0.04, 0.03],
                [0.012, 0.06],
                [0.012, 0.13],
            ],
        );
        mesh.torus(metal, [0, 0.13, 0], 0.07, 0.006, { axis: 'z', arc: Math.PI, turn: 0 });
        for (const x of [-0.07, 0, 0.07]) {
            const y = x === 0 ? 0.14 : 0.13;
            cyl(mesh, metal, [x, 0], 0.014, [y, y + 0.012]);
            const candle = random.chance(0.8);
            if (candle)
                cyl(
                    mesh,
                    pick(random, ['plasticWhite', 'plasticBeige', 'plasticRed', 'carMustard'] as const),
                    [x, 0],
                    0.01,
                    [y + 0.012, y + 0.012 + random.range(0.04, 0.12)],
                );
        }
    },
    matchbox: (mesh, random) => {
        slab(
            mesh,
            pick(random, ['plasticRed', 'fairBlue', 'plasticYellow', 'carBlack'] as const),
            [0, 0, 0],
            [0.055, 0.015, 0.035],
            random.range(-1, 1),
        );
        if (random.chance(0.6))
            for (let match = 0; match < 3; match++)
                mesh.tube(
                    'teak',
                    [0.04 + match * 0.006, 0.004, -0.02 + match * 0.01],
                    [0.075 + match * 0.006, 0.004, -0.02 + match * 0.01],
                    0.002,
                    3,
                );
    },
    shoes: (mesh, random) => {
        const kind = random.weighted({ brogue: 2, sneaker: 2, heel: 1.5, loafer: 1 });
        const upper =
            kind === 'sneaker'
                ? pick(random, ['plasticWhite', 'fairBlue', 'plasticRed', 'leaf'] as const)
                : pick(random, leathers);
        for (const [index, x] of ([-0.07, 0.07] as number[]).entries()) {
            const fallen = random.chance(0.15) && index === 1;
            const yaw = random.range(-0.4, 0.4);
            if (fallen) {
                mesh.orientedBox(upper, [x, 0.04, 0], [0.08, 0.08, 0.24], [0, yaw, Math.PI / 2 - 0.1], 0.02);
                continue;
            }
            mesh.orientedBox(
                kind === 'sneaker' ? 'plasticWhite' : 'rubber',
                [x, 0.01, 0.0],
                [0.08, 0.02, 0.27],
                [0, yaw, 0],
            );
            const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
            const at = (z: number): Vec3 => [x + s * z, 0, c * z];
            hump(mesh, upper, [at(0.07)[0], 0.045, at(0.07)[2]], [0.04, 0.03, 0.07], yaw);
            if (kind === 'heel')
                mesh.orientedBox(upper, [at(-0.07)[0], 0.07, at(-0.07)[2]], [0.06, 0.1, 0.06], [-0.3, yaw, 0]);
            else hump(mesh, upper, [at(-0.04)[0], 0.07, at(-0.04)[2]], [0.036, 0.055, 0.075], yaw);
            if (kind === 'brogue' || kind === 'sneaker')
                mesh.orientedBox('plasticWhite', [at(0.0)[0], 0.095, at(0.0)[2]], [0.03, 0.004, 0.08], [0, yaw, 0]);
        }
    },
    boots: (mesh, random) => {
        const material = pick(random, [
            'leaf',
            'plasticYellow',
            'carBlack',
            'carBrown',
            'plasticRed',
            'fairBlue',
        ] as const);
        for (const x of [-0.08, 0.08]) {
            const lean = random.chance(0.2) ? random.range(0.1, 0.35) : 0;
            mesh.orientedBox('rubber', [x, 0.015, 0.03], [0.09, 0.03, 0.26], [0, 0, 0], 0.01);
            hump(mesh, material, [x, 0.06, 0.07], [0.04, 0.04, 0.09]);
            mesh.tube(material, [x, 0.04, -0.06], [x + lean * 0.4, 0.3, -0.06 - lean * 0.2], 0.05, 8);
        }
    },
    slippers: (mesh, random) => {
        const fur = pick(random, [
            'fabric',
            'plasticBeige',
            'fairCream',
            'plumVelvet',
            'roomSetClay',
            'tealVelvet',
        ] as const);
        for (const x of [-0.06, 0.06]) {
            mesh.orientedBox('rubber', [x, 0.008, 0], [0.08, 0.016, 0.24], [0, random.range(-0.2, 0.2), 0], 0.004);
            hump(mesh, fur, [x, 0.035, 0.05], [0.04, 0.03, 0.08]);
            if (random.chance(0.4))
                mesh.sphere(
                    pick(random, ['plasticRed', 'plasticYellow', 'fairBlue'] as const),
                    [x, 0.07, 0.1],
                    0.015,
                    5,
                );
        }
    },
    necktie: (mesh, random) => {
        const silk = pick(random, [
            'fairRed',
            'roomSetNavy',
            'carMustard',
            'tartan',
            'plumVelvet',
            'carTeal',
            'leaf',
            'tartanBlue',
        ] as const);
        const yaw = random.range(-0.5, 0.5);
        slab(mesh, silk, [0, 0, 0], [0.04, 0.004, 0.1], yaw);
        const [c, s] = [Math.sin(yaw), Math.cos(yaw)];
        slab(mesh, silk, [c * 0.08, 0.004, s * 0.08], [0.07, 0.004, 0.1], yaw + 0.1);
        slab(mesh, silk, [-c * 0.1, 0, -s * 0.1], [0.025, 0.003, 0.1], yaw - 0.05);
    },
    handFan: (mesh, random) => {
        const material = pick(random, [
            'plasticRed',
            'plasticWhite',
            'fairBlue',
            'gold',
            'ebony',
            'chintz',
            'parchment',
        ] as const);
        const open = random.chance(0.7);
        const blades = 7;
        for (let blade = 0; blade < blades; blade++) {
            const angle = open ? -0.9 + (blade / (blades - 1)) * 1.8 : -0.1 + blade * 0.03;
            mesh.orientedBox(
                blade % 2 ? material : 'ebony',
                [Math.sin(angle) * 0.075, 0.003 + blade * 0.0004, Math.cos(angle) * 0.075 - 0.02],
                [0.025, 0.003, 0.15],
                [0, -angle, 0],
            );
        }
    },
    binoculars: (mesh, random) => {
        const body = pick(random, ['carBlack', 'metalDark', 'carBrown', 'enamelGreen'] as const);
        for (const x of [-0.035, 0.035]) {
            mesh.tube(body, [x, 0.035, -0.07], [x, 0.035, 0.07], 0.03, 8, true);
            mesh.tube('glass', [x, 0.035, 0.07], [x, 0.035, 0.072], 0.026, 8, true);
            mesh.tube('rubber', [x, 0.035, -0.07], [x, 0.035, -0.09], 0.022, 6, true);
        }
        mesh.box(body, [-0.03, 0.045, -0.02], [0.03, 0.06, 0.02]);
    },
    camera: (mesh, random) => {
        const body = pick(random, ['carBlack', 'carSilver', 'enamelCream', 'carBrown'] as const);
        mesh.roundedBox(body, [-0.07, 0, -0.03], [0.07, 0.08, 0.03], 0.008);
        mesh.tube('metalDark', [0, 0.045, 0.03], [0, 0.045, 0.07], 0.027, 9, true);
        mesh.tube('glass', [0, 0.045, 0.07], [0, 0.045, 0.072], 0.02, 9, true);
        mesh.box('chrome', [-0.06, 0.08, -0.02], [-0.02, 0.095, 0.02]);
        mesh.box('plasticRed', [0.04, 0.08, -0.01], [0.055, 0.088, 0.01]);
    },
    pocketWatch: (mesh, random) => {
        const metal = pick(random, ['gold', 'brass', 'chrome', 'pewter'] as const);
        cyl(mesh, metal, [0, 0], 0.03, [0, 0.01], undefined, 12);
        cyl(mesh, 'plasticWhite', [0, 0], 0.025, [0.01, 0.0105], undefined, 12);
        mesh.torus(metal, [0, 0.003, 0.04], 0.012, 0.003, { axis: 'y' });
        const chain = random.integer(4, 8);
        for (let link = 0; link < chain; link++)
            mesh.sphere(metal, [0.01 * link - 0.02, 0.003, -0.04 - link * 0.004], 0.003, 3);
    },
    hammer: (mesh, random) => {
        const handle = pick(random, ['teak', 'pineWood', 'plasticRed', 'plasticYellow', 'rubber'] as const);
        mesh.tube(handle, [-0.1, 0.012, 0], [0.09, 0.012, 0], 0.011, 6, true);
        mesh.box('metalDark', [0.07, 0, -0.014], [0.12, 0.05, 0.014]);
        mesh.box('metalDark', [0.06, 0.012, 0.014], [0.14, 0.03, 0.034]);
    },
    wrench: (mesh, random) => {
        const steel = pick(random, ['chrome', 'carSilver', 'metalDark', 'plasticRed'] as const);
        mesh.box(steel, [-0.1, 0, -0.01], [0.07, 0.008, 0.01]);
        mesh.torus(steel, [0.09, 0.004, 0], 0.02, 0.005, { axis: 'y', arc: Math.PI * 1.6, turn: 0.5 });
        mesh.torus(steel, [-0.11, 0.004, 0], 0.014, 0.005, { axis: 'y' });
    },
    padlock: (mesh, random) => {
        const body = pick(random, ['brass', 'metalDark', 'carSilver', 'plasticRed'] as const);
        mesh.roundedBox(body, [-0.025, 0, -0.012], [0.025, 0.04, 0.012], 0.004);
        mesh.torus('chrome', [0, 0.04, 0], 0.015, 0.004, { axis: 'z', arc: Math.PI });
        if (random.chance(0.4)) mesh.tube('chrome', [0.02, 0.003, 0.02], [0.05, 0.003, 0.05], 0.003, 3);
    },
    oilCan: (mesh, random) => {
        const body = pick(random, ['carSilver', 'plasticRed', 'enamelGreen', 'brass', 'plasticYellow'] as const);
        turned(
            mesh,
            body,
            [0, 0],
            [
                [0.03, 0],
                [0.05, 0.02],
                [0.05, 0.09],
                [0.03, 0.11],
                [0.02, 0.12],
            ],
        );
        mesh.taperedTube(body, [0.03, 0.1, 0], [0.11, 0.17, 0], [0.008, 0.004], 5);
        mesh.torus(body, [-0.04, 0.09, 0], 0.03, 0.004, { axis: 'z', arc: Math.PI, turn: 1.3 });
    },
    toyBlocks: (mesh, random) => {
        const count = random.integer(3, 6);
        for (let block = 0; block < count; block++) {
            const stacked = block > 2;
            const [x, z] = stacked
                ? [random.range(-0.015, 0.015), random.range(-0.015, 0.015)]
                : [(block - 1) * 0.045, random.range(-0.03, 0.03)];
            const y = stacked ? 0.04 : 0;
            mesh.orientedBox(
                pick(random, toyColours),
                [x, y + 0.02, z],
                [0.04, 0.04, 0.04],
                [0, random.range(0, 1.5), 0],
            );
        }
    },
    toyTrain: (mesh, random) => {
        const [body, roof] = [
            pick(random, ['plasticRed', 'fairBlue', 'enamelGreen', 'plasticYellow'] as const),
            pick(random, ['carBlack', 'metalDark'] as const),
        ];
        mesh.box(roof, [-0.17, 0.012, -0.022], [0.06, 0.016, 0.022]);
        mesh.tube(body, [-0.04, 0.045, 0], [0.06, 0.045, 0], 0.025, 8, true);
        mesh.box(body, [-0.14, 0.02, -0.02], [-0.07, 0.06, 0.02]);
        mesh.cylinder(roof, [0.04, 0], 0.01, [0.065, 0.1], { segments: 6, topRadius: 0.014 });
        for (const x of [-0.14, -0.02, 0.04])
            for (const z of [-0.025, 0.025])
                mesh.tube('rubber', [x, 0.012, z], [x, 0.012, z + Math.sign(z) * 0.004], 0.012, 6, true);
        if (random.chance(0.6)) mesh.box(pick(random, toyColours), [0.08, 0.012, -0.02], [0.17, 0.06, 0.02]);
    },
    spinningTop: (mesh, random) => {
        const body = pick(random, toyColours);
        mesh.cylinder(body, [0, 0], 0.003, [0, 0.01], { segments: 5, topRadius: 0.02 });
        cyl(mesh, body, [0, 0], 0.036, [0.02, 0.034], 0.012, 8);
        mesh.cylinder(body, [0, 0], 0.036, [0.01, 0.02], { segments: 8, topRadius: 0.036 });
        mesh.tube('carBrown', [0, 0.034, 0], [0, 0.06, 0], 0.004, 4);
    },
    ball: (mesh, random) => {
        const colour = pick(random, toyColours);
        const radius = random.chance(0.5) ? 0.04 : 0.032;
        mesh.sphere(colour, [0, radius, 0], radius, 9);
        if (random.chance(0.6))
            mesh.torus(
                pick(random, ['plasticWhite', 'plasticYellow', 'carBlack'] as const),
                [0, radius, 0],
                radius * 1.002,
                0.004,
                { axis: 'y' },
            );
    },
    dice: (mesh, random) => {
        for (const [x, z] of [
            [-0.02, 0],
            [0.025, 0.012],
        ] as Vec2[])
            mesh.orientedBox(
                pick(random, ['plasticWhite', 'plasticRed', 'carBlack'] as const),
                [x, 0.009, z],
                [0.018, 0.018, 0.018],
                [0, random.range(0, 1.5), 0],
                0.002,
            );
    },
    chessBoard: (mesh, random) => {
        slab(mesh, pick(random, ['woodPanel', 'birch', 'walnut', 'mahogany'] as const), [0, 0, 0], [0.34, 0.02, 0.34]);
        const dark = pick(random, ['ebony', 'carBrown', 'darkPaint'] as const);
        for (let row = 0; row < 8; row++)
            for (let column = row % 2; column < 8; column += 2) {
                const [x, z] = [-0.14 + column * 0.04, -0.14 + row * 0.04];
                mesh.quad(
                    dark,
                    [
                        [x, 0.0205, z],
                        [x + 0.04, 0.0205, z],
                        [x + 0.04, 0.0205, z + 0.04],
                        [x, 0.0205, z + 0.04],
                    ].reverse() as unknown as [Vec3, Vec3, Vec3, Vec3],
                    [0, 1, 0],
                );
            }
        const pieces = random.integer(3, 8);
        for (let piece = 0; piece < pieces; piece++) {
            const [x, z] = [-0.12 + random.integer(0, 7) * 0.04 * 0.85, -0.12 + random.integer(0, 7) * 0.04 * 0.85];
            const [light, tall] = [piece % 2 === 0, random.range(0.03, 0.06)];
            cyl(mesh, light ? 'plasticWhite' : 'ebony', [x, z], 0.012, [0.021, 0.021 + tall], 0.007, 6);
            mesh.sphere(light ? 'plasticWhite' : 'ebony', [x, 0.025 + tall, z], 0.011, 5);
        }
    },
    boardGame: (mesh, random) => {
        const lid = pick(random, ['fairRed', 'fairBlue', 'roomSetMustard', 'carTeal', 'enamelGreen'] as const);
        slab(mesh, lid, [0, 0, 0], [0.38, 0.04, 0.26], random.range(-0.15, 0.15));
        slab(mesh, 'parchment', [0, 0.04, 0], [0.34, 0.001, 0.22], 0);
        for (let step = 0; step < 6; step++)
            cyl(
                mesh,
                pick(random, toyColours),
                [-0.14 + step * 0.055, Math.sin(step * 1.7) * 0.07],
                0.016,
                [0.041, 0.044],
                undefined,
                6,
            );
        if (random.chance(0.6)) slab(mesh, 'plasticWhite', [0.08, 0.041, 0.04], [0.03, 0.03, 0.03], 0.3);
    },
    dominoes: (mesh, random) => {
        for (let tile = 0; tile < random.integer(4, 7); tile++) {
            const standing = tile < 3 && random.chance(0.4);
            const yaw = random.range(-0.3, 0.3);
            if (standing) mesh.orientedBox('ebony', [tile * 0.02 - 0.03, 0.025, 0], [0.025, 0.05, 0.008], [0, yaw, 0]);
            else
                slab(
                    mesh,
                    tile % 2 ? 'ebony' : 'plasticWhite',
                    [random.range(-0.05, 0.05), 0, random.range(0.03, 0.08)],
                    [0.05, 0.01, 0.025],
                    random.range(0, 3),
                );
        }
    },
    jigsaw: (mesh, random) => {
        const pic = pick(random, ['leaf', 'fairBlue', 'plasticYellow', 'signOrange', 'carTeal', 'plasticRed'] as const);
        const columns = random.integer(3, 4);
        for (let piece = 0; piece < columns * 3; piece++) {
            const [column, row] = [piece % columns, Math.floor(piece / columns)];
            if (random.chance(0.25)) continue;
            slab(
                mesh,
                (column + row) % 3 ? pic : pick(random, toyColours),
                [(column - 1.5) * 0.04, 0, (row - 1) * 0.04],
                [0.039, 0.004, 0.039],
                0,
            );
        }
        for (let loose = 0; loose < 2; loose++)
            slab(
                mesh,
                pic,
                [random.range(0.09, 0.13), 0, random.range(-0.08, 0.08)],
                [0.035, 0.004, 0.035],
                random.range(0, 3),
            );
    },
    toyCar: (mesh, random) => {
        const body = pick(random, toyColours);
        mesh.roundedBox(body, [-0.04, 0.012, -0.02], [0.04, 0.03, 0.02], 0.004);
        mesh.roundedBox(body, [-0.02, 0.03, -0.018], [0.025, 0.045, 0.018], 0.004);
        for (const x of [-0.025, 0.025])
            for (const z of [-0.02, 0.02])
                mesh.tube('rubber', [x, 0.01, z], [x, 0.01, z + Math.sign(z) * 0.006], 0.01, 6, true);
    },
    rubberDuck: (mesh, random) => {
        const colour = pick(random, [
            'plasticYellow',
            'plasticYellow',
            'plasticWhite',
            'plasticRed',
            'fairBlue',
        ] as const);
        hump(mesh, colour, [0, 0.03, 0], [0.04, 0.03, 0.05]);
        mesh.sphere(colour, [0, 0.07, 0.03], 0.022, 7);
        mesh.box('signOrange', [-0.01, 0.065, 0.05], [0.01, 0.072, 0.07]);
        mesh.orientedBox(colour, [0, 0.04, -0.05], [0.015, 0.02, 0.02], [0.5, 0, 0]);
    },
    paperBoat: (mesh, random) => {
        const paper = pick(random, ['plasticWhite', 'parchment', 'plasticYellow', 'fairRed'] as const);
        mesh.box(paper, [-0.05, 0, -0.016], [0.05, 0.006, 0.016]);
        mesh.orientedBox(paper, [0, 0.016, 0], [0.1, 0.004, 0.03], [0, 0, 0.0], 0);
        mesh.quad(
            paper,
            [
                [-0.05, 0.006, 0],
                [0.05, 0.006, 0],
                [0.0, 0.07, 0],
                [0.0, 0.07, 0],
            ],
            [0, 0, 1],
        );
        mesh.quad(
            paper,
            [
                [0.05, 0.006, 0],
                [-0.05, 0.006, 0],
                [0.0, 0.07, 0],
                [0.0, 0.07, 0],
            ],
            [0, 0, -1],
        );
    },
    tinSoldiers: (mesh, random) => {
        const coat = pick(random, ['plasticRed', 'fairBlue', 'enamelGreen'] as const);
        for (let soldier = 0; soldier < random.integer(2, 4); soldier++) {
            const x = (soldier - 1) * 0.035;
            const fallen = random.chance(0.2);
            if (fallen) {
                mesh.tube(coat, [x - 0.03, 0.008, 0.03], [x + 0.03, 0.008, 0.03], 0.008, 5, true);
                mesh.sphere('plasticBeige', [x + 0.04, 0.008, 0.03], 0.007, 4);
                continue;
            }
            cyl(mesh, 'carBlack', [x, 0], 0.012, [0, 0.005], undefined, 5);
            cyl(mesh, coat, [x, 0], 0.008, [0.005, 0.04], undefined, 5);
            mesh.sphere('plasticBeige', [x, 0.047, 0], 0.007, 4);
            cyl(mesh, 'carBlack', [x, 0], 0.007, [0.054, 0.066], 0.005, 5);
            mesh.tube('metalDark', [x + 0.01, 0.01, 0.0], [x + 0.01, 0.07, 0.0], 0.002, 3);
        }
    },
    doll: (mesh, random) => {
        const dress = pick(random, [
            'fairRed',
            'fairBlue',
            'chintz',
            'plasticWhite',
            'roomSetMustard',
            'tartan',
        ] as const);
        const yaw = random.range(-1, 1);
        const [c, s] = [Math.sin(yaw), Math.cos(yaw)];
        mesh.orientedBox(dress, [0, 0.03, 0], [0.09, 0.06, 0.1], [0, yaw, 0], 0.015);
        mesh.sphere('porcelain', [c * 0.09, 0.04, s * 0.09], 0.035, 8);
        for (const side of [-1, 1]) {
            mesh.tube(
                'porcelain',
                [-c * 0.06 + s * side * 0.025, 0.02, -s * 0.06 - c * side * 0.025],
                [-c * 0.14 + s * side * 0.03, 0.012, -s * 0.14 - c * side * 0.03],
                0.01,
                5,
            );
            mesh.tube(
                'porcelain',
                [c * 0.03 + s * side * 0.05, 0.03, s * 0.03 - c * side * 0.05],
                [c * 0.05 + s * side * 0.09, 0.012, s * 0.05 - c * side * 0.09],
                0.008,
                5,
            );
        }
        mesh.sphere(
            pick(random, ['carBrown', 'carMustard', 'carBlack'] as const),
            [c * 0.088, 0.058, s * 0.088],
            0.032,
            6,
        );
    },
    hatbox: (mesh, random) => {
        const body = pick(random, [
            'fairRed',
            'roomSetNavy',
            'plasticBeige',
            'chintz',
            'carBlack',
            'tartan',
            'enamelGreen',
        ] as const);
        cyl(mesh, body, [0, 0], 0.15, [0, 0.12], undefined, 14);
        cyl(mesh, body, [0, 0], 0.16, [0.12, 0.16], undefined, 14);
        mesh.torus(pick(random, ['gold', 'plasticWhite', 'brass'] as const), [0, 0.12, 0], 0.158, 0.004, { axis: 'y' });
        if (random.chance(0.5)) mesh.box('carBrown', [-0.012, 0.16, -0.012], [0.012, 0.172, 0.012]);
    },
    birdhouse: (mesh, random) => {
        const wall = pick(random, ['pineWood', 'plasticRed', 'enamelCream', 'fairBlue', 'birch'] as const);
        mesh.box(wall, [-0.04, 0, -0.04], [0.04, 0.09, 0.04]);
        mesh.orientedBox(
            pick(random, ['terracotta', 'carBrown', 'enamelGreen'] as const),
            [-0.028, 0.12, 0],
            [0.065, 0.006, 0.1],
            [0, 0, 0.8],
        );
        mesh.orientedBox(
            pick(random, ['terracotta', 'carBrown', 'enamelGreen'] as const),
            [0.028, 0.12, 0],
            [0.065, 0.006, 0.1],
            [0, 0, -0.8],
        );
        mesh.cylinder('darkPaint', [0, 0.041], 0.014, [0.05, 0.075], { segments: 6, capped: false });
        mesh.tube('pineWood', [0, 0.04, 0.042], [0, 0.04, 0.07], 0.004, 4);
    },
    sewingBasket: (mesh, random) => {
        mesh.cylinder(pick(random, ['cardboard', 'pineWood', 'plasticBeige'] as const), [0, 0], 0.1, [0, 0.07], {
            segments: 10,
            topRadius: 0.12,
        });
        mesh.torus('cardboard', [0, 0.07, 0], 0.115, 0.007, { axis: 'y' });
        for (let spool = 0; spool < 3; spool++) {
            const angle = spool * 2.1;
            cyl(
                mesh,
                pick(random, ['plasticRed', 'fairBlue', 'plasticYellow', 'leaf', 'plasticWhite'] as const),
                [Math.cos(angle) * 0.05, Math.sin(angle) * 0.05],
                0.015,
                [0.06, 0.1],
                undefined,
                6,
            );
        }
        mesh.tube('chrome', [0.03, 0.09, 0.02], [0.08, 0.14, 0.06], 0.002, 3);
    },
    woolBall: (mesh, random) => {
        const wool = pick(random, [
            'fairRed',
            'roomSetMustard',
            'fairBlue',
            'plumVelvet',
            'roomSetSage',
            'plasticWhite',
        ] as const);
        mesh.sphere(wool, [0, 0.035, 0], 0.035, 8);
        mesh.tube(wool, [0.03, 0.01, 0.02], [0.07, 0.003, 0.05], 0.003, 3);
        if (random.chance(0.5)) {
            mesh.tube('pineWood', [-0.04, 0.05, -0.02], [0.05, 0.04, 0.0], 0.004, 4);
            mesh.tube('pineWood', [-0.04, 0.05, 0.02], [0.05, 0.04, 0.03], 0.004, 4);
        }
    },
    compass: (mesh, random) => {
        const case_ = pick(random, ['brass', 'gold', 'pewter', 'chrome'] as const);
        cyl(mesh, case_, [0, 0], 0.035, [0, 0.014], undefined, 12);
        cyl(mesh, 'plasticWhite', [0, 0], 0.03, [0.014, 0.0145], undefined, 12);
        mesh.box('plasticRed', [-0.003, 0.0145, -0.026], [0.003, 0.016, 0]);
        mesh.box('metalDark', [-0.003, 0.0145, 0], [0.003, 0.016, 0.026]);
    },
    telescope: (mesh, random) => {
        const [tube, trim] = [
            pick(random, ['brass', 'carBrown', 'enamelGreen', 'carBlack'] as const),
            pick(random, ['gold', 'brass', 'chrome'] as const),
        ];
        for (const [index, radius] of [0.026, 0.021, 0.016].entries()) {
            const start = -0.2 + index * 0.13;
            mesh.tube(index === 0 ? tube : trim, [start, 0.04, 0], [start + 0.14, 0.04, 0], radius, 8, true);
        }
        mesh.tube('glass', [0.19, 0.04, 0], [0.191, 0.04, 0], 0.014, 7, true);
        for (const x of [-0.1, 0.1]) mesh.box('woodPanel', [x - 0.015, 0, -0.03], [x + 0.015, 0.02, 0.03]);
    },
    medal: (mesh, random) => {
        const metal = pick(random, ['gold', 'carSilver', 'bronzeBright', 'brass'] as const);
        cyl(mesh, metal, [0, 0.03], 0.03, [0, 0.005], undefined, 12);
        slab(
            mesh,
            pick(random, ['fairRed', 'fairBlue', 'plasticWhite'] as const),
            [0, 0, -0.05],
            [0.025, 0.003, 0.07],
            0.05,
        );
        mesh.torus(metal, [0, 0.003, -0.015], 0.008, 0.002, { axis: 'y' });
    },
    mask: (mesh, random) => {
        const [shell, trim] = [
            pick(random, ['plasticWhite', 'gold', 'plumVelvet', 'carBlack', 'fairRed', 'tealVelvet'] as const),
            pick(random, ['gold', 'brass', 'plasticWhite'] as const),
        ];
        mesh.orientedBox(shell, [0, 0.015, 0], [0.19, 0.03, 0.08], [0, 0, 0], 0.012);
        for (const x of [-0.04, 0.04]) hump(mesh, 'darkPaint', [x, 0.031, 0], [0.022, 0.003, 0.012]);
        mesh.torus(trim, [0, 0.016, 0], 0.095, 0.003, { axis: 'y', arc: Math.PI });
        mesh.tube('carBrown', [0.09, 0.02, -0.01], [0.17, 0.02, -0.12], 0.003, 3);
    },
    puppet: (mesh, random) => {
        const body = pick(random, ['fairRed', 'fairBlue', 'roomSetMustard', 'leaf', 'plumVelvet'] as const);
        mesh.tube(body, [-0.05, 0.04, 0], [0.07, 0.04, 0], 0.045, 8, true);
        mesh.sphere('plasticBeige', [0.11, 0.045, 0], 0.04, 8);
        for (const z of [-0.02, 0.02]) mesh.tube(body, [0, 0.02, z], [0.01, 0.01, z * 3.2], 0.016, 5);
        mesh.sphere('rubber', [0.145, 0.055, 0.015], 0.005, 4);
        mesh.sphere('rubber', [0.145, 0.055, -0.015], 0.005, 4);
    },
    crown: (mesh, random) => {
        const metal = pick(random, ['gold', 'brass', 'plasticYellow', 'carSilver'] as const);
        mesh.cylinder(metal, [0, 0], 0.06, [0, 0.04], { segments: 10, capped: false });
        for (let spike = 0; spike < 6; spike++) {
            const angle = (spike / 6) * Math.PI * 2;
            mesh.cylinder(metal, [Math.cos(angle) * 0.06, Math.sin(angle) * 0.06], 0.012, [0.04, 0.075], {
                segments: 3,
                topRadius: 0.001,
            });
            if (random.chance(0.5))
                mesh.sphere(
                    pick(random, ['plasticRed', 'fairBlue', 'leaf'] as const),
                    [Math.cos(angle) * 0.062, 0.02, Math.sin(angle) * 0.062],
                    0.007,
                    4,
                );
        }
    },
    shards: (mesh, random) => {
        const glass = pick(random, ['glass', 'bottle', 'porcelain', 'carBrown', 'celadon'] as const);
        for (let shard = 0; shard < random.integer(5, 9); shard++) {
            const [x, z] = [random.range(-0.1, 0.1), random.range(-0.1, 0.1)];
            const size = random.range(0.02, 0.05);
            mesh.quad(
                glass,
                [
                    [x, 0.002, z],
                    [x + size, 0.002, z + size * 0.3],
                    [x + size * 0.4, 0.004, z + size],
                    [x, 0.002, z],
                ],
                [0, 1, 0],
            );
        }
    },
    spill: (mesh, random) => {
        const liquid = pick(random, [
            'inkBlack',
            'carOxblood',
            'paintGreen',
            'carMustard',
            'plasticWhite',
            'carBrown',
        ] as const);
        for (let lobe = 0; lobe < 3; lobe++)
            cyl(
                mesh,
                liquid,
                [random.range(-0.05, 0.05), random.range(-0.05, 0.05)],
                random.range(0.04, 0.08),
                [0, 0.003 + lobe * 0.0005],
                undefined,
                9,
            );
        if (random.chance(0.6))
            mesh.tube(
                pick(random, ['porcelain', 'glass', 'plasticWhite'] as const),
                [0.07, 0.035, 0.0],
                [0.13, 0.035, 0.0],
                0.035,
                8,
                true,
            );
    },
    cardHouse: (mesh, random) => {
        const back = pick(random, ['fairRed', 'fairBlue', 'rubber'] as const);
        const levels = random.integer(1, 2);
        for (let level = 0; level < levels; level++)
            for (let pair = 0; pair < 2 - level; pair++) {
                const x = pair * 0.07 - (1 - level) * 0.035 + (level ? 0 : -0.035) + 0.035;
                const y = level * 0.09;
                mesh.orientedBox(back, [x - 0.018, y + 0.056, 0], [0.063, 0.088, 0.002], [0, 0, 0.35]);
                mesh.orientedBox('plasticWhite', [x + 0.018, y + 0.056, 0], [0.063, 0.088, 0.002], [0, 0, -0.35]);
            }
    },
    birthdayCake: (mesh, random) => {
        mesh.cylinder('plasticWhite', [0, 0], 0.12, [0, 0.01], { segments: 12 });
        const sponge = pick(random, ['cardboard', 'carBrown', 'plasticRed', 'plumVelvet'] as const);
        cyl(mesh, sponge, [0, 0], 0.09, [0.01, 0.07], undefined, 12);
        cyl(
            mesh,
            pick(random, ['plasticWhite', 'fairRed', 'plasticYellow'] as const),
            [0, 0],
            0.092,
            [0.06, 0.075],
            undefined,
            12,
        );
        for (let candle = 0; candle < random.integer(1, 5); candle++) {
            const angle = candle * 1.3;
            cyl(
                mesh,
                pick(random, toyColours),
                [Math.cos(angle) * 0.04, Math.sin(angle) * 0.04],
                0.004,
                [0.075, 0.11],
                undefined,
                4,
            );
        }
    },
    chocolates: (mesh, random) => {
        const box = pick(random, ['fairRed', 'roomSetNavy', 'gold', 'plumVelvet', 'carBlack'] as const);
        slab(mesh, box, [0, 0, 0], [0.24, 0.035, 0.2], random.range(-0.3, 0.3));
        slab(mesh, 'parchment', [0, 0.035, 0], [0.22, 0.003, 0.18], 0);
        for (let candy = 0; candy < 9; candy++) {
            if (random.chance(0.25)) continue;
            cyl(
                mesh,
                pick(random, ['carBrown', 'ebony', 'carMustard', 'plasticWhite'] as const),
                [((candy % 3) - 1) * 0.065, (Math.floor(candy / 3) - 1) * 0.055],
                0.022,
                [0.038, 0.058],
                0.016,
                7,
            );
        }
    },
    eggs: (mesh, random) => {
        mesh.box('cardboard', [-0.075, 0, -0.04], [0.075, 0.025, 0.04]);
        const colour = pick(random, ['plasticWhite', 'plasticBeige', 'cardboard'] as const);
        for (let egg = 0; egg < 6; egg++)
            if (!random.chance(0.3))
                hump(
                    mesh,
                    colour,
                    [((egg % 3) - 1) * 0.045, 0.045, (Math.floor(egg / 3) - 0.5) * 0.045],
                    [0.017, 0.022, 0.017],
                );
    },
    saltAndPepper: (mesh, random) => {
        const body = pick(random, ['glass', 'porcelain', 'carSilver', 'celadon', 'ebony'] as const);
        for (const x of [-0.025, 0.025]) {
            turned(
                mesh,
                body,
                [x, 0],
                [
                    [0.016, 0],
                    [0.02, 0.025],
                    [0.012, 0.06],
                    [0.013, 0.065],
                ],
                7,
            );
            cyl(mesh, 'chrome', [x, 0], 0.013, [0.065, 0.073], undefined, 7);
        }
    },
    pipe: (mesh, random) => {
        const wood = pick(random, ['ebony', 'mahogany', 'carBrown', 'walnut'] as const);
        cyl(mesh, wood, [0.03, 0], 0.017, [0.008, 0.05], 0.022, 7);
        mesh.tube(wood, [0.03, 0.02, 0], [-0.07, 0.014, 0.0], 0.006, 5);
        mesh.tube('rubber', [-0.07, 0.014, 0], [-0.09, 0.014, 0.0], 0.007, 5);
        mesh.box('metalDark', [0.014, 0, -0.012], [0.05, 0.008, 0.012]);
    },
    cane: (mesh, random) => {
        const shaft = pick(random, ['teak', 'ebony', 'walnut', 'pineWood', 'carBrown'] as const);
        mesh.tube(shaft, [-0.38, 0.011, 0], [0.34, 0.011, 0], 0.011, 5, true);
        mesh.torus(pick(random, ['brass', 'gold', shaft] as const), [0.34, 0.03, 0], 0.025, 0.011, {
            axis: 'z',
            arc: Math.PI * 1.1,
            turn: 0,
        });
        mesh.tube('rubber', [-0.4, 0.011, 0], [-0.38, 0.011, 0], 0.012, 5, true);
    },
    rollingPin: (mesh, random) => {
        const wood = pick(random, ['pineWood', 'birch', 'teak', 'oakBleached'] as const);
        mesh.tube(wood, [-0.12, 0.035, 0], [0.12, 0.035, 0], 0.035, 8, true);
        for (const x of [-0.19, 0.19]) mesh.tube(wood, [x, 0.03, 0], [x * 0.7, 0.03, 0], 0.014, 6, true);
        if (random.chance(0.5)) slab(mesh, 'plasticWhite', [0.0, 0, 0.1], [0.12, 0.002, 0.08], random.range(0, 1));
    },
    cuttingBoard: (mesh, random) => {
        const wood = pick(random, ['pineWood', 'birch', 'walnut', 'oakBleached'] as const);
        slab(mesh, wood, [0, 0, 0], [0.34, 0.02, 0.22], random.range(-0.2, 0.2));
        if (random.chance(0.7)) {
            mesh.tube('carSilver', [-0.05, 0.025, 0.05], [0.1, 0.025, 0.05], 0.005, 4, true);
            mesh.box('rubber', [-0.14, 0.02, 0.04], [-0.05, 0.035, 0.06]);
        }
        for (let veg = 0; veg < random.integer(0, 3); veg++)
            hump(
                mesh,
                pick(random, ['plasticRed', 'signOrange', 'leaf', 'plasticYellow'] as const),
                [random.range(-0.1, 0.1), 0.035, random.range(-0.05, 0.0)],
                [0.02, 0.015, 0.02],
            );
    },
    hotWaterBottle: (mesh, random) => {
        const rubber = pick(random, [
            'plasticRed',
            'fairBlue',
            'plasticYellow',
            'carOxblood',
            'plumVelvet',
            'roomSetClay',
        ] as const);
        hump(mesh, rubber, [0, 0.025, 0], [0.09, 0.025, 0.065]);
        mesh.cylinder(rubber, [0.1, 0], 0.016, [0.01, 0.045], { segments: 6 });
        mesh.cylinder(pick(random, ['plasticWhite', 'chrome'] as const), [0.1, 0], 0.012, [0.045, 0.05], {
            segments: 6,
        });
        if (random.chance(0.5))
            mesh.orientedBox(pick(random, cloths), [-0.01, 0.03, 0], [0.16, 0.02, 0.12], [0, 0.2, 0], 0.01);
    },
    hairbrush: (mesh, random) => {
        const back = pick(random, [...woods, 'plasticRed', 'gold'] as const);
        hump(mesh, back, [0, 0.014, 0.04], [0.04, 0.012, 0.06], 0);
        mesh.tube(back, [0, 0.014, -0.02], [0, 0.014, -0.11], 0.012, 6, true);
        hump(mesh, 'plasticBeige', [0, 0.03, 0.04], [0.032, 0.012, 0.05], 0);
        if (random.chance(0.4)) mesh.tube('carBlack', [0.01, 0.005, 0.0], [0.04, 0.005, 0.07], 0.002, 3);
    },
    handMirror: (mesh, random) => {
        const frame = pick(random, ['gold', 'brass', 'pewter', 'plasticWhite', 'ebony', 'plasticRed'] as const);
        cyl(mesh, frame, [0, 0.05], 0.065, [0, 0.01], undefined, 12);
        cyl(mesh, 'chrome', [0, 0.05], 0.055, [0.01, 0.0105], undefined, 12);
        mesh.tube(frame, [0, 0.005, -0.015], [0, 0.005, -0.1], 0.011, 6, true);
    },
    perfume: (mesh, random) => {
        const glass = pick(random, ['glass', 'celadon', 'bottle', 'plumVelvet', 'carTeal'] as const);
        mesh.roundedBox(glass, [-0.03, 0, -0.018], [0.03, 0.07, 0.018], 0.008);
        cyl(mesh, pick(random, ['gold', 'brass', 'chrome'] as const), [0, 0], 0.012, [0.07, 0.085], undefined, 6);
        if (random.chance(0.6))
            mesh.sphere(
                pick(random, ['plasticRed', 'carMustard', 'plasticWhite'] as const),
                [0.045, 0.06, 0],
                0.016,
                6,
            );
    },
    soap: (mesh, random) => {
        const colour = pick(random, [
            'plasticWhite',
            'plasticBeige',
            'celadon',
            'plasticYellow',
            'fairTeal',
            'plasticRed',
        ] as const);
        mesh.roundedBox(colour, [-0.04, 0, -0.027], [0.04, 0.025, 0.027], 0.01);
        if (random.chance(0.5))
            mesh.roundedBox(
                pick(random, ['porcelain', 'chrome', 'brass'] as const),
                [-0.05, 0, -0.035],
                [0.05, 0.006, 0.035],
                0.003,
            );
    },
};

/** Draws `curio` on the origin of the current frame. */
export const drawCurio = (mesh: MeshBatcher, curio: Curio, random: SeededRandom): void => draws[curio](mesh, random);
