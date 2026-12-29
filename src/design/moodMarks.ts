import type { ChunkContext } from '../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { addOfficeChair } from '../construction/props/officeProps';
import { addRockBlob } from '../construction/props/rockProps';
import type { MaterialKey } from '../materials/materialCatalog';
import { typedEntries, typedKeys } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import { rectAround } from '../shared/rect';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Mood } from '../types/moods';
import { sides, type ZoneId } from '../types/world';
import { claimFreeSpot } from './archetypes/recipes';
import { isDarkHall } from './darkHalls';
import { wingRandom } from './moods';

/**
 * What a mood leaves in the places that have little of their own for it to bend: caves, canyons, open land, tunnels and works
 * have hardly a chair in them to lift off the floor. Where its hold on such a room is firm (`moodHold.ts`) it may leave one
 * thing, the same through a wing, as the wings are dressed.
 */
const markConfig = {
    /** The odds of a mark in a room of a place that holds little, where the hold is full, and in any other. */
    odds: { sparse: 0.6, other: 0.12 },
    /** Holds under this leave nothing. */
    least: 0.25,
    /** A room that has drawn this many triangles has enough in it. */
    mostTriangles: 60_000,
} as const;

const sparse: ReadonlySet<ZoneId> = new Set([
    'cave',
    'canyon',
    'cornfield',
    'field',
    'downs',
    'desert',
    'winter',
    'swamp',
    'sea',
    'backyards',
    'cemetery',
    'gasworks',
    'works',
    'megablock',
    'street',
    'alley',
    'sewer',
    'metro',
    'nightPools',
    'poolrooms',
    'flats',
    'houses',
    'fair',
    'skyway',
    'megastructure',
    'mainframe',
    'parking',
    'brutalist',
]);

/** The rock that hangs in the air of a place, where it has rock of its own; plain stone elsewhere. */
const hangingRock: Partial<Record<ZoneId, MaterialKey>> = {
    canyon: 'canyonRock',
    desert: 'sandstone',
    works: 'grimeConcrete',
    gasworks: 'grimeConcrete',
    megablock: 'concrete',
    megastructure: 'concrete',
    brutalist: 'concrete',
};

/** The least height at which something may hang over heads, in metres. */
const overhead = 2.5;

/** Stones going up in a slow winding line, each bigger than the last, with nothing holding them. */
const hangingStones = (context: ChunkContext, random: SeededRandom): boolean => {
    const top = Math.min(context.reachAbove(0) - 0.7, 11);
    if (top < overhead + 0.8) return false;

    const { size, info } = context;
    const material = hangingRock[info.record.zone] ?? (context.isOutdoor ? 'sandstone' : info.zone.materials.wallUpper);
    const middle: Vec2 = [random.range(5, size - 5), random.range(5, size - 5)];
    const ground = context.groundHeight(middle);
    const count = random.integer(7, 11);
    const start = random.range(0, Math.PI * 2);
    const winds = random.range(1.1, 1.9) * Math.PI * (random.chance(0.5) ? 1 : -1);
    for (let index = 0; index < count; index++) {
        const along = index / (count - 1);
        const angle = start + winds * along;
        const reach = 1.2 + 2.4 * along;
        const radius = 0.1 + 0.42 * along * along;
        const height = ground + overhead + radius + (top - overhead - radius) * along;
        addRockBlob(
            context,
            [middle[0] + Math.cos(angle) * reach, height, middle[1] + Math.sin(angle) * reach],
            [radius, radius * random.range(0.65, 0.95), radius * random.range(0.8, 1.1)],
            material,
            0.24,
            1,
        );
    }
    return true;
};

