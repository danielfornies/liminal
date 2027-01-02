import { Matrix4 } from 'three';
import { type DepotCar, depotConfig } from '../../design/metroDepots';
import type { WearState } from '../../design/wear';
import { graffitiPieces, graffitiStencils, graffitiTags } from '../../materials/wallSheets';
import type { SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { sheetPiece } from '../elements/hangingParts';
import { addGlow, behaviorOf, type FixtureState } from '../elements/lighting';
import { addSlab } from '../elements/organic';
import { addFlight, stepCount } from '../elements/stairs';
import { benches, type CarForm, carLooks, carName, carSkin, metroCar } from './metroCar';

/**
 * What a depot of the metro is made of (`design/archetypes/metroDepot.ts`). Everything is in the frame of the shed: its tracks along z,
 * their tops level with the floor, and the middle of the room at 0.
 */

const reach = 8;
/** How high a shed is, and how deep the beams across it are. */
export const shed = { high: 6.1, beam: 0.62, bays: [-6, -2, 2, 6] } as const;

/** The beams over a shed, the piers that carry them on the sides that `areWalls`, and the pipes that run along under them. */
export const frameShed = (context: ChunkContext, areWalls: [boolean, boolean], order: number): void => {
    const { mesh } = context;
    const low = shed.high - shed.beam;
    for (const z of shed.bays) {
        mesh.box('panelConcrete', [-reach, low, z - 0.2], [reach, shed.high, z + 0.2], ['top']);
        for (const [index, isWall] of areWalls.entries()) {
            const side = (index ? 1 : -1) * order;
            if (!isWall) continue;

            const [x0, x1] = [side * reach, side * (reach - 0.3)];
            mesh.box('panelConcrete', [Math.min(x0, x1), 0, z - 0.25], [Math.max(x0, x1), low, z + 0.25]);
            context.addBoxCollider({ x0: Math.min(x0, x1), z0: z - 0.25, x1: Math.max(x0, x1), z1: z + 0.25 });
        }
    }
    const duct = order * (reach - 0.75);
    mesh.tube('metalPaint', [duct, low - 0.34, -reach], [duct, low - 0.34, reach], 0.27, 18);
    for (const z of [-7, -3, 1, 5])
        mesh.tube('metalPaint', [duct, low - 0.34, z - 0.03], [duct, low - 0.34, z + 0.03], 0.295, 18, true);
    for (const [x, y, thick] of [
        [-order * (reach - 0.5), low - 0.16, 0.055],
        [-order * (reach - 0.68), low - 0.14, 0.035],
        [-order * (reach - 0.82), low - 0.13, 0.025],
    ])
        mesh.tube('metalDark', [x, y, -reach], [x, y, reach], thick, 9);
    for (const x of [-depotConfig.apart, 0, depotConfig.apart]) {
        mesh.box('metalDark', [x - 0.16, low - 0.1, -reach], [x + 0.16, low - 0.08, reach]);
        for (const side of [-0.16, 0.15])
            mesh.box('metalDark', [x + side, low - 0.1, -reach], [x + side + 0.01, low - 0.02, reach]);
        for (const cable of [-0.1, -0.03, 0.05, 0.11])
            mesh.tube('rubber', [x + cable, low - 0.06, -reach], [x + cable, low - 0.06, reach], 0.02, 6);
    }
};

/** The long lamps hung over the ways between the tracks. */
export const addDepotLamps = (context: ChunkContext, next: () => FixtureState): void => {
    const { mesh } = context;
    const y = 4.35;
    for (const x of [-7.1, -depotConfig.apart / 2, depotConfig.apart / 2, 7.1]) {
        mesh.box('metalPaint', [x - 0.03, y + 0.06, -reach], [x + 0.03, y + 0.11, reach]);
        for (const z of shed.bays) mesh.tube('metalDark', [x, y + 0.1, z], [x, shed.high - shed.beam, z], 0.008, 5);
        for (const z of [-4, 4]) {
            const state = next();
            mesh.box('metalPaint', [x - 0.09, y + 0.02, z - 0.78], [x + 0.09, y + 0.07, z + 0.78]);
            const [from, to]: [Vec3, Vec3] = [
                [x, y, z - 0.74],
                [x, y, z + 0.74],
            ];
            if (state === 'dead') mesh.tube('screen', from, to, 0.02, 8);
            else
                addGlow(
                    context,
                    'tube',
                    { behavior: behaviorOf(state), lightPosition: [x, y - 0.15, z], candela: 6.5 },
                    (slot) => mesh.tube(slot, from, to, 0.02, 8),
                );
        }
    }
};

const pit = { half: 0.56, deep: 1.35 } as const;

/**
 * A track let into the floor, its rails worn bright, with a yellow line either side as near as anyone should stand. Where it `isPit`,
 * the floor between the rails is a grating, and under it is the pit that trains are mended from, with its own lamps.
 */
export const addDepotTrack = (
    context: ChunkContext,
    x: number,
    { isPit, isDark }: { isPit: boolean; isDark: boolean },
): void => {
    const { mesh, random } = context;
    for (const side of [-1, 1]) {
        const rail = x + side * metroCar.rails;
        mesh.box('metalDark', [rail - 0.075, -0.05, -reach], [rail + 0.075, 0.003, reach], ['bottom']);
        mesh.box('railBright', [rail - 0.034, 0, -reach], [rail + 0.034, 0.012, reach], ['bottom']);
        const line = x + side * 1.66;
        mesh.level('paintYellow', { x0: line - 0.05, z0: -reach, x1: line + 0.05, z1: reach }, 0.011);
    }
    if (!isPit) return;

    const hole = { x0: x - pit.half, z0: -reach, x1: x + pit.half, z1: reach };
    context.floorHoles.push(mesh.toChunkRect(hole));
    context.addFloorRegion(hole, 0);
    const { half, deep } = pit;
    mesh.level('grimeConcrete', hole, -deep);
    for (const side of [-1, 1]) {
        const wall = x + side * half;
        mesh.quad(
            'grimeTile',
            [
                [wall, -deep, -reach],
                [wall, -deep, reach],
                [wall, 0, reach],
                [wall, 0, -reach],
            ],
            [-side, 0, 0],
        );
        for (const z of [-4, 4]) {
            const isDead = isDark || random.chance(0.45);
            const [x0, x1] = [wall, wall - side * 0.05];
            const draw = (slot: Parameters<typeof mesh.box>[0]): void =>
                mesh.box(slot, [Math.min(x0, x1), -0.62, z - 0.5], [Math.max(x0, x1), -0.5, z + 0.5]);
            if (isDead) draw('screen');
            else addGlow(context, 'tube', { lightPosition: [x, -0.5, z], candela: 1.5 }, draw);
        }
    }
    for (let z = -reach + 0.06; z < reach; z += 0.125)
        mesh.box('grating', [x - half, -0.035, z - 0.007], [x + half, -0.004, z + 0.007], ['bottom']);
    for (const bar of [-half + 0.015, -0.28, 0, 0.28, half - 0.015])
        mesh.box('grating', [x + bar - 0.012, -0.045, -reach], [x + bar + 0.012, 0, reach], ['bottom']);
};

/** The odds in a car so far gone that each length of its side between two doors has been painted from its foot to its roof, and that it has been signed. */
const carPaint: Record<WearState, { pieces: number; tags: number }> = {
    kept: { pieces: 0, tags: 0 },
    tired: { pieces: 0, tags: 0.25 },
    left: { pieces: 0.6, tags: 0.6 },
    wrecked: { pieces: 0.96, tags: 0.9 },
};

/** What has been sprayed over the sides of a car at `x`, its panes and all, and over the walls inside one that stands `open`. */
const sprayCar = (
    context: ChunkContext,
    x: number,
    { wear, open, random }: { wear: WearState; open: CarForm['open']; random: SeededRandom },
): void => {
    const { mesh } = context;
    const { pieces, tags } = carPaint[wear];
    const spray = (side: number, out: number, z: number, high: number, draw: () => void): void =>
        mesh.withFrame({ position: [x + side * out, z], turns: side > 0 ? 1 : 3 }, draw, high);
    const sign = (side: number, out: number, z: number, high: number): void => {
        const size = random.range(0.45, 0.85);
        const cell = random.pick([...graffitiTags, ...graffitiStencils]);
        spray(side, out, z, high, () =>
            sheetPiece(context, 'graffiti', cell, [size, size], { askew: random.range(-0.15, 0.15) }),
        );
    };
    const isOpen = open.some((door) => door !== undefined);
    for (const side of [-1, 1]) {
        for (const bay of [-2.5, 2.5]) {
            if (random.chance(pieces)) {
                const wide = random.range(2.7, 3.5);
                spray(side, metroCar.wide + 0.02, bay, 0.95, () =>
                    sheetPiece(context, 'graffiti', random.pick(graffitiPieces), [wide, wide / 2]),
                );
            }
            if (random.chance(tags)) sign(side, metroCar.wide + 0.02, bay + random.range(-1.2, 1.2), 0.98);
        }
        for (const end of [-6.5, 6.5]) if (random.chance(tags * 0.7)) sign(side, metroCar.wide + 0.02, end, 1);
        // Inside, over the backs of the seats and on the panels between the windows.
        if (isOpen)
            for (const z of [-3.5, -1.5, 1.5, 3.5])
                if (random.chance(tags * 0.6)) sign(-side, -1.17, z, metroCar.floor + random.range(0.5, 1.2));
    }
};

/**
 * A car of a train left on the track at `x`. Where one of its doors stands `open` on either side it can be walked into, and where it
 * `isThrough` too the ways to the cars it is joined to do, so that the whole train can be walked through.
 */
export const addDepotCar = (
    context: ChunkContext,
    x: number,
    {
        isJoined,
        open,
        isThrough,
        isLit,
        wear,
        random,
    }: Pick<DepotCar, 'isJoined' | 'isLit'> & {
        open: CarForm['open'];
        isThrough: boolean;
        wear: WearState;
        random: SeededRandom;
    },
): void => {
    const { mesh } = context;
    const { half, floor, doorHalf, gangway } = metroCar;
    const isOpen = open.some((door) => door !== undefined);
    const through = isJoined.map((joined) => joined && isOpen && isThrough) as [boolean, boolean];
    const ends = isJoined.map((joined) => (joined ? 'gangway' : 'cab')) as unknown as CarForm['ends'];
    const look = random.integer(0, carLooks - 1);
    const form: CarForm = { ends, open, through, wear, look };
    carSkin(form).drawIn(mesh, `metroCar:${carName(form)}`, new Matrix4().makeTranslation(x, 0, 0));
    sprayCar(context, x, { wear, open, random });

    const solid = (across: Vec2, along: Vec2, [bottom, top]: Vec2): void =>
        context.addBoxCollider(
            {
                x0: x + Math.min(...across),
                z0: Math.min(...along),
                x1: x + Math.max(...across),
                z1: Math.max(...along),
            },
            { bottom, top },
        );
    solid([-1.3, 1.3], [-half, half], [0.2, floor - 0.02]);
    for (const [index, side] of [-1, 1].entries()) {
        const wall: Vec2 = [side * 1.27, side * 1.38];
        const door = open[index];
        if (door !== undefined) {
            solid(wall, [-half, door - doorHalf], [floor - 0.05, 3.4]);
            solid(wall, [door + doorHalf, half], [floor - 0.05, 3.4]);
            const sill = [x + side * 1.2, x + side * 1.46];
            context.addFloorRegion(
                { x0: Math.min(...sill), z0: door - doorHalf, x1: Math.max(...sill), z1: door + doorHalf },
                floor,
            );
        } else solid(wall, [-half, half], [floor - 0.05, 3.4]);
    }
    for (const [index, way] of [-1, 1].entries()) {
        const plate: Vec2 = [way * (half - 0.07), way * (half + 0.02)];
        if (through[index]) {
            solid([-1.3, -gangway.half], plate, [floor - 0.05, 3.4]);
            solid([gangway.half, 1.3], plate, [floor - 0.05, 3.4]);
            for (const side of [-1, 1])
                solid(
                    [side * gangway.half, side * (gangway.half + 0.12)],
                    [way * half, way * reach],
                    [floor - 0.1, 3.2],
                );
            solid([-gangway.half, gangway.half], [way * half, way * reach], [floor - 0.1, floor - 0.02]);
            context.addFloorRegion(
                {
                    x0: x - gangway.half,
                    z0: way < 0 ? -reach : half - 0.1,
                    x1: x + gangway.half,
                    z1: way < 0 ? 0.1 - half : reach,
                },
                floor,
            );
            context.addRaisedWay([x - 0.62, way * reach], [x + 0.62, way * reach], floor);
        } else solid([-1.3, 1.3], [way * (half - 0.07), way * (isJoined[index] ? reach : half + 0.3)], [0.4, 3.4]);
        // Somebody left its tail lamps on.
        if (!isJoined[index] && isLit)
            for (const side of [-1, 1])
                addGlow(
                    context,
                    'signalRed',
                    { lightPosition: [x + side * 0.6, 1.42, way * (half + 0.2)], candela: 0.7 },
                    (slot) => mesh.sphere(slot, [x + side * 0.6, 1.42, way * (half + 0.035)], 0.045, 10),
                );
    }
    if (!isOpen) return;

    context.addFloorRegion({ x0: x - 1.27, z0: -half, x1: x + 1.27, z1: half }, floor);
    for (const side of [-1, 1]) {
        for (const [index, [from, to]] of benches.entries()) {
            const isCab = (index === 0 && !isJoined[0]) || (index === 3 && !isJoined[1]);
            if (!isCab) solid([side * 0.86, side * 1.29], [from - 0.05, to + 0.05], [floor, floor + 0.9]);
        }
    }
    for (const [index, way] of [-1, 1].entries())
        if (!isJoined[index]) solid([-1.3, 1.3], [way * (half - 1.57), way * (half - 1.49)], [floor, 3.4]);
    for (const strip of [-0.32, 0.32]) {
        const [from, to]: [Vec3, Vec3] = [
            [x + strip - 0.05, metroCar.ceiling - 0.055, -5.9],
            [x + strip + 0.05, metroCar.ceiling - 0.03, 5.9],
        ];
        mesh.box(isLit ? 'trainStrip' : 'trainLining', from, to, ['top']);
    }
    // The light of strips as long as the car comes from everywhere at once, and throws no shadow.
    if (isLit)
        for (const z of [-3.6, 3.6])
            context.addLight([x, 2.3, z], { color: 0xfff0d6, candela: 2.4, behavior: steadyLight, fill: true });
};

/** The way between two tracks, or between one and the wall: where across the shed the cars beside it begin that stand open, and by which door. */
type Gangplank = { from: number; to: number; door: number; rails: readonly [boolean, boolean] };

/** How far out from its door a staging comes where no open car stands across from it, and how far along it lies to either side with its steps. */
const staging = { side: 1.4, wide: 0.98, deep: 0.68, tread: 0.25, reach: 2.3 } as const;

/**
 * Which door of each car that `isOpen` stands open on either side, track by track: the one in the middle, but towards a wall with a way out
 * in it the first that leaves that free. `isFree` says whether a stretch along the wall at either side of the shed is.
 */
export const openDoorsOf = (
    isOpen: readonly boolean[],
    isFree: (side: 0 | 1, along: Vec2) => boolean,
): CarForm['open'][] => {
    const byWall = (side: 0 | 1): number =>
        [0, -5, 5].find((door) => isFree(side, [door - staging.reach, door + staging.reach])) ?? 0;
    return isOpen.map((open, track) =>
        open ? [track === 0 ? byWall(0) : 0, track === isOpen.length - 1 ? byWall(1) : 0] : [undefined, undefined],
    );
};

/**
 * The steel stagings by the doors of the cars that stand `open`, track by track: a landing level with their floors and steps up to it from
 * both ends, so that whoever walks along between two trains goes up and over. Between an open car and one that is shut it leaves room to
 * go by.
 */
export const addStagings = (context: ChunkContext, open: readonly CarForm['open'][]): void => {
    const { side, wide } = staging;
    const middles = open.map((_, track) => (track - 1) * depotConfig.apart);
    for (let way = 0; way <= open.length; way++) {
        const [before, after] = [open[way - 1]?.[1], open[way]?.[0]];
        const door = before ?? after;
        if (door === undefined) continue;

        const from = before === undefined ? middles[way] - side - wide : middles[way - 1] + side;
        const to = after === undefined ? middles[way - 1] + side + wide : middles[way] - side;
        // A rail along the side with no car to it.
        addStaging(context, { from, to, door, rails: [before === undefined, after === undefined] });
    }
};

const addStaging = (context: ChunkContext, { from, to, door, rails }: Gangplank): void => {
    const { floor } = metroCar;
    const { deep, tread } = staging;
    const run = stepCount(floor) * tread;
    const rail = { style: 'railing', material: 'plasticYellow', height: 0.95 } as const;
    for (const end of [-1, 1] as const)
        addFlight(context, {
            start: [(from + to) / 2, door + end * (deep + run)],
            heading: (-end * Math.PI) / 2,
            width: to - from,
            from: 0,
            to: floor,
            tread,
            material: 'grating',
            sideMaterial: 'metalPaint',
            support: { kind: 'floating' },
            left: rails[end > 0 ? 1 : 0] ? rail : false,
            right: rails[end > 0 ? 0 : 1] ? rail : false,
        });
    addSlab(
        context,
        [
            [from, door - deep],
            [from, door + deep],
            [to, door + deep],
            [to, door - deep],
        ],
        floor,
        {
            thickness: 0.06,
            material: 'grating',
            openEdges: [1, 3, ...(rails[0] ? [] : [0]), ...(rails[1] ? [] : [2])],
            guard: rail,
        },
    );
    for (const z of [door - deep + 0.05, door + deep - 0.05])
        for (const x of [from + 0.05, to - 0.05])
            context.mesh.tube('plasticYellow', [x, 0, z], [x, floor - 0.05, z], 0.022, 7);
};

/** Pairs of wheels off their trucks, left standing on a track one behind another. */
export const addWheelSets = (context: ChunkContext, x: number, count: number): void => {
    const { mesh, random } = context;
    const radius = 0.42;
    let z = random.range(-6, 1);
    for (let index = 0; index < count; index++, z += random.range(1, 1.25)) {
        mesh.tube('railIron', [x - 0.95, radius, z], [x + 0.95, radius, z], 0.07, 12, true);
        for (const side of [-1, 1]) {
            const at = x + side * metroCar.rails;
            mesh.tube('railIron', [at - side * 0.05, radius, z], [at + side * 0.065, radius, z], radius, 30, true);
            mesh.tube(
                'railIron',
                [at - side * 0.08, radius, z],
                [at - side * 0.05, radius, z],
                radius + 0.03,
                30,
                true,
            );
            mesh.tube('railBright', [at - side * 0.045, radius, z], [at + side * 0.06, radius, z], radius + 0.002, 30);
            mesh.box(
                'metalDark',
                [x + side * 0.95 - 0.1, radius - 0.14, z - 0.15],
                [x + side * 0.95 + 0.1, radius + 0.14, z + 0.15],
            );
        }
        mesh.orientedBox('minePlank', [x + metroCar.rails, 0.06, z + radius * 0.8], [0.16, 0.13, 0.2], [0.4, 0, 0]);
        context.addBoxCollider({ x0: x - 1.05, z0: z - 0.42, x1: x + 1.05, z1: z + 0.42 }, { bottom: 0, top: 0.85 });
    }
};

/** A signal hardly higher than a knee, for whoever moves the trains about: two lamps one over the other, the red one lit, or neither. */
export const addDwarfSignal = (
    context: ChunkContext,
    [x, z]: Vec2,
    { towards, isLit }: { towards: 1 | -1; isLit: boolean },
): void => {
    const { mesh } = context;
    mesh.box('panelConcrete', [x - 0.14, 0, z - 0.14], [x + 0.14, 0.08, z + 0.14]);
    mesh.box('metalDark', [x - 0.11, 0.08, z - 0.09], [x + 0.11, 0.56, z + 0.09]);
    const face = z + towards * 0.1;
    for (const [y, isRed] of [
        [0.43, true],
        [0.22, false],
    ] as const) {
        mesh.tube('metalDark', [x, y, face - towards * 0.02], [x, y, face + towards * 0.07], 0.085, 16);
        const draw = (slot: Parameters<typeof mesh.sphere>[0]): void => mesh.sphere(slot, [x, y, face], 0.06, 12);
        if (isRed && isLit)
            addGlow(context, 'signalRed', { lightPosition: [x, y, face + towards * 0.25], candela: 1.1 }, draw);
        else draw('screen');
    }
    context.addCircleCollider([x, z], 0.16, { bottom: 0, top: 0.6 });
};

/** Where a track ends: a beam across it on two raking legs, and a red lamp on top. */
export const addBufferStop = (context: ChunkContext, [x, z]: Vec2, towards: 1 | -1): void => {
    const { mesh } = context;
    for (const side of [-1, 1]) {
        const at = x + side * metroCar.rails;
        mesh.box(
            'railIron',
            [at - 0.06, 0, Math.min(z, z + towards * 0.14)],
            [at + 0.06, 1.15, Math.max(z, z + towards * 0.14)],
        );
        mesh.tube('railIron', [at, 1, z + towards * 0.1], [at, 0.05, z + towards * 1.2], 0.055, 8);
    }
    mesh.box('plasticRed', [x - 1.15, 0.82, z - 0.09], [x + 1.15, 1.12, z + 0.09]);
    for (const at of [-0.75, 0, 0.75])
        mesh.box('plasticWhite', [x + at - 0.17, 0.82, z - 0.094], [x + at + 0.17, 1.12, z + 0.094]);
    addGlow(context, 'signalRed', { lightPosition: [x, 1.4, z - towards * 0.2], candela: 1.4 }, (slot) =>
        mesh.sphere(slot, [x, 1.22, z], 0.07, 12),
    );
    context.addBoxCollider({ x0: x - 1.15, z0: z - 0.15, x1: x + 1.15, z1: z + 0.15 }, { bottom: 0, top: 1.3 });
};

/** The great door a track runs out under, down and shut, in the wall at `towards`. */
export const addShedDoor = (context: ChunkContext, [x, z]: Vec2, towards: 1 | -1): void => {
    const { mesh } = context;
    const [half, high] = [1.85, 4.15];
    const inward = -towards;
    const layer = (near: number, far: number): Vec2 => [
        Math.min(z + inward * near, z + inward * far),
        Math.max(z + inward * near, z + inward * far),
    ];
    const [a, b] = layer(0.01, 0.07);
    mesh.box('shutterSteel', [x - half, 0.02, a], [x + half, high, b]);
    mesh.box('rubber', [x - half, 0, a], [x + half, 0.06, b]);
    const [c, d] = layer(0, 0.16);
    for (const side of [-1, 1]) {
        const at = x + side * (half + 0.06);
        mesh.box('metalDark', [at - 0.08, 0, c], [at + 0.08, high + 0.1, d]);
    }
    const [e, f] = layer(0, 0.42);
    mesh.box('metalPaint', [x - half - 0.14, high, e], [x + half + 0.14, high + 0.46, f]);
};
