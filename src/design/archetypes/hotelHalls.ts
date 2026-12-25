import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulb } from '../../construction/elements/lighting';
import { addPlainChair } from '../../construction/elements/surreal';
import { addArmchair, addFlushLight, addReceptionDesk } from '../../construction/props/grandProps';
import {
    addCoatConveyor,
    addLongBar,
    addSheetHill,
    addSupperBooth,
    addTableForOne,
    supperBooth,
} from '../../construction/props/hotelHallProps';
import { addLinenShelves } from '../../construction/props/salonProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { oppositeSide, sides } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { lowerCeiling } from './cityRecipes';
import { alongSolidWalls, maybeDaylight } from './grandKit';
import { axisFrame, axisFrameTowards, preferredAxis, solidSides, twinsIn } from './recipes';

/**
 * Where the long bar stands: against a wall, or else far enough out of a doorway's reach for a dark passage to run
 * behind it. The longest that fits, in the middle of its side if it can.
 */
const standFor = (context: ChunkContext) => {
    const { random, size, placement } = context;
    const walls = solidSides(context);
    const others = random.shuffle(sides.filter((side) => !walls.includes(side)));
    for (const length of [10.4, 8, 6])
        for (const side of [...walls, ...others]) {
            const frame = axisFrame(side === 'n' || side === 's' ? 'x' : 'z');
            const [into, from] = side === 'n' || side === 'w' ? ([1, 0] as const) : ([-1, size] as const);
            const bar = from + into * (walls.includes(side) ? 2.05 : 4.7);
            const reach: Vec2 = [bar - into * 1.8, bar + into * 1.1];
            for (const middle of [size / 2, size / 2 - 2, size / 2 + 2])
                if (
                    placement.claim(frame.rect([middle - length / 2 - 0.12, middle + length / 2 + 0.12], reach), {
                        ignoreCorners: true,
                    })
                )
                    return { frame, into, from, bar, middle, length };
        }
};

/**
 * A bar lounge: one black bar the whole length of a tall room, a wall of bottles lit from behind up to the ceiling, and
 * no other light; its stools all pushed in. Along the far side a row of armchairs exactly alike, every one of them turned to the bar.
 */
const barLounge: Archetype = {
    zone: 'hotel',
    label: 'Bar lounge',
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        const { size } = context;
        context.raiseCeiling(5.6);
        const stand = standFor(context);
        if (!stand) return;

        const { frame, into, from, bar, middle, length } = stand;
        addLongBar(context, { position: frame.point(middle, bar), turns: frame.facingAcross(into) }, length, 4.4);
        for (const along of [middle - length * 0.29, middle + length * 0.29]) {
            const [x, z] = frame.point(along, bar + into * 0.9);
            context.addLight([x, 2.3, z], { color: 0xffb86a, candela: 18, behavior: steadyLight });
        }
        const chairs = from + into * 12.4;
        const alike = twinsIn(context);
        for (let along = 2.6; along < size - 2; along += 1.8) {
            const position = frame.point(along, chairs);
            if (Math.abs(along - size / 2) > 1 && context.placement.claim(rectAround(position, 0.5)))
                alike(() =>
                    addArmchair(
                        context,
                        { position, turns: frame.facingAcross(into === 1 ? -1 : 1), decay: 'whole' },
                        'grandVelvetGreen',
                    ),
                );
        }
    },
};

/**
 * A breakfast room laid for people who are all travelling alone: small round tables in ranks under white cloths, one cup,
 * one plate and one chair to each, and every chair facing the same way, to the windows.
 */
const breakfastRoom: Archetype = {
    zone: 'hotel',
    label: 'Breakfast room',
    weight: 1.4,
    build: (context) => {
        context.standAlone();
        const { random, size, placement } = context;
        const [wall] = solidSides(context);
        const daylit =
            wall !== undefined &&
            maybeDaylight(context, 1, {
                sides: [wall],
                glass: ['backlitPanesWarm', 'backlitMilk', 'backlitLeaded'],
                layout: 'tall',
                frame: 'brass',
                strength: 1.1,
            });
        if (!daylit) lowerCeiling(context, random.pick([2.6, 2.8]));
        const frame = wall ? axisFrameTowards(wall) : axisFrame(preferredAxis(context));
        const facing = wall ? frame.facingAlong(1) : frame.facingAlong(random.pick([1, -1]));
        const ahead = facing === frame.facingAlong(1) ? 1 : -1;
        const alike = twinsIn(context);
        for (let rank = 0; rank < 6; rank++)
            for (let file = 0; file < 6; file++) {
                const [along, across] = [2.4 + rank * 2.24, 2 + file * 2.4];
                const seat = along - ahead * 0.72;
                if (
                    !placement.claim(
                        frame.rect(
                            [Math.min(seat, along) - 0.45, Math.max(seat, along) + 0.45],
                            [across - 0.45, across + 0.45],
                        ),
                    )
                )
                    continue;

                const back = frame.facingAlong(ahead === 1 ? -1 : 1);
                addTableForOne(context, { position: frame.point(along, across), turns: back });
                alike(() =>
                    addPlainChair(context, { position: frame.point(seat, across), turns: facing, decay: 'whole' }),
                );
            }
        if (daylit) return;

        for (const along of [4, 8, 12]) addFlushLight(context, frame.point(along, size / 2), 7);
    },
};

