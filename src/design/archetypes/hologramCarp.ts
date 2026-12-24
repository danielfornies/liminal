import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { blockPlaza } from './megablock';

type Swimmer = { reach: number; height: number; length: number; angle: number; light: MaterialKey };

/** A carp's body from nose to tail, as shares of its length: how far along, half its height and half its width there. */
const hoops: readonly (readonly [number, number, number])[] = [
    [0.01, 0.018, 0.02],
    [0.05, 0.05, 0.045],
    [0.1, 0.078, 0.062],
    [0.16, 0.1, 0.075],
    [0.23, 0.118, 0.084],
    [0.31, 0.128, 0.088],
    [0.39, 0.126, 0.085],
    [0.47, 0.114, 0.076],
    [0.55, 0.096, 0.063],
    [0.63, 0.075, 0.048],
    [0.7, 0.056, 0.034],
    [0.77, 0.042, 0.022],
];

/**
 * One carp of light, `length` metres long, going round `centre` nose first: hoops down its body, lines along its back
 * and flanks, and fins drawn as fans of lines, so the buildings show through it.
 */
const carpOfLight = (context: ChunkContext, centre: Vec2, { reach, height, length, angle, light }: Swimmer): void => {
    const { mesh } = context;
    const thin = 0.012 * Math.sqrt(length);
    // Its body follows the ring it swims round, so it bends as it turns.
    const at = (along: number, up: number, out: number): Vec3 => {
        const [x, z] = polar(centre, angle - (along * length) / reach, reach + out * length);
        return [x, height + up * length, z];
    };
    const line = (from: Vec3, to: Vec3, thick = thin) => mesh.tube(light, from, to, thick, 3);
    const sides = 10;
    const round = ([along, tall, wide]: readonly [number, number, number], side: number): Vec3 => {
        const turn = (side / sides) * Math.PI * 2;
        return at(along, Math.cos(turn) * tall, Math.sin(turn) * wide);
    };
    for (const [index, hoop] of hoops.entries()) {
        for (let side = 0; side < sides; side++) line(round(hoop, side), round(hoop, side + 1));
        const next = hoops[index + 1];
        if (next) for (const side of [0, 2, 5, 8]) line(round(hoop, side), round(next, side));
    }
    for (let ray = 0; ray < 9; ray++) {
        const spread = ray / 8 - 0.5;
        // The tail, the long fin down its back, and the pair by its gills.
        line(at(0.77, spread * 0.05, 0), at(0.98 + Math.abs(spread) * 0.1, spread * 0.34, spread * 0.05));
        line(at(0.28 + ray * 0.035, 0.12 - ray * 0.004, 0), at(0.34 + ray * 0.037, 0.2 - ray * 0.009, 0));
        if (ray % 2) continue;

        for (const side of [-1, 1])
            line(
                at(0.21, -0.05, side * 0.07),
                at(0.27 + ray * 0.012, -0.12 + ray * 0.008, side * (0.13 + ray * 0.008)),
            );
    }
    for (const side of [-1, 1]) {
        mesh.sphere(light, at(0.075, 0.022, side * 0.052), length * 0.012, 8);
        line(at(0.02, -0.012, side * 0.015), at(-0.015, -0.05, side * 0.05));
    }
};

/**
 * A plaza between the blocks where somebody has left an advertisement running: carp made of light, longer than buses,
 * swimming round and round over the wet paving with nothing left to sell.
 */
const hologramCarp: Archetype = {
    zone: 'megablock',
    label: 'Carp of light',
    weight: 2.4,
    build: (context) => {
        const { random, size, mesh } = context;
        blockPlaza.build(context);
        const centre: Vec2 = [size / 2, size / 2];
        const lights = random.shuffle(['holoCyan', 'holoMagenta', 'holoAmber'] as MaterialKey[]);
        const swim = (rate: number, fish: readonly Swimmer[]) =>
            mesh.driven(
                { kind: 'turn', pivot: [centre[0], 0, centre[1]], axis: [0, 1, 0], rate, phase: random.next() },
                () => {
                    for (const each of fish) carpOfLight(context, centre, each);
                },
            );
        swim(0.02, [
            { reach: 4.2, height: 6.4, length: 6.2, angle: 0, light: lights[0] },
            { reach: 4.4, height: 7.6, length: 4.6, angle: 2.4, light: lights[1] },
        ]);
        swim(0.027, [
            { reach: 3.4, height: 10.2, length: 3.6, angle: 1, light: lights[0] },
            { reach: 3.8, height: 9.4, length: 2.6, angle: 3.3, light: lights[2] },
            { reach: 2.6, height: 11.4, length: 2.2, angle: 4.6, light: lights[1] },
        ]);
        context.addLight([centre[0], 5, centre[1]], {
            color: lights[0] === 'holoCyan' ? 0x35d8ff : lights[0] === 'holoMagenta' ? 0xff4fb4 : 0xffa04a,
            candela: 26,
            behavior: { kind: 'pulse', periodSeconds: 9, minimum: 0.6 },
        });
    },
};

export const hologramCarpArchetypes = { hologramCarp } satisfies Record<string, Archetype>;
