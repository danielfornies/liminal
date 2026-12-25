import type { ChunkContext } from '../../construction/ChunkContext';
import { cityFacings } from '../../construction/elements/cityFacades';
import { addPaintedDoor, doorwayOnFace } from '../../construction/elements/paintedDoors';
import { addParkedCar } from '../../construction/props/car';
import { addStreetLamp } from '../../construction/props/cityProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect } from '../../shared/rect';
import type { PropPose, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { fixtureState, layTrails } from './recipes';

/**
 * Where the street grid has frayed away (`design/streetGrid.ts`), the city comes apart: its blocks drift
 * loose of the streets, and its fronts stand on their own with nothing behind them. These rooms belong
 * nowhere on the grid, so they come up only there.
 */

const storey = 3.1;

/** The floor a thing `half` wide each way takes, turned by `yaw` about `position`. */
const turnedBounds = (position: Vec2, [halfX, halfZ]: Vec2, yaw: number): Rect => {
    const [cos, sin] = [Math.abs(Math.cos(yaw)), Math.abs(Math.sin(yaw))];
    const [reachX, reachZ] = [halfX * cos + halfZ * sin, halfX * sin + halfZ * cos];
    return { x0: position[0] - reachX, z0: position[1] - reachZ, x1: position[0] + reachX, z1: position[1] + reachZ };
};

/** Claims the floor under something turned off the grid, clear of the trails and of anything built. */
const claimTurned = (context: ChunkContext, position: Vec2, half: Vec2, yaw: number): boolean => {
    const bounds = turnedBounds(position, half, yaw);
    return context.isClear(expandRect(bounds, 0.3)) && context.placement.claim(bounds, { borderMargin: 0.4 });
};

/**
 * Rows of windows across a front `width` wide, on the face at z = `face` of the current frame, from `from`
 * up to `to`: mostly dark, some lit.
 */
const frontWindows = (context: ChunkContext, width: number, [from, to]: Vec2, face: number): void => {
    const { mesh, random } = context;
    const columns = Math.floor((width - 0.6) / 1.7);
    for (let sill = from; sill + 1.7 < to; sill += storey)
        for (let column = 0; column < columns; column++) {
            const x = -width / 2 + ((column + 0.5) * width) / columns;
            const glass: MaterialKey = random.chance(0.14) ? 'litWindow' : 'darkWindow';
            mesh.box(glass, [x - 0.47, sill, face], [x + 0.47, sill + 1.6, face + 0.03]);
            mesh.box('concrete', [x - 0.55, sill - 0.08, face], [x + 0.55, sill, face + 0.1]);
        }
};

/** A block of flats `size` across, its foot at the frame's origin, windows up every side and a coping on top. */
const drawBlock = (context: ChunkContext, [width, height, depth]: Vec3, facing: MaterialKey): void => {
    const { mesh } = context;
    mesh.box(facing, [-width / 2, 0, -depth / 2], [width / 2, height, depth / 2]);
    mesh.box(
        'concrete',
        [-width / 2 - 0.12, height, -depth / 2 - 0.12],
        [width / 2 + 0.12, height + 0.3, depth / 2 + 0.12],
    );
    for (const [turns, across, out] of [
        [0, width, depth / 2],
        [1, depth, width / 2],
        [2, width, depth / 2],
        [3, depth, width / 2],
    ] as const)
        mesh.withFrame({ position: [0, 0], turns }, () => frontWindows(context, across, [1.2, height - 0.6], out));
};

/** How a block has come loose of the grid: standing, leaning, sunk to its first floor, or lifted off the street. */
type Adrift = 'standing' | 'leaning' | 'sunk' | 'lifted' | 'upended';

/** One block set somewhere across the chunk at any angle, if the floor and the trails allow. */
const driftBlock = (context: ChunkContext): void => {
    const { random } = context;
    const adrift = random.weighted<Adrift>({ standing: 2, leaning: 2, sunk: 1.5, lifted: 1.4, upended: 0.8 });
    const aloft = adrift === 'lifted' || adrift === 'upended';
    const size: Vec3 = [random.range(3, 6), aloft ? random.range(4, 8) : random.range(7, 20), random.range(3, 5)];
    const position: Vec2 = [random.range(3, context.size - 3), random.range(3, context.size - 3)];
    const yaw = random.range(0, Math.PI * 2);
    // Aloft, it hangs over the ways and takes no floor.
    if (!aloft && !claimTurned(context, position, [size[0] / 2, size[2] / 2], yaw)) return;

    const clearance = random.range(3.4, 7);
    const tilt = random.range(0.07, 0.17) * (random.chance(0.5) ? 1 : -1);
    const pose: PropPose = {
        yaw,
        ...(adrift === 'leaning' ? (random.chance(0.5) ? { pitch: tilt } : { roll: tilt }) : {}),
        ...(adrift === 'upended' ? { pitch: Math.PI } : {}),
    };
    const elevation = {
        standing: 0,
        leaning: 0,
        sunk: -random.range(1.5, 4),
        lifted: clearance,
        upended: clearance + size[1],
    }[adrift];
    const facing = random.pick(cityFacings);
    context.mesh.withFrame(
        { position, turns: 0, pose },
        () => {
            drawBlock(context, size, facing);
            if (!aloft)
                context.addBoxCollider({ x0: -size[0] / 2, z0: -size[2] / 2, x1: size[0] / 2, z1: size[2] / 2 });
        },
        elevation,
    );
};

/** Pieces of the street that ran here, lying every way: dashes of its middle line and a scrap of a crossing. */
const roadScraps = (context: ChunkContext): void => {
    const { random, mesh, size } = context;
    for (let scrap = 0; scrap < random.integer(3, 6); scrap++) {
        const position: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const zebra = random.chance(0.3);
        mesh.withFrame(
            { position, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } },
            () => {
                const stripes = zebra ? random.integer(3, 6) : random.integer(2, 4);
                for (let stripe = 0; stripe < stripes; stripe++) {
                    const along = stripe * (zebra ? 1 : 3.2);
                    const extent: Vec2 = zebra ? [0.5, 1.6] : [1.8, 0.06];
                    mesh.box('roadPaint', [along, 0, -extent[1]], [along + extent[0], 0.004, extent[1]]);
                }
            },
            0.002,
        );
    }
};

