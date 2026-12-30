import type { ChunkContext } from '../../construction/ChunkContext';
import type { FixtureState } from '../../construction/elements/lighting';
import { addEdgeGuard, addSlab } from '../../construction/elements/organic';
import { addPuddle } from '../../construction/elements/puddles';
import { type Landform, levelUnder, shapeGround } from '../../construction/elements/relief';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { addCeilingPipe } from '../../construction/props/basementProps';
import { addGuideLights, addRockRound, addSeaLock, lockSize } from '../../construction/props/lockProps';
import { addBoulder, addHungLamp } from '../../construction/props/rockProps';
import {
    addFuseCabinet,
    addPumpUnit,
    addSafetySigns,
    addServiceBench,
    addServiceDrum,
} from '../../construction/props/serviceProps';
import { outFrom } from '../../construction/terrain';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { smoothstep } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import { expandRect, rectAround } from '../../shared/rect';
import type { QuarterTurns, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { bankOverLock } from '../seaLock';
import type { Archetype } from './archetype';
import { againstWall } from './bathRecipes';
import { metroIronOf } from './metro';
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

/**
 * The bed heaped over the back of a lock at `position` whose way in faces `ahead`, uneven where nobody has to walk over the lock
 * itself.
 */
const bankOver = (context: ChunkContext, position: Vec2, [x, z]: Readonly<Vec2>): Landform => {
    const seed = hash(context.info.worldSeed, context.info.coordinates.x, context.info.coordinates.z, 'lock bank');
    return (point) => {
        const [dx, dz] = [point[0] - position[0], point[1] - position[1]];
        const at: Vec2 = [dx * z - dz * x, dx * x + dz * z];
        const lump = 1 + valueNoise(point[0] * 0.7, point[1] * 0.7, seed) * 0.22 * smoothstep(1.8, 3, Math.abs(at[0]));
        return bankOverLock(at) * lump;
    };
};

/**
 * A lock run into the bed: its back and the door it lets out by are buried under a bank, and its way in stands clear and open up
 * the slope, a lamp over it in the colour its place has on the map.
 */
const seaHatch: Archetype = {
    zone: 'sea',
    label: 'The lock',
    weight: 1.7,
    relief: 0,
    holdsOddities: false,
    offshore: { deep: [52, 236], shelf: [50, 84] },
    build: (context) => {
        const { random, size, placement } = context;
        // Its way in faces whoever comes down from the shore, as nearly as it may on the square. It stands in the middle of
        // the room, for the bank behind it to have run out by the border.
        const turns = shorewards(context);
        const [x, z] = facing[turns];
        const [back, aside] = [random.range(-0.2, 0.2), random.range(-0.7, 0.7)];
        const position: Vec2 = [size / 2 - x * back + z * aside, size / 2 - z * back - x * aside];
        const footprint = footprintOf({ position, turns }, lockSize);
        shapeGround(context, [levelUnder(context, footprint), bankOver(context, position, facing[turns])], [0.2, 1.4]);
        placement.claim(expandRect(footprint, 1.8));
        addSeaLock(context, { position, turns, elevation: 0.03 }, 'sea', context.info.letsInto);
        // Up the slope from its door, as far as the room goes.
        const ahead = (metres: number, across: number): Vec2 => [
            position[0] + x * metres + z * across,
            position[1] + z * metres - x * across,
        ];
        // Rocks lie where the bank lets go of the iron.
        for (const flank of [-1, 1])
            for (const metres of [0.6, 1.2, 1.7])
                addBoulder(
                    context,
                    ahead(metres + random.range(-0.25, 0.25), flank * random.range(2.5, 3)),
                    random.range(0.28, 0.55),
                    'seaRock',
                );
        const side = random.pick([-1, 1]);
        addGuideLights(
            context,
            [3.4, 5.4, 7.4].map((metres) => ahead(metres, side * (1.05 + random.range(-0.12, 0.12)))),
            context.info.letsInto,
        );
        context.addSight(ahead(2.4, 0), 2.4, 'wondrous');
    },
};

/** Quarter turns that face the dry door of a lock towards a side of the room. */
const dryDoorTo = { n: 0, w: 1, s: 2, e: 3 } as const satisfies Record<Side, QuarterTurns>;

/** The side of the chunk a lock's dry door faces, by its quarter turns. */
const frontOf = ['n', 'w', 's', 'e'] as const satisfies readonly Side[];

const inward = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] } as const satisfies Record<Side, Readonly<Vec2>>;

