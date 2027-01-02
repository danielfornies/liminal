import { type BufferGeometry, Matrix4 } from 'three';
import type { Stand } from '../../../design/airportHalls';
import { type WearState, wearConfig, wearStateOf } from '../../../design/wear';
import { worldConfig } from '../../../design/worldConfig';
import type { MaterialKey } from '../../../materials/materialCatalog';
import { clamp } from '../../../shared/math';
import type { ChunkInfo } from '../../../types/chunk';
import type { PropPlacement, Rect, Vec2 } from '../../../types/geometry';
import { flickeringLight, steadyLight } from '../../../types/lights';
import type { Mood } from '../../../types/moods';
import type { ChunkContext } from '../../ChunkContext';
import type { MeshBatcher } from '../../MeshBatcher';
import { type Facets, type Skin, shapeOf } from '../../Skin';
import { addAirstairs } from '../airstairs';
import { addFigure } from '../figures';
import { addSkybridge, drawSkybridge } from '../skybridge';
import { cabin, cabinHalfAt, cabinSkin, lightedBays } from './cabin';
import { doorways, type JetlinerGrain, jetlinerSkin } from './draw';
import { jetliner } from './form';

/**
 * An airliner as it stands on its stand, three rooms by three (`standOf` in `design/airportHalls.ts`). Each room draws the part of it that
 * lies there, and stops a body where that part does, so the nine of them together are one plane. The skybridge runs to it through the two by
 * its nose. All measures here are from the middle of
 * the stand, the nose towards −z.
 */

const size = worldConfig.chunkSize;

/** How far its nose lies before the middle of its stand: a few metres short of the glass. */
export const noseBefore = 18.4;

/** How a chunk's own frame is moved and turned to lie as its stand does. */
export const standPlacement = ({ coordinates }: ChunkInfo, { middle, turns }: Stand): PropPlacement => ({
    position: [(middle.x - coordinates.x + 0.5) * size, (middle.z - coordinates.z + 0.5) * size],
    turns,
});

/** The ground a room of a stand covers. */
const groundOf = ([over, back]: Vec2): Rect => ({
    x0: (over - 0.5) * size,
    z0: (back - 0.5) * size,
    x1: (over + 0.5) * size,
    z1: (back + 0.5) * size,
});

/** What of `rect` lies in a room of the stand, if any does. */
export const withinCell = (rect: Rect, cell: Vec2): Rect | undefined => {
    const ground = groundOf(cell);
    const kept = {
        x0: Math.max(rect.x0, ground.x0),
        z0: Math.max(rect.z0, ground.z0),
        x1: Math.min(rect.x1, ground.x1),
        z1: Math.min(rect.z1, ground.z1),
    };
    return kept.x1 - kept.x0 > 0.02 && kept.z1 - kept.z0 > 0.02 ? kept : undefined;
};

type Shapes = ReadonlyMap<MaterialKey, BufferGeometry>;
const shapes = new Map<string, Shapes>();

/** What `skin` holds, shared out over the rooms of the stand, each triangle in the one its middle lies in, and kept under `name`. */
const shapesIn = (name: string, skin: () => Skin, cell: Vec2): Shapes => {
    const nameOf = (room: readonly number[]): string => `${name}:${room.join()}`;
    const known = shapes.get(nameOf(cell));
    if (known) return known;

    const shares = new Map<string, Map<MaterialKey, Facets>>();
    for (const over of [-1, 0, 1]) for (const back of [-1, 0, 1]) shares.set(nameOf([over, back]), new Map());
    for (const [material, { positions, normals }] of skin().parts)
        for (let start = 0; start < positions.length; start += 9) {
            const middleOf = (axis: number): number =>
                (positions[start + axis] + positions[start + 3 + axis] + positions[start + 6 + axis]) / 3;
            const [over, back] = [middleOf(0), middleOf(2) - noseBefore].map(
                (at) => clamp(Math.round(at / size), -1, 1) + 0,
            );
            const share = shares.get(nameOf([over, back]));
            const part = share?.get(material) ?? { positions: [], normals: [] };
            share?.set(material, part);
            for (let corner = start; corner < start + 9; corner++) {
                part.positions.push(positions[corner] - (corner % 3 === 2 ? noseBefore : 0));
                part.normals.push(normals[corner]);
            }
        }
    for (const [room, share] of shares)
        shapes.set(room, new Map([...share].map(([material, facets]) => [material, shapeOf(facets)])));
    return shapes.get(nameOf(cell)) ?? new Map();
};