/** A lamp or two still lit among it all, now and then leaning; a car parked the way the street no longer runs. */
const strayStreetThings = (context: ChunkContext): void => {
    const { random, size } = context;
    for (let lamp = 0; lamp < 2; lamp++) {
        const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (!claimTurned(context, position, [0.3, 0.3], 0)) continue;

        const lean = random.chance(0.4) ? random.range(-0.25, 0.25) : 0;
        addStreetLamp(
            context,
            { position, turns: random.pick([0, 1, 2, 3] as const), pose: { roll: lean } },
            { state: fixtureState(random, { flickering: 0.3, dead: 0.15 }) },
        );
    }
    for (let car = 0; car < random.integer(0, 2); car++) {
        const position: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
        const yaw = random.range(0, Math.PI * 2);
        if (claimTurned(context, position, [1.05, 2.4], yaw))
            addParkedCar(context, { position, turns: 0, pose: { yaw } }, random);
    }
};

/**
 * Blocks adrift: the buildings have come loose of the street. They stand turned every way across it, some
 * leaning, some sunk to their first floor, one hanging over the way with nothing under it, another upside
 * down. Dashes of the street's middle line lie between them pointing nowhere, and the lamps still burn.
 */
const blocksAdrift: Archetype = {
    zone: 'street',
    label: 'Blocks adrift',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        layTrails(context, [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)], 1.1);
        roadScraps(context);
        for (let attempt = 0; attempt < 16; attempt++) driftBlock(context);
        strayStreetThings(context);
    },
};

