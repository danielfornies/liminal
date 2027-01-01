import type { MaterialKey } from '../../materials/materialCatalog';
import { type Likeness, likenesses } from '../../materials/textures/likenesses';
import { cornersByRow, polar, turnedOffset } from '../../shared/geometry';
import { toCentimetres } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { onCircle } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { type Curio, curioReach, curios, type Draw, drawCurio, pick } from './curios';
import { drawFruit, drawLikeness, drawLoneFruit, inPlaceOf, likenessReach, scannedFruit } from './drawLikeness';

/**
 * The small things people leave on tops: cups and bottles, books and papers, bags and coats, towels,
 * tools, toys. Each is drawn standing on the origin of its frame, a few centimetres to a few decimetres
 * across, in one of several makes and colours, so no two tables hold quite the same.
 */
export const smallThings = [
    'mug',
    'cupAndSaucer',
    'takeawayCup',
    'tumbler',
    'bottle',
    'can',
    'plate',
    'bowl',
    'apple',
    'book',
    'bookStack',
    'openBook',
    'magazine',
    'newspaper',
    'papers',
    'folder',
    'clipboard',
    'notebook',
    'penCup',
    'stapler',
    'calculator',
    'laptop',
    'phone',
    'keys',
    'glasses',
    'sunglasses',
    'remote',
    'wallet',
    'handbag',
    'tote',
    'backpack',
    'shoppingBag',
    'jacket',
    'scarf',
    'cap',
    'hat',
    'gloves',
    'umbrella',
    'towelFolded',
    'towelRolled',
    'robe',
    'flipFlops',
    'lotion',
    'cushion',
    'blanket',
    'vase',
    'candle',
    'ashtray',
    'pottedPlant',
    'radio',
    'clock',
    'tray',
    'toolbox',
    'hardHat',
    'rag',
    'paintTin',
    'tapeRoll',
    'parcel',
    'lunchbox',
    'thermos',
    'popcorn',
    'plush',
    'cards',
    'tokens',
    'leaves',
    'pebbles',
    'keycard',
    ...curios,
] as const;
export type SmallThing = (typeof smallThings)[number];

/** How far each thing reaches from its middle, on the floor plan: the room it needs on a top. */
export const smallThingReach: Record<SmallThing, number> = {
    ...curioReach,
    mug: 0.06,
    cupAndSaucer: 0.08,
    takeawayCup: 0.05,
    tumbler: 0.04,
    bottle: 0.17,
    can: 0.06,
    plate: 0.13,
    bowl: 0.11,
    apple: 0.04,
    book: 0.14,
    bookStack: 0.16,
    openBook: 0.2,
    magazine: 0.16,
    newspaper: 0.2,
    papers: 0.17,
    folder: 0.17,
    clipboard: 0.18,
    notebook: 0.12,
    penCup: 0.05,
    stapler: 0.09,
    calculator: 0.09,
    laptop: 0.2,
    phone: 0.08,
    keys: 0.05,
    glasses: 0.07,
    sunglasses: 0.07,
    remote: 0.1,
    wallet: 0.06,
    handbag: 0.16,
    tote: 0.2,
    backpack: 0.19,
    shoppingBag: 0.17,
    jacket: 0.33,
    scarf: 0.28,
    cap: 0.12,
    hat: 0.17,
    gloves: 0.1,
    umbrella: 0.4,
    towelFolded: 0.2,
    towelRolled: 0.2,
    robe: 0.25,
    flipFlops: 0.15,
    lotion: 0.04,
    cushion: 0.23,
    blanket: 0.28,
    vase: 0.17,
    candle: 0.05,
    ashtray: 0.07,
    pottedPlant: 0.1,
    radio: 0.14,
    clock: 0.07,
    tray: 0.24,
    toolbox: 0.29,
    hardHat: 0.15,
    rag: 0.13,
    paintTin: 0.13,
    tapeRoll: 0.06,
    parcel: 0.2,
    lunchbox: 0.12,
    thermos: 0.15,
    popcorn: 0.1,
    plush: 0.11,
    cards: 0.1,
    tokens: 0.05,
    leaves: 0.2,
    pebbles: 0.1,
    keycard: 0.08,
};

const mm = (value: number) => Math.round(value * 1000) / 1000;

const papers: readonly MaterialKey[] = ['plasticWhite', 'plasticWhite', 'plasticBeige', 'linen'];
const ceramics: readonly MaterialKey[] = [
    'porcelain',
    'plasticWhite',
    'celadon',
    'plasticRed',
    'fairTeal',
    'fairYellow',
    'roomSetNavy',
    'roomSetMustard',
    'roomSetSage',
    'terracotta',
];
const covers: readonly MaterialKey[] = [
    'velvet',
    'quilt',
    'roomSetSage',
    'roomSetClay',
    'roomSetNavy',
    'roomSetMustard',
    'carOxblood',
    'leaf',
    'fairRed',
    'fairBlue',
    'darkPaint',
    'teak',
    'fairCream',
];
const cloths: readonly MaterialKey[] = [
    'fabric',
    'fabricDark',
    'linen',
    'roomSetNavy',
    'roomSetClay',
    'roomSetSage',
    'roomSetMustard',
    'sofaGrey',
    'sofaOat',
    'velvet',
    'quilt',
    'carOxblood',
];
const plastics: readonly MaterialKey[] = [
    'plasticRed',
    'plasticYellow',
    'plasticWhite',
    'fairBlue',
    'fairTeal',
    'fairRed',
    'leaf',
    'signOrange',
    'rubber',
];
const leathers: readonly MaterialKey[] = [
    'carOxblood',
    'carBrown',
    'rubber',
    'carMustard',
    'carCream',
    'velvet',
    'carBlack',
];
const towels: readonly MaterialKey[] = [
    'plasticWhite',
    'linen',
    'fairTeal',
    'roomSetSage',
    'fairYellow',
    'fairBlue',
    'plasticRed',
    'roomSetClay',
];
const glassy: readonly MaterialKey[] = ['bottle', 'glass', 'carBrown', 'leaf', 'carBlack'];

/** Whether the geometry detail draws the smallest parts: see `ChunkContext.withDetail`. */

/** A flat slab, `size` across x, high and deep, lying turned by `yaw`, its underside at `y`. */
const slab = (mesh: MeshBatcher, material: MaterialKey, at: Vec3, size: Vec3, yaw = 0, roll = 0): void => {
    // Sized to the millimetre, so its shape is shared, and set down by that size: a book's pages stay inside
    // its covers and nothing hovers over or sinks into what it lies on.
    const [w, h, d] = size.map(mm);
    mesh.orientedBox(material, [at[0], at[1] + h / 2, at[2]], [w, h, d], [0, yaw, roll]);
};

const quarter: readonly Vec2[] = [
    [1, 0],
    [0.92, 0.38],
    [0.71, 0.71],
    [0.38, 0.92],
    [0, 1],
];

/** Half an ellipsoid, its flat face on `base`, `radii` across, up (or down, `flipped`) and deep. */
const dome = (mesh: MeshBatcher, material: MaterialKey, base: Vec3, radii: Vec3, flipped = false): void =>
    mesh.shapedLathe(material, base, quarter, { scale: radii, rotation: [flipped ? Math.PI : 0, 0, 0], segments: 10 });

/** A flat round of `radius` lying at `height`, as the top of a drink or a lid: a thin eight-sided cylinder. */
const round = (mesh: MeshBatcher, material: MaterialKey, center: Vec2, radius: number, height: number): void =>
    mesh.cylinder(material, center, toCentimetres(radius), [height - 0.002, height], { segments: 8 });

/** A cup's body with its handle. */
const cup = (
    mesh: MeshBatcher,
    material: MaterialKey,
    base: number,
    radius: number,
    height: number,
    coffee: boolean,
) => {
    mesh.cylinder(material, [0, 0], toCentimetres(radius * 0.8), [base, base + height], {
        segments: 8,
        topRadius: toCentimetres(radius),
    });
    mesh.torus(material, [radius + 0.012, base + height * 0.55, 0], toCentimetres(height * 0.28), 0.007, { axis: 'z' });
    // A lip rolled round the rim.
    mesh.cylinder(material, [0, 0], toCentimetres(radius) + 0.0012, [base + height - 0.004, base + height], {
        segments: 8,
    });
    if (coffee) round(mesh, 'metalDark', [0, 0], radius * 0.92, base + height * 0.88);
};

/** A bound book lying flat, `size` its cover, the page block inset at its fore edge. */
const lyingBook = (mesh: MeshBatcher, cover: MaterialKey, at: Vec3, size: Vec3, yaw: number) => {
    const [w, h, d] = size;
    slab(mesh, cover, at, [w, h, d], yaw);
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    // The pages show at the three edges away from the spine.
    const page: Vec3 = [at[0] + c * 0.006, at[1] + 0.003, at[2] - s * 0.006];
    slab(mesh, 'plasticBeige', page, [w - 0.006, h - 0.006, d + 0.002], yaw);
    if (!mesh.showsFineParts) return;

    // Raised bands and a title plate on the spine.
    const spineAt = (along: number): Vec3 => {
        const [x, z] = turnedOffset(yaw, -w / 2 - 0.0008, along);
        return [at[0] + x, at[1] + h / 2, at[2] + z];
    };
    for (const along of [-d * 0.32, d * 0.32])
        mesh.orientedBox('gold', spineAt(along), [0.002, h * 0.96, 0.006], [0, yaw, 0]);
    mesh.orientedBox('plasticBeige', spineAt(0), [0.002, h * 0.5, d * 0.28], [0, yaw, 0]);
};

/** A vase's outline from foot to lip: a narrow foot, a full belly, a neck and a rolled lip. */
const vaseProfile = (belly: number, height: number): Vec2[] => [
    [0, 0],
    [belly * 0.55, 0],
    [belly * 0.62, height * 0.03],
    [belly * 0.95, height * 0.2],
    [belly, height * 0.35],
    [belly * 0.88, height * 0.55],
    [belly * 0.56, height * 0.75],
    [belly * 0.45, height * 0.85],
    [belly * 0.5, height * 0.94],
    [belly * 0.66, height],
    [belly * 0.58, height],
    [0, height],
];

/** What a vase holds: nothing, fresh flowers or dead ones. */
type Flowering = 'none' | 'fresh' | 'dead';

/** The vases that are scanned rather than turned, by what those would have been made of. */
const scannedVases: Partial<Record<MaterialKey, Likeness>> = {
    celadon: 'glazedVase',
    porcelain: 'paleVase',
    terracotta: 'chalkVase',
};

/** A vase on its foot, of `random`'s make, holding flowers as `flowering` says, or as `random` has it. */
const drawVase = (mesh: MeshBatcher, random: SeededRandom, flowering?: Flowering): void => {
    const material = pick(random, [
        'celadon',
        'porcelain',
        'terracotta',
        'glass',
        'bottle',
        'gold',
        'marbleBlack',
        'roomSetNavy',
    ] as const);
    const height = toCentimetres(random.range(0.16, 0.34));
    const belly = toCentimetres(random.range(0.05, 0.08));
    const plain = () => {
        mesh.lathe(material, [0, 0, 0], vaseProfile(belly, height), 10);
        mesh.cylinder('gold', [0, 0], belly * 1.012, [height * 0.31, height * 0.34], { segments: 10 });
    };
    const scanned = scannedVases[material];
    if (scanned)
        inPlaceOf(mesh, plain, () => drawLikeness(mesh, scanned, { scale: height / likenesses[scanned].height }));
    else plain();
    const flowers = flowering ?? random.weighted({ none: 1.5, fresh: 2, dead: 1.5 });
    if (flowers === 'none') return;
    const bloom =
        flowers === 'dead'
            ? pick(random, ['cardboard', 'carBrown', 'terracotta'] as const)
            : pick(random, [
                  'plasticRed',
                  'plasticWhite',
                  'plasticYellow',
                  'velvet',
                  'signOrange',
                  'fairCream',
              ] as const);
    for (let stem = 0; stem < random.integer(3, 7); stem++) {
        const angle = stem * 2.3;
        const lean = flowers === 'dead' ? 0.2 : 0.1;
        const tip: Vec3 = [
            Math.cos(angle) * lean,
            height + random.range(0.12, 0.25) - (flowers === 'dead' ? 0.05 : 0),
            Math.sin(angle) * lean,
        ];
        mesh.tube(flowers === 'dead' ? 'carBrown' : 'leaf', [0, height - 0.02, 0], tip, 0.003, 3);
        mesh.sphere(
            bloom,
            flowers === 'dead' ? [tip[0] * 1.2, tip[1] - 0.03, tip[2] * 1.2] : tip,
            flowers === 'dead' ? 0.016 : 0.025,
            6,
        );
    }
};

