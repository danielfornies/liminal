import { BufferGeometry, Float32BufferAttribute, Matrix4 } from 'three';
import type { Stand } from '../../../design/airportHalls';
import { worldConfig } from '../../../design/worldConfig';
import type { MaterialKey } from '../../../materials/materialCatalog';
import { clamp } from '../../../shared/math';
import type { ChunkInfo } from '../../../types/chunk';
import type { PropPlacement, Rect, Vec2 } from '../../../types/geometry';
import { steadyLight } from '../../../types/lights';
import type { ChunkContext } from '../../ChunkContext';
import type { MeshBatcher } from '../../MeshBatcher';
import { addSkybridge, drawSkybridge } from '../skybridge';
import { cabin } from './cabin';
import { type JetlinerGrain, jetlinerSkin } from './draw';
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

type Shapes = Map<MaterialKey, BufferGeometry>;
const shapes = new Map<string, Shapes>();

/** The airliner shared out over the rooms of its stand, each triangle in the one its middle lies in. */
const shapesIn = (grain: JetlinerGrain, cell: Vec2): Shapes => {
    const nameOf = ([over, back]: Vec2): string => `${grain}:${over},${back}`;
    const known = shapes.get(nameOf(cell));
    if (known) return known;

    const shares = new Map<string, Map<MaterialKey, { positions: number[]; normals: number[] }>>();
    for (const over of [-1, 0, 1]) for (const back of [-1, 0, 1]) shares.set(nameOf([over, back]), new Map());
    for (const [material, { positions, normals }] of jetlinerSkin(grain).parts)
        for (let start = 0; start < positions.length; start += 9) {
            const middleOf = (axis: number): number =>
                (positions[start + axis] + positions[start + 3 + axis] + positions[start + 6 + axis]) / 3;
            const [over, back] = [middleOf(0), middleOf(2) - noseBefore].map((at) =>
                clamp(Math.round(at / size), -1, 1),
            );
            const share = shares.get(nameOf([over, back]));
            const part = share?.get(material) ?? { positions: [], normals: [] };
            share?.set(material, part);
            for (let corner = start; corner < start + 9; corner++) {
                part.positions.push(positions[corner] - (corner % 3 === 2 ? noseBefore : 0));
                part.normals.push(normals[corner]);
            }
        }
    for (const [name, share] of shares)
        shapes.set(
            name,
            new Map(
                [...share].map(([material, { positions, normals }]) => {
                    const geometry = new BufferGeometry();
                    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
                    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
                    return [material, geometry];
                }),
            ),
        );
    return shapes.get(nameOf(cell)) ?? new Map();
};

const unmoved = new Matrix4();

/** Draws the part of the airliner that lies in one room of its stand, inside the stand's own frame. */
export const drawJetliner = (mesh: MeshBatcher, cell: Vec2, grain: JetlinerGrain): void =>
    mesh.withoutRefinement(() => {
        for (const [material, shape] of shapesIn(grain, cell))
            mesh.prepared(material, `jetliner:${grain}:${cell.join()}:${material}`, () => shape.clone(), unmoved);
        if (grain === 'far') drawSkybridge({ mesh, within: (rect) => withinCell(rect, cell) }, bridge, false);
    });

/** How far from the middle the bridge ends, clear of the door where it has swung back along the body. */
const sill = 2.36;

/** The middle of the door, which the bridge runs to. */
const bridge = { middle: jetliner.door.from + jetliner.door.wide / 2 - noseBefore } as const;

/** What of it stops a body: each from where to where along and across it, and from how high to how high. */
const solids: readonly { across: Vec2; along: Vec2; high: Vec2 }[] = [
    { across: [-1.75, 1.75], along: [0.5, cabin.from], high: [1.76, 5.9] },
    { across: [-1.95, 1.95], along: [cabin.from, cabin.to], high: [1.76, jetliner.floor - 0.02] },
    { across: [1.8, 1.98], along: [cabin.from, cabin.to], high: [1.76, 5.9] },
    { across: [-1.98, -1.8], along: [cabin.from, jetliner.door.from], high: [1.76, 5.9] },
    { across: [-1.98, -1.8], along: [jetliner.door.from + jetliner.door.wide, cabin.to], high: [1.76, 5.9] },
    { across: [-1.95, 1.95], along: [cabin.to - 0.1, 10.5], high: [1.76, 5.9] },
    { across: [-2.1, 2.1], along: [10.5, 22.4], high: [1.32, 5.9] },
    { across: [-1.9, 1.9], along: [22.4, 29], high: [1.8, 5.9] },
    { across: [0.6, 1.9], along: [cabin.galley[0], cabin.galley[1]], high: [jetliner.floor, 5.5] },
    ...[-1, 1].flatMap((way) => {
        const beside = (from: number, to: number): Vec2 => (way > 0 ? [from, to] : [-to, -from]);
        const { engine, mainWheel } = jetliner;
        return [
            { across: beside(0.46, 1.85), along: [6.03, 6.13] as Vec2, high: [jetliner.floor, 5.1] as Vec2 },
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

/**
 * The part of the one airliner that lies in a room: its skin, what of it is in the way, the skybridge to its door, and in
 * the room by its nose the front of its cabin, its lights on, as far as a curtain.
 */
export const addJetliner = (context: ChunkContext, stand: Stand): void => {
    const { cell } = stand;
    const placement = standPlacement(context.info, stand);
    context.withFrame(placement, () => {
        drawJetliner(context.mesh, cell, 'near');
        const { floor } = jetliner;
        const along = ([from, to]: Vec2): Vec2 => [from - noseBefore, to - noseBefore];
        for (const { across, along: reach, high } of solids) {
            const [z0, z1] = along(reach);
            const rect = withinCell({ x0: across[0], z0, x1: across[1], z1 }, cell);
            if (rect) context.addBoxCollider(rect, { bottom: high[0], top: high[1] });
        }
        for (const rect of [
            { x0: -2.1, z0: -noseBefore, x1: 2.1, z1: 19.2 },
            { x0: -17.2, z0: -7.4, x1: 17.2, z1: 4 },
        ]) {
            const taken = withinCell(rect, cell);
            if (taken) context.placement.reserve(context.mesh.toChunkRect(taken));
        }
        addChocks(context, cell);
        addSkybridge(context, (rect) => withinCell(rect, cell), bridge);
        if (cell[0] || cell[1] > -1) return;

        const [from, to] = along([cabin.from, cabin.to]);
        context.addFloorRegion({ x0: -sill, z0: from, x1: 1.85, z1: to }, floor);
        const { middle } = bridge;
        // A plate lies over the gap between the bridge and the door.
        context.mesh.box(
            'metalPaint',
            [-sill - 0.08, floor - 0.02, middle - 0.42],
            [-1.88, floor + 0.012, middle + 0.42],
        );
        for (const way of [-1, 1]) {
            const [near, far] = [middle + way * 0.46, middle + way * 0.9];
            context.addBoxCollider(
                { x0: -sill, z0: Math.min(near, far), x1: -1.8, z1: Math.max(near, far) },
                { bottom: floor - 0.1, top: floor + 1.9 },
            );
        }
        for (const [z, candela] of [
            [middle, 2.6],
            [8 - noseBefore, 1.5],
        ])
            context.addLight([0, floor + 1.95, z], { color: 0xffe2bd, candela, behavior: steadyLight });
    });
};