/** A shower that stopped before it reached the floor, every drop of it still there. */
const stillRain = (context: ChunkContext, random: SeededRandom): boolean => {
    const { size, mesh } = context;
    const top = Math.min(context.reachAbove(0) - 0.2, 5.5);
    const radius = random.range(2.2, 3.6);
    const middle: Vec2 = [random.range(radius + 1, size - radius - 1), random.range(radius + 1, size - radius - 1)];
    const ground = context.groundHeight(middle);
    for (let drop = mesh.segments(130, 50); drop > 0; drop--) {
        const angle = random.range(0, Math.PI * 2);
        const reach = Math.sqrt(random.next()) * radius;
        const [x, z] = [middle[0] + Math.cos(angle) * reach, middle[1] + Math.sin(angle) * reach];
        const foot = ground + random.range(0.25, top - 0.2);
        const length = random.range(0.05, 0.11);
        mesh.taperedTube('chrome', [x, foot, z], [x, foot + length, z], [0.013, 0.001], 3, true);
    }
    return true;
};

/** Long black thorns come up through the floor, every one of them leaning the same way. */
const thorns = (context: ChunkContext, random: SeededRandom): boolean => {
    const wing = wingRandom(context.info, 'thorns');
    const heading = wing.range(0, Math.PI * 2);
    const tallest = Math.min(3.4, context.reachAbove(0) - 0.4);
    let grown = 0;
    const wanted = random.integer(6, 10);
    for (let thorn = 0; thorn < wanted; thorn++) {
        const position = claimFreeSpot(context, random, [0.12, 0.12], { clearance: 0.6, attempts: 8 });
        if (!position) continue;

        const height = tallest * random.range(0.45, 1);
        const lean = height * random.range(0.18, 0.3);
        const [x, z] = position;
        const ground = context.groundHeight(position);
        const tip: Vec3 = [x + Math.cos(heading) * lean, ground + height, z + Math.sin(heading) * lean];
        context.mesh.taperedTube('charBlack', [x, ground - 0.1, z], tip, [0.07, 0.004], 6, true);
        context.addCircleCollider(position, 0.1);
        grown++;
    }
    return grown > 2;
};

/** The outline of a bare left foot, heel at the origin and toes along the second coordinate, in metres. */
const sole: readonly Vec2[] = [
    [0, -0.02],
    [0.034, 0],
    [0.036, 0.06],
    [0.02, 0.115],
    [0.045, 0.17],
    [0.042, 0.215],
    [0.012, 0.25],
    [-0.024, 0.24],
    [-0.043, 0.2],
    [-0.046, 0.13],
    [-0.04, 0.05],
    [-0.03, 0],
];

/** One print of a bare foot at `heel`, its toes towards `ahead`, on a face looking along `normal`. */
const addPrint = (context: ChunkContext, heel: Vec3, ahead: Vec3, normal: Vec3, isLeft: boolean): void => {
    const [ax, ay, az] = ahead;
    const [nx, ny, nz] = normal;
    const across: Vec3 = [ay * nz - az * ny, az * nx - ax * nz, ax * ny - ay * nx];
    const at = ([side, along]: Vec2): Vec3 => {
        const s = isLeft ? side : -side;
        return [0, 1, 2].map(
            (axis) => heel[axis] + across[axis] * s + ahead[axis] * along + normal[axis] * 0.007,
        ) as Vec3;
    };
    const middle = at([0, 0.11]);
    sole.forEach((point, index) => {
        context.mesh.triangle('charBlack', [middle, at(point), at(sole[(index + 1) % sole.length])], normal);
    });
};

const stride = 0.36;

/**
 * Prints of bare wet feet that cross the floor to a wall and go on up it as if nothing had changed. Under the sky they cross
 * the ground and stop.
 */