const unmoved = new Matrix4();

const drawShare = (mesh: MeshBatcher, name: string, skin: () => Skin, cell: Vec2): void =>
    mesh.withoutRefinement(() => {
        for (const [material, shape] of shapesIn(name, skin, cell))
            mesh.prepared(material, `jetliner:${name}:${cell.join()}:${material}`, () => shape.clone(), unmoved);
    });

/** Draws the part of the airliner that lies in one room of its stand, inside the stand's own frame. */
export const drawJetliner = (mesh: MeshBatcher, cell: Vec2, grain: JetlinerGrain): void => {
    drawShare(mesh, grain, () => jetlinerSkin(grain), cell);
    if (grain === 'far')
        mesh.withoutRefinement(() => drawSkybridge({ mesh, within: (rect) => withinCell(rect, cell) }, bridge, false));
};

/** How far from the middle the bridge ends, clear of the door where it has swung back along the body. */
const sill = 2.36;

/** The middle of the door, which the bridge runs to. */
const bridge = { middle: jetliner.door.from + jetliner.door.wide / 2 - noseBefore } as const;

/** Each of `ends` with the one after it. */
const pairs = (ends: readonly number[]): Vec2[] => ends.slice(1).map((end, index) => [ends[index], end]);

type Solid = { across: Vec2; along: Vec2; high: Vec2 };

/** A stretch of the cabin's side from `from` to `to`, where the body is as wide as it is halfway along that. */
const sideOf = (way: number, [from, to]: Vec2): Solid => {
    const half = cabinHalfAt((from + to) / 2, jetliner.floor + 1) - 0.02;
    return { across: way > 0 ? [half, half + 0.18] : [-half - 0.18, -half], along: [from, to], high: [1.76, 5.9] };
};

/** The sides of the cabin, drawing in towards the tail, with its two open doors left out. */
const sideSolids = (): Solid[] => {
    const { door, backDoor } = jetliner;
    const ends = [24, 27, 28.6, backDoor.from];
    const right: Vec2[] = [[cabin.from, ends[0]], ...pairs([...ends, cabin.to])];
    const left: Vec2[] = [
        [cabin.from, door.from],
        [door.from + door.wide, ends[0]],
        ...pairs(ends),
        [backDoor.from + backDoor.wide, cabin.to],
    ];
    return [...right.map((stretch) => sideOf(1, stretch)), ...left.map((stretch) => sideOf(-1, stretch))];
};

/** What of it stops a body: each from where to where along and across it, and from how high to how high. */
const solids: readonly Solid[] = [
    { across: [-1.75, 1.75], along: [0.5, cabin.from], high: [1.76, 5.9] },
    { across: [-1.95, 1.95], along: [cabin.from, 10.5], high: [1.76, jetliner.floor - 0.02] },
    { across: [-2.1, 2.1], along: [10.5, 22.4], high: [1.32, jetliner.floor - 0.02] },
    { across: [-1.9, 1.9], along: [22.4, 27], high: [1.8, jetliner.floor - 0.02] },
    { across: [-1.6, 1.6], along: [27, cabin.to], high: [2.1, jetliner.floor - 0.02] },
    { across: [-1.6, 1.6], along: [cabin.to - 0.1, 34], high: [2.6, 5.9] },
    ...sideSolids(),
    { across: [0.6, 1.9], along: [cabin.galley[0], cabin.galley[1]], high: [jetliner.floor, 5.5] },
    ...[-1, 1].flatMap((way) => {
        const beside = (from: number, to: number): Vec2 => (way > 0 ? [from, to] : [-to, -from]);
        const { engine, mainWheel } = jetliner;
        return [
            { across: beside(0.46, 1.85), along: [6.03, 6.13] as Vec2, high: [jetliner.floor, 5.1] as Vec2 },
            {
                across: beside(0.45, 1.85),
                along: [cabin.washrooms[0], cabin.washrooms[1]] as Vec2,
                high: [jetliner.floor, 5.5] as Vec2,
            },
            ...cabin.rows.map((row) => ({
                across: beside(cabin.aisle + 0.04, 1.85),
                along: [row - 0.27, row + 0.31] as Vec2,
                high: [jetliner.floor, jetliner.floor + 1.16] as Vec2,
            })),
            {
                across: beside(engine.out - 1.12, engine.out + 1.12),
                along: [engine.inlet, engine.inlet + 3.45] as Vec2,
                high: [0.55, 2.95] as Vec2,
            },
            {
                across: beside(engine.out - 0.6, engine.out + 0.6),
                along: [engine.inlet + 3.45, engine.inlet + 5.4] as Vec2,
                high: [1.1, 2.6] as Vec2,
            },
            { across: beside(2.1, 3.4), along: [12.9, 18.6] as Vec2, high: [1.95, 2.9] as Vec2 },
            {
                across: beside(mainWheel.out - 0.68, mainWheel.out + 0.68),
                along: [mainWheel.at - 0.62, mainWheel.at + 0.62] as Vec2,
                high: [0, 2.5] as Vec2,
            },
        ];
    }),
    { across: [-0.4, 0.4], along: [4.65, 5.5], high: [0, 1.8] },
];

