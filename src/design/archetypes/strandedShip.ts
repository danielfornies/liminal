import type { ChunkContext } from '../../construction/ChunkContext';
import { addSandDrift } from '../../construction/props/rockProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { dryScrub, scatterRelics } from './desert';
import { layTrails, randomTurns } from './recipes';

/** The hull in its own frame, its bow toward +x: half its length, half its beam, and its deck over the keel. */
const hull = { half: 6.3, beam: 1.95, deck: 3.9 };

/** How wide the hull is at `t` along it, from the stern at -1 to the bow at 1, as a share of its beam. */
const fullnessAt = (t: number): number => (t > 0 ? 1 - t ** 2.4 : 1 - 0.32 * t ** 4);
/** How the deck line sweeps up to the bow and, less, to the stern. */
const sheerAt = (t: number): number => hull.deck + (t > 0 ? 1.25 * t ** 2.2 : 0.35 * t ** 2);

/** The strakes from the keel up: each a height, as a share of the deck's, and how far out it stands there. */
const strakes: readonly Vec2[] = [
    [0, 0.12],
    [0.12, 0.62],
    [0.34, 0.92],
    [0.62, 1],
    [1, 1.04],
];

const pointAt = (t: number, strake: number, side: 1 | -1): Vec3 => {
    const [height, out] = strakes[strake];
    // The stem rakes forward as it rises, and the stern hangs over.
    const rake = t > 0 ? t ** 3 * height * 1.05 : -(Math.abs(t) ** 5) * height * 0.5;
    const lift = t > 0 ? t ** 4 * (1 - height) * 0.5 : t ** 6 * (1 - height) * 0.9;
    return [t * hull.half + rake, sheerAt(t) * height + lift, side * hull.beam * out * Math.max(0.03, fullnessAt(t))];
};

const crossOf = (a: Vec3, b: Vec3, c: Vec3): Vec3 => {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(nx, ny, nz) || 1;
    return [nx / length, ny / length, nz / length];
};

/** The plating: rust to the old waterline, what is left of its paint over that, and a hole torn in one flank. */
const plating = (context: ChunkContext, paint: MaterialKey, torn: number): void => {
    const { mesh } = context;
    const stations = 16;
    const along = (station: number) => -1 + (station / stations) * 2;
    for (const side of [-1, 1] as const)
        for (let station = 0; station < stations; station++)
            for (let strake = 0; strake + 1 < strakes.length; strake++) {
                if (side === 1 && strake === 2 && (station === torn || station === torn + 1)) continue;

                const a = pointAt(along(station), strake, side);
                const b = pointAt(along(station + 1), strake, side);
                const c = pointAt(along(station + 1), strake + 1, side);
                const d = pointAt(along(station), strake + 1, side);
                const normal = crossOf(a, b, c);
                const outward: Vec3 = normal[2] * side > 0 ? normal : [-normal[0], -normal[1], -normal[2]];
                mesh.quad(strake < 2 ? 'rustDeep' : paint, [a, b, c, d], outward);
            }
    // The transom that closes the stern, the deck, and the dark inside the hole with a few ribs across it.
    for (let strake = 0; strake + 1 < strakes.length; strake++)
        mesh.quad(
            strake < 2 ? 'rustDeep' : paint,
            [pointAt(-1, strake, -1), pointAt(-1, strake, 1), pointAt(-1, strake + 1, 1), pointAt(-1, strake + 1, -1)],
            [-1, 0, 0],
        );
    for (let station = 0; station < stations; station++) {
        const lower = (point: Vec3): Vec3 => [point[0], point[1] - 0.45, point[2]];
        const [a, b] = [along(station), along(station + 1)].map((t) => [pointAt(t, 4, -1), pointAt(t, 4, 1)] as const);
        mesh.quad('plankOld', [lower(a[0]), lower(b[0]), lower(b[1]), lower(a[1])], [0, 1, 0]);
        // The bulwark's inner face, standing round the deck.
        for (const side of [0, 1])
            mesh.quad('rustBright', [a[side], b[side], lower(b[side]), lower(a[side])], [0, 0, side ? -1 : 1]);
    }
    const hole: Vec2 = [along(torn) * hull.half, along(torn + 2) * hull.half];
    mesh.box('sootyIron', [hole[0] - 0.4, 0.6, 0.2], [hole[1] + 0.4, 3, 0.9]);
    for (let rib = 0; rib < 4; rib++) {
        const x = lerp(hole[0], hole[1], (rib + 0.5) / 4);
        mesh.tube('rustBright', [x, 1.1, 1.5], [x + 0.06, 2.7, 1.84], 0.05, 5);
    }
};

