import type { ChunkContext } from '../../construction/ChunkContext';
import { addCarHelix } from '../../construction/elements/carHelix';
import { deck } from '../../construction/elements/yardFronts';
import { addWhiteChair } from '../../construction/props/outdoorProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { type Court, courtOf } from './courtKit';

/**
 * The yards the night's places come out into: the open deck of a car park, and the back of a club.
 */

/** The bays painted on the deck: how wide and deep one is, how far out from the wall a row starts, and its lines. */
const bays = { wide: 2.6, deep: 4.6, from: 1.2, corner: 6, line: 0.11 } as const;

/** A quarter of the deck's paint: a row along each wall, and half of the double row down the middle of the court. */
const paintBays = ({ mesh, size }: ChunkContext, { rect }: Court): void => {
    const { wide, deep, from, corner, line } = bays;
    const paint = (u: Vec2, v: Vec2) => {
        const { x0, z0, x1, z1 } = rect(u, v);
        mesh.box('roadPaint', [x0, 0, z0], [x1, 0.006, z1], ['bottom']);
    };
    for (let along = corner; along < size - 0.5; along += wide) {
        paint([along, along + line], [from, from + deep]);
        paint([from, from + deep], [along, along + line]);
    }
    for (let along = size - line / 2; along > corner; along -= wide)
        paint([along - line / 2, along + line / 2], [size - deep, size]);
    paint([corner, size], [size - line / 2, size]);
};

/** The helix of the car park in one corner of the court, a lamp of its own at its foot. */
const raiseHelix = (context: ChunkContext, { point }: Court): void => {
    const inset = 6.2;
    const center = point(inset, inset);
    const wall = point(0, inset);
    context.placement.claim(rectAround(center, 1.6), { ignoreOpenEdges: true });
    addCarHelix(context, {
        center,
        startAngle: Math.atan2(wall[1] - center[1], wall[0] - center[0]),
        toDecks: inset - deck.out,
    });
    const [x, z] = point(inset + 2.6, inset + 2.6);
    context.addLight([x, 2.6, z], { color: 0xffa64d, candela: 7, behavior: { kind: 'steady' } });
    context.addSight(center, 4);
};

/**
 * The open deck of a car park: out from under its low ceiling, and there it goes on up all round, deck on deck with the
 * lamps still burning in each, the round ramp in one corner and the whole of the floor empty under the rain.
 */
export const openDeck: Archetype = {
    zone: 'courtyard',
    label: 'Open deck',
    weight: 1,
    courtOf: ['parking'],
    build: (context) => {
        context.finishIn({ floor: 'wetAsphalt' });
        context.standFronts(16.1);
        context.standAlone();
        const court = courtOf(context);
        paintBays(context, court);
        const [x, z] = court.point(2.4, 11);
        context.addLight([x, 2.4, z], { color: 0xffa64d, candela: 9, behavior: { kind: 'steady' } });
        if (court.first) raiseHelix(context, court);
    },
};

/** The strings of bulbs over the back yard: where they leave the walls, the hoop they all run down to, and their slack. */
const strings = { from: 9.4, apart: 3.2, hoop: 3.3, ring: 0.85, sag: 1.1, spacing: 0.7, pieces: 16 } as const;

/** One string from a wall down to the hoop in the middle, hanging slack, a bulb every half metre and a few of them dead. */
const hangString = (context: ChunkContext, [ax, az]: Vec2, [bx, bz]: Vec2): void => {
    const { mesh, random } = context;
    const { from, hoop, sag, spacing, pieces } = strings;
    const at = (t: number): Vec3 => [
        ax + (bx - ax) * t,
        from + (hoop - from) * t - sag * 4 * t * (1 - t),
        az + (bz - az) * t,
    ];
    for (let piece = 0; piece < pieces; piece++)
        mesh.tube('metalDark', at(piece / pieces), at((piece + 1) / pieces), 0.008, 3);
    const length = Math.hypot(bx - ax, from - hoop, bz - az);
    for (let along = spacing; along < length - 0.3; along += spacing) {
        const [x, y, z] = at(along / length);
        const material = random.chance(0.05) ? 'darkWindow' : 'yardBulb';
        mesh.box(material, [x - 0.028, y - 0.11, z - 0.028], [x + 0.028, y - 0.035, z + 0.028]);
    }
};

/** A quarter of the strings, from its two walls to the hoop over the middle of the court. */
const stringQuarter = (context: ChunkContext, { point }: Court): void => {
    const { size } = context;
    const { apart, ring } = strings;
    const middle = point(size, size);
    const hang = (u: number, v: number) => {
        const anchor = point(u, v);
        const away = Math.hypot(anchor[0] - middle[0], anchor[1] - middle[1]);
        const end: Vec2 = [
            middle[0] + ((anchor[0] - middle[0]) * ring) / away,
            middle[1] + ((anchor[1] - middle[1]) * ring) / away,
        ];
        hangString(context, anchor, end);
    };
    hang(0.15, 0.15);
    for (let along = apart; along < size; along += apart) {
        hang(along, 0.15);
        hang(0.15, along);
    }
};

/**
 * Where people went for air behind the club: every string of bulbs still lit, all of them running down from the roofs to
 * one hoop in the middle, and under it one white chair.
 */
export const clubYard: Archetype = {
    zone: 'courtyard',
    label: 'Behind the club',
    weight: 1,
    courtOf: ['club', 'arcade'],
    build: (context) => {
        const { size, mesh } = context;
        context.finishIn({ floor: 'wetAsphalt' });
        context.standFronts(12);
        context.standAlone();
        const court = courtOf(context);
        const { point, first } = court;
        stringQuarter(context, court);
        const [x, z] = point(size - 3.5, size - 3.5);
        context.addLight([x, 3, z], { color: 0xffbe78, candela: 16, behavior: { kind: 'steady' } });
        if (!first) return;

        const [middleX, middleZ] = point(size, size);
        mesh.torus('metalDark', [middleX, strings.hoop, middleZ], strings.ring, 0.025, { axis: 'y' });
        const seat = point(size - 0.45, size - 0.45);
        context.placement.claim(rectAround(seat, 0.42), { ignoreOpenEdges: true });
        addWhiteChair(context, { position: seat, turns: 0 });
        context.addSight(seat, 3, 'tender');
    },
};