/**
 * The way down from a lock's dry door: how far the lock lies over the floor of the room, the landing before its door, and the
 * stair. In metres.
 */
const wayDown = { climbs: 3.96, landing: [1.7, 1.5], width: 1.7, tread: 0.28 } as const;

/** How high the lock room stands, and how far out from the middle of its lock the rock round it is cut. */
const [roomHeight, rockFace] = [7.8, 1.95];

/** A point `across` the way out of the lock and `ahead` along it, both from the middle of the lock. */
type FromLock = (across: number, ahead: number) => Vec2;

/** The rock the lock is let into, or the wall of `cast` where it was built, over so much of the room `across` and `back` from the lock, and nothing of it to be walked round but its sides. */
const addRock = (
    context: ChunkContext,
    lock: { position: Vec2; turns: QuarterTurns },
    from: FromLock,
    { across: [left, right], back, cast }: { across: Vec2; back: number; cast?: MaterialKey },
): void => {
    const { climbs } = wayDown;
    const [half, end] = [lockSize[0] / 2, lockSize[1] / 2];
    const rect = (x: Vec2, ahead: Vec2) => boundsOf([from(x[0], ahead[0]), from(x[1], ahead[1])]);
    const whole = rect([left, right], [-back, rockFace]);
    context.placement.reserve(whole);
    context.addBoxCollider(whole, { top: climbs - 0.02 });
    context.addWallCollider(rect([left, -half], [-back, rockFace]));
    context.addWallCollider(rect([half, right], [-back, rockFace]));
    if (back > end + 0.05) context.addWallCollider(rect([-half, half], [-back, -end]));
    // The room's own walls close its sides and its back wherever they stand against it.
    const inset = expandRect(whole, -0.02);
    context.mesh.box(
        cast ?? 'abyssRock',
        [inset.x0, 0, inset.z0],
        [inset.x1, context.ceilingHeight, inset.z1],
        ['top', 'bottom', frontOf[lock.turns]],
    );
    addRockRound(
        context,
        { ...lock, elevation: climbs },
        { x: [left, right], y: [-climbs, context.ceilingHeight - climbs], cast },
    );
};

/** The landing before the lock's door, and the stair from it down to the floor, both railed and wet. */
const addWayDown = (context: ChunkContext, from: FromLock, inwards: Readonly<Vec2>): void => {
    const { climbs, landing, width, tread } = wayDown;
    const [half, long] = landing;
    const end = lockSize[1] / 2 + long;
    const guard = { style: 'railing', material: 'sootyIron' } as const;
    const outline = [from(-half, rockFace - 0.3), from(half, rockFace - 0.3), from(half, end), from(-half, end)];
    addSlab(context, outline, climbs, { thickness: climbs, material: 'grimeConcrete', guard: false });
    for (const side of [-1, 1]) {
        addEdgeGuard(context, from(side * half, rockFace), from(side * half, end), climbs, guard);
        addEdgeGuard(context, from(side * half, end), from((side * width) / 2, end), climbs, guard);
    }
    const run = flightLength(climbs, tread);
    addFlight(context, {
        start: from(0, end + run),
        heading: Math.atan2(inwards[1], inwards[0]),
        width,
        from: 0,
        to: climbs,
        tread,
        material: 'grimeConcrete',
        left: guard,
        right: guard,
        finish: { form: 'nosed', trim: 'sootyIron' },
    });
    addPuddle(context, from(0.1, lockSize[1] / 2 + 0.75), [0.7, 0.5], { height: climbs + 0.006 });
    for (const [ahead, wide] of [
        [0.55, 0.62],
        [1.75, 0.38],
    ])
        addPuddle(context, from(0, end + run + ahead), [wide, wide * context.random.range(0.7, 0.9)]);
};

