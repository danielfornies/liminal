import type { ChunkContext } from '../../construction/ChunkContext';
import { addRowHouses } from '../../construction/elements/estateHouses';
import { addGlow } from '../../construction/elements/lighting';
import { addGardenWall, addRecyclingRow, addTimberPole, gardenWallKinds } from '../../construction/props/estateProps';
import { addEstateLamp, layManhole } from '../../construction/props/estateStreetProps';
import { addKelp } from '../../construction/props/seaProps';
import { soilAt } from '../../construction/terrain';
import { rectAround } from '../../shared/rect';
import type { QuarterTurns, Vec2 } from '../../types/geometry';
import { flickeringLight, steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { kerb } from './hillEstate';
import { askew } from './recipes';
import { depthAt, headingDown } from './seaGround';
import { layWildBed } from './seaThings';

/**
 * A stretch of a street of the estate on the hill (`hillEstate.ts`), on the bed of the sea: across a frame whose +z falls to the
 * deep, a row of houses, their pavement and the road before them, and nothing beyond that but the water.
 */
const across = { front: -0.35, kerb: 1.35, road: [1.35, 5.75] } as const;
/** How far the street goes either way, how much of it the houses stand along, and where the gate beside them stands open. */
const along = { half: 6.9, houses: [-6.4, 2.6], gate: [4.05, 5.4] } as const;

const drownedStreet: Archetype = {
    zone: 'sea',
    label: 'The street under the sea',
    weight: 0.1,
    relief: 0.2,
    holdsOddities: false,
    shores: ['city'],
    offshore: { shelf: [56, 88], deep: [56, 90] },
    build: (context) => {
        const middle = context.size / 2;
        const turns = (((Math.round(headingDown(context) / (Math.PI / 2)) % 4) + 4) % 4) as QuarterTurns;
        const [halfAlong, halfAcross] = [along.half, 6.3];
        const half: Vec2 = turns % 2 ? [halfAcross, halfAlong] : [halfAlong, halfAcross];
        const level = rectAround([middle, middle], ...half);
        context.flatten(level);
        context.placement.reserve(level);
        layWildBed(context);
        const roots: Vec2[] = [];
        context.withFrame({ position: [middle, middle], turns }, () => {
            layStreet(context);
            standHouses(context);
            furnishStreet(context);
            for (const [x, z] of rooted) {
                const [rootX, , rootZ] = context.mesh.toChunk([x, 0, z]);
                roots.push([rootX, rootZ]);
            }
        });
        for (const root of roots)
            addKelp(context, root, Math.min(depthAt(context, root) * 0.8, context.random.range(3.5, 7)));
    },
};

/** The road and its pavement, silted over, both broken off where the street ends. */
const layStreet = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const { half } = along;
    const [near, far] = across.road;
    const pavement: [Vec2, Vec2] = [
        [-half + 0.5, across.front],
        [half - 0.3, across.kerb],
    ];
    mesh.box(
        'estatePaving',
        [pavement[0][0], -0.4, pavement[0][1]],
        [pavement[1][0], kerb, pavement[1][1]],
        ['bottom'],
    );
    mesh.box('curb', [pavement[0][0], -0.4, near - 0.12], [pavement[1][0], kerb + 0.004, near + 0.004], ['bottom']);
    context.addFloorRegion({ x0: pavement[0][0], z0: pavement[0][1], x1: pavement[1][0], z1: pavement[1][1] }, kerb);
    mesh.box('estateAsphalt', [-half + 1, -0.4, near], [half - 1.1, 0.014, far], ['bottom']);
    mesh.box('curb', [-half + 1, -0.4, near], [half - 1.1, 0.017, near + 0.27], ['bottom']);
    layManhole(context, [random.range(-3, 3), random.range(near + 1.2, far - 1)], 0.02);
    // Beyond that it lies in slabs, going down into the bed.
    for (let slab = random.integer(7, 10); slab > 0; slab--) {
        const end = random.pick([-1, 1, 0]);
        const at: Vec2 = end
            ? [end * random.range(half - 1.2, half + 0.3), random.range(near + 0.5, far - 0.3)]
            : [random.range(-half + 1, half - 1), far + random.range(0, 0.7)];
        mesh.orientedBox(
            'estateAsphalt',
            [at[0], random.range(-0.1, -0.03), at[1]],
            [random.range(0.7, 1.7), 0.16, random.range(0.6, 1.4)],
            [random.range(-0.13, 0.13), random.range(0, Math.PI), random.range(-0.13, 0.13)],
        );
    }
    driftOver(context, [
        [random.range(-6, -2), across.kerb + 0.1, random.range(1.4, 2.2)],
        [random.range(-1, 5), across.road[1] - 0.2, random.range(1.6, 2.6)],
        [random.range(-6, 6), 3.4, random.range(1, 1.8)],
        [along.houses[0] + 0.4, across.front + 0.2, 1.1],
    ]);
};