const draws: Record<Exclude<SmallThing, Curio>, Draw> = {
    mug: (mesh, random) => {
        const material = pick(random, ceramics);
        if (random.chance(0.12)) {
            // Knocked over, the last of it dried on the table.
            mesh.orientedBox(material, [0, 0.04, 0], [0.095, 0.08, 0.08], [0, 0, 0], 0.03);
            round(mesh, 'metalDark', [0.08, 0], 0.05, 0.003);
            return;
        }
        cup(mesh, material, 0, 0.042, toCentimetres(random.range(0.08, 0.105)), random.chance(0.5));
    },
    cupAndSaucer: (mesh, random) => {
        const material = pick(random, ['porcelain', 'porcelain', 'celadon', 'plasticWhite'] as const);
        mesh.cylinder(material, [0, 0], 0.07, [0, 0.012], { segments: 10, topRadius: 0.075 });
        cup(mesh, material, 0.012, 0.042, 0.055, random.chance(0.6));
        if (random.chance(0.5)) {
            mesh.orientedBox('chrome', [0.045, 0.015, 0.03], [0.09, 0.004, 0.012], [0, 0.6, 0]);
            mesh.ellipsoid('chrome', [0.082, 0.0145, 0.005], [0.014, 0.003, 0.009], [0, 1, 0], 0.6, 6);
        }
        mesh.cylinder(material, [0, 0], 0.076, [0.011, 0.014], { segments: 10 });
    },
    takeawayCup: (mesh, random) => {
        const body = pick(random, ['plasticWhite', 'cardboard', 'fairCream', 'carTeal', 'fairRed'] as const);
        if (random.chance(0.2)) {
            mesh.orientedBox(body, [0, 0.038, 0], [0.14, 0.075, 0.075], [0, 0, 0], 0.03);
            return;
        }
        const height = toCentimetres(random.range(0.11, 0.17));
        mesh.cylinder(body, [0, 0], 0.03, [0, height], { segments: 8, topRadius: 0.043 });
        mesh.cylinder(body, [0, 0], 0.031, [0, 0.006], { segments: 8 });
        if (random.chance(0.75)) {
            const lid = pick(random, ['plasticWhite', 'rubber'] as const);
            mesh.cylinder(lid, [0, 0], 0.045, [height, height + 0.014], { segments: 8, topRadius: 0.038 });
            mesh.cylinder(lid, [0.008, 0], 0.012, [height + 0.014, height + 0.019], { segments: 6 });
        }
        if (random.chance(0.35))
            mesh.cylinder('cardboard', [0, 0], 0.04, [height * 0.4, height * 0.65], { segments: 8 });
        if (random.chance(0.3)) mesh.tube(pick(random, plastics), [0, height, 0], [0.02, height + 0.1, 0.01], 0.003, 4);
    },
    tumbler: (mesh, random) => {
        const height = toCentimetres(random.range(0.08, 0.14));
        mesh.cylinder('glass', [0, 0], 0.032, [0, height], { segments: 8, topRadius: 0.037 });
        mesh.cylinder('glass', [0, 0], 0.033, [0, 0.012], { segments: 8 });
        if (random.chance(0.4))
            round(
                mesh,
                pick(random, ['bottle', 'carBrown', 'signOrange'] as const),
                [0, 0],
                0.031,
                height * random.range(0.2, 0.6),
            );
        if (random.chance(0.15))
            mesh.cylinder('fairYellow', [0.012, 0], 0.012, [height * 0.5, height + 0.01], { segments: 6 });
    },
    bottle: (mesh, random) => {
        const material = pick(random, glassy);
        const kind = random.weighted({ wine: 2, beer: 2, water: 1.5, spirit: 1 });
        const [height, radius, neck] =
            kind === 'wine'
                ? [0.3, 0.038, 0.1]
                : kind === 'beer'
                  ? [0.22, 0.03, 0.07]
                  : kind === 'water'
                    ? [0.26, 0.036, 0.05]
                    : [0.24, 0.045, 0.06];
        const body = (kind === 'water' ? 'bottle' : material) as MaterialKey;
        if (random.chance(0.2)) {
            mesh.tube(body, [-height / 2, radius, 0], [height / 2 - neck, radius, 0], radius, 8, true);
            mesh.tube(body, [height / 2 - neck, radius, 0], [height / 2, radius, 0], radius * 0.4, 6, true);
            return;
        }
        mesh.lathe(
            body,
            [0, 0, 0],
            [
                [0, 0],
                [radius, 0],
                [radius, height - neck - 0.03],
                [radius * 0.92, height - neck - 0.014],
                [radius * 0.62, height - neck - 0.004],
                [radius * 0.38, height - neck + 0.006],
                [radius * 0.35, height - 0.014],
                [radius * 0.47, height - 0.014],
                [radius * 0.47, height],
                [0, height],
            ],
            8,
        );
        if (random.chance(0.6)) {
            mesh.cylinder(
                pick(random, ['plasticWhite', 'fairCream', 'fairRed', 'roomSetNavy', 'gold'] as const),
                [0, 0],
                toCentimetres(radius + 0.002),
                [height * 0.25, height * 0.5],
                { segments: 8 },
            );
            if (mesh.showsFineParts)
                mesh.cylinder('plasticWhite', [0, 0], radius + 0.0032, [height * 0.3, height * 0.43], { segments: 8 });
        }
        mesh.cylinder(
            pick(random, ['gold', 'chrome', 'plasticRed', 'rubber', 'teak'] as const),
            [0, 0],
            toCentimetres(radius * 0.4),
            [height, height + 0.015],
            { segments: 6 },
        );
    },
    can: (mesh, random) => {
        const material = pick(random, [
            'fairRed',
            'fairBlue',
            'carSilver',
            'plasticYellow',
            'leaf',
            'carBlack',
            'signOrange',
            'fairTeal',
        ] as const);
        const pose = random.weighted({ upright: 3, lying: 2, crushed: 1.5 });
        if (pose === 'upright') {
            mesh.cylinder(material, [0, 0], 0.033, [0, 0.122], { segments: 8 });
            round(mesh, 'carSilver', [0, 0], 0.031, 0.123);
            mesh.cylinder('carSilver', [0, 0], 0.0336, [0.119, 0.1235], { segments: 8 });
            mesh.cylinder('carSilver', [0, 0], 0.0336, [0, 0.004], { segments: 8 });
            mesh.cylinder('plasticWhite', [0, 0], 0.0336, [0.045, 0.085], { segments: 8 });
            mesh.box('chrome', [-0.007, 0.123, -0.003], [0.009, 0.1245, 0.011]);
        } else if (pose === 'lying') mesh.tube(material, [-0.061, 0.033, 0], [0.061, 0.033, 0], 0.033, 8, true);
        else mesh.orientedBox(material, [0, 0.033, 0], [0.11, 0.04, 0.07], [0.15, random.range(-1, 1), 0.2], 0.012);
    },
    plate: (mesh, random) => {
        const material = pick(random, ['porcelain', 'porcelain', 'plasticWhite', 'celadon', 'fairCream'] as const);
        const radius = toCentimetres(random.range(0.1, 0.13));
        mesh.cylinder(material, [0, 0], radius * 0.7, [0, 0.018], { segments: 12, topRadius: radius });
        mesh.cylinder(material, [0, 0], radius + 0.001, [0.0155, 0.0185], { segments: 12 });
        const left = random.weighted({ clean: 2, crumbs: 2, meal: 1.5, cutlery: 1.5 });
        if (left === 'meal') {
            mesh.ellipsoid(
                pick(random, ['terracotta', 'cardboard', 'leaf', 'fairYellow'] as const),
                [0.02, 0.025, 0],
                [0.05, 0.02, 0.04],
                [0, 1, 0],
                0,
                6,
            );
            mesh.ellipsoid('carBrown', [-0.04, 0.024, 0.03], [0.03, 0.012, 0.025], [0, 1, 0], 0, 6);
        } else if (left === 'crumbs') {
            for (let crumb = 0; crumb < 4; crumb++)
                mesh.box(
                    'cardboard',
                    [random.range(-0.06, 0.05), 0.018, random.range(-0.06, 0.05)],
                    [random.range(0.06, 0.07), 0.024, random.range(0.06, 0.07)],
                );
        }
        if (left === 'cutlery' || random.chance(0.3))
            for (const z of [-0.02, 0.02])
                mesh.orientedBox('chrome', [0.02, 0.022, z], [0.18, 0.004, 0.014], [0, 0.5 + z * 3, 0]);
    },
    bowl: (mesh, random) => {
        const material = pick(random, [...ceramics, 'teak', 'glass'] as const);
        const radius = toCentimetres(random.range(0.08, 0.12));
        const plain = () => {
            mesh.lathe(
                material,
                [0, 0, 0],
                [
                    [0, 0],
                    [radius * 0.5, 0],
                    [radius, radius * 0.6],
                    [radius * 0.94, radius * 0.62],
                    [radius * 0.45, 0.01],
                    [0, 0.01],
                ],
                10,
            );
            mesh.cylinder(material, [0, 0], radius * 0.5, [0, 0.006], { segments: 10 });
            mesh.cylinder(material, [0, 0], radius * 1.005, [radius * 0.57, radius * 0.62], { segments: 10 });
        };
        if (material === 'teak')
            inPlaceOf(mesh, plain, () => drawLikeness(mesh, 'burrBowl', { scale: radius / likenessReach('burrBowl') }));
        else plain();
        if (random.chance(0.6)) {
            const fruit = pick(random, ['plasticRed', 'plasticYellow', 'leaf', 'signOrange', 'carOxblood'] as const);
            for (let piece = 0; piece < random.integer(2, 5); piece++) {
                const angle = piece * 2.1;
                drawFruit(
                    mesh,
                    piece % 2 ? fruit : pick(random, ['plasticYellow', 'leaf', 'signOrange'] as const),
                    [
                        Math.cos(angle) * radius * 0.4,
                        radius * 0.5 + (piece > 2 ? 0.04 : 0),
                        Math.sin(angle) * radius * 0.4,
                    ],
                    { radius: 0.035, segments: 6 },
                );
            }
        }
    },
    apple: (mesh, random) => {
        const material = pick(random, ['plasticRed', 'leaf', 'plasticYellow', 'signOrange', 'carOxblood'] as const);
        if (random.chance(0.25)) {
            // Eaten down to its core.
            mesh.cylinder('plasticBeige', [0, 0], 0.012, [0.01, 0.06], { segments: 6 });
            mesh.ellipsoid(material, [0, 0.012, 0], [0.025, 0.012, 0.025], [0, 1, 0], 0, 6);
            mesh.ellipsoid(material, [0, 0.062, 0], [0.025, 0.012, 0.025], [0, 1, 0], 0, 6);
            return;
        }
        const plain = () => {
            mesh.ellipsoid(material, [0, 0.037, 0], [0.038, 0.035, 0.038], [0, 1, 0], 0, 8);
            mesh.tube('carBrown', [0, 0.068, 0], [0.004, 0.085, 0], 0.003, 4);
            mesh.ellipsoid('leaf', [0.014, 0.08, 0], [0.015, 0.002, 0.007], [0, 1, 0.15], 0.3, 5);
            mesh.sphere('carBrown', [0, 0.0025, 0], 0.005, 4);
        };
        const scanned = scannedFruit[material];
        if (scanned) inPlaceOf(mesh, plain, () => drawLoneFruit(mesh, scanned));
        else plain();
    },
    book: (mesh, random) => {
        const size: Vec3 = [random.range(0.14, 0.22), random.range(0.02, 0.05), random.range(0.2, 0.28)];
        lyingBook(mesh, pick(random, covers), [0, 0, 0], size, random.range(-0.3, 0.3));
        if (random.chance(0.3))
            slab(
                mesh,
                pick(random, ['plasticRed', 'fairYellow', 'plasticWhite'] as const),
                [0.03, size[1] * 0.4, -size[2] / 2 - 0.01],
                [0.015, 0.002, 0.05],
            );
    },
    bookStack: (mesh, random) => {
        let y = 0;
        for (let book = 0; book < random.integer(2, 6); book++) {
            const size: Vec3 = [random.range(0.15, 0.24), random.range(0.02, 0.055), random.range(0.21, 0.3)];
            lyingBook(
                mesh,
                pick(random, covers),
                [random.range(-0.015, 0.015), y, random.range(-0.015, 0.015)],
                size,
                random.range(-0.25, 0.25),
            );
            y += size[1];
        }
        if (random.chance(0.25)) cup(mesh, pick(random, ceramics), y, 0.04, 0.09, false);
    },
    openBook: (mesh, random) => {
        const cover = pick(random, covers);
        const [w, d] = [random.range(0.13, 0.18), random.range(0.2, 0.26)];
        for (const side of [-1, 1]) {
            mesh.orientedBox(
                cover,
                [side * w * 0.5, 0.006, 0],
                [toCentimetres(w), 0.004, toCentimetres(d)],
                [0, 0, side * -0.05],
            );
            mesh.orientedBox(
                'plasticWhite',
                [side * w * 0.5, 0.016, 0],
                [toCentimetres(w - 0.01), 0.014, toCentimetres(d - 0.012)],
                [0, 0, side * -0.08],
            );
            mesh.orientedBox(
                'plasticBeige',
                [side * w * 0.5 + side * 0.004, 0.011, 0],
                [toCentimetres(w - 0.02), 0.008, toCentimetres(d - 0.024)],
                [0, 0, side * -0.08],
            );
        }
        if (random.chance(0.3)) mesh.orientedBox('fairRed', [0, 0.024, d * 0.4], [0.006, 0.002, 0.08], [0, 0, 0]);
    },
    magazine: (mesh, random) => {
        for (let copy = 0; copy < random.integer(1, 3); copy++) {
            const cover = pick(random, [...covers, 'plasticWhite', 'signOrange', 'carTeal'] as const);
            const yaw = random.range(-0.6, 0.6);
            const at: Vec3 = [copy * 0.04, copy * 0.004, copy * 0.03];
            slab(mesh, cover, at, [0.21, 0.004, 0.28], yaw);
            if (!mesh.showsFineParts) continue;

            // A masthead across the top, a picture below it.
            for (const [along, size, material] of [
                [-0.11, [0.17, 0.0008, 0.04], 'plasticWhite'],
                [0.03, [0.15, 0.0008, 0.12], copy % 2 ? 'signOrange' : 'carTeal'],
            ] as const) {
                const [x, z] = turnedOffset(yaw, 0, along);
                mesh.orientedBox(material, [at[0] + x, at[1] + 0.0044, at[2] + z], [...size], [0, yaw, 0]);
            }
        }
    },
    newspaper: (mesh, random) => {
        const paper = pick(random, ['plasticBeige', 'linen', 'fairCream'] as const);
        if (random.chance(0.35)) {
            // Opened out and left, its pages fanned.
            for (let sheet = 0; sheet < 3; sheet++)
                slab(
                    mesh,
                    paper,
                    [sheet * 0.03 - 0.03, sheet * 0.003, sheet * 0.02],
                    [0.38, 0.003, 0.29],
                    random.range(-0.3, 0.3),
                );
            return;
        }
        slab(mesh, paper, [0, 0, 0], [0.3, 0.012, 0.2], 0);
        slab(mesh, 'darkPaint', [0, 0.012, -0.06], [0.26, 0.001, 0.04], 0);
        slab(mesh, 'sofaGrey', [-0.05, 0.012, 0.03], [0.14, 0.001, 0.08], 0);
        if (!mesh.showsFineParts) return;

        // Columns of print, and the fold down the middle.
        for (const x of [-0.11, -0.04, 0.09, 0.115])
            slab(mesh, 'inkBlack', [x, 0.012, 0.045], [0.005, 0.0008, 0.12], 0);
        slab(mesh, 'plasticBeige', [0.03, 0.0125, 0.045], [0.002, 0.0008, 0.12], 0);
    },
    papers: (mesh, random) => {
        const sheets = random.integer(2, 6);
        let top: { at: Vec3; yaw: number } = { at: [0, 0, 0], yaw: 0 };
        for (let sheet = 0; sheet < sheets; sheet++) {
            const material = pick(random, papers);
            const at: Vec3 = [random.range(-0.03, 0.03), sheet * 0.0025, random.range(-0.03, 0.03)];
            const yaw = random.range(-0.4, 0.4);
            slab(mesh, material, at, [0.21, 0.002, 0.297], yaw);
            top = { at, yaw };
        }
        if (mesh.showsFineParts) {
            // Lines of type on the top sheet.
            for (const along of [-0.1, -0.06, -0.03, 0, 0.03, 0.06]) {
                const [x, z] = turnedOffset(top.yaw, along === -0.1 ? -0.03 : 0, along);
                const width = along === -0.1 ? 0.09 : 0.16;
                mesh.orientedBox(
                    'inkBlack',
                    [top.at[0] + x, top.at[1] + 0.00225, top.at[2] + z],
                    [width, 0.0005, 0.003],
                    [0, top.yaw, 0],
                );
            }
        }
        if (random.chance(0.4))
            mesh.tube(
                pick(random, ['plasticRed', 'fairBlue', 'rubber'] as const),
                [-0.05, sheets * 0.0025 + 0.005, 0.04],
                [0.08, sheets * 0.0025 + 0.005, -0.02],
                0.004,
                5,
                true,
            );
    },
    folder: (mesh, random) => {
        const material = pick(random, [
            'fairBlue',
            'fairRed',
            'plasticYellow',
            'leaf',
            'rubber',
            'cardboard',
            'roomSetNavy',
        ] as const);
        const thick = toCentimetres(random.range(0.012, 0.07));
        slab(mesh, material, [0, 0, 0], [0.25, thick, 0.32], 0);
        slab(mesh, 'plasticWhite', [0.008, 0.002, 0], [0.24, thick - 0.004, 0.3], 0);
        if (thick > 0.04) mesh.torus('chrome', [-0.1, thick + 0.002, 0], 0.012, 0.003, { axis: 'y' });
        // A tab standing out of the top edge and a label on the cover.
        slab(mesh, material, [0.06, 0, -0.18], [0.09, toCentimetres(thick * 0.6), 0.03], 0);
        if (mesh.showsFineParts) slab(mesh, 'plasticWhite', [0.03, thick, 0.04], [0.11, 0.001, 0.06], 0);
    },
    clipboard: (mesh, random) => {
        slab(
            mesh,
            pick(random, ['cardboard', 'laminate', 'teak', 'rubber'] as const),
            [0, 0, 0],
            [0.23, 0.006, 0.32],
            0,
        );
        for (let sheet = 0; sheet < random.integer(1, 4); sheet++)
            slab(
                mesh,
                pick(random, papers),
                [0, 0.006 + sheet * 0.002, 0.012],
                [0.21, 0.002, 0.29],
                random.range(-0.03, 0.03),
            );
        mesh.box('chrome', [-0.05, 0.007, -0.16], [0.05, 0.022, -0.135]);
        mesh.box('chrome', [-0.035, 0.022, -0.152], [0.035, 0.026, -0.138]);
        mesh.torus('chrome', [0, 0.003, -0.166], 0.009, 0.002, { axis: 'y' });
    },
    notebook: (mesh, random) => {
        const cover = pick(random, [
            'rubber',
            'roomSetNavy',
            'carOxblood',
            'plasticYellow',
            'fairRed',
            'leaf',
        ] as const);
        slab(mesh, cover, [0, 0, 0], [0.15, 0.012, 0.21], 0);
        slab(mesh, 'plasticBeige', [0.002, 0.0005, 0], [0.148, 0.006, 0.208], 0);
        slab(mesh, 'rubber', [0.05, 0.012, 0], [0.012, 0.0015, 0.212], 0);
        if (mesh.showsFineParts) slab(mesh, 'plasticWhite', [-0.015, 0.012, 0.03], [0.08, 0.001, 0.06], 0);
        if (random.chance(0.5))
            for (let ring = 0; ring < 8; ring++)
                mesh.box('chrome', [-0.08, 0.001, -0.093 + ring * 0.026], [-0.068, 0.014, -0.087 + ring * 0.026]);
        if (random.chance(0.65))
            mesh.tube(
                pick(random, ['fairBlue', 'rubber', 'plasticRed', 'gold'] as const),
                [0.02, 0.018, -0.06],
                [0.06, 0.018, 0.08],
                0.004,
                5,
                true,
            );
    },
    penCup: (mesh, random) => {
        const body = pick(random, ['metalDark', 'rubber', ...ceramics] as const);
        mesh.cylinder(body, [0, 0], 0.035, [0, 0.1], { segments: 8 });
        mesh.cylinder(body, [0, 0], 0.0365, [0.094, 0.1], { segments: 8 });
        mesh.cylinder(body, [0, 0], 0.037, [0, 0.006], { segments: 8 });
        for (let pen = 0; pen < random.integer(2, 6); pen++) {
            const angle = pen * 1.9;
            mesh.tube(
                pick(random, ['fairBlue', 'rubber', 'plasticRed', 'plasticYellow', 'chrome'] as const),
                onCircle(angle, 0.015, 0.02),
                onCircle(angle, 0.04, 0.16),
                0.004,
                4,
            );
            if (mesh.showsFineParts)
                mesh.tube('metalDark', onCircle(angle, 0.0388, 0.152), onCircle(angle, 0.04, 0.16), 0.0048, 4);
        }
    },
    stapler: (mesh, random) => {
        const body = pick(random, ['rubber', 'plasticRed', 'carSilver', 'fairBlue', 'metalDark'] as const);
        slab(mesh, body, [0, 0, 0], [0.16, 0.015, 0.045], 0);
        mesh.orientedBox(
            body,
            [0.005, 0.035, 0],
            [0.155, 0.022, 0.04],
            [0, 0, random.chance(0.2) ? 0.35 : 0.04],
            0.008,
        );
        mesh.tube('chrome', [-0.075, 0.026, -0.021], [-0.075, 0.026, 0.021], 0.006, 5, true);
        mesh.box('chrome', [0.06, 0.015, -0.012], [0.084, 0.0165, 0.012]);
        mesh.box('rubber', [-0.08, 0.0145, -0.016], [-0.06, 0.0152, 0.016]);
    },
    calculator: (mesh, random) => {
        slab(
            mesh,
            pick(random, ['rubber', 'plasticBeige', 'carBlack', 'sofaGrey'] as const),
            [0, 0, 0],
            [0.09, 0.018, 0.15],
            0,
        );
        mesh.box('screen', [-0.035, 0.018, -0.065], [0.035, 0.021, -0.035]);
        mesh.box('metalDark', [0.006, 0.0181, -0.0725], [0.03, 0.0186, -0.0675]);
        for (let row = 0; row < 4; row++)
            if (mesh.showsFineParts)
                for (let column = 0; column < 4; column++) {
                    const x = -0.034 + column * 0.0175;
                    mesh.box(
                        column === 3 ? 'signOrange' : 'plasticWhite',
                        [x, 0.018, -0.02 + row * 0.022],
                        [x + 0.0155, 0.021, -0.008 + row * 0.022],
                    );
                }
            else mesh.box('plasticWhite', [-0.035, 0.018, -0.02 + row * 0.022], [0.035, 0.021, -0.008 + row * 0.022]);
    },
    laptop: (mesh, random) => {
        const shell = pick(random, ['carSilver', 'rubber', 'carBlack', 'plasticWhite', 'metalDark'] as const);
        slab(mesh, shell, [0, 0, 0], [0.33, 0.018, 0.23], 0);
        if (random.chance(0.4)) {
            mesh.withoutHolding(() => {
                mesh.box('metalDark', [-0.166, 0.008, -0.114], [0.166, 0.0095, 0.116]);
                mesh.tube('metalDark', [-0.12, 0.014, -0.116], [0.12, 0.014, -0.116], 0.006, 6, true);
                mesh.orientedBox('chrome', [0, 0.0182, 0], [0.028, 0.001, 0.028], [0, Math.PI / 4, 0]);
                mesh.box('metalDark', [-0.02, 0.01, 0.114], [0.02, 0.015, 0.117]);
            });
            return;
        }
        slab(mesh, 'rubber', [0, 0.018, 0.02], [0.29, 0.002, 0.11], 0);
        if (mesh.showsFineParts) {
            for (let row = 0; row < 3; row++)
                for (let column = 0; column < 9; column++)
                    mesh.box(
                        'metalDark',
                        [-0.124 + column * 0.0295, 0.02, -0.025 + row * 0.0215],
                        [-0.1005 + column * 0.0295, 0.0225, -0.0075 + row * 0.0215],
                    );
            mesh.box('carSilver', [-0.04, 0.02, 0.045], [0.04, 0.0205, 0.095]);
        }
        mesh.tube('metalDark', [-0.14, 0.02, -0.113], [0.14, 0.02, -0.113], 0.007, 6, true);
        const angle = random.range(1.6, 2.0);
        const [dy, dz] = [Math.sin(angle) * 0.115, -Math.cos(angle) * 0.115];
        mesh.orientedBox(shell, [0, 0.018 + dy, -0.115 + dz], [0.33, 0.23, 0.008], [Math.PI / 2 - angle, 0, 0]);
        mesh.orientedBox(
            'screen',
            [0, 0.018 + dy - Math.sin(angle) * 0.003, -0.115 + dz + 0.005],
            [0.3, 0.2, 0.002],
            [Math.PI / 2 - angle, 0, 0],
        );
    },
    phone: (mesh, random) => {
        const kind = random.weighted({ smart: 3, flip: 1 });
        const body = pick(random, [
            'rubber',
            'carBlack',
            'carSilver',
            'plasticWhite',
            'fairTeal',
            'plasticRed',
        ] as const);
        if (kind === 'smart') {
            mesh.roundedBox(body, [-0.036, 0, -0.075], [0.036, 0.009, 0.075], 0.006);
            if (random.chance(0.5)) {
                mesh.box('screen', [-0.032, 0.009, -0.07], [0.032, 0.0095, 0.07]);
                mesh.box('metalDark', [-0.008, 0.0095, -0.0685], [0.008, 0.0098, -0.0665]);
            } else mesh.cylinder('metalDark', [0.015, -0.058], 0.009, [0.009, 0.0105], { segments: 8 });
            mesh.box('metalDark', [0.036, 0.003, -0.03], [0.0375, 0.006, -0.01]);
            mesh.box('metalDark', [-0.0375, 0.003, -0.04], [-0.036, 0.006, -0.02]);
        } else {
            mesh.roundedBox(body, [-0.026, 0, -0.05], [0.026, 0.02, 0.05], 0.006);
            mesh.box('plasticWhite', [-0.02, 0.02, -0.02], [0.02, 0.021, 0.035]);
            mesh.tube('rubber', [0, 0.02, -0.05], [0, 0.05, -0.052], 0.003, 4);
            if (mesh.showsFineParts)
                for (let row = 0; row < 3; row++)
                    mesh.box(
                        'plasticWhite',
                        [-0.015, 0.02, 0.039 + row * 0.003],
                        [0.015, 0.0205, 0.0405 + row * 0.003],
                    );
        }
    },
    keys: (mesh, random) => {
        const ring = pick(random, ['chrome', 'brass'] as const);
        mesh.torus(ring, [0, 0.003, 0], 0.014, 0.0025, { axis: 'y' });
        for (let key = 0; key < random.integer(2, 4); key++) {
            const angle = key * 0.9 + random.range(-0.2, 0.2);
            mesh.orientedBox(
                pick(random, ['chrome', 'brass', 'carSilver'] as const),
                onCircle(angle, 0.04, 0.002),
                [0.055, 0.003, 0.014],
                [0, -angle, 0],
            );
            // A bow at the head of each key.
            const [bx, bz] = [Math.cos(angle), Math.sin(angle)];
            mesh.orientedBox('carSilver', [bx * 0.0135, 0.002, bz * 0.0135], [0.012, 0.003, 0.02], [0, -angle, 0]);
        }
        if (random.chance(0.5))
            mesh.roundedBox(pick(random, plastics), [-0.05, 0, -0.012], [-0.02, 0.01, 0.012], 0.004);
    },
    glasses: (mesh, random) => {
        const frame = pick(random, ['rubber', 'gold', 'carBrown', 'chrome', 'carOxblood'] as const);
        for (const x of [-0.03, 0.03]) {
            mesh.torus(frame, [x, 0.02, 0], 0.022, 0.0025, { axis: 'z' });
            mesh.tube(frame, [x * 2.1, 0.02, 0], [x * 2.1, 0.004, 0.11], 0.0025, 4);
        }
        mesh.tube(frame, [-0.01, 0.025, 0], [0.01, 0.025, 0], 0.002, 4);
        for (const x of [-0.03, 0.03]) {
            mesh.tube('glass', [x, 0.02, -0.0004], [x, 0.02, 0.0004], 0.0215, 10, true);
            mesh.box(frame, [x * 2.1 - 0.003, 0.016, -0.004], [x * 2.1 + 0.003, 0.024, 0.002]);
            mesh.sphere('rubber', [x * 2.1, 0.004, 0.11], 0.0035, 4);
        }
    },
    sunglasses: (mesh, random) => {
        const frame = pick(random, ['rubber', 'gold', 'plasticWhite', 'plasticRed', 'carBrown'] as const);
        for (const x of [-0.033, 0.033]) {
            mesh.ellipsoid('screen', [x, 0.02, 0], [0.026, 0.02, 0.004], [0, 1, 0], 0, 8);
            mesh.tube(frame, [x * 2, 0.025, 0], [x * 2, 0.006, 0.12], 0.003, 4);
        }
        mesh.tube(frame, [-0.06, 0.035, 0], [0.06, 0.035, 0], 0.003, 4);
        for (const x of [-0.033, 0.033]) {
            mesh.ellipsoid(frame, [x, 0.02, -0.0015], [0.029, 0.0235, 0.0025], [0, 1, 0], 0, 8);
            mesh.sphere(frame, [x * 1.9, 0.026, 0], 0.004, 4);
        }
    },
    remote: (mesh, random) => {
        slab(
            mesh,
            pick(random, ['rubber', 'carBlack', 'sofaGrey', 'plasticBeige'] as const),
            [0, 0, 0],
            [0.05, 0.02, 0.19],
            0,
        );
        mesh.box('plasticRed', [-0.008, 0.02, -0.08], [0.008, 0.024, -0.066]);
        for (let row = 0; row < 3; row++)
            mesh.box('sofaGrey', [-0.017, 0.02, -0.03 + row * 0.03], [0.017, 0.023, -0.012 + row * 0.03]);
        mesh.box('metalDark', [-0.008, 0.012, 0.0935], [0.008, 0.018, 0.096]);
        if (mesh.showsFineParts)
            for (const x of [-0.011, 0.011])
                for (const z of [0.04, 0.06, 0.08])
                    mesh.cylinder('plasticWhite', [x, z], 0.0065, [0.02, 0.0225], { segments: 6 });
    },
    wallet: (mesh, random) => {
        const leather = pick(random, leathers);
        mesh.roundedBox(leather, [-0.05, 0, -0.04], [0.05, 0.016, 0.04], 0.006);
        slab(mesh, 'carSilver', [-0.012, 0.007, 0.034], [0.05, 0.0015, 0.03], 0.08);
        if (mesh.showsFineParts)
            for (const z of [-0.0345, 0.0345])
                mesh.box('plasticBeige', [-0.044, 0.016, z - 0.0005], [0.044, 0.0166, z + 0.0005]);
        if (random.chance(0.4))
            slab(
                mesh,
                pick(random, ['leaf', 'plasticBeige', 'fairTeal'] as const),
                [0.03, 0.006, 0.005],
                [0.07, 0.002, 0.065],
                0.2,
            );
    },
    handbag: (mesh, random) => {
        const leather = pick(random, leathers);
        const [w, h, d] = [random.range(0.22, 0.32), random.range(0.14, 0.24), random.range(0.08, 0.13)];
        if (random.chance(0.3)) {
            // Fallen on its side.
            mesh.roundedBox(leather, [-w / 2, 0, -h / 2], [w / 2, d, h / 2], 0.025);
            return;
        }
        mesh.roundedBox(leather, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], 0.025);
        mesh.roundedBox(leather, [-w / 2 + 0.012, h * 0.52, d / 2], [w / 2 - 0.012, h * 0.94, d / 2 + 0.004], 0.003);
        mesh.box(pick(random, ['gold', 'chrome'] as const), [-0.015, h * 0.7, d / 2], [0.015, h * 0.82, d / 2 + 0.008]);
        mesh.torus(leather, [0, h, 0], toCentimetres(w * 0.28), 0.008, { axis: 'z', arc: Math.PI });
        for (const x of [-toCentimetres(w * 0.28), toCentimetres(w * 0.28)]) mesh.sphere('gold', [x, h, 0], 0.01, 5);
    },
    tote: (mesh, random) => {
        const cloth = pick(random, [...cloths, 'cardboard', 'plasticWhite'] as const);
        if (random.chance(0.5)) {
            // Slumped flat on the seat, handles spread.
            mesh.orientedBox(cloth, [0, 0.03, 0], [0.36, 0.06, 0.34], [0, 0, 0], 0.02);
            mesh.torus(cloth, [0, 0.06, 0.2], 0.1, 0.008, { axis: 'y', arc: Math.PI, turn: 0 });
            return;
        }
        mesh.box(cloth, [-0.18, 0, -0.06], [0.18, 0.34, 0.06]);
        mesh.torus(cloth, [0, 0.34, 0], 0.08, 0.008, { axis: 'z', arc: Math.PI });
        mesh.box(cloth, [-0.1815, 0.3, -0.0615], [0.1815, 0.34, 0.0615]);
        for (const x of [-0.08, 0.08])
            for (const z of [-0.0615, 0.0615])
                mesh.box(cloth, [x - 0.012, 0.01, z], [x + 0.012, 0.34, z + Math.sign(z) * 0.0015]);
        if (random.chance(0.5))
            mesh.box(
                pick(random, ['leaf', 'plasticBeige', 'fairYellow'] as const),
                [-0.1, 0.3, -0.03],
                [-0.02, 0.4, 0.03],
            );
    },
    backpack: (mesh, random) => {
        const shell = pick(random, [
            'plasticRed',
            'fairBlue',
            'rubber',
            'leaf',
            'roomSetNavy',
            'carMustard',
            'fabricDark',
            'fairTeal',
        ] as const);
        if (random.chance(0.45)) {
            mesh.roundedBox(shell, [-0.15, 0, -0.21], [0.15, 0.14, 0.21], 0.05);
            mesh.roundedBox(shell, [-0.11, 0.1, -0.05], [0.11, 0.19, 0.15], 0.03);
            // Lying on its straps: the zips of its two pockets, its loop, its buckles and a strap spilling out.
            mesh.withoutHolding(() => {
                mesh.box('rubber', [-0.08, 0.188, -0.03], [0.08, 0.192, -0.022]);
                mesh.box('rubber', [-0.115, 0.135, -0.15], [0.115, 0.142, -0.142]);
                mesh.box('chrome', [0.07, 0.19, -0.034], [0.078, 0.195, -0.004]);
                mesh.torus('rubber', [0, 0.09, -0.21], 0.03, 0.007, { axis: 'y' });
                for (const x of [-0.09, 0.09]) {
                    mesh.box('rubber', [x - 0.014, 0.135, 0.12], [x + 0.014, 0.142, 0.2]);
                    mesh.box('rubber', [x - 0.012, 0.004, 0.2], [x + 0.03, 0.01, 0.31]);
                    mesh.box('chrome', [x - 0.018, 0.138, 0.165], [x + 0.018, 0.147, 0.18]);
                }
            });
            return;
        }
        mesh.roundedBox(shell, [-0.15, 0, -0.08], [0.15, 0.42, 0.08], 0.05);
        mesh.roundedBox(shell, [-0.11, 0.05, 0.06], [0.11, 0.22, 0.14], 0.03);
        mesh.torus(shell, [0, 0.42, 0], 0.03, 0.008, { axis: 'z', arc: Math.PI });
        for (const x of [-0.08, 0.08]) mesh.tube('rubber', [x, 0.38, -0.09], [x * 1.2, 0.06, -0.12], 0.012, 4);
        mesh.box('metalDark', [-0.09, 0.168, 0.1385], [0.09, 0.174, 0.1415]);
        mesh.box('chrome', [-0.008, 0.155, 0.1385], [0.008, 0.19, 0.1435]);
        for (const x of [-0.16, 0.16]) mesh.roundedBox(shell, [x - 0.012, 0.03, -0.04], [x + 0.012, 0.2, 0.04], 0.01);
        for (const x of [-0.08, 0.08]) mesh.box('plasticWhite', [x - 0.012, 0.2, -0.0925], [x + 0.012, 0.22, -0.0895]);
    },
    shoppingBag: (mesh, random) => {
        const paper = pick(random, [
            'cardboard',
            'plasticWhite',
            'fairRed',
            'roomSetMustard',
            'carCream',
            'darkPaint',
        ] as const);
        const [w, h, d] = [random.range(0.26, 0.36), random.range(0.25, 0.38), random.range(0.11, 0.16)];
        if (random.chance(0.3)) {
            mesh.box(paper, [-w / 2, 0, -h / 2], [w / 2, d * 0.7, h / 2]);
            mesh.box(
                pick(random, [...ceramics, ...covers] as const),
                [w / 2 - 0.02, 0, -0.05],
                [w / 2 + 0.12, 0.07, 0.06],
            );
            return;
        }
        mesh.box(paper, [-w / 2, 0, -d / 2], [w / 2, h, d / 2]);
        mesh.box('plasticWhite', [-w * 0.2, h * 0.35, d / 2], [w * 0.2, h * 0.62, d / 2 + 0.001]);
        for (const x of [-w / 2, w / 2]) mesh.box('darkPaint', [x - 0.0005, 0, -0.002], [x + 0.0005, h, 0.002]);
        for (const z of [-d / 2, d / 2])
            mesh.torus(pick(random, ['rubber', 'plasticWhite', 'gold'] as const), [0, h, z], 0.05, 0.004, {
                axis: 'z',
                arc: Math.PI,
            });
        if (random.chance(0.5))
            mesh.box(
                pick(random, cloths),
                [-w / 2 + 0.02, h * 0.8, -d / 2 + 0.01],
                [w / 2 - 0.02, h + 0.04, d / 2 - 0.01],
            );
    },
    jacket: (mesh, random) => {
        const cloth = pick(random, [
            'fabricDark',
            'roomSetNavy',
            'carBrown',
            'sofaGrey',
            'carOxblood',
            'leaf',
            'rubber',
            'sofaOat',
        ] as const);
        if (random.chance(0.5)) {
            // Folded in a heap.
            mesh.orientedBox(cloth, [0, 0.035, 0], [0.4, 0.07, 0.3], [0, 0, 0.03], 0.03);
            mesh.orientedBox(cloth, [0.02, 0.08, -0.03], [0.34, 0.035, 0.24], [0.05, 0.1, 0], 0.015);
            mesh.orientedBox(cloth, [-0.16, 0.08, 0.05], [0.07, 0.03, 0.2], [0, 0.4, 0], 0.012);
            mesh.tube('metalDark', [0.06, 0.1, 0.07], [0.13, 0.1, 0.0], 0.004, 4);
            mesh.orientedBox(cloth, [0.18, 0.06, 0.06], [0.06, 0.04, 0.12], [0, -0.5, 0], 0.012);
            return;
        }
        // Flung down flat, the sleeves out where they fell.
        mesh.orientedBox(cloth, [0, 0.02, 0], [0.48, 0.04, 0.62], [0, 0, 0], 0.02);
        mesh.orientedBox(cloth, [0, 0.035, -0.29], [0.2, 0.035, 0.08], [0, 0, 0], 0.012);
        mesh.box('metalDark', [-0.0015, 0.04, -0.26], [0.0015, 0.0408, 0.31]);
        for (const x of [-0.14, 0.14]) mesh.orientedBox(cloth, [x, 0.042, 0.18], [0.1, 0.004, 0.11], [0, 0, 0], 0.001);
        for (const side of [-1, 1])
            mesh.orientedBox(
                cloth,
                [side * 0.32, 0.018, random.range(-0.1, 0.2)],
                [0.36, 0.035, 0.11],
                [0, side * random.range(0.2, 1.2), 0],
                0.015,
            );
    },
    scarf: (mesh, random) => {
        const cloth = pick(random, [
            'velvet',
            'plasticRed',
            'fairYellow',
            'roomSetClay',
            'quilt',
            'damask',
            'leaf',
            'fairCream',
        ] as const);
        let [x, z, heading] = [-0.2, 0, random.range(-0.4, 0.4)];
        for (let fold = 0; fold < 4; fold++) {
            const [nx, nz] = polar([x, z], heading, 0.14);
            mesh.orientedBox(
                cloth,
                [(x + nx) / 2, 0.012 + (fold % 2) * 0.006, (z + nz) / 2],
                [0.15, 0.018, 0.14],
                [0, -heading, 0],
                0.008,
            );
            if (mesh.showsFineParts)
                mesh.orientedBox(
                    'plasticWhite',
                    [(x + nx) / 2, 0.0215 + (fold % 2) * 0.006, (z + nz) / 2],
                    [0.012, 0.001, 0.14],
                    [0, -heading, 0],
                );
            [x, z] = [nx, nz];
            heading += random.range(-0.9, 0.9);
        }
        for (const across of [-0.05, -0.025, 0, 0.025, 0.05])
            mesh.orientedBox(
                cloth,
                [
                    x + Math.cos(heading) * 0.005 - Math.sin(heading) * across,
                    0.01,
                    z + Math.sin(heading) * 0.005 + Math.cos(heading) * across,
                ],
                [0.04, 0.004, 0.006],
                [0, -heading, 0],
            );
    },
    cap: (mesh, random) => {
        const cloth = pick(random, [
            'fairRed',
            'fairBlue',
            'rubber',
            'plasticWhite',
            'leaf',
            'carMustard',
            'roomSetNavy',
        ] as const);
        dome(mesh, cloth, [0, 0, 0], [0.09, 0.08, 0.1]);
        mesh.orientedBox(cloth, [0, 0.008, 0.13], [0.15, 0.008, 0.09], [0.1, 0, 0], 0.004);
        mesh.sphere(cloth, [0, 0.081, 0], 0.009, 5);
        mesh.cylinder('plasticWhite', [0, 0], 0.0915, [0, 0.018], { segments: 10 });
        mesh.box('rubber', [-0.062, 0.003, 0.17], [0.062, 0.0135, 0.1715]);
    },
    hat: (mesh, random) => {
        const kind = random.weighted({ trilby: 2, straw: 2, bowler: 1 });
        const material =
            kind === 'straw'
                ? pick(random, ['fairCream', 'cardboard'] as const)
                : pick(random, ['rubber', 'carBrown', 'sofaGrey', 'roomSetNavy'] as const);
        const brim = kind === 'straw' ? 0.18 : 0.14;
        mesh.cylinder(material, [0, 0], brim, [0, 0.008], { segments: 12 });
        if (kind === 'bowler') dome(mesh, material, [0, 0.008, 0], [0.085, 0.09, 0.095]);
        else
            mesh.cylinder(material, [0, 0], 0.09, [0.008, kind === 'straw' ? 0.09 : 0.11], {
                segments: 10,
                topRadius: 0.08,
            });
        mesh.cylinder(material, [0, 0], brim + 0.002, [0, 0.01], { segments: 12 });
        if (kind !== 'bowler' && random.chance(0.7)) {
            mesh.cylinder(
                pick(random, ['rubber', 'plasticRed', 'roomSetNavy', 'velvet'] as const),
                [0, 0],
                0.092,
                [0.008, 0.03],
                { segments: 10 },
            );
            mesh.ellipsoid('leaf', [0.07, 0.03, 0.06], [0.007, 0.03, 0.002], [0.6, 1, 0], 0.5, 5);
        }
        if (kind === 'trilby') mesh.orientedBox(material, [0, 0.109, 0], [0.025, 0.006, 0.15], [0, 0, 0], 0.002);
    },
    gloves: (mesh, random) => {
        const material = pick(random, [
            'rubber',
            'carBrown',
            'fabricDark',
            'plasticYellow',
            'roomSetClay',
            'quilt',
        ] as const);
        for (const side of [-1, 1]) {
            const yaw = side * random.range(0.1, 0.6);
            mesh.orientedBox(material, [side * 0.05, 0.012, 0], [0.09, 0.024, 0.13], [0, yaw, 0], 0.01);
            mesh.orientedBox(
                material,
                [side * 0.05 + Math.sin(yaw) * 0.09, 0.008, Math.cos(yaw) * 0.09],
                [0.07, 0.014, 0.08],
                [0, yaw, 0],
                0.006,
            );
            const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
            for (const across of [-0.02, 0, 0.02])
                mesh.tube(
                    material,
                    [side * 0.05 + fx * 0.11 + fz * across, 0.008, fz * 0.11 - fx * across],
                    [side * 0.05 + fx * 0.14 + fz * across, 0.008, fz * 0.14 - fx * across],
                    0.0085,
                    4,
                    true,
                );
        }
    },
    umbrella: (mesh, random) => {
        const canopy = pick(random, [
            'rubber',
            'roomSetNavy',
            'fairRed',
            'plasticYellow',
            'carOxblood',
            'leaf',
            'damask',
        ] as const);
        mesh.taperedTube(canopy, [-0.3, 0.035, 0], [0.18, 0.02, 0], [0.04, 0.015], 8);
        mesh.tube('chrome', [0.18, 0.02, 0], [0.32, 0.02, 0], 0.005, 4);
        mesh.sphere('chrome', [0.32, 0.02, 0], 0.006, 5);
        mesh.tube('rubber', [-0.15, 0.0297, 0], [-0.12, 0.0297, 0], 0.0335, 8, true);
        mesh.sphere('plasticWhite', [-0.135, 0.0297, 0.033], 0.006, 5);
        mesh.tube('chrome', [-0.29, 0.0345, 0], [-0.3, 0.035, 0], 0.012, 6, true);
        mesh.tube('chrome', [-0.38, 0.02, 0], [-0.3, 0.02, 0], 0.006, 4);
        mesh.torus(pick(random, ['teak', 'rubber', 'carBrown'] as const), [-0.38, 0.02, 0.035], 0.035, 0.01, {
            axis: 'y',
            arc: Math.PI,
            turn: Math.PI / 2,
        });
    },
    towelFolded: (mesh, random) => {
        let y = 0;
        for (let towel = 0; towel < random.integer(1, 4); towel++) {
            const thick = toCentimetres(random.range(0.04, 0.07));
            const material = pick(random, towels);
            const [x, width, depth, yaw] = [
                random.range(-0.01, 0.01),
                toCentimetres(random.range(0.3, 0.38)),
                toCentimetres(random.range(0.22, 0.3)),
                random.range(-0.15, 0.15),
            ];
            mesh.orientedBox(material, [x, y + thick / 2, 0], [width, thick, depth], [0, yaw, 0], 0.018);
            if (mesh.showsFineParts)
                for (const across of [-width / 2 + 0.05, width / 2 - 0.05]) {
                    const [dx, dz] = turnedOffset(yaw, across, 0);
                    mesh.orientedBox(
                        material === 'fairTeal' ? 'plasticWhite' : 'fairTeal',
                        [x + dx, y + thick + 0.0005, dz],
                        [0.012, 0.001, depth * 0.9],
                        [0, yaw, 0],
                    );
                }
            y += thick;
        }
    },
    towelRolled: (mesh, random) => {
        for (let towel = 0; towel < random.integer(1, 3); towel++) {
            const material = pick(random, towels);
            const z = towel * 0.11 - 0.1;
            mesh.tube(material, [-0.18, 0.05, z], [0.18, 0.05, z], 0.05, 8, true);
            const band = material === 'fairTeal' ? 'plasticWhite' : 'fairTeal';
            for (const x of [-0.13, 0.13]) mesh.tube(band, [x - 0.008, 0.05, z], [x + 0.008, 0.05, z], 0.0508, 8, true);
            mesh.tube('plasticBeige', [0.179, 0.05, z], [0.181, 0.05, z], 0.03, 8, true);
        }
    },
    robe: (mesh, random) => {
        const cloth = pick(random, ['plasticWhite', 'linen', 'fairTeal', 'roomSetSage', 'velvet'] as const);
        mesh.orientedBox(cloth, [0, 0.04, 0], [0.42, 0.08, 0.34], [0, 0, 0], 0.03);
        mesh.tube(cloth, [-0.22, 0.085, 0.04], [0.24, 0.07, -0.02], 0.014, 5);
        mesh.tube(cloth, [-0.12, 0.09, -0.12], [0.1, 0.09, -0.15], 0.022, 6, true);
        mesh.tube(cloth, [0.13, 0.07, 0.05], [0.28, 0.04, 0.17], 0.035, 6, true);
        mesh.orientedBox(cloth, [-0.1, 0.082, 0.06], [0.09, 0.006, 0.07], [0, 0, 0], 0.002);
        if (random.chance(0.4)) mesh.tube(cloth, [0.24, 0.07, -0.02], [0.3, 0.016, -0.1], 0.014, 5);
    },
    flipFlops: (mesh, random) => {
        const sole = pick(random, [
            'rubber',
            'fairBlue',
            'plasticRed',
            'plasticYellow',
            'fairTeal',
            'plasticWhite',
        ] as const);
        const strap = pick(random, ['rubber', 'plasticWhite', 'fairYellow', 'leaf'] as const);
        for (const side of [-1, 1]) {
            const yaw = side * random.range(0, 0.5) + (random.chance(0.2) ? 1.6 : 0);
            const [x, z] = [side * 0.055, random.range(-0.04, 0.04)];
            mesh.orientedBox(sole, [x, 0.008, z], [0.09, 0.016, 0.25], [0, yaw, 0], 0.02);
            mesh.torus(strap, [x + Math.sin(yaw) * 0.02, 0.016, z + Math.cos(yaw) * 0.02], 0.035, 0.005, {
                axis: 'z',
                arc: Math.PI,
                turn: 0,
            });
            mesh.tube(
                strap,
                [x + Math.sin(yaw) * 0.025, 0.016, z + Math.cos(yaw) * 0.025],
                [x + Math.sin(yaw) * 0.075, 0.018, z + Math.cos(yaw) * 0.075],
                0.004,
                4,
            );
            mesh.orientedBox('plasticWhite', [x, 0.0175, z], [0.07, 0.002, 0.22], [0, yaw, 0], 0.001);
        }
    },
    lotion: (mesh, random) => {
        const material = pick(random, ['plasticWhite', 'fairYellow', 'signOrange', 'fairTeal', 'plasticRed'] as const);
        if (random.chance(0.3)) {
            mesh.tube(material, [-0.07, 0.025, 0], [0.07, 0.025, 0], 0.025, 8, true);
            return;
        }
        mesh.cylinder(material, [0, 0], 0.028, [0, 0.15], { segments: 8 });
        const cap = pick(random, ['plasticWhite', 'rubber', 'gold'] as const);
        mesh.cylinder(cap, [0, 0], 0.016, [0.15, 0.175], { segments: 6 });
        mesh.cylinder(cap, [0, 0], 0.0215, [0.15, 0.158], { segments: 8 });
        mesh.tube(cap, [0, 0.175, 0], [0.026, 0.181, 0], 0.0045, 4, true);
        mesh.cylinder('plasticBeige', [0, 0], 0.0286, [0.04, 0.1], { segments: 8 });
    },
    cushion: (mesh, random) => {
        const cloth = pick(random, [
            'velvet',
            'damask',
            'quilt',
            'roomSetSage',
            'roomSetClay',
            'roomSetNavy',
            'roomSetMustard',
            'sofaOat',
            'fairYellow',
            'linen',
            'bedroomRug',
        ] as const);
        const [w, d] = [random.range(0.36, 0.48), random.range(0.36, 0.48)];
        mesh.orientedBox(
            cloth,
            [0, 0.075, 0],
            [toCentimetres(w), 0.12, toCentimetres(d)],
            [random.range(-0.06, 0.06), 0, random.range(-0.06, 0.06)],
            0.055,
        );
        mesh.sphere('rubber', [0, 0.133, 0], 0.008, 5);
        for (const [x, z] of cornersByRow)
            mesh.sphere(
                'gold',
                [x * (toCentimetres(w) / 2 - 0.004), 0.075, z * (toCentimetres(d) / 2 - 0.004)],
                0.011,
                5,
            );
    },
    blanket: (mesh, random) => {
        const cloth = pick(random, [
            'quilt',
            'bedroomRug',
            'velvet',
            'roomSetClay',
            'fabric',
            'damask',
            'fairRed',
            'roomSetMustard',
        ] as const);
        if (random.chance(0.5)) {
            mesh.orientedBox(cloth, [0, 0.05, 0], [0.48, 0.1, 0.36], [0, 0, 0], 0.035);
            for (const z of [-0.11, -0.08, 0.1])
                mesh.box(z < 0 ? 'plasticWhite' : 'fairCream', [-0.2, 0.0985, z - 0.01], [0.2, 0.1015, z + 0.01]);
            return;
        }
        for (let lump = 0; lump < 4; lump++)
            mesh.ellipsoid(
                cloth,
                [random.range(-0.15, 0.15), 0.045, random.range(-0.15, 0.15)],
                [toCentimetres(random.range(0.12, 0.2)), 0.044, toCentimetres(random.range(0.12, 0.22))],
                [0, 1, 0],
                random.range(0, 3),
                6,
            );
    },
    vase: (mesh, random) => drawVase(mesh, random),
    candle: (mesh, random) => {
        const wax = pick(random, ['plasticWhite', 'fairCream', 'velvet', 'plasticBeige'] as const);
        const holder = pick(random, ['brass', 'gold', 'chrome', 'glass', 'porcelain'] as const);
        mesh.cylinder(holder, [0, 0], 0.045, [0, 0.012], { segments: 8 });
        mesh.cylinder(holder, [0, 0], 0.018, [0.012, 0.04], { segments: 6 });
        mesh.cylinder(holder, [0, 0], 0.049, [0.01, 0.014], { segments: 8 });
        mesh.torus(holder, [0.052, 0.014, 0], 0.016, 0.003, { axis: 'z' });
        const length = toCentimetres(random.range(0.03, 0.22));
        mesh.cylinder(wax, [0, 0], 0.012, [0.04, 0.04 + length], { segments: 6 });
        mesh.tube('rubber', [0, 0.04 + length, 0], [0.002, 0.05 + length, 0], 0.0015, 3);
        if (random.chance(0.4))
            mesh.ellipsoid(wax, [0.016, 0.045 + length * 0.6, 0], [0.006, 0.02, 0.006], [0, 1, 0], 0, 4);
    },
    ashtray: (mesh, random) => {
        const material = pick(random, ['glass', 'metalDark', 'porcelain', 'carSilver', 'terracotta'] as const);
        mesh.cylinder(material, [0, 0], 0.06, [0, 0.025], { segments: 10, topRadius: 0.065 });
        round(mesh, 'metalDark', [0, 0], 0.05, 0.012);
        mesh.cylinder(material, [0, 0], 0.0668, [0.021, 0.025], { segments: 10 });
        mesh.ellipsoid('sofaGrey', [0, 0.012, 0], [0.026, 0.007, 0.022], [0, 1, 0], 0, 6);
        for (const angle of [0, 2.1, 4.2])
            mesh.box(
                material,
                [Math.cos(angle) * 0.062 - 0.006, 0.02, Math.sin(angle) * 0.062 - 0.006],
                [Math.cos(angle) * 0.062 + 0.006, 0.027, Math.sin(angle) * 0.062 + 0.006],
            );
        for (let butt = 0; butt < random.integer(0, 5); butt++) {
            const angle = butt * 1.7 + random.range(0, 0.6);
            mesh.tube(
                butt % 2 ? 'plasticWhite' : 'signOrange',
                onCircle(angle, 0.02, 0.016),
                onCircle(angle, 0.06, 0.03),
                0.004,
                4,
            );
        }
    },
    pottedPlant: (mesh, random) => {
        const pot = pick(random, [
            'terracotta',
            'porcelain',
            'celadon',
            'plasticWhite',
            'rubber',
            'roomSetClay',
        ] as const);
        mesh.cylinder(pot, [0, 0], 0.05, [0, 0.1], { segments: 8, topRadius: 0.065 });
        mesh.cylinder(pot, [0, 0], 0.068, [0.088, 0.1], { segments: 8 });
        mesh.cylinder(pot, [0, 0], 0.062, [0, 0.008], { segments: 8 });
        round(mesh, 'forestFloor', [0, 0], 0.06, 0.09);
        const kind = random.weighted({ leafy: 2, cactus: 1, dead: 1.2 });
        if (kind === 'cactus') {
            mesh.ellipsoid('leaf', [0, 0.16, 0], [0.035, 0.08, 0.035], [0, 1, 0], 0, 8);
            mesh.withoutHolding(() => {
                for (let rib = 0; rib < 6; rib++) {
                    const angle = (rib / 6) * Math.PI * 2;
                    const [x, z] = [Math.cos(angle), Math.sin(angle)];
                    // A ridge down the side, one spine across its middle.
                    mesh.orientedBox('leaf', [x * 0.033, 0.16, z * 0.033], [0.012, 0.1, 0.007], [0, -angle, 0]);
                    mesh.orientedBox(
                        'plasticWhite',
                        [x * 0.04, 0.17, z * 0.04],
                        [0.01, 0.0015, 0.0015],
                        [0, -angle, 0.5],
                    );
                }
                mesh.orientedBox('plasticRed', [0, 0.242, 0], [0.018, 0.014, 0.018], [0.4, 0.4, 0]);
            });
            if (random.chance(0.5)) mesh.ellipsoid('leaf', [0.035, 0.15, 0], [0.018, 0.035, 0.018], [1, 1, 0], 0, 6);
            return;
        }
        const leaf =
            kind === 'dead'
                ? pick(random, ['cardboard', 'carBrown'] as const)
                : pick(random, ['leaf', 'fern', 'foliageOlive'] as const);
        for (let blade = 0; blade < random.integer(4, 7); blade++) {
            const angle = blade * 1.3;
            const droop = kind === 'dead' ? 0.4 : 0;
            mesh.ellipsoid(
                leaf,
                onCircle(angle, 0.05, 0.15 - droop * 0.08),
                [0.018, 0.07, 0.008],
                onCircle(angle, 0.4 + droop, 1),
                angle,
                5,
            );
        }
    },
    radio: (mesh, random) => {
        const body = pick(random, ['carCream', 'teak', 'rubber', 'plasticRed', 'carTeal', 'carSilver'] as const);
        mesh.roundedBox(body, [-0.14, 0, -0.05], [0.14, 0.15, 0.05], 0.015);
        mesh.box('fabricDark', [-0.12, 0.03, 0.05], [0.02, 0.12, 0.052]);
        mesh.cylinder('chrome', [0.07, 0.05], 0.018, [0.06, 0.1], { segments: 6 });
        mesh.box('plasticBeige', [0.03, 0.09, 0.05], [0.12, 0.13, 0.0515]);
        mesh.box('plasticRed', [0.062, 0.09, 0.0515], [0.066, 0.13, 0.0525]);
        mesh.tube('chrome', [0.1, 0.06, 0.05], [0.1, 0.06, 0.06], 0.012, 6, true);
        for (let slat = 0; slat < 5; slat++)
            mesh.box('metalDark', [-0.12, 0.04 + slat * 0.018, 0.052], [0.02, 0.046 + slat * 0.018, 0.0535]);
        for (const x of [-0.07, 0.07]) mesh.tube('metalDark', [x, 0.15, 0], [x, 0.175, 0], 0.005, 4);
        mesh.tube('metalDark', [-0.07, 0.175, 0], [0.07, 0.175, 0], 0.006, 5, true);
        if (random.chance(0.6)) mesh.tube('chrome', [0.1, 0.15, -0.03], [0.17, 0.4, -0.06], 0.003, 4);
    },
    clock: (mesh, random) => {
        const body = pick(random, ['plasticRed', 'carSilver', 'brass', 'plasticWhite', 'fairTeal', 'rubber'] as const);
        mesh.tube(body, [0, 0.07, -0.02], [0, 0.07, 0.025], 0.055, 10, true);
        mesh.box('plasticWhite', [-0.042, 0.028, 0.026], [0.042, 0.112, 0.027]);
        for (const [x, y] of [
            [0, 0.1],
            [0.02, 0.07],
        ] as Vec2[])
            mesh.box('rubber', [-0.002, 0.07, 0.027], [x + 0.002, y, 0.029]);
        for (const x of [-0.035, 0.035]) mesh.tube(body, [x, 0.02, 0], [x * 1.3, 0, 0], 0.005, 4);
        for (const x of [-0.033, 0.033]) dome(mesh, 'brass', [x, 0.118, 0], [0.022, 0.016, 0.022]);
        mesh.tube('chrome', [0, 0.118, 0], [0, 0.145, 0], 0.003, 4);
        for (const [x, y] of [
            [0, 0.106],
            [0.034, 0.07],
            [0, 0.034],
            [-0.034, 0.07],
        ] as Vec2[])
            mesh.box('rubber', [x - 0.002, y - 0.002, 0.0268], [x + 0.002, y + 0.002, 0.0278]);
    },
    tray: (mesh, random) => {
        const material = pick(random, ['carSilver', 'teak', 'rubber', 'plasticWhite', 'brass'] as const);
        mesh.box(material, [-0.22, 0, -0.15], [0.22, 0.012, 0.15]);
        for (const [a, b] of [
            [
                [-0.22, -0.15],
                [0.22, -0.14],
            ],
            [
                [-0.22, 0.14],
                [0.22, 0.15],
            ],
        ] as [Vec2, Vec2][])
            mesh.box(material, [a[0], 0, a[1]], [b[0], 0.03, b[1]]);
        for (const x of [-0.22, 0.21]) mesh.box(material, [x, 0, -0.15], [x + 0.01, 0.026, 0.15]);
        slab(mesh, 'plasticWhite', [0, 0.012, 0], [0.3, 0.001, 0.2], 0);
        cup(mesh, pick(random, ceramics), 0.012, 0.036, 0.07, random.chance(0.5));
        if (random.chance(0.6)) mesh.cylinder('porcelain', [0.11, 0.03], 0.08, [0.012, 0.024], { segments: 10 });
    },
    toolbox: (mesh, random) => {
        const body = pick(random, [
            'plasticRed',
            'fairBlue',
            'carSilver',
            'plasticYellow',
            'metalDark',
            'leaf',
        ] as const);
        mesh.box(body, [-0.22, 0, -0.1], [0.22, 0.17, 0.1]);
        mesh.box('metalDark', [-0.22, 0.12, -0.101], [0.22, 0.125, 0.101]);
        mesh.torus('rubber', [0, 0.17, 0], 0.07, 0.01, { axis: 'z', arc: Math.PI });
        for (const x of [-0.07, 0.07]) mesh.box('metalDark', [x - 0.016, 0.16, -0.02], [x + 0.016, 0.178, 0.02]);
        for (const x of [-0.13, 0.13]) mesh.box('chrome', [x - 0.012, 0.1, 0.1], [x + 0.012, 0.15, 0.104]);
        for (const x of [-0.22, 0.22])
            for (const z of [-0.1, 0.1])
                mesh.box('metalDark', [x - 0.004, 0, z - 0.01 * Math.sign(z)], [x + 0.004, 0.17, z]);
        for (const x of [-0.07, 0, 0.07]) mesh.box('metalDark', [x - 0.004, 0.03, 0.1], [x + 0.004, 0.1, 0.1015]);
        if (random.chance(0.4)) mesh.tube('chrome', [0.2, 0.18, 0.05], [0.45, 0.02, 0.15], 0.009, 5, true);
    },
    hardHat: (mesh, random) => {
        const material = pick(random, [
            'plasticYellow',
            'plasticWhite',
            'signOrange',
            'fairBlue',
            'plasticRed',
        ] as const);
        const upside = random.chance(0.3);
        dome(mesh, material, [0, upside ? 0.12 : 0, 0], [0.12, 0.12, 0.14], upside);
        mesh.cylinder(material, [0, 0], 0.15, upside ? [0.1, 0.11] : [0, 0.012], { segments: 10, topRadius: 0.14 });
        if (!upside) {
            mesh.orientedBox(material, [0, 0.12, 0], [0.024, 0.014, 0.2], [0, 0, 0], 0.004);
            mesh.orientedBox(material, [0, 0.012, 0.155], [0.17, 0.008, 0.06], [0.08, 0, 0], 0.002);
            mesh.box('rubber', [-0.012, 0.05, 0.1], [0.012, 0.075, 0.105]);
        }
    },
    rag: (mesh, random) => {
        const cloth = pick(random, ['fabric', 'linen', 'plasticRed', 'fairBlue', 'sofaGrey', 'cardboard'] as const);
        mesh.ellipsoid(cloth, [0.02, 0.036, -0.01], [0.03, 0.018, 0.025], [0.3, 1, 0], 0.7, 5);
        mesh.tube(cloth, [0.07, 0.008, 0.05], [0.13, 0.003, 0.08], 0.0025, 3);
        for (let lump = 0; lump < 3; lump++)
            mesh.ellipsoid(
                cloth,
                [random.range(-0.06, 0.06), 0.02, random.range(-0.06, 0.06)],
                [toCentimetres(random.range(0.06, 0.1)), 0.022, toCentimetres(random.range(0.05, 0.09))],
                [0, 1, 0],
                random.range(0, 3),
                6,
            );
    },
    paintTin: (mesh, random) => {
        mesh.cylinder('carSilver', [0, 0], 0.085, [0, 0.19], { segments: 10 });
        mesh.cylinder('carSilver', [0, 0], 0.0885, [0.186, 0.192], { segments: 10 });
        mesh.cylinder('carSilver', [0, 0], 0.0875, [0, 0.006], { segments: 10 });
        mesh.torus('chrome', [0, 0.19, 0], 0.085, 0.0022, { axis: 'z', arc: Math.PI });
        for (const rib of [0.04, 0.12])
            mesh.cylinder('carSilver', [0, 0], 0.0858, [rib, rib + 0.004], { segments: 10 });
        const paint = pick(random, [
            'plasticWhite',
            'roomSetSage',
            'plasticRed',
            'fairBlue',
            'paintGreen',
            'plasticYellow',
        ] as const);
        mesh.cylinder(paint, [0, 0], 0.086, [0.06, 0.15], { segments: 10 });
        if (random.chance(0.5)) round(mesh, paint, [0, 0], 0.08, 0.191);
        else mesh.cylinder('carSilver', [0.1, 0.06], 0.09, [0, 0.01], { segments: 10 });
        if (random.chance(0.5)) mesh.tube(paint, [0.07, 0.19, 0], [0.087, 0.08, 0.02], 0.008, 4);
    },
    tapeRoll: (mesh, random) => {
        const material = pick(random, ['cardboard', 'plasticYellow', 'sofaGrey', 'plasticRed', 'carSilver'] as const);
        mesh.torus(material, [0, 0.025, 0], 0.045, 0.02, { axis: 'y' });
        mesh.ring('cardboard', [0, 0], 0.0256, [0.008, 0.042], 'inward');
        mesh.orientedBox(material, [0.052, 0.044, 0.0], [0.04, 0.0015, 0.024], [0, 0, 0.0]);
    },
    parcel: (mesh, random) => {
        const [w, h, d] = [random.range(0.18, 0.4), random.range(0.08, 0.25), random.range(0.14, 0.3)];
        mesh.box('cardboard', [-w / 2, 0, -d / 2], [w / 2, h, d / 2]);
        const tape = pick(random, ['plasticBeige', 'cardboard', 'carSilver'] as const);
        mesh.box(tape, [-w / 2 - 0.001, h - 0.001, -0.025], [w / 2 + 0.001, h + 0.002, 0.025]);
        for (const x of [-w / 2, w / 2]) mesh.box(tape, [x - 0.001, h * 0.45, -0.025], [x + 0.001, h - 0.001, 0.025]);
        mesh.box('plasticRed', [-w * 0.35, h, d * 0.2], [-w * 0.35 + 0.05, h + 0.001, d * 0.2 + 0.03]);
        if (random.chance(0.35)) slab(mesh, 'plasticWhite', [w * 0.15, h, d * 0.15], [0.1, 0.001, 0.07], 0.1);
        if (random.chance(0.3))
            mesh.orientedBox('cardboard', [w / 2 + 0.03, h - 0.04, 0], [0.004, 0.09, d * 0.9], [0, 0, 0.6]);
    },
    lunchbox: (mesh, random) => {
        const shell = pick(random, [
            'plasticRed',
            'fairBlue',
            'plasticYellow',
            'carSilver',
            'fairTeal',
            'leaf',
        ] as const);
        mesh.roundedBox(shell, [-0.1, 0, -0.07], [0.1, 0.07, 0.07], 0.012);
        mesh.torus('chrome', [0, 0.078, 0], 0.05, 0.004, { axis: 'z', arc: Math.PI });
        for (const x of [-0.05, 0.05]) mesh.box('chrome', [x - 0.012, 0.045, 0.0695], [x + 0.012, 0.085, 0.0725]);
        mesh.box('metalDark', [-0.1, 0.0655, -0.0705], [0.1, 0.0685, 0.0705]);
        if (random.chance(0.5))
            mesh.roundedBox(
                pick(random, ['plasticWhite', 'rubber'] as const),
                [-0.1, 0.07, -0.07],
                [0.1, 0.085, 0.07],
                0.006,
            );
        else mesh.ellipsoid('cardboard', [0, 0.06, 0], [0.07, 0.02, 0.04], [0, 1, 0], 0, 6);
    },
    thermos: (mesh, random) => {
        const shell = pick(random, ['carTeal', 'carOxblood', 'carSilver', 'leaf', 'carCream', 'plasticRed'] as const);
        if (random.chance(0.3)) {
            mesh.tube(shell, [-0.14, 0.04, 0], [0.14, 0.04, 0], 0.04, 8, true);
            mesh.withoutHolding(() => {
                mesh.tube('rubber', [0.1, 0.042, 0], [0.165, 0.042, 0], 0.043, 12, true);
                mesh.tube('chrome', [0.088, 0.041, 0], [0.098, 0.041, 0], 0.0425, 12, true);
                mesh.tube('rubber', [-0.146, 0.041, 0], [-0.13, 0.041, 0], 0.0425, 12, true);
                mesh.tube('chrome', [-0.1, 0.041, 0], [-0.092, 0.041, 0], 0.0425, 12, true);
                mesh.box('rubber', [-0.06, 0.05, 0.036], [0.05, 0.064, 0.062]);
            });
            return;
        }
        const plain = () => {
            mesh.cylinder(shell, [0, 0], 0.04, [0, 0.27], { segments: 8 });
            mesh.cylinder('rubber', [0, 0], 0.043, [0.27, 0.33], { segments: 8 });
            mesh.cylinder('rubber', [0, 0], 0.0415, [0, 0.014], { segments: 8 });
            mesh.cylinder('chrome', [0, 0], 0.0407, [0.255, 0.265], { segments: 8 });
            mesh.cylinder('chrome', [0, 0], 0.0407, [0.05, 0.058], { segments: 8 });
            mesh.cylinder('chrome', [0, 0], 0.016, [0.33, 0.34], { segments: 6 });
        };
        if (shell === 'leaf') inPlaceOf(mesh, plain, () => drawLikeness(mesh, 'armyFlask'));
        else plain();
    },
    popcorn: (mesh, random) => {
        const box = pick(random, ['fairRed', 'fairBlue', 'plasticWhite', 'fairYellow'] as const);
        mesh.cylinder(box, [0, 0], 0.045, [0, 0.16], { segments: 6, topRadius: 0.06 });
        mesh.cylinder('plasticWhite', [0, 0], 0.047, [0.05, 0.1], { segments: 6, topRadius: 0.051 });
        mesh.cylinder(box, [0, 0], 0.0615, [0.15, 0.16], { segments: 6 });
        for (const [x, z] of [
            [-0.028, 0.02],
            [0.03, -0.015],
            [0.005, 0.034],
        ] as Vec2[])
            mesh.sphere('plasticYellow', [x, 0.178, z], 0.01, 4);
        for (let kernel = 0; kernel < 4; kernel++)
            mesh.sphere('fairCream', [random.range(-0.03, 0.03), 0.165, random.range(-0.03, 0.03)], 0.022, 5);
        if (random.chance(0.4))
            for (let spill = 0; spill < 3; spill++)
                mesh.sphere('fairCream', [random.range(0.07, 0.15), 0.01, random.range(-0.08, 0.08)], 0.012, 4);
    },
    plush: (mesh, random) => {
        const fur = pick(random, [
            'cardboard',
            'fairCream',
            'plasticRed',
            'fairTeal',
            'plasticYellow',
            'carBrown',
            'roomSetSage',
            'plasticWhite',
        ] as const);
        const kind = random.weighted({ bear: 3, rabbit: 1.5 });
        const lying = random.chance(0.35);
        if (lying) {
            mesh.ellipsoid(fur, [0, 0.05, 0], [0.06, 0.05, 0.08], [0, 1, 0], 0, 8);
            mesh.sphere(fur, [0, 0.05, 0.12], 0.05, 8);
            return;
        }
        mesh.ellipsoid(fur, [0, 0.07, 0], [0.065, 0.07, 0.055], [0, 1, 0], 0, 8);
        mesh.sphere(fur, [0, 0.17, 0.01], 0.05, 8);
        for (const side of [-1, 1]) {
            if (kind === 'bear') mesh.sphere(fur, [side * 0.035, 0.21, 0.005], 0.017, 5);
            else mesh.ellipsoid(fur, [side * 0.02, 0.25, 0], [0.012, 0.05, 0.008], [side * 0.2, 1, 0], 0, 5);
            mesh.ellipsoid(fur, [side * 0.04, 0.02, 0.05], [0.025, 0.02, 0.035], [0, 1, 0], 0, 5);
        }
        mesh.sphere('rubber', [0, 0.165, 0.058], 0.008, 4);
        mesh.ellipsoid('plasticBeige', [0, 0.158, 0.05], [0.02, 0.016, 0.014], [0, 1, 0.3], 0, 6);
        mesh.ellipsoid('plasticBeige', [0, 0.065, 0.046], [0.04, 0.045, 0.014], [0, 1, 0.3], 0, 6);
        for (const side of [-1, 1]) {
            mesh.sphere('rubber', [side * 0.018, 0.18, 0.054], 0.006, 4);
            mesh.ellipsoid(fur, [side * 0.075, 0.09, 0.015], [0.018, 0.035, 0.02], [side * 0.5, 1, 0.3], 0, 5);
        }
    },
    cards: (mesh, random) => {
        const back = pick(random, ['fairRed', 'fairBlue', 'leaf', 'rubber'] as const);
        slab(mesh, back, [0, 0, 0], [0.063, 0.015, 0.088], 0);
        slab(mesh, 'plasticWhite', [0, 0.015, 0], [0.058, 0.0004, 0.083], 0);
        if (mesh.showsFineParts) slab(mesh, back, [0, 0.0154, 0], [0.046, 0.0004, 0.071], 0);
        for (let card = 0; card < random.integer(2, 7); card++)
            slab(
                mesh,
                card % 3 ? 'plasticWhite' : back,
                [random.range(-0.12, 0.12), 0.001 * card, random.range(-0.1, 0.1)],
                [0.063, 0.001, 0.088],
                random.range(0, Math.PI),
            );
    },
    tokens: (mesh, random) => {
        const cup = pick(random, ['plasticWhite', 'fairRed', 'cardboard'] as const);
        mesh.cylinder(cup, [0, 0], 0.035, [0, 0.09], { segments: 8, topRadius: 0.045 });
        mesh.cylinder(cup, [0, 0], 0.047, [0.084, 0.09], { segments: 8 });
        mesh.cylinder('carBlack', [0, 0], 0.0362, [0.02, 0.026], { segments: 8 });
        for (let token = 0; token < random.integer(2, 8); token++)
            mesh.cylinder(
                pick(random, ['brass', 'gold', 'carSilver'] as const),
                [random.range(-0.03, 0.03), random.range(-0.03, 0.03)],
                0.012,
                token < 3 ? [0.09, 0.093] : [0.002 * token, 0.002 * token + 0.003],
                { segments: 6 },
            );
    },
    leaves: (mesh, random) => {
        for (let leaf = 0; leaf < random.integer(3, 8); leaf++) {
            const material = pick(random, [
                'cardboard',
                'carBrown',
                'terracotta',
                'carMustard',
                'foliageOlive',
            ] as const);
            const at: Vec3 = [random.range(-0.15, 0.15), 0.008 + leaf * 0.002, random.range(-0.15, 0.15)];
            const tilt = random.range(-0.08, 0.08);
            const yaw = random.range(0, 3);
            mesh.ellipsoid(material, at, [0.027, 0.002, 0.04], [Math.sin(tilt), 1, 0], yaw, 5);
            if (mesh.showsFineParts)
                mesh.orientedBox('carBrown', [at[0], at[1] + 0.0018, at[2]], [0.003, 0.0008, 0.07], [tilt, yaw, 0]);
        }
    },
    pebbles: (mesh, random) => {
        for (let stone = 0; stone < random.integer(2, 6); stone++) {
            const size = toCentimetres(random.range(0.015, 0.035));
            mesh.ellipsoid(
                pick(random, ['mossStone', 'sandstone', 'basalt', 'marbleWhite'] as const),
                [random.range(-0.07, 0.07), size * 0.6, random.range(-0.07, 0.07)],
                [size, size * 0.6, size * 0.8],
                [0, 1, 0],
                random.range(0, 3),
                5,
            );
        }
        for (const [x, z] of [
            [-0.05, 0.06],
            [0.06, 0.04],
            [0.02, -0.07],
        ] as Vec2[])
            mesh.ellipsoid('sandstone', [x, 0.004, z], [0.008, 0.005, 0.007], [0, 1, 0], x * 40, 5);
    },
    keycard: (mesh, random) => {
        slab(
            mesh,
            pick(random, ['plasticWhite', 'gold', 'rubber', 'velvet', 'fairBlue'] as const),
            [0, 0, 0],
            [0.054, 0.002, 0.086],
            0,
        );
        slab(mesh, 'carBlack', [0, 0.002, -0.026], [0.054, 0.0006, 0.011], 0);
        if (mesh.showsFineParts) slab(mesh, 'gold', [-0.014, 0.002, 0.008], [0.012, 0.0006, 0.01], 0);
        if (random.chance(0.6))
            slab(
                mesh,
                pick(random, ['cardboard', 'damask', 'plasticWhite'] as const),
                [0.05, 0, 0.02],
                [0.1, 0.002, 0.12],
                0.3,
            );
    },
};

/** Stands a vase at `placement`, of `random`'s make, holding flowers as `flowering` says. */
export const addVase = (
    context: ChunkContext,
    placement: PropPlacement,
    flowering: Flowering,
    random: SeededRandom,
): void => context.withFrame(placement, () => context.mesh.closely(() => drawVase(context.mesh, random, flowering)));

/** Leaves `thing` at `placement`, in a make and colour of `random`'s choosing. No collider: it is too small to stop anyone. */
export const addSmallThing = (
    context: ChunkContext,
    placement: PropPlacement,
    thing: SmallThing,
    random: SeededRandom,
): void =>
    context.withFrame(placement, () => {
        context.mesh.closely(() => {
            if ((curios as readonly string[]).includes(thing)) drawCurio(context.mesh, thing as Curio, random);
            else draws[thing as Exclude<SmallThing, Curio>](context.mesh, random);
        });
        if (thing === 'radio') context.addEmitter('radio', [0, 0.08, 0]);
    });
