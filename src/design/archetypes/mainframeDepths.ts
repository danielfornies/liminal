import type { ChunkContext } from '../../construction/ChunkContext';
import { glowColorOf } from '../../construction/elements/lighting';
import { addSlab } from '../../construction/elements/organic';
import { signedArea } from '../../construction/MeshBatcher';
import {
    addCableTrunk,
    addColdVent,
    addMemoryWall,
    addRackCliff,
    addTwinRack,
    addUpperRack,
    layMemoryOut,
    rackSize,
    tierHeight,
} from '../../construction/props/mainframeProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround, rectCorners } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { longAislesAt } from '../longAisles';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { layAisles } from './industryKit';
import { endlessDepth, guardRim } from './megastructureParts';
import { chasmRoom } from './megastructureSpaces';
import { alongWall, axisFrame, footprintOf, preferredAxis, solidSides, turnsToward } from './recipes';

/**
 * The great halls of the mainframe, where the machines are no longer furniture: a tower of them going up out of sight, a
 * chasm of them going down, rows that run on past the last lamp, and the small red room where they keep what they know.
 */

const coldLightAt = (context: ChunkContext, position: Vec3, candela: number, glow: MaterialKey = 'coolantGlow'): void =>
    context.addLight(position, { color: glowColorOf(glow), candela, behavior: steadyLight });

/** A cliff of machines up the edge wall at `side`, over the heads of any ways through it. */
const cliffOnWall = (context: ChunkContext, side: Side, heights: Vec2): void => {
    const { size } = context;
    const face = worldConfig.wallHalfThickness + 0.01;
    const middle: Record<Side, Vec2> = {
        n: [size / 2, face],
        s: [size / 2, size - face],
        w: [face, size / 2],
        e: [size - face, size / 2],
    };
    const inward: Record<Side, Vec2> = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };
    addRackCliff(context, { position: middle[side], turns: turnsToward(inward[side]) }, size - face * 2, heights);
};

/** How far from the middle of the tower its ring of racks stands, how many of them close it, and how high it goes. */
const tower = { radius: 6.1, racks: 26, height: 44, lintel: 2 } as const;

/**
 * The foot of a tower: a ring of racks round a trunk of cable as thick as a tree, and over them more, tier on tier, until
 * the haze has them. Everything in the building is joined to this, and it is not clear that it knows.
 */
const rackTower: Archetype = {
    zone: 'mainframe',
    label: 'Tower of racks',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { size, placement } = context;
        context.raiseCeiling(tower.height);
        const hub: Vec2 = [size / 2, size / 2];
        layAisles(context, hub, 1);
        const wide = (2 * Math.PI * tower.radius) / tower.racks;
        for (let rack = 0; rack < tower.racks; rack++) {
            const angle = ((rack + 0.5) / tower.racks) * Math.PI * 2;
            const position: Vec2 = [hub[0] + Math.sin(angle) * tower.radius, hub[1] + Math.cos(angle) * tower.radius];
            const facing: PropPlacement = { position, turns: 0, pose: { yaw: angle + Math.PI }, decay: 'whole' };
            const stands = placement.claim(rectAround(position, 0.62), { borderMargin: 0.1 });
            if (stands) addTwinRack(context, facing, wide * 0.94);
            const inner = tower.radius - rackSize.depth / 2;
            addRackCliff(
                context,
                { ...facing, position: [hub[0] + Math.sin(angle) * inner, hub[1] + Math.cos(angle) * inner] },
                wide * 0.98,
                [stands ? tierHeight : tierHeight * tower.lintel, tower.height - 1],
            );
        }
        addCableTrunk(context, hub, tower.height);
        context.addSight(hub, 3, 'wondrous');
        for (const [height, candela] of [
            [2.2, 7],
            [8, 16],
            [17, 26],
            [28, 30],
        ])
            for (const sign of [-1, 1])
                coldLightAt(context, [hub[0] + sign * 2.4, height, hub[1] + sign * 1.2], candela);
        for (const [x, z] of [
            [2, 2],
            [size - 2, size - 2],
        ] as const)
            addColdVent(context, [x, z]);
    },
};

