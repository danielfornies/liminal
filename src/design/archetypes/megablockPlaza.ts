import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { neonColors } from '../../construction/props/cityProps';
import { addBench } from '../../construction/props/spaProps';
import {
    addFoodStall,
    addLightColumn,
    addSteamVent,
    addWindowRows,
    faceQuad,
    holoColors,
} from '../../construction/props/sprawlProps';
import { rectAround, rectCenter, rectOf } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type ChunkCoordinates, type Side, sides } from '../../types/world';
import { plazaAt } from '../blockPlan';
import type { Archetype } from './archetype';
import {
    addMass,
    adverts,
    alongOfRect,
    bigScreen,
    bladeSigns,
    type Elevation,
    faceOfRect,
    layDecks,
    neonLine,
    plainWindows,
    scatterSigns,
    shopsAlong,
    soffitLamp,
    streetBoards,
    wallElevations,
    wetStreet,
} from './megablockKit';
import { railing } from './megastructureParts';
import { randomTurns, turnsToward } from './recipes';

/** The tower over a plaza: how high it hangs, how high it goes, and how wide the well up its middle is. */
const tower = { foot: 21, top: 62, wellReach: 5.5, rim: 3 } as const;
const deckHeight = 4.3;
/** The pylon a quarter of the tower stands on, and the walkway round it, from the plaza's outer corner. */
const pylon: Vec2 = [3.2, 8.2];
const walkway: Vec2 = [1.4, 10];
const bridge: Vec2 = [4.4, 6];

/**
 * A quarter of a plaza seen from the plaza's own outer corner: `u` and `v` grow towards its middle, which lies
 * at the chunk's far corner whichever quarter it is.
 */
export type Quarter = {
    point: (u: number, v: number) => Vec2;
    rect: (u: Vec2, v: Vec2) => Rect;
    /** The sides that look towards the middle, along `u` and along `v`, and those that look out. */
    inward: [Side, Side];
    outward: [Side, Side];
    first: boolean;
};

/** The quarter of a square two chunks wide that lies `qx` along x and `qz` along z in it, each 0 or 1. */
export const quarterAt = (size: number, [qx, qz]: Vec2): Quarter => {
    const point = (u: number, v: number): Vec2 => [qx ? size - u : u, qz ? size - v : v];
    return {
        point,
        rect: ([u0, u1], [v0, v1]) => {
            const [a, b] = [point(u0, v0), point(u1, v1)];
            return rectOf(a[0], a[1], b[0], b[1]);
        },
        inward: [qx ? 'w' : 'e', qz ? 'n' : 's'],
        outward: [qx ? 'e' : 'w', qz ? 's' : 'n'],
        first: !qx && !qz,
    };
};

/** Which quarter of a square a chunk would be with every square laid out on one grid, where nothing else says so. */
export const quarterOnGrid = ({ x, z }: ChunkCoordinates): Vec2 => [((x % 2) + 2) % 2, ((z % 2) + 2) % 2];

export const quarterOf = ({ size, info }: ChunkContext): Quarter =>
    quarterAt(size, plazaAt(info.worldSeed, info.coordinates)?.quarter ?? quarterOnGrid(info.coordinates));

/** Whether the plaza runs on past `side`, so what is built up to the border there is met from beyond it. */
export const runsOn = (context: ChunkContext, side: Side): boolean => {
    const { worldSeed, coordinates, edges, record } = context.info;
    const { shape, neighbor, level } = edges[side];
    const [dx, dz] = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[side];
    const own = plazaAt(worldSeed, coordinates);
    const next = plazaAt(worldSeed, { x: coordinates.x + dx, z: coordinates.z + dz });
    return (
        shape.kind === 'open' &&
        Math.abs(level) < 0.05 &&
        neighbor.archetype === record.archetype &&
        !!own &&
        own.name === next?.name
    );
};

