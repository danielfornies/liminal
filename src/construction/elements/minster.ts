import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import { cross, minus } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { FacadeStyle } from '../../types/zones';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import {
    type EdgeOwner,
    edgeOpeningHeight,
    edgeOpeningLevel,
    edgeWallBottom,
    edgeWallHeight,
    ownStoneOn,
} from '../walls';
import { archHead, type FacadeBuilder } from './facadeSite';
import { roomBehind } from './rooftops';

/**
 * How a cathedral is built on its outside, in metres:
 *
 * - `bays` of it to an edge, a buttress between every two, and one shared with the next stretch at either end.
 * - A buttress is a pilaster no deeper than anyone would notice up to `reach`, and its full depth over that, stepping back
 *   once on its way up to a pinnacle.
 * - A pair of lancets in each bay, a few with a light in them, and a steep gable over it.
 * - Now and then a spire, standing back over the roof.
 */
const minster = {
    bays: 3,
    buttress: { wide: 1.1, reach: 3.3, shallow: 0.18, deep: 1.05, upper: 0.6, stepsAt: 0.62 },
    pinnacle: { wide: 0.62, shaft: 1.5, tall: [4.4, 5.6] },
    lancet: { wide: 0.85, apart: 1.35, sill: 5.2, under: 3.6, least: 2.5, out: 0.07 },
    gable: { inset: 0.5, tall: [3.8, 4.4], back: 5 },
    spire: { odds: 0.3, wide: 3.2, tower: 4.5, tall: [13, 19], back: 1 },
    /** How far the face of a gable stands before the wall under it, and how much of a wall there must be for any of this. */
    proud: 0.03,
    least: 9,
    roof: 'slate',
    dark: 'darkWindow',
    glass: { stainedBlue: 1.2, stainedRuby: 1 },
    lit: 0.22,
} as const;

/** The wall stands bare for its builder: {@link drawMinster} draws all that stands before it and over it. */
export const minsterFacade: FacadeBuilder = { bayWidths: [16, 16], drawBay: () => 0 };

type Frame = {
    mesh: MeshBatcher;
    at: (along: number, up: number, out: number) => Vec3;
    outward: Vec3;
    /** Along the wall, towards its far end. */
    onward: Vec3;
    stone: MaterialKey;
    random: SeededRandom;
    /** Seen from too far off for the slant where a buttress steps back to show. */
    isAfar: boolean;
};

/**
 * Builds the wall on `side` as the outside of a cathedral, where its front is one. A chunk far off draws the same one as
 * when it is built, `behind` the wall's face by so many metres.
 */
export const drawMinster = (
    owner: EdgeOwner,
    mesh: MeshBatcher,
    side: Side,
    style: FacadeStyle | undefined,
    behind = 0,
): void => {
    const stone = ownStoneOn(owner, side);
    if (style !== 'minster' || !stone) return;

    const { info, size } = owner;
    const at = (along: number, up: number, out: number): Vec3 => wallFacePoint(side, along, up, out - behind);
    const frame: Frame = {
        mesh,
        at,
        outward: wallFaceNormal(side),
        onward: minus(at(1, 0, 0), at(0, 0, 0)),
        stone,
        isAfar: behind > 0,
        random: new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'minster', side)),
    };
    const top = edgeWallHeight(owner, side);
    const span = openSpanOf(info.edges[side].shape);
    const head = edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side);
    if (top - Math.max(0, span ? head : 0) < minster.least) return;

    raiseBays(frame, {
        size,
        bottom: edgeWallBottom(owner, side),
        top,
        over: roomBehind(owner, side) > 1,
        ...(span ? { way: { span, head } } : {}),
    });
};

/** The wall the bays stand on: how long it is, from where up to where, whether a lower roof lies behind it, and its way in. */
type Wall = { size: number; bottom: number; top: number; over: boolean; way?: { span: Vec2; head: number } };

/** The buttresses, windows and gables of every bay, and a spire over them now and then. */
const raiseBays = (frame: Frame, { size, bottom, top, over, way }: Wall): void => {
    const { bays, lancet, gable, spire } = minster;
    const { random } = frame;
    const bay = size / bays;
    for (let joint = 0; joint <= bays; joint++) {
        const middle = joint * bay;
        const half = minster.buttress.wide / 2;
        const along: Vec2 = [Math.max(0, middle - half), Math.min(size, middle + half)];
        const isOver = way && along[1] > way.span[0] - 0.3 && along[0] < way.span[1] + 0.3;
        drawButtress(frame, along, [isOver ? way.head + 0.8 : bottom, top]);
    }
    for (let index = 0; index < bays; index++) {
        const [from, to] = [index * bay, (index + 1) * bay];
        const middle = (from + to) / 2;
        const isOver = way && to > way.span[0] && from < way.span[1];
        const sill = Math.max(lancet.sill, isOver ? way.head + 1.6 : 0);
        const springing = top - lancet.under;
        const glass = random.chance(minster.lit) ? random.weighted(minster.glass) : minster.dark;
        if (springing - sill > lancet.least)
            for (const aside of [-1, 1])
                drawLancet(frame, glass, middle + (aside * lancet.apart) / 2, [sill, springing]);
        const peak = top + random.range(...gable.tall);
        drawGable(frame, [from + gable.inset, to - gable.inset], [top - 0.05, peak], over ? gable.back : 0.3);
    }
    if (over && random.chance(spire.odds)) drawSpire(frame, random.range(size * 0.3, size * 0.7), top);
};