/** How far behind a front `height` tall the timbers propping it reach. */
const propReach = (height: number): number => Math.min(2.6, height * 0.25);

/** A house front `width` wide and `height` tall, one brick deep, propped from behind on raking timbers. */
const drawFlat = (context: ChunkContext, [width, height]: Vec2, facing: MaterialKey): void => {
    const { mesh, random } = context;
    mesh.box(facing, [-width / 2, 0, -0.15], [width / 2, height, 0.15]);
    mesh.box('plankOld', [-width / 2, 0, -0.17], [width / 2, height, -0.15]);
    mesh.box('concrete', [-width / 2 - 0.1, height - 0.4, 0.15], [width / 2 + 0.1, height - 0.2, 0.35]);
    frontWindows(context, width, [4.2, height - 0.5], 0.15);
    // A door and a shop window on the ground floor, the door painted on.
    const door = random.range(-width / 2 + 0.8, width / 2 - 1.8);
    addPaintedDoor(context, doorwayOnFace([door, door + 1], [0, 2.3], 0.15), { style: 'panel' }, () =>
        mesh.box('darkPaint', [door, 0, 0.15], [door + 1, 2.3, 0.18]),
    );
    mesh.box(random.chance(0.4) ? 'litWindow' : 'darkWindow', [door + 1.3, 0.6, 0.15], [width / 2 - 0.4, 3, 0.18]);
    const reach = propReach(height);
    for (const x of [-width / 2 + 0.5, 0, width / 2 - 0.5]) {
        const length = Math.hypot(reach, height * 0.7);
        mesh.orientedBox(
            'plankOld',
            [x, height * 0.35, -0.17 - reach / 2],
            [0.12, length, 0.18],
            [Math.atan2(reach, height * 0.7), 0, 0],
        );
    }
};

/** A front standing in a quarter of the chunk about `corner`, facing `hub`, if it finds floor there. */
const standFront = (context: ChunkContext, corner: Vec2, hub: Vec2): void => {
    const { random } = context;
    for (let attempt = 0; attempt < 5; attempt++) {
        const width = random.range(3.5, 6.5);
        const height = random.range(7, 13);
        const reach = propReach(height);
        const position: Vec2 = [corner[0] + random.range(-1.2, 1.2), corner[1] + random.range(-1.2, 1.2)];
        // Facing the middle, more or less, so the timbers behind it reach into the corner.
        const yaw = Math.atan2(hub[0] - position[0], hub[1] - position[1]) + random.range(-0.45, 0.45);
        const middle: Vec2 = [position[0] - (Math.sin(yaw) * reach) / 2, position[1] - (Math.cos(yaw) * reach) / 2];
        if (!claimTurned(context, middle, [width / 2, reach / 2 + 0.3], yaw)) continue;

        const facing = random.pick(cityFacings);
        context.mesh.withFrame({ position, turns: 0, pose: { yaw } }, () => {
            drawFlat(context, [width, height], facing);
            context.addBoxCollider({ x0: -width / 2, z0: -0.2 - reach, x1: width / 2, z1: 0.2 });
        });
        return;
    }
};

/**
 * Fronts with nothing behind: house fronts stand free round the chunk like scenery round an empty stage, each
 * one brick deep and propped from behind on raking timbers, lit windows on the street side and bare boards
 * on the other. They stand askew to one another, and the ways run between and behind them.
 */
const frontsWithNothingBehind: Archetype = {
    zone: 'street',
    label: 'Fronts with nothing behind',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        layTrails(context, hub, 0.9);
        roadScraps(context);
        for (const corner of [
            [4.4, 4.4],
            [size - 4.4, 4.4],
            [4.4, size - 4.4],
            [size - 4.4, size - 4.4],
        ] as Vec2[])
            if (random.chance(0.85)) standFront(context, corner, hub);
        strayStreetThings(context);
    },
};

export const streetFrayingArchetypes = { blocksAdrift, frontsWithNothingBehind } satisfies Record<string, Archetype>;