/** The quarter of the tower over the plaza: its walls going up out of sight, its lit underside and its well. */
const hangTower = (context: ChunkContext, { rect, outward }: Quarter): Elevation[] => {
    const { mesh, random, size } = context;
    const { foot, top, wellReach, rim } = tower;
    const well = size - wellReach;
    const outline = rect([rim, size], [rim, size]);
    const hole = rect([well, size], [well, size]);
    for (const part of [rect([rim, size], [rim, well]), rect([rim, well], [well, size])])
        mesh.level('blockPanel', part, foot, 'down');
    const shown: Elevation[] = [];
    for (const side of outward) {
        const [face, along] = [faceOfRect(outline, side, size), alongOfRect(outline, side)];
        faceQuad(context, 'blockConcrete', face, along, [foot, top], 0);
        plainWindows(context, face, along, [foot + 0.5, top], 0.26);
        neonLine(context, face, [along[0], foot + 0.1], [along[1], foot + 0.1]);
        shown.push({ face, along: [along[0] + 0.5, along[1] - 0.5], height: top, base: foot });
    }
    // The well's walls are the hole's far sides, seen from inside it.
    for (const side of outward) {
        const inner =
            side === 'n' || side === 'w' ? hole[side === 'n' ? 'z0' : 'x0'] : size - hole[side === 's' ? 'z1' : 'x1'];
        const face = { side, depth: inner - 0.12 };
        const along = alongOfRect(hole, side);
        faceQuad(context, 'blockConcrete', face, along, [foot, top], 0);
        plainWindows(context, face, along, [foot + 0.5, top], 0.5);
        neonLine(context, face, [along[0], foot + 0.1], [along[1], foot + 0.1], 'neonCyan');
    }
    // Beams of light across the underside, all running to the well.
    const color = random.pick(neonColors);
    addGlow(context, color, { behavior: { kind: 'pulse', periodSeconds: 9, minimum: 0.45 } }, (slot) => {
        for (const at of [4.6, 6.6, 8.6]) {
            for (const strip of [rect([rim + 0.4, size], [at, at + 0.16]), rect([at, at + 0.16], [rim + 0.4, size])])
                mesh.level(slot, strip, foot - 0.02, 'down');
        }
    });
    const [ux, vz] = [rect([10.6, 12.4], [8.4, 10.2]), rect([8.4, 10.2], [10.6, 12.4])];
    for (const panel of [ux, vz]) {
        mesh.box('blockPanel', [panel.x0, foot - random.range(1, 2.6), panel.z0], [panel.x1, foot, panel.z1], ['top']);
        const [x, z] = rectCenter(panel);
        context.addLight([x, 13, z], { color: 0xbfe6ff, candela: 60, behavior: { kind: 'steady' } });
    }

    return shown;
};

/** The pylon under its quarter of the tower, shops round its foot and round the walkway, screens above. */
const raisePylon = (context: ChunkContext, { rect, inward }: Quarter): Elevation[] => {
    const { random, size } = context;
    const block = rect(pylon, pylon);
    addMass(context, block, tower.foot);
    context.addBoxCollider(block);
    context.placement.reserve(block);
    return sides.map((side) => {
        const [face, along] = [faceOfRect(block, side, size), alongOfRect(block, side)];
        const inner: Vec2 = [along[0] + 0.15, along[1] - 0.15];
        const elevation: Elevation = { face, along: inner, height: tower.foot };
        shopsAlong(context, elevation);
        shopsAlong(context, elevation, deckHeight);
        for (const at of along) neonLine(context, face, [at, 8.6], [at, tower.foot]);
        if (inward.includes(side) || random.chance(0.4))
            bigScreen(context, face, [along[0] + 0.3, along[1] - 0.3], [9, 18.5]);
        else addWindowRows(context, face, inner, { firstFloor: 9, top: tower.foot, lit: 0.3 });
        return elevation;
    });
};

/** The walkway round the pylon, its stair, and its bridges to the walkways of the quarters beside it. */
const hangWalkway = (context: ChunkContext, quarter: Quarter): void => {
    const { size } = context;
    const { rect, point, inward } = quarter;
    const [outer, inner] = [walkway, pylon];
    const reach = inward.map((side) => runsOn(context, side));
    const decks = [
        rect(outer, [outer[0], inner[0]]),
        rect(outer, [inner[1], outer[1]]),
        rect([outer[0], inner[0]], inner),
        rect([inner[1], outer[1]], inner),
        rect([outer[1], reach[0] ? size : outer[1] + 1.6], bridge),
        ...(reach[1] ? [rect(bridge, [outer[1], size])] : []),
    ];
    const head = bridge[1];
    const joins = [
        rect(inner, inner),
        rect([outer[1] + 0.1, outer[1] + 1.5], [head, head + 0.2]),
        ...(reach[0] ? [rect([size, size + 1], bridge)] : []),
        ...(reach[1] ? [rect(bridge, [size, size + 1])] : []),
    ];
    layDecks(context, deckHeight, decks, joins);
    const [start, end] = [point(outer[1] + 0.8, head + flightLength(deckHeight)), point(outer[1] + 0.8, head)];
    addFlight(context, {
        start,
        heading: Math.atan2(end[1] - start[1], end[0] - start[0]),
        width: 1.4,
        from: 0,
        to: deckHeight,
        material: 'blockConcrete',
        sideMaterial: 'metalDark',
        support: { kind: 'floating' },
        left: railing,
        right: railing,
    });
    for (const [u, v] of [
        [2.3, 5.7],
        [9.1, 5.7],
        [5.7, 2.3],
        [5.7, 9.1],
    ] as Vec2[])
        soffitLamp(context, point(u, v), deckHeight - 0.32);
};