/** Slants from one depth to another on its way up, and closed at its sides where the wall goes on past them. */
const drawStage = (frame: Frame, [from, to]: Vec2, [low, high]: Vec2, [lowOut, highOut]: Vec2): void => {
    const { mesh, at, outward, onward, stone } = frame;
    const lean = (lowOut - highOut) / (high - low);
    mesh.quad(
        stone,
        [at(from, low, lowOut), at(to, low, lowOut), at(to, high, highOut), at(from, high, highOut)],
        [outward[0], lean, outward[2]],
    );
    for (const [along, normal] of [
        [from, minus([0, 0, 0], onward)],
        [to, onward],
    ] as const)
        mesh.quad(
            stone,
            [at(along, low, 0), at(along, low, lowOut), at(along, high, highOut), at(along, high, 0)],
            normal,
        );
};

const drawButtress = (frame: Frame, along: Vec2, [foot, top]: Vec2): void => {
    const { reach, shallow, deep, upper, stepsAt } = minster.buttress;
    const { pinnacle } = minster;
    const step = top * stepsAt;
    if (foot < reach) drawStage(frame, along, [foot, reach], [shallow, shallow]);
    const from = Math.max(foot, reach);
    drawStage(frame, along, [from, from + 1.3], [shallow, deep]);
    if (step > from + 1.3) drawStage(frame, along, [from + 1.3, step], [deep, deep]);
    const over = Math.max(step, from + 1.3);
    if (!frame.isAfar) drawStage(frame, along, [over, over + 0.9], [deep, upper]);
    drawStage(frame, along, [frame.isAfar ? over : over + 0.9, top], [upper, upper]);
    const middle = (along[0] + along[1]) / 2;
    const half = Math.min(pinnacle.wide, along[1] - along[0]) / 2;
    const square = [middle - half, middle + half] as const;
    drawPoint(
        frame,
        frame.stone,
        square,
        [upper - pinnacle.wide, upper],
        [top, top + pinnacle.shaft, top + frame.random.range(...pinnacle.tall)],
    );
};

/** A square shaft over the wall, coming to a point: a pinnacle, or a spire on its tower. */
const drawPoint = (
    { mesh, at, stone }: Frame,
    roof: MaterialKey,
    [from, to]: readonly [number, number],
    [back, front]: Vec2,
    [low, eaves, tip]: Vec3,
): void => {
    const corners: Vec2[] = [
        [from, back],
        [to, back],
        [to, front],
        [from, front],
    ];
    const heart = at((from + to) / 2, 0, (back + front) / 2);
    const point = at((from + to) / 2, tip, (back + front) / 2);
    for (const [index, [along, out]] of corners.entries()) {
        const [nextAlong, nextOut] = corners[(index + 1) % corners.length];
        const [a, b] = [at(along, low, out), at(nextAlong, low, nextOut)];
        const outward: Vec3 = [(a[0] + b[0]) / 2 - heart[0], 0, (a[2] + b[2]) / 2 - heart[2]];
        const [c, d] = [at(nextAlong, eaves, nextOut), at(along, eaves, out)];
        mesh.quad(stone, [a, b, c, d], outward);
        const slope = Math.hypot(outward[0], outward[2]) / (tip - eaves);
        mesh.triangle(roof, [d, c, point], [outward[0], slope * Math.hypot(outward[0], outward[2]), outward[2]]);
    }
};

/** A tall window coming to a point. */
const drawLancet = (
    { mesh, at, outward }: Frame,
    glass: MaterialKey,
    middle: number,
    [sill, springing]: Vec2,
): void => {
    const { wide, out } = minster.lancet;
    const arch = archHead('pointed', [middle - wide / 2, middle + wide / 2], springing, 4);
    const [left, right] = [arch[0], arch[arch.length - 1]];
    mesh.quad(
        glass,
        [at(left[0], sill, out), at(right[0], sill, out), at(right[0], springing, out), at(left[0], springing, out)],
        outward,
    );
    for (let index = 1; index + 1 < arch.length; index++)
        mesh.triangle(glass, [at(...left, out), at(...arch[index], out), at(...arch[index + 1], out)], outward);
};

/** A steep gable of stone over a bay, its roof running `back` over the building. */
const drawGable = ({ mesh, at, outward, stone }: Frame, [from, to]: Vec2, [eaves, peak]: Vec2, back: number): void => {
    const middle = (from + to) / 2;
    const { proud, roof } = minster;
    mesh.triangle(stone, [at(from, eaves, proud), at(to, eaves, proud), at(middle, peak, proud)], outward);
    mesh.triangle(
        stone,
        [at(from, eaves, -back), at(to, eaves, -back), at(middle, peak, -back)],
        minus([0, 0, 0], outward),
    );
    for (const foot of [from, to]) {
        const corners = [
            at(foot, eaves, proud),
            at(foot, eaves, -back),
            at(middle, peak, -back),
            at(middle, peak, proud),
        ] as const;
        const normal = cross(minus(corners[1], corners[0]), minus(corners[3], corners[0]));
        mesh.quad(roof, [...corners], normal[1] < 0 ? minus([0, 0, 0], normal) : normal);
    }
};

const drawSpire = (frame: Frame, middle: number, top: number): void => {
    const { wide, tower, tall, back } = minster.spire;
    drawPoint(
        frame,
        minster.roof,
        [middle - wide / 2, middle + wide / 2],
        [-back - wide, -back],
        [top - 0.5, top + tower, top + tower + frame.random.range(...tall)],
    );
};