/** The pumps that keep a lock dry, along the walls either side of the way down, with their pipes run into the rock overhead. */
const addPumps = (context: ChunkContext, walls: readonly Side[], outwards: number, rockAt: number): void => {
    const { random, size } = context;
    for (const side of walls)
        for (const offset of [-0.3, 2.3])
            againstWall(
                context,
                side,
                [1.7, 0.8],
                (at) => {
                    addPumpUnit(context, at);
                    const isAcross = side === 'w' || side === 'e';
                    const from: Vec2 = [Math.min(size - 0.5, Math.max(0.5, at.position[0])), at.position[1]];
                    const to: Vec2 = isAcross ? [from[0], rockAt] : [rockAt, from[1]];
                    addCeilingPipe(context, from, to, { drop: 0.24, radius: 0.09, material: 'metalRust' });
                },
                { stand: 0.6, offset: outwards * (offset + random.range(-0.2, 0.2)) },
            );
};

/**
 * Builds the room under a lock: rock from floor to ceiling, or a wall of `cast`, with an iron door high in it, the stair down from
 * there, the pumps that keep it dry, and the water that comes out with whoever does.
 */
const buildLockRoom = (context: ChunkContext, cast?: MaterialKey): void => {
    const { random, size, placement, info } = context;
    context.raiseCeiling(roomHeight);
    const open = sides.filter((side) => info.edges[side].shape.kind !== 'wall');
    const [faces = 's'] = open;
    const [x, z] = inward[faces];
    // With one way out the rock closes the whole of the far side. Where there are more, they lead round it.
    const isEnd = open.length <= 1;
    const deep = size / 2 - (isEnd ? 2.75 : 3.6);
    const position: Vec2 = [size / 2 + x * deep, size / 2 + z * deep];
    const turns = dryDoorTo[faces];
    const from: FromLock = (across, ahead) => [
        position[0] - x * ahead - z * across,
        position[1] - z * ahead + x * across,
    ];
    const wide = isEnd ? size / 2 : 2.7;
    addRock(context, { position, turns }, from, { across: [-wide, wide], back: isEnd ? 2.75 : 2.5, cast });
    addWayDown(context, from, inward[faces]);
    placement.reserve(rectAround(from(0, 11), 1.3));
    addSeaLock(context, { position, turns, elevation: wayDown.climbs }, 'land');

    const outwards = -(x + z);
    const beside = sides.filter((side) => (side === 'n' || side === 's') !== (faces === 'n' || faces === 's'));
    const rock = from(0, rockFace - 0.1);
    addPumps(context, beside, outwards, x ? rock[0] : rock[1]);
    againstWall(context, random.pick(beside), [0.9, 0.5], (at) => addFuseCabinet(context, at), {
        stand: 0.2,
        offset: outwards * 4,
    });
    againstWall(context, faces, [1.2, 0.2], (at) => addSafetySigns(context, at, 2), { stand: 0, offset: 2.6 });
    againstWall(context, random.pick(beside), [2, 0.6], (at) => addServiceBench(context, at), {
        offset: outwards * 5.8,
    });
    for (let drum = random.integer(1, 3); drum > 0; drum--)
        againstWall(context, random.pick(beside), [0.7, 0.7], (at) => addServiceDrum(context, at), {
            offset: outwards * random.range(-2, 6.5),
        });
    // One over the door that never fails, and the rest hung low over the floor, where they are of some use.
    const hang = (at: Vec2, height: number, state: FixtureState) =>
        addHungLamp(context, [at[0], height, at[1]], state, context.ceilingHeight - height);
    hang(from(0.5, 3.5), wayDown.climbs + 2.35, 'lit');
    for (const side of [-1, 1]) hang(from(side * 4.6, 6.4), 3.3, fixtureState(random, { flickering: 0.3, dead: 0.08 }));
    hang(from(0, 9.6), 3.4, 'lit');
};

/** The room under a lock where it lets out into the back of any other place. */
const lockRoom: Archetype = {
    zone: 'service',
    label: 'The lock room',
    weight: 0,
    keepsSquare: true,
    holdsOddities: false,
    takesStairs: false,
    build: (context) => buildLockRoom(context),
};

/** The same room off a line of the metro, tiled as the line is, its lock let into the iron they shut the river out with. */
const metroFloodRoom: Archetype = {
    zone: 'metro',
    label: 'Floodgate',
    weight: 0,
    holdsOddities: false,
    takesStairs: false,
    build: (context) => buildLockRoom(context, metroIronOf(context)),
};

export const seaLockArchetypes = { seaHatch, lockRoom, metroFloodRoom };