/** Cables slung from one bank of a chasm to the other under its bridge, `count` of them. */
const slingCables = (context: ChunkContext, slot: Rect, alongX: boolean, count: number): void => {
    const { mesh, random } = context;
    for (let cable = 0; cable < count; cable++) {
        const at = random.range(0.1, 0.9);
        const [height, sag] = [-random.range(1.5, 16), random.range(0.8, 3)];
        const point = (share: number): Vec3 => {
            const y = height - Math.sin(share * Math.PI) * sag;
            return alongX
                ? [slot.x0 + (slot.x1 - slot.x0) * at, y, slot.z0 + (slot.z1 - slot.z0) * share]
                : [slot.x0 + (slot.x1 - slot.x0) * share, y, slot.z0 + (slot.z1 - slot.z0) * at];
        };
        const material = random.pick(['cable', 'cable', 'toyBlue'] as const);
        for (let piece = 0; piece < 7; piece++) mesh.tube(material, point(piece / 7), point((piece + 1) / 7), 0.045, 5);
    }
};

/**
 * A chasm with machines for walls. They go down past any floor there could be, their lamps shrinking to a dust of lights,
 * and up the same way overhead. One narrow bridge crosses it, with a rail to hold on to.
 */
const rackChasm: Archetype = {
    zone: 'mainframe',
    label: 'Chasm of machines',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        const height = 42;
        context.raiseCeiling(height);
        const frame = axisFrame(preferredAxis(context));
        const alongX = frame.axis === 'x';
        for (const side of sides) cliffOnWall(context, side, [tierHeight * 1.7, height - 1]);

        const slot = chasmRoom(context, frame, size / 2, random.range(6.6, 7.4));
        if (!slot) return;

        const [low, high] = alongX ? [slot.z0, slot.z1] : [slot.x0, slot.x1];
        const [from, to] = alongX ? [slot.x0, slot.x1] : [slot.z0, slot.z1];
        const at = random.range(from + 2, to - 2);
        const gap: Vec2 = [at - 0.9, at + 0.9];
        const deck = frame.rect(gap, [low - 0.5, high + 0.5]);
        context.floorHoles.push(slot);
        placement.reserve(slot);
        const outline = rectCorners(slot);
        mesh.wall('serverBlack', outline, [-endlessDepth, 0], signedArea(outline) > 0 ? 1 : -1, { closed: true });
        const [x, z] = [(slot.x0 + slot.x1) / 2, (slot.z0 + slot.z1) / 2];
        const banks: [Vec2, Vec2, number][] = [
            [[x, slot.z0 + 0.01], [0, 1], slot.x1 - slot.x0],
            [[x, slot.z1 - 0.01], [0, -1], slot.x1 - slot.x0],
            [[slot.x0 + 0.01, z], [1, 0], slot.z1 - slot.z0],
            [[slot.x1 - 0.01, z], [-1, 0], slot.z1 - slot.z0],
        ];
        for (const [position, facing, length] of banks)
            addRackCliff(context, { position, turns: turnsToward(facing) }, length, [-tierHeight * 24, -0.3]);
        guardRim(context, slot, 0, { [frame.acrossSides[0]]: [gap], [frame.acrossSides[1]]: [gap] });
        addSlab(context, rectCorners(deck), 0.02, {
            thickness: 0.28,
            material: 'megaPlate',
            sideMaterial: 'metalDark',
            guard: { style: 'railing', material: 'metalDark', height: 1.05 },
            openEdges: alongX ? [0, 2] : [1, 3],
        });
        slingCables(context, slot, alongX, random.integer(6, 10));
        context.addSight([x, z], 3.4, 'dreadful');
        for (const [y, candela] of [
            [-4, 26],
            [-14, 42],
            [-28, 50],
            [3.2, 12],
            [13, 40],
            [27, 46],
        ])
            coldLightAt(context, [x, y, z], candela);
        for (const across of [low - 2.3, high + 2.3])
            for (const along of [3.4, size - 3.4]) addColdVent(context, frame.point(along, across));
        for (const side of sides.filter((each) => context.info.edges[each].shape.kind !== 'open'))
            alongWall(context, side, rackSize.width, [rackSize.width, rackSize.depth], (position, turns) =>
                addTwinRack(context, { position, turns }),
            );
        context.addEmitter('serverRack', [x, 0.5, z]);
    },
};

/** The rows of a long hall: the middle of each across it, how many tiers high they stand, and the way left through them. */
const aisles = { rows: [2, 6, 10, 14], tiers: 3, height: 8.6, through: 1.35 } as const;

/**
 * A hall of rows, each as high as a house, with a line of light over every aisle running on into the haze. Where the wing
 * is one hall (`design/longAisles.ts`) the next room is the same, and so is the one after that.
 */