/** A quarter of the round steps at the middle of the plaza, `radius` across to its rim. */
const layDais = (context: ChunkContext, { point }: Quarter): void => {
    const { mesh, size } = context;
    const radii = [4.6, 3.9, 3.2];
    radii.forEach((radius, step) => {
        const arc = Array.from({ length: 9 }, (_, index): Vec2 => {
            const angle = (index / 8) * (Math.PI / 2);
            return point(size - Math.cos(angle) * radius, size - Math.sin(angle) * radius);
        });
        const outline = [...arc, point(size, size)];
        const top = (step + 1) * 0.16;
        mesh.prism('blockPaving', outline, [0, top], { sides: 'blockConcrete', hidden: ['bottom'] });
        context.addFloorPolygon(outline.map(([x, z]): Vec3 => [x, top, z]));
        addGlow(context, step === 1 ? 'neonPink' : 'neonCyan', { behavior: { kind: 'steady' } }, (slot) => {
            for (let index = 0; index + 1 < arc.length; index++) {
                const [a, b] = [arc[index], arc[index + 1]];
                mesh.tube(slot, [a[0], top - 0.05, a[1]], [b[0], top - 0.05, b[1]], 0.03, 4);
            }
        });
    });
    const far = point(size, size);
    const near = point(size - 4.8, size - 4.8);
    context.placement.reserve(rectOf(near[0], near[1], far[0], far[1]));
};

/** The hologram over the middle of the plaza: hoops of light one over another, each burning in its turn. */
const raiseHologram = (context: ChunkContext, { point }: Quarter): void => {
    const { mesh, random, size } = context;
    const [x, z] = point(size, size);
    const hoops = 9;
    const colors = random.shuffle([...holoColors]);
    for (let hoop = 0; hoop < hoops; hoop++) {
        const share = hoop / (hoops - 1);
        const [height, radius] = [3.6 + share * 11, 0.7 + Math.sin(share * Math.PI) * 1.9];
        const behavior = { kind: 'pulse', periodSeconds: 5, minimum: 0.12 } as const;
        const lean = (hoop % 2 ? 0.16 : -0.16) * radius;
        addGlow(context, colors[hoop % 3], { behavior: hoop % 3 ? behavior : { kind: 'steady' } }, (slot) => {
            const at = (index: number): Vec3 => {
                const angle = (index / 20) * Math.PI * 2;
                return [x + Math.cos(angle) * radius, height + Math.sin(angle) * lean, z + Math.sin(angle) * radius];
            };
            for (let index = 0; index < 20; index++) mesh.tube(slot, at(index), at(index + 1), 0.045, 4);
        });
    }
    addGlow(context, 'holoCyan', { behavior: { kind: 'buzz' } }, (slot) =>
        mesh.cylinder(slot, [x, z], 0.06, [0.5, 15.4], { segments: 6 }),
    );
    context.addLight([...point(size - 0.5, size - 0.5)].toSpliced(1, 0, 5) as Vec3, {
        color: 0x4fd8ff,
        candela: 70,
        behavior: { kind: 'steady' },
    });
};

/** Stalls, benches, columns of light and vents over the open paving. */
const furnish = (context: ChunkContext, { point }: Quarter): void => {
    const { random, size } = context;
    const spot = (half: number): Vec2 | undefined => {
        for (let attempt = 0; attempt < 12; attempt++) {
            const at: Vec2 = [random.range(1.6, size - 1.6), random.range(1.6, size - 1.6)];
            if (context.placement.claim(rectAround(at, half))) return at;
        }
        return undefined;
    };
    const middle = point(size, size);
    if (random.chance(0.7)) {
        const at = spot(2);
        if (at) addFoodStall(context, { position: at, turns: randomTurns(random) }, random.integer(2, 4));
    }
    const column = spot(0.8);
    if (column) addLightColumn(context, column, random.pick(holoColors), random.range(3, 5));
    for (let bench = 0; bench < 2; bench++) {
        const at = spot(1.1);
        if (at) addBench(context, { position: at, turns: turnsToward([middle[0] - at[0], middle[1] - at[1]]) }, 2);
    }
    const vent = spot(0.7);
    if (vent) addSteamVent(context, vent);
};

/**
 * A quarter of a great plaza, 32 metres across, under a tower that hangs over all of it on four pylons with
 * a well up its middle to the sky. Screens as high as houses burn on the pylons, a walkway of shops runs
 * round each and bridges join them, and a hologram stands over the round steps in the middle.
 */
const towerPlaza: Archetype = {
    zone: 'megablock',
    label: 'Tower plaza',
    weight: 6,
    blockPlace: 'plaza',
    takesStairs: false,
    build: (context) => {
        const { random } = context;
        const quarter = quarterOf(context);
        const above = hangTower(context, quarter);
        const faces = raisePylon(context, quarter);
        hangWalkway(context, quarter);
        layDais(context, quarter);
        if (quarter.first) raiseHologram(context, quarter);

        for (const { face, along } of above) bigScreen(context, face, [along[0] + 1, along[0] + 7], [26, 38]);
        const walls = sides.flatMap((side) => wallElevations(context, side));
        scatterSigns(context, walls, random.integer(4, 7), [4.8, 16]);
        bladeSigns(context, walls, random.integer(2, 4));
        scatterSigns(context, faces, 3, [8.6, 20]);
        streetBoards(context, walls, random.integer(3, 5), 24);
        adverts(context, walls, 2);
        furnish(context, quarter);
        wetStreet(context, 0, random.integer(5, 8));
    },
};

export const megablockPlaza = { towerPlaza } satisfies Record<string, Archetype>;