/**
 * The linen store at the foot of the laundry chute. The chute has been dropping bundles of sheets into this one room for
 * years, and nobody has come for them: they lie in a hill that nearly reaches its mouth.
 */
const linenStore: Archetype = {
    zone: 'hotel',
    label: 'Linen store',
    weight: 1.2,
    build: (context) => {
        context.standAlone();
        const { random, size, placement } = context;
        context.raiseCeiling(6.6);
        const at: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(-0.5, 0.5)];
        const radius = random.range(3.4, 4);
        placement.reserve(rectAround(at, radius));
        addSheetHill(context, at, radius, random.range(2.9, 3.5));
        const alike = twinsIn(context);
        alongSolidWalls(context, 2.2, [2, 0.6], (position, turns) =>
            alike(() => addLinenShelves(context, { position, turns }, 2)),
        );
        for (const [dx, dz] of [
            [-1, -1],
            [1, 1],
        ]) {
            const [x, z] = [at[0] + dx * radius * 0.95, at[1] + dz * radius * 0.95];
            addBulb(context, [x, 3, z], {
                cableTop: context.ceilingHeight,
                candela: 16,
                state: context.lampsOffAt([x, z]) ? 'dead' : 'lit',
            });
        }
    },
};

/**
 * A cloakroom whose coats never stop: behind a long counter they travel by on their rails, in at one hatch and out at
 * the other, one rail this way and the next one back. Nobody is there to hand one over.
 */
const cloakroomHall: Archetype = {
    zone: 'hotel',
    label: 'Cloakroom',
    weight: 1,
    build: (context) => {
        context.standAlone();
        const { random, size, placement } = context;
        const [wall] = solidSides(context);
        const frame = wall ? axisFrameTowards(oppositeSide[wall]) : axisFrame(preferredAxis(context));
        // The frame runs away from the wall the rails stand by, and the rails across it.
        const middle = size / 2;
        const counter = 8.4;
        if (placement.claim(frame.rect([counter - 0.45, counter + 0.45], [middle - 4.5, middle + 4.5])))
            addReceptionDesk(
                context,
                { position: frame.point(counter, middle), turns: frame.facingAlong(1), decay: 'whole' },
                8.6,
            );
        const start = random.pick([0, 1]);
        for (const [rail, along] of [2.9, 4.5, 6.1].entries()) {
            const length = [12.4, 12.4, 11][rail];
            if (!placement.claim(frame.rect([along - 0.5, along + 0.5], [middle - length / 2, middle + length / 2])))
                continue;

            addCoatConveyor(
                context,
                {
                    position: frame.point(along, middle),
                    turns: frame.facingAlong((rail + start) % 2 ? 1 : -1),
                },
                length,
            );
        }
        for (const across of [4, 12]) {
            addFlushLight(context, frame.point(3.7, across), 6);
            addFlushLight(context, frame.point(11, across), 5);
        }
    },
};

/** The supper club's measures: how many booths, how far out each may stand, the first that is clear of the doorways, and how wide its dance floor is. */
const club = { booths: 8, out: [5.65, 5.3, 4.95, 4.6], floor: 3.2 } as const;

/**
 * The dining room, which is a supper club. Eight high-backed booths of one velvet stand in a ring, all of them open to a round
 * dance floor, a small red lamp on the table in each. A spotlight is on the middle of the floor, and there is nobody in it.
 */
const diningRoom: Archetype = {
    zone: 'hotel',
    label: 'Supper club',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.raiseCeiling(4.8);
        const { size, mesh, placement } = context;
        const middle = size / 2;
        const velvet = wingRandom(context.info, 'supper velvet').pick([
            'velvet',
            'grandVelvetGreen',
            'plumVelvet',
        ] as const);
        mesh.disc('officeParquet', [middle, middle], [0, club.floor], 0.012);
        mesh.disc('brass', [middle, middle], [club.floor, club.floor + 0.07], 0.014);
        for (let booth = 0; booth < club.booths; booth++) {
            const angle = ((booth + 0.5) / club.booths) * Math.PI * 2;
            const [out, off] = [Math.cos(angle), Math.sin(angle)];
            const position = club.out
                .map((radius): Vec2 => [middle + out * radius, middle + off * radius])
                .find((at) => placement.claim(rectAround(at, supperBooth.back * 0.92), { ignoreCorners: true }));
            if (position)
                addSupperBooth(context, { position, turns: 0, pose: { yaw: Math.atan2(-out, -off) } }, velvet);
        }
        placement.reserve(rectAround([middle, middle], club.floor));
        context.addFloodlight([middle, 4.7, middle], [middle, 0, middle], {
            spread: 0.3,
            color: 0xfff2dc,
            candela: 60,
            behavior: steadyLight,
        });
        context.addSight([middle, middle], club.floor, 'nostalgic');
    },
};

export const hotelHallArchetypes = {
    diningRoom,
    barLounge,
    breakfastRoom,
    linenStore,
    cloakroomHall,
} satisfies Record<string, Archetype>;