/** Low banks of what the bed is of here, run up on the street: each where it lies, and how far across. */
const driftOver = (context: ChunkContext, banks: readonly (readonly [number, number, number])[]): void => {
    const { mesh, random, size } = context;
    const soil = soilAt(context.terrain, [size / 2, size / 2]) ?? 'seaSilt';
    for (const [x, z, radius] of banks)
        mesh.ellipsoid(soil, [x, -0.3, z], [radius * 1.5, random.range(0.4, 0.5), radius], [0, 1, 0], 0, 20);
};

/** Two houses with every blind down, a light on behind one of them, and the wall of the garden beside them, its gate standing open. */
const standHouses = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const [start, end] = along.houses;
    const middle = (start + end) / 2;
    const face = across.front;
    mesh.box('estateStone', [start + 0.02, -1.6, face - 6.98], [end - 0.02, -0.1, face - 0.02], ['bottom', 'top']);
    addRowHouses(context, { position: [middle, face - 3.5], turns: 0 }, { count: 2, isShut: true });
    // The blind of one window has stuck a hand's breadth short of its sill.
    const window = middle + random.pick([-1, 1]) * 2.25 - 1;
    addGlow(context, 'lampWindow', { lightPosition: [window, 1, face + 0.7], candela: 9 }, (slot) =>
        mesh.box(slot, [window - 0.55, 0.96, face + 0.03], [window + 0.55, 1.14, face + 0.083], ['n']),
    );
    const [from, to] = along.gate;
    const wallStart = end + 0.1;
    addGardenWall(context, { position: [wallStart, face - 0.1], turns: 0 }, along.half - wallStart, {
        kind: random.pick(gardenWallKinds),
        gates: [{ span: [from - wallStart, to - wallStart], isOpen: true }],
    });
};

/** A lamp still lit, a pole with nothing on its wires, and the bins put out. */
const furnishStreet = (context: ChunkContext): void => {
    const { random, info } = context;
    addEstateLamp(
        context,
        {
            position: [random.range(2.4, 3.4), across.kerb - 0.3],
            turns: 0,
            elevation: kerb,
            pose: askew(random, 0.1, 0.05),
        },
        {
            height: 5.6,
            extras: ['bin'],
            behavior: info.record.mood === 'menacing' ? flickeringLight : steadyLight,
        },
    );
    addTimberPole(context, {
        position: [-5.6, across.kerb - 0.35],
        turns: 0,
        elevation: kerb - 0.1,
        pose: { yaw: random.range(-0.3, 0.3), roll: random.range(0.05, 0.16) },
    });
    addRecyclingRow(context, { position: [-2.4, across.road[1] - 0.75], turns: 2, elevation: 0 });
};

/** Kelp up out of the gardens beside the houses, and one through the road: where each is rooted, in the frame of the street. */
const rooted: readonly Vec2[] = [
    [along.half - 0.7, across.front - 1.4],
    [along.houses[1] + 0.8, across.front - 2.6],
    [along.half - 1, across.front - 4.6],
    [0.6, across.road[1] - 0.5],
];

/** What only the bed off the streets of the estate has. */
export const seaStreetArchetypes = { drownedStreet } satisfies Record<string, Archetype>;