/** A block under either side of a wheel, so that it cannot roll away. */
const addChocks = ({ mesh }: ChunkContext, cell: Vec2): void => {
    const { noseWheel, mainWheel } = jetliner;
    for (const [x, along, radius, half] of [
        [0, noseWheel.at, noseWheel.radius, 0.42],
        [-mainWheel.out, mainWheel.at, mainWheel.radius, 0.72],
        [mainWheel.out, mainWheel.at, mainWheel.radius, 0.72],
    ])
        for (const way of [-1, 1]) {
            const z = along - noseBefore + way * radius * 0.86;
            if (!withinCell({ x0: x - half, z0: z - 0.1, x1: x + half, z1: z + 0.1 }, cell)) continue;
            mesh.orientedBox('plasticYellow', [x, 0.08, z + way * 0.06], [half * 2, 0.15, 0.15], [0.78, 0, 0], 0.01);
        }
};

/** A plate over the gap between a door and what has been brought up to it, `out` from the middle, and something at either side to stop a body. */
const addPlate = (
    context: ChunkContext,
    { middle, out, half }: { middle: number; out: number; half: number },
): void => {
    const { floor } = jetliner;
    context.mesh.box(
        'metalPaint',
        [-out - 0.08, floor - 0.02, middle - 0.42],
        [-half + 0.08, floor + 0.012, middle + 0.42],
    );
    for (const way of [-1, 1]) {
        const [near, far] = [middle + way * 0.46, middle + way * 0.9];
        context.addBoxCollider(
            { x0: -out, z0: Math.min(near, far), x1: 0.16 - half, z1: Math.max(near, far) },
            { bottom: floor - 0.1, top: floor + 1.9 },
        );
    }
};

/** How bright each strip that still burns is, and how blue the strips in the floor leave what is left. */
const cabinLight = { strip: 1.1, floor: 0.16 } as const;

/** The lamps of the cabin that lie in a room: one for every two lengths of the strips, as bright as so many of those still burn. */
const lightCabin = (context: ChunkContext, state: WearState, [near, far]: Vec2): void => {
    const bays = lightedBays(state);
    for (let bay = 0; bay < bays.length; bay += 2) {
        const pair = bays.slice(bay, bay + 2);
        const z = pair[0].to - noseBefore;
        if (z < near || z >= far) continue;

        const burning = pair.filter(({ isLit }) => isLit).length;
        context.addLight([0, jetliner.floor + (burning ? 1.95 : 0.25), z], {
            color: burning ? 0xffe2bd : 0xa9ffc0,
            candela: burning ? cabinLight.strip * burning : cabinLight.floor,
            behavior: burning === 1 && state !== 'kept' ? flickeringLight : steadyLight,
            fill: true,
        });
    }
};

/** How many passengers there are in every room of the plane, in the moods that have any: statues, each in its seat, facing forward. */
const passengers: Partial<Record<Mood, Vec2>> = { lonely: [0, 1], eerie: [1, 2], creepy: [2, 4], menacing: [1, 3] };

