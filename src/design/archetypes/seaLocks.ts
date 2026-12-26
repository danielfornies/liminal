import type { ChunkContext } from '../../construction/ChunkContext';
import { addTubeLight } from '../../construction/elements/lighting';
import { addPuddle } from '../../construction/elements/puddles';
import { addCeilingPipe } from '../../construction/props/basementProps';
import { addGuideLights, addSeaLock, lockSize } from '../../construction/props/lockProps';
import {
    addFuseCabinet,
    addPumpUnit,
    addSafetySigns,
    addServiceBench,
    addServiceDrum,
} from '../../construction/props/serviceProps';
import { outFrom } from '../../construction/terrain';
import { expandRect, rectAround } from '../../shared/rect';
import type { QuarterTurns, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { againstWall } from './bathRecipes';
import { fixtureState, footprintOf } from './recipes';

/**
 * The two ends of a lock (`design/seaLock.ts`): on the bed of the sea, and in a pump room outside the walk, beside the
 * room it lets out into (`WorldLayout.settleLock`).
 */

/** Which way a lock's door to the sea faces, by its quarter turns. */
const facing = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
] as const satisfies readonly Readonly<Vec2>[];

/** The quarter turns that face a lock's door back to the shore: the whole coast's way in, not the dip it lies in. */
const shorewards = (context: ChunkContext): QuarterTurns => {
    const { size } = context;
    const out = (x: number, z: number) => outFrom(context.terrain, [x * size, z * size]) ?? 0;
    const [x, z] = [out(0, 0.5) - out(1, 0.5), out(0.5, 0) - out(0.5, 1)];
    const turns = ([0, 1, 2, 3] as const).map((turn) => ({ turn, nears: facing[turn][0] * x + facing[turn][1] * z }));
    return turns.reduce((best, each) => (each.nears > best.nears ? each : best)).turn;
};

/** A lock on the bed with its door standing open up the slope, a lamp over it in the colour its place has on the map. */
const seaHatch: Archetype = {
    zone: 'sea',
    label: 'The lock',
    weight: 1.7,
    relief: 0.6,
    holdsOddities: false,
    offshore: { deep: [52, 236], shelf: [50, 84] },
    build: (context) => {
        const { random, size, placement } = context;
        // Its way in faces whoever comes down from the shore, as nearly as it may on the square. It stands down the slope
        // from the middle of the room, so its door comes out level and the bed is banked up under the rest of it.
        const turns = shorewards(context);
        const [x, z] = facing[turns];
        const [back, aside] = [random.range(2.2, 2.7), random.range(-1.8, 1.8)];
        const position: Vec2 = [size / 2 - x * back + z * aside, size / 2 - z * back + x * aside];
        const footprint = footprintOf({ position, turns }, lockSize);
        context.flatten(expandRect(footprint, 0.8));
        placement.claim(expandRect(footprint, 1.8));
        addSeaLock(
            context,
            { position, turns, elevation: context.groundHeight(position) + 0.03 },
            'sea',
            context.info.letsInto,
        );
        // Up the slope from its door, as far as the room goes.
        const ahead = (metres: number, across: number): Vec2 => [
            position[0] + x * metres + z * across,
            position[1] + z * metres - x * across,
        ];
        const side = random.pick([-1, 1]);
        addGuideLights(
            context,
            [3.4, 5.7, 8, 10.2].map((metres) => ahead(metres, side * (1.05 + random.range(-0.12, 0.12)))),
            context.info.letsInto,
        );
        context.addSight(position, 2.4, 'wondrous');
    },
};

/** Quarter turns that face the dry door of a lock towards a side of the room. */
const dryDoorTo = { n: 0, w: 1, s: 2, e: 3 } as const satisfies Record<Side, QuarterTurns>;

const inward = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] } as const satisfies Record<Side, Readonly<Vec2>>;

/** The pumps that keep a lock dry, along the walls either side of it, with their pipes run to it overhead. */
const addPumps = (context: ChunkContext, lock: Vec2, walls: readonly Side[]): void => {
    const { random, size } = context;
    for (const side of walls)
        for (const offset of [-2.2, 0.4])
            againstWall(
                context,
                side,
                [1.7, 0.8],
                (at) => {
                    addPumpUnit(context, at);
                    const isAcross = side === 'w' || side === 'e';
                    const from: Vec2 = [Math.min(size - 0.5, Math.max(0.5, at.position[0])), at.position[1]];
                    const to: Vec2 = isAcross ? [lock[0], from[1]] : [from[0], lock[1]];
                    if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 1.5)
                        addCeilingPipe(context, from, to, { drop: 0.24, radius: 0.09, material: 'metalRust' });
                },
                { stand: 0.6, offset: offset + random.range(-0.2, 0.2) },
            );
};

/** A room with nothing in it but the lock, the pumps that keep it dry, and the water that comes out with whoever does. */
const lockRoom: Archetype = {
    zone: 'service',
    label: 'The lock room',
    weight: 0,
    holdsOddities: false,
    takesStairs: false,
    build: (context) => {
        const { random, size, placement, info } = context;
        context.raiseCeiling(3.9);
        const open = sides.filter((side) => info.edges[side].shape.kind !== 'wall');
        const [faces = 's'] = open;
        const back = open.length === 1 ? 2.2 : 0;
        const [x, z] = inward[faces];
        const position: Vec2 = [size / 2 + x * back, size / 2 + z * back];
        const turns = dryDoorTo[faces];
        const footprint = footprintOf({ position, turns }, lockSize);
        placement.claim(expandRect(footprint, 1.2));
        // The way out of it, and the wet it leaves behind on the floor.
        const ahead = (metres: number): Vec2 => [position[0] - x * metres, position[1] - z * metres];
        placement.reserve(rectAround(ahead(4), 1.3));
        addSeaLock(context, { position, turns }, 'land');
        for (const [metres, wide] of [
            [3.1, 0.8],
            [4.5, 0.55],
            [6, 0.34],
        ])
            addPuddle(context, ahead(metres), [wide, wide * random.range(0.7, 0.9)]);

        const beside = sides.filter((side) => (side === 'n' || side === 's') !== (faces === 'n' || faces === 's'));
        addPumps(context, position, beside);
        againstWall(context, random.pick(beside), [0.9, 0.5], (at) => addFuseCabinet(context, at), {
            stand: 0.2,
            offset: 4,
        });
        againstWall(context, faces, [1.2, 0.2], (at) => addSafetySigns(context, at, 2), { stand: 0, offset: 2.6 });
        againstWall(context, random.pick(beside), [2, 0.6], (at) => addServiceBench(context, at), { offset: -4.6 });
        for (let drum = random.integer(1, 3); drum > 0; drum--)
            againstWall(context, random.pick(beside), [0.7, 0.7], (at) => addServiceDrum(context, at), {
                offset: random.range(-6, 6),
            });
        const axis = faces === 'n' || faces === 's' ? 'x' : 'z';
        for (const at of [ahead(4.4), ahead(-4.4)])
            addTubeLight(context, at, axis, fixtureState(random, { flickering: 0.3, dead: 0.08 }));
    },
};

export const seaLockArchetypes = { seaHatch, lockRoom };