const longAisles: Archetype = {
    zone: 'mainframe',
    label: 'Endless aisles',
    weight: 1.2,
    build: (context) => {
        const { size, random, mesh, placement, info } = context;
        context.raiseCeiling(aisles.height);
        const frame = axisFrame(longAislesAt(info.worldSeed, info.coordinates) ?? preferredAxis(context));
        const endOf = (side: Side): number => (info.edges[side].shape.kind === 'open' ? 0 : 1.5);
        const [from, to] = [endOf(frame.startSide), size - endOf(frame.endSide)];
        // Every row is parted at the middle of the room, so there is a way across them all.
        const spans: Vec2[] = [
            [from, size / 2 - aisles.through],
            [size / 2 + aisles.through, to],
        ];
        for (const across of aisles.rows)
            for (const [start, end] of spans) {
                const count = Math.round((end - start) / rackSize.width);
                const wide = (end - start) / count;
                for (let rack = 0; rack < count; rack++) {
                    const stand: PropPlacement = {
                        position: frame.point(start + (rack + 0.5) * wide, across),
                        turns: frame.facingAcross(1),
                    };
                    const footprint = footprintOf(stand, [wide - 0.01, rackSize.depth]);
                    if (!placement.claim(footprint, { borderMargin: 0, ignoreOpenEdges: true })) continue;

                    addTwinRack(context, { ...stand, decay: 'whole' }, wide);
                    for (let tier = 1; tier < aisles.tiers; tier++)
                        addUpperRack(context, { ...stand, elevation: tier * tierHeight }, wide);
                }
            }
        const line = aisles.height - 0.5;
        for (const across of [4, 8, 12]) {
            const strip = frame.rect([0, size], [across - 0.05, across + 0.05]);
            mesh.box('lightSeam', [strip.x0, line, strip.z0], [strip.x1, line + 0.05, strip.z1]);
            for (const along of [4, 12]) {
                const [x, z] = frame.point(along, across);
                coldLightAt(context, [x, line - 0.4, z], 13, 'lightSeam');
            }
            for (const along of [2, 6, 10, 14])
                if (random.chance(0.85)) addColdVent(context, frame.point(along, across));
        }
        for (const across of [4, 12]) {
            const [x, z] = frame.point(size / 2, across);
            context.addEmitter('serverRack', [x, 1.4, z]);
        }
    },
};

/** The red room: how wide its aisle is, how thick the blocks either side of it are, and how long and high they stand. */
const memory = { aisle: 2, block: 1.5, length: 8.4, height: 7.6 } as const;

/**
 * The room where the machine keeps what it knows: a slot between two walls of glass slabs, red from the floor to the
 * roof, shelf after shelf of it going dark and coming back. Somebody has begun to take it down, and has laid what they
 * took on the floor in order, and has stopped.
 */
const memoryRoom: Archetype = {
    zone: 'mainframe',
    label: 'Memory room',
    weight: 1.5,
    takesStairs: false,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        context.raiseCeiling(memory.height);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const along: Vec2 = [middle - memory.length / 2, middle + memory.length / 2];
        for (const sign of [-1, 1] as const) {
            const inner = middle + (sign * memory.aisle) / 2;
            const outer = inner + sign * memory.block;
            const block = frame.rect(along, [Math.min(inner, outer), Math.max(inner, outer)]);
            if (!placement.claim(block)) continue;

            mesh.box('serverBlack', [block.x0, 0, block.z0], [block.x1, memory.height, block.z1], ['bottom', 'top']);
            context.addWallCollider(block);
            const [within, without] = [-0.01, 0.01].map((proud) => proud * sign);
            addMemoryWall(
                context,
                { position: frame.point(middle, inner + within), turns: frame.facingAcross(sign === 1 ? -1 : 1) },
                memory.length,
                memory.height - 0.2,
            );
            addRackCliff(
                context,
                { position: frame.point(middle, outer + without), turns: frame.facingAcross(sign) },
                memory.length,
                [0.3, memory.height],
            );
            for (const far of [-3, 0, 3]) {
                const [x, z] = frame.point(middle + far, middle + sign * 0.35);
                for (const y of [1.5, 5]) coldLightAt(context, [x, y, z], 3.4, 'memoryRed');
            }
        }
        const taken = frame.point(middle + random.range(-1.5, 1.5), middle + random.pick([-1, 1]) * 0.55);
        layMemoryOut(context, { position: taken, turns: frame.axis === 'x' ? 0 : 1 }, random.integer(7, 13));
        context.addSight([middle, middle], 2.6, 'sombre');

        for (const side of solidSides(context)) cliffOnWall(context, side, [0.3, memory.height]);
        for (const end of [1.8, size - 1.8])
            for (const across of [3, size - 3]) addColdVent(context, frame.point(end, across));
        context.addEmitter('serverRack', [middle, 1.4, middle]);
    },
};

export const mainframeDepths = { rackTower, rackChasm, longAisles, memoryRoom } satisfies Record<string, Archetype>;