const prints = (context: ChunkContext, random: SeededRandom): boolean => {
    const { size, isOutdoor } = context;
    const walls = sides.filter((side) => context.info.edges[side].shape.kind === 'wall');
    if (!isOutdoor && !walls.length) return false;

    const side = random.pick(isOutdoor ? sides : walls);
    const along = random.range(2.5, size - 2.5);
    const [nx, , nz] = wallFaceNormal(side);
    const climb = Math.min(context.headroom - 0.4, 3.4);
    if (!isOutdoor && !context.mountOnWall(side, [along - 0.3, along + 0.3], [0, climb])) return false;

    const far = random.range(5, 8);
    const stops = isOutdoor ? random.range(3, 5) : 0.12;
    const steps = Math.floor((far - stops) / stride);
    const pointAt = (distance: number, off: number): Vec3 => {
        const [x, , z] = wallFacePoint(side, along, 0);
        return [x + nx * distance - nz * off, 0, z + nz * distance + nx * off];
    };
    let left = 0;
    for (let step = 0; step < steps; step++) {
        const isLeft = step % 2 === 0;
        const [x, , z] = pointAt(far - step * stride, isLeft ? -0.1 : 0.1);
        const ground = context.groundHeight([x, z]);
        // On a slope a flat print would stand out of the ground, and nothing is printed under what stands there.
        const isLevel = Math.abs(context.groundHeight([x - nx * 0.25, z - nz * 0.25]) - ground) < 0.012;
        if (!isLevel || !context.isUnoccupied(rectAround([x, z], 0.16, 0.16))) continue;

        addPrint(context, [x, ground, z], [-nx, 0, -nz], [0, 1, 0], isLeft);
        left++;
    }
    if (isOutdoor) return left > 3;

    for (let height = 0.15, step = steps; height < climb - 0.3; height += stride, step++) {
        const isLeft = step % 2 === 0;
        const [x, , z] = pointAt(0, isLeft ? -0.1 : 0.1);
        addPrint(context, [x, height, z], [0, 1, 0], [nx, 0, nz], isLeft);
    }
    return true;
};

/** One chair out in the middle of it, with its back to the way anybody would look. */
const oneChair = (context: ChunkContext, random: SeededRandom): boolean => {
    const position = claimFreeSpot(context, random, [0.35, 0.35], { clearance: 0.9 });
    if (!position) return false;

    const pose = { yaw: random.range(-0.3, 0.3) };
    addOfficeChair(context, { position, turns: random.pick([0, 1, 2, 3] as const), pose }, 'wooden');
    return true;
};

const marks = { hangingStones, stillRain, thorns, prints, oneChair };
type Mark = keyof typeof marks;

/** What each mood leaves, by odds. */
const marksByMood: Record<Mood, Partial<Record<Mark, number>>> = {
    serene: {},
    hopeful: {},
    solitary: { oneChair: 1 },
    curious: { hangingStones: 1 },
    lonely: { oneChair: 1 },
    melancholy: { oneChair: 2, stillRain: 1 },
    dreamy: { hangingStones: 2, stillRain: 1 },
    eerie: { stillRain: 2, prints: 1, oneChair: 1, hangingStones: 0.6 },
    creepy: { prints: 2, thorns: 0.6, oneChair: 0.6 },
    menacing: { thorns: 2, hangingStones: 0.5 },
};

/** Where nothing is left on the ground: the bed of the sea, the ways over the clouds, deep mud, and corn taller than any of it. */
const groundless: ReadonlySet<ZoneId> = new Set(['sea', 'skyway', 'swamp', 'cornfield']);

const suitsPlace = (mark: Mark, zone: ZoneId): boolean =>
    mark === 'hangingStones' || mark === 'stillRain' || !groundless.has(zone);

/**
 * Leaves in a finished room what its mood leaves there, now and then, where its hold is firm. Draws on a stream of its own,
 * and takes only floor the room left free. Returns what it left.
 */
export const leaveMark = (context: ChunkContext): Mark | undefined => {
    const { coordinates, worldSeed, record } = context.info;
    const { zone, mood, hold = 0 } = record;
    const { odds, least, mostTriangles } = markConfig;
    if (!mood || hold < least || context.isHome || context.isSpokenFor || isDarkHall(record.archetype))
        return undefined;
    if (context.mesh.layoutTriangles > mostTriangles) return undefined;

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'mark'));
    if (!random.chance((sparse.has(zone) ? odds.sparse : odds.other) * hold)) return undefined;

    const weights = Object.fromEntries(typedEntries(marksByMood[mood]).filter(([mark]) => suitsPlace(mark, zone)));
    if (!typedKeys(weights).length) return undefined;

    const mark = wingRandom(context.info, `mark ${mood}`).weighted<Mark>(weights);
    let isLeft = false;
    context.withRandom(random, () => {
        isLeft = marks[mark](context, random);
    });
    return isLeft ? mark : undefined;
};