/** What stands on the deck: a wheelhouse with a lamp left on in it, a funnel, a mast and its stays, a derrick. */
const deckworks = (context: ChunkContext, paint: MaterialKey): void => {
    const { mesh } = context;
    const deck = hull.deck - 0.45;
    mesh.box('fairCream', [-4.9, deck, -1.2], [-2.1, deck + 1.9, 1.2], ['bottom']);
    mesh.box('fairCream', [-4.5, deck + 1.9, -0.95], [-2.4, deck + 3.5, 0.95], ['bottom']);
    mesh.box('rustBright', [-4.7, deck + 3.5, -1.15], [-2.2, deck + 3.62, 1.15]);
    for (const z of [-0.6, 0, 0.6])
        mesh.box('lampWindow', [-2.42, deck + 2.45, z - 0.22], [-2.38, deck + 3.1, z + 0.22], ['w']);
    for (const side of [-1, 1])
        for (const x of [-4, -3.1])
            mesh.box(
                'darkWindow',
                [x - 0.3, deck + 2.45, side * 0.93],
                [x + 0.3, deck + 3.1, side * 0.97],
                ['top', 'bottom'],
            );
    for (const side of [-1, 1])
        for (const x of [-4.4, -3.5, -2.6])
            mesh.tube('darkWindow', [x, deck + 1.1, side * 1.19], [x, deck + 1.1, side * 1.23], 0.2, 10, true);
    mesh.cylinder(paint, [-5.35, 0], 0.42, [deck, deck + 3], { segments: 12 });
    mesh.cylinder('sootyIron', [-5.35, 0], 0.45, [deck + 2.5, deck + 3.05], { segments: 12 });
    mesh.taperedTube('rustDeep', [1.2, deck, 0], [1.2, deck + 5.6, 0], [0.13, 0.06], 8);
    mesh.tube('rustDeep', [1.2, deck + 0.8, 0], [4.3, deck + 3.2, 0.5], 0.06, 6);
    const head: Vec3 = [1.2, deck + 5.4, 0];
    for (const end of [
        [7, sheerAt(1) + 0.1, 0],
        [-2.3, deck + 3.6, 0],
        [0.6, hull.deck, -1.9],
        [0.6, hull.deck, 1.9],
        [4.3, deck + 3.2, 0.5],
    ] as Vec3[])
        mesh.tube('cable', head, end, 0.018, 3);
    mesh.box('plankOld', [2.2, deck, -0.8], [4, deck + 0.5, 0.8], ['bottom']);
    // The anchor's chain, run out to where the tide was.
    const [hawse, sand]: [Vec3, Vec3] = [
        [6.3, 3.6, 0.5],
        [6.9, 0.1, 2.3],
    ];
    mesh.tube('rustBright', hawse, sand, 0.055, 5);
};

/**
 * A coaster aground where there has been no sea for a hundred years, heeled over in the dunes with rust to its old
 * waterline and a hole in its side. Its wheelhouse lamp is still on.
 */
const strandedShip: Archetype = {
    zone: 'desert',
    label: 'Ship aground',
    weight: 1.3,
    build: (context) => {
        const { size, random, mesh } = context;
        const turns = randomTurns(random);
        const paint = random.pick(['wreckTeal', 'wreckOxblood', 'carPowderBlue'] as const);
        // It lies to one side of the middle, so the ways past it meet in front of its bigger flank.
        const place = (x: number, z: number): Vec2 => {
            const [dx, dz] = [
                [x, z],
                [z, -x],
                [-x, -z],
                [-z, x],
            ][turns];
            return [size / 2 + dx, size / 2 + dz];
        };
        const berth = place(-0.3, -1.6);
        const heel = random.range(0.14, 0.22);
        context.withFrame(
            {
                position: berth,
                turns,
                elevation: context.groundHeight(berth) - 0.85,
                pose: { roll: random.range(0.03, 0.07), pitch: heel },
                decay: 'whole',
            },
            () => {
                plating(context, paint, random.integer(5, 8));
                deckworks(context, paint);
            },
        );
        context.withFrame({ position: berth, turns }, () => {
            const flank = (side: 1 | -1) =>
                [-1, -0.6, 0, 0.45, 0.8, 1].map(
                    (t): Vec2 => [t * (hull.half + 0.2), side * (fullnessAt(t) * 2.1 + 0.12)],
                );
            context.addPolygonCollider([...flank(1), ...flank(-1).reverse()]);
            context.placement.reserve(
                mesh.toChunkRect({ x0: -hull.half - 0.3, z0: -2.3, x1: hull.half + 0.5, z1: 2.3 }),
            );
            context.addLight([-1.6, 6.2, 0.4], { color: 0xffc678, candela: 7, behavior: steadyLight });
        });
        layTrails(context, place(0, 4.4), 0.9);
        for (const [x, z, length] of [
            [-4.5, -3.9, 3.2],
            [1, -3.8, 3.8],
            [5.4, 1.1, 1.8],
            [-3, 0.7, 2],
        ])
            addSandDrift(context, place(x, z), length, random.range(-0.2, 0.2) + (turns % 2 ? Math.PI / 2 : 0), 'sand');
        scatterRelics(context, random.integer(1, 3), ['lamp', 'drum', 'chair', 'sign']);
        dryScrub(context, random.integer(0, 2));
    },
};

export const strandedShipArchetypes = { strandedShip } satisfies Record<string, Archetype>;