/** The rows of seats that lie in a room: three to either side to sit down on, and in some moods somebody who sat down long ago, never on the aisle. */
const fillSeats = (context: ChunkContext, rows: readonly number[], mood: Mood | undefined): void => {
    const { random } = context;
    const [fewest, most] = (mood && passengers[mood]) ?? [0, 0];
    const taken = random
        .shuffle(rows.flatMap((row) => [-1, 1].map((way) => ({ row, way }))))
        .slice(0, random.integer(fewest, most));
    for (const row of rows)
        for (const way of [-1, 1]) {
            const somebody = taken.find((each) => each.row === row && each.way === way);
            const z = row - noseBefore;
            if (!somebody) {
                context.withFrame({ position: [way * cabin.seats[1], z], turns: 2, elevation: jetliner.floor }, () =>
                    context.addSeat([0, 0.47, 0.02], { span: 0.46 }),
                );
                continue;
            }
            addFigure(
                context,
                {
                    position: [way * random.pick(cabin.seats.slice(1)), z + 0.08],
                    turns: 2,
                    elevation: jetliner.floor - 0.03,
                    decay: 'whole',
                },
                {
                    pose: 'seated',
                    crowd: 'loose',
                    material: 'panelConcrete',
                    build: 'slight',
                    outfit: { hat: random.pick([undefined, 'brim', 'cap'] as const) },
                },
            );
        }
};

/** What of the cabin lies in a room of the middle of the stand, from `near` to `far` along it. */
const addCabin = (context: ChunkContext, cell: Vec2): void => {
    const { mood } = context.info.record;
    const state = wearStateOf(mood ? wearConfig.moods[mood] : 0);
    const { floor } = jetliner;
    drawShare(context.mesh, `cabin ${state}`, () => cabinSkin(doorways(), state), cell);
    const ground = groundOf(cell);
    const [near, far] = [Math.max(ground.z0, cabin.from - noseBefore), Math.min(ground.z1, cabin.to - noseBefore)];
    context.addFloorRegion({ x0: -1.85, z0: near, x1: 1.85, z1: far }, floor);
    lightCabin(context, state, [near, far]);
    const rows = cabin.rows.filter((row) => row - noseBefore >= ground.z0 && row - noseBefore < ground.z1);
    fillSeats(context, rows, mood);
    // The aisle runs on into the next room. Where no door lets out of the plane in between, it is a way of its own.
    for (const end of [ground.z0, ground.z1])
        if (Math.abs(end) < size)
            context.addRaisedWay([-cabin.aisle, end], [cabin.aisle, end], floor, { passesOver: cell[1] === 0 });
};

/** The door at the back and the steps on wheels brought up to it, by which anyone who has walked the length of the plane gets down to the apron. */
const addBackWay = (context: ChunkContext): void => {
    const { backDoor, floor } = jetliner;
    const middle = backDoor.from + backDoor.wide / 2 - noseBefore;
    const half = cabinHalfAt(backDoor.from, floor + 1);
    const out = half + 0.5;
    context.addFloorRegion({ x0: -out, z0: middle - 0.42, x1: -1.5, z1: middle + 0.42 }, floor);
    addPlate(context, { middle, out, half });
    addAirstairs(context, { head: [-out, middle], rise: floor, tread: 0.22 });
};

/**
 * The part of the one airliner that lies in a room: its skin, what of it is in the way, the skybridge to its front door, the cabin from the
 * cockpit to the back galley, as far gone as the mood has it, and the steps at its back door.
 */
export const addJetliner = (context: ChunkContext, stand: Stand): void => {
    const { cell } = stand;
    const placement = standPlacement(context.info, stand);
    context.withFrame(placement, () => {
        drawJetliner(context.mesh, cell, 'near');
        for (const { across, along, high } of solids) {
            const [z0, z1] = along.map((at) => at - noseBefore);
            const rect = withinCell({ x0: across[0], z0, x1: across[1], z1 }, cell);
            if (rect) context.addBoxCollider(rect, { bottom: high[0], top: high[1] });
        }
        for (const rect of [
            { x0: -2.1, z0: -noseBefore, x1: 2.1, z1: 19.2 },
            { x0: -17.2, z0: -7.4, x1: 17.2, z1: 4 },
            { x0: -7.8, z0: 11, x1: -2, z1: 13.4 },
        ]) {
            const taken = withinCell(rect, cell);
            if (taken) context.placement.reserve(context.mesh.toChunkRect(taken));
        }
        addChocks(context, cell);
        addSkybridge(context, (rect) => withinCell(rect, cell), bridge);
        if (cell[0]) return;

        addCabin(context, cell);
        if (cell[1] > 0) addBackWay(context);
        if (cell[1] > -1) return;

        const { middle } = bridge;
        context.addFloorRegion({ x0: -sill, z0: middle - 0.42, x1: -1.5, z1: middle + 0.42 }, jetliner.floor);
        addPlate(context, { middle, out: sill, half: 1.96 });
    });
};
