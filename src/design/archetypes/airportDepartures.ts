import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFrame } from '../../construction/elements/levels';
import {
    addArch,
    addCheckIn,
    addKiosk,
    addScreen,
    addScreening,
    addStanchions,
    archWide,
    checkIn,
    screeningSize,
} from '../../construction/props/departureProps';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { oppositeSide, turnsFromWall } from '../../types/world';
import { wearOf, wearStateOf } from '../wear';
import { frameOf, hall, standInLine, wearStream } from './airportKit';
import type { Archetype } from './archetype';
import { footprintOf } from './recipes';

/** How far from the back wall of the hall the desks face out, and the belts of the line before them: each from where to where along it. */
const line = { desks: 4.35, rows: [6.3, 7.45, 8.6, 9.75, 10.9], from: 3.3, to: 12.7, gap: 1.35 } as const;

/** The belts that fold the line back and forth before the desks, and the places in it one behind another from its head. */
const foldLine = (context: ChunkContext, point: (along: number, deep: number) => Vec2): Vec2[] => {
    const { rows, from, to, gap } = line;
    const state = wearStateOf(wearOf(context.info));
    const random = wearStream(context, 'belts');
    const places: Vec2[] = [];
    for (const [row, deep] of rows.entries()) {
        // Every other belt stops short at one end, and the rest at the other, so that the line turns there.
        const [start, end] = row % 2 ? [from + gap, to] : [from, to - gap];
        const posts = Array.from({ length: 5 }, (_, post) => point(start + ((end - start) * post) / 4, deep));
        addStanchions(context, posts, { state, random });
        const next = rows[row + 1];
        if (next === undefined) continue;

        const walk = Array.from({ length: 8 }, (_, place) => from + 0.7 + place * 1.14);
        for (const along of row % 2 ? walk : walk.reverse()) places.push(point(along, (deep + next) / 2));
    }
    return places;
};

/**
 * Check-in: two ranks of desks with their screens dark and their belts stopped, and before them the belts of a line that folds back and forth
 * for hundreds of people. Nobody has to walk all of it, and everybody does.
 */
const airportCheckIn = hall('Check-in', 2, (context) => {
    const { random, placement } = context;
    const { ahead } = frameOf(context);
    const back = oppositeSide[ahead];
    const wall = wallFrame(back);
    const count = 3;
    const awake = random.integer(0, count * 2 - 1);
    // A rank to either side of the column that stands between them.
    for (const [rank, along] of [4.1, 11.9].entries()) {
        const long = count * checkIn.each;
        const at: PropPlacement = { position: wall.point(along, line.desks), turns: turnsFromWall[back] };
        placement.claim(
            wall.rect([along - long / 2, along + long / 2], [line.desks - checkIn.deep, line.desks + 0.2]),
            {
                borderMargin: 0,
            },
        );
        addCheckIn(context, at, { count, awake: Math.floor(awake / count) === rank ? awake % count : undefined });
    }
    const { rows, from, to } = line;
    placement.claim(wall.rect([from, to], [rows[0], rows[rows.length - 1]]), { borderMargin: 0 });
    const places = foldLine(context, wall.point);
    standInLine(context, places, turnsFromWall[ahead]);
    for (const along of [5, 6, 10, 11]) {
        const at: PropPlacement = { position: wall.point(along, 12.7), turns: turnsFromWall[back] };
        if (placement.claim(footprintOf(at, [0.5, 0.5]), { borderMargin: 0.3 }))
            addKiosk(context, at, random.chance(0.3));
    }
    context.addSight(wall.point(8, 8), 3, 'sombre');
});

/** How far from the back of the hall the glass stands that everybody had to go round or through, and how far along it the two lanes are. */
const control = { deep: 7.6, lanes: [3.9, 12.1], beside: 1.15 } as const;

/**
 * Security: two machines for the bags, an arch beside each, and milky glass between. The rollers have stopped. There is a pair of shoes
 * in a tray on the far side.
 */
const airportSecurity = hall('Security', 1.4, (context) => {
    const { random, size, placement } = context;
    const { ahead } = frameOf(context);
    const back = oppositeSide[ahead];
    const wall = wallFrame(back);
    const { deep, lanes, beside } = control;
    const turns = turnsFromWall[back];
    const shoes = wearStream(context, 'trays');
    const isBusy = random.integer(0, 1);
    /** Where the glass has to let something through: from where to where along it. */
    const gaps: Vec2[] = [];
    for (const [lane, along] of lanes.entries()) {
        const machine: PropPlacement = { position: wall.point(along, deep), turns };
        placement.claim(footprintOf(machine, screeningSize), { borderMargin: 0 });
        addScreening(context, machine, { isAwake: lane === isBusy, random: shoes });
        // The arch is on the side towards the middle of the hall.
        const arch = along + (along < size / 2 ? 1 : -1) * beside;
        const at: PropPlacement = { position: wall.point(arch, deep), turns };
        placement.claim(rectAround(at.position, 0.6), { borderMargin: 0 });
        addArch(context, at, lane === isBusy);
        const half = archWide / 2 + 0.13;
        gaps.push([Math.min(along - 0.46, arch - half), Math.max(along + 0.46, arch + half)]);
    }
    // Round both ends of it, and between the lanes, where whoever worked there stood.
    for (const [from, to] of [
        [1.5, gaps[0][0]],
        [gaps[0][1], 7.1],
        [8.9, gaps[1][0]],
        [gaps[1][1], size - 1.5],
    ]) {
        const middle = wall.point((from + to) / 2, deep);
        context.withFrame({ position: middle, turns }, () => addScreen(context, (from - to) / 2, (to - from) / 2));
    }
    placement.claim(wall.rect([1.5, size - 1.5], [deep - 0.3, deep + 0.3]), { borderMargin: 0 });
    const arch = lanes[isBusy] + (isBusy ? -1 : 1) * beside;
    const places = Array.from({ length: 7 }, (_, place) => wall.point(arch, deep - 0.95 - place * 0.93));
    standInLine(
        context,
        places.filter((at) => placement.claim(rectAround(at, 0.36), { borderMargin: 0.3 })),
        turnsFromWall[back],
    );
    context.addSight(wall.point(8, deep), 3, 'sombre');
});

export const airportDepartureArchetypes = { airportCheckIn, airportSecurity } satisfies Record<string, Archetype>;
