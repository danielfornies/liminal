import type { ChunkContext } from '../../construction/ChunkContext';
import { archOpening } from '../../construction/elements/facadeSite';
import { addLeafClump } from '../../construction/elements/nature';
import { addClayPot, addDishLamp, addTerraceBench } from '../../construction/props/conventProps';
import { addCypress, addLemonTree } from '../../construction/props/estateProps';
import { outFrom } from '../../construction/terrain';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp, smoothstep } from '../../shared/math';
import { valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Clifftop, clifftops } from '../clifftops';
import { coastConfig, pastBrink } from '../coastLand';
import { downBy, legAcross, windingFace, windingWay } from '../windingWay';
import type { Archetype } from './archetype';
import { layNose, plantScrub, plantTerrace } from './cliffKit';
import {
    alongOf,
    drawGuard,
    drawRock,
    hasPost,
    postsAlong,
    railAlong,
    raiseColonnade,
    stopAt,
    upright,
} from './seaCliff';
import { shoreOfRoom } from './seaGround';
import { headingOut, middleOfRun, middleRun, type Run, shoreLine } from './shoreLines';

/**
 * The cliff that a path winds down, high over the water. The ground has the shape of it already (`design/windingWay.ts`):
 * the rock between its legs, their railings and all that stands at its turns is what a room of it draws.
 */

/** A drop from this many metres on has rock down it and a rail along its top; where less, one leg runs into the next. */
const leastDrop = 0.45;

/** Metres between the noses of the steps of a leg. */
const tread = 1.5;

/** The line that lies so far `across` the face from its brink, all along the shore. */
const lineAcross = (context: ChunkContext, across: number): Run[] => shoreLine(context, across - pastBrink(0));

/** How far the rock comes down to a leg from the one over it, or from the brink, at a point of the shore. */
const dropTo = (leg: number, along: number): number =>
    (downBy(leg, along) - (leg ? downBy(leg - 1, along) : 0)) * (coastConfig.winding.top - windingWay.lowest);

/** The point that lies so far out to sea from `at`. */
const outward = (context: ChunkContext, at: Vec2, by: number): Vec2 => {
    const heading = headingOut(context, at);
    return [at[0] + Math.sin(heading) * by, at[1] + Math.cos(heading) * by];
};

/** The rock between two legs, or over the first or under the last: `top` and `foot` are how far across the face it runs. */
const drawBank = (
    context: ChunkContext,
    [top, foot]: Vec2,
    { own, broad, isSteep }: { own: MaterialKey; broad: number; isSteep: (along: number) => boolean },
): void => {
    const half = (foot - top) / 2;
    const { origin, info } = context;
    const line = lineAcross(context, (top + foot) / 2).filter((run) => isSteep(alongOf(context, middleOfRun(run))));
    const point = (at: Vec2, share: number): Vec3 => {
        const [low, high] = [half, -half].map((by) => context.groundHeight(outward(context, at, by)));
        const y = lerp(low - 0.25, high + 0.02, share);
        const [x, z, up] = [at[0] + origin[0], at[1] + origin[1], y + info.elevation];
        const ledges =
            0.6 * (0.5 + 0.5 * valueNoise(x / 3.1 + up / 7, z / 3.1 + up / 2.4, 6131)) +
            0.4 * (0.5 + 0.5 * valueNoise(x / 1.1 + up, z / 1.1 - up / 1.5, 6132));
        const stands = ledges * Math.min(broad, (high - low) * 0.16) * smoothstep(1, 0.86, share);
        const [px, pz] = outward(context, at, lerp(half, -half, share) + 0.04 + stands);
        return [px, y, pz];
    };
    drawRock(context, line, { point, rows: 8, own });
};

/** A rail of poles along a run of a line, as the paths of the convent have. */
const drawPoles = (context: ChunkContext, { from, to }: Run): void => {
    const { mesh } = context;
    for (const at of [from, to])
        if (hasPost(context, at))
            mesh.taperedTube(
                'chestnutPole',
                upright(context, at, -0.25),
                upright(context, at, 1.04),
                [0.055, 0.045],
                6,
            );
    for (const [up, radius] of [
        [0.98, 0.046],
        [0.52, 0.036],
    ])
        mesh.tube('chestnutPole', upright(context, from, up), upright(context, to, up), radius, 6);
};

/** The rails along the outer edges of the legs and the brink, and at the foot of the rock nobody climbs: whole all along the last. */
const raiseRails = (context: ChunkContext, shore: Clifftop, isResort: boolean): void => {
    const isPoled = isResort || shore.guard === 'ropes';
    const draw = isPoled ? drawPoles : drawGuard[shore.guard];
    const along = (run: Run) => alongOf(context, middleOfRun(run));
    const steep = (across: number, leg: number) =>
        lineAcross(context, across).filter((run) => dropTo(leg, along(run)) > leastDrop);
    for (const run of steep(-0.1, 0)) {
        if (isResort) railAlong(context, run);
        else draw(context, run);
        stopAt(context, run, 0.08);
    }
    for (let leg = 0; leg < windingWay.legs; leg++) {
        const [inner, outer] = legAcross(leg);
        for (const run of steep(inner, leg)) stopAt(context, run, 0.08);
        const isLast = leg === windingWay.legs - 1;
        for (const run of isLast ? lineAcross(context, outer - 0.12) : steep(outer - 0.12, leg + 1)) {
            draw(context, run);
            stopAt(context, run, 0.08);
        }
    }
};

/** The noses of the long shallow steps of every leg, but where it lies level at a turn. */
const layTreads = (context: ChunkContext): void => {
    const { wide, turns, level, legs } = windingWay;
    for (let leg = 0; leg < legs; leg++) {
        const [inner, outer] = legAcross(leg);
        for (const { at, isPost } of postsAlong(context, lineAcross(context, (inner + outer) / 2), tread)) {
            const off = Math.abs(alongOf(context, at) / turns - Math.round(alongOf(context, at) / turns)) * turns;
            if (!isPost || off < level + 0.2) continue;

            const heading = headingOut(context, at);
            layNose(context, at, [Math.cos(heading), -Math.sin(heading)], wide / 2 - 0.2);
        }
    }
};

/** A plate with an outline in the plane of a front, from `back` to `front` before it. */
const addPlate = ({ mesh }: ChunkContext, material: MaterialKey, outline: readonly Vec2[], [back, front]: Vec2): void =>
    mesh.withFrame({ position: [0, 0], turns: 3 }, () =>
        mesh.extrudeSide(
            material,
            outline.map(([x, y]): Vec2 => [-x, y]),
            [back, front],
        ),
    );

/** An arched door or window of a front, `middle` and `wide` along it, from `bottom` to where its arch springs, in a frame of stone. */
type Opening = { middle: number; wide: number; bottom: number; springing: number; filling: MaterialKey };

const addOpening = (context: ChunkContext, z: number, { middle, wide, bottom, springing, filling }: Opening): void => {
    const span = (by: number): Vec2 => [middle - wide / 2 - by, middle + wide / 2 + by];
    addPlate(context, 'conventStone', archOpening('round', span(0.12), [bottom, springing], 12), [z, z + 0.03]);
    addPlate(context, filling, archOpening('round', span(0), [bottom, springing], 12), [z + 0.03, z + 0.045]);
};

/** The long balcony of an upper floor, `half` its length either way and its slab's top `floor` up. */
const addBalcony = ({ mesh }: ChunkContext, half: number, floor: number): void => {
    mesh.box('conventStone', [-half, floor - 0.16, 0.1], [half, floor, 0.95]);
    for (let x = -half + 0.1; x < half; x += 0.2)
        mesh.tube('terraceIron', [x, floor, 0.88], [x, floor + 0.9, 0.88], 0.01, 4);
    for (const x of [-half + 0.05, half - 0.05])
        mesh.tube('terraceIron', [x, floor + 0.9, 0.1], [x, floor + 0.9, 0.88], 0.02, 5);
    mesh.tube('terraceIron', [-half + 0.05, floor + 0.9, 0.88], [half - 0.05, floor + 0.9, 0.88], 0.022, 5);
};

/** The upper floors of a house on the rock: windows with shutters over a balcony, and a smaller house standing on its roof. */
const addUpperFloors = (context: ChunkContext, half: number, lit: number): void => {
    const { mesh } = context;
    mesh.box('conventWhite', [-half + 1.7, 6.2, -2.9], [half, 8.7, -0.9], ['bottom']);
    mesh.box('conventCotto', [-half + 1.6, 8.7, -2.9], [half + 0.08, 8.8, -0.8], []);
    for (const middle of [half - 2.4, half - 1])
        addOpening(context, -0.9, { middle, wide: 0.7, bottom: 7, springing: 7.6, filling: 'inkBlack' });
    const windows = Math.round((half * 2 - 0.6) / 1.6);
    for (let window = 0; window < windows; window++) {
        const middle = (window - (windows - 1) / 2) * 1.6;
        const filling = window === lit % windows ? 'litWindow' : 'inkBlack';
        addOpening(context, 0.1, { middle, wide: 0.85, bottom: 3.32, springing: 4.6, filling });
        for (const side of [-0.63, 0.63])
            mesh.box('houseTeal', [middle + side - 0.17, 3.34, 0.1], [middle + side + 0.17, 4.75, 0.15]);
    }
    addBalcony(context, half - 0.1, 3.3);
};

/**
 * Part of the hotel, built on to the rock at a turn of the path: a white front with a door and a window, and where the rock is
 * high enough for it, two floors more. Nobody has opened the door from this side.
 */
const addCliffHouse = (
    context: ChunkContext,
    { position, yaw }: { position: Vec2; yaw: number },
    { half, isTall }: { half: number; isTall: boolean },
): void =>
    context.withFrame({ position, turns: 0, decay: 'whole', pose: { yaw } }, () => {
        const { mesh, random } = context;
        const top = isTall ? 6.1 : 3.3;
        mesh.box('conventWhite', [-half, -0.5, -2.6], [half, top, 0.1], ['bottom']);
        mesh.box('conventCotto', [-half - 0.1, top, -2.6], [half + 0.1, top + 0.1, 0.22], []);
        addOpening(context, 0.1, { middle: -1.1, wide: 1.15, bottom: 0, springing: 1.75, filling: 'houseTeal' });
        for (let middle = 1.1; middle < half - 0.6; middle += 1.5)
            addOpening(context, 0.1, { middle, wide: 0.8, bottom: 0.95, springing: 1.75, filling: 'inkBlack' });
        if (isTall) addUpperFloors(context, half, random.integer(0, 5));
        for (let y = 1.6; y < top; y += 0.95)
            addLeafClump(context, 'bougainvillea', [-half + random.range(0, 0.5), y, 0.25], {
                radii: [random.range(0.4, 0.7), 0.6, 0.35],
                cover: 0.8,
            });
        addDishLamp(context, { position: [0.1, 0.1], turns: 0 }, 2.35);
        context.addBoxCollider({ x0: -half, z0: -2.6, x1: half, z1: 0.12 }, { top: top + 2.6 });
    });

/** Pots either side of the bench at a turn, and behind it now and then a tree. `beside` gives a point so far along the shore and out. */
const plantTurn = (context: ChunkContext, beside: (by: number, out?: number) => Vec2, isLast: boolean): void => {
    const { random } = context;
    for (const side of [-1, 1])
        addClayPot(context, { position: beside(side * 1.2, isLast ? 0 : 0.7), turns: 0 }, { leaves: 'bougainvillea' });
    if (isLast || random.chance(0.25)) return;

    const planted = { position: beside(random.range(-0.4, 0.4), -0.7), turns: 0, decay: 'whole' } as const;
    if (random.chance(0.5)) addCypress(context, planted, random.range(4.5, 6.5));
    else addLemonTree(context, planted, random.range(2.2, 2.7));
};

/** What stands at each turn: a bench that looks out over the leg below, a tree and pots, and in a resort a house of the hotel behind. */
const furnishTurns = (context: ChunkContext, isResort: boolean): void => {
    const { random, size } = context;
    const { legs, turns, rock } = windingWay;
    const isWithin = ([x, z]: Vec2, by: number) => x > by && z > by && x < size - by && z < size - by;
    for (let leg = 0; leg < legs; leg++) {
        const [inner, outer] = legAcross(leg);
        const isLast = leg === legs - 1;
        // Between a leg and the next they are one level floor, and the last ends by itself.
        const across = isLast ? outer - 0.75 : outer + rock.between / 2;
        for (const { at, isPost } of postsAlong(context, lineAcross(context, across), turns)) {
            const turn = Math.round(alongOf(context, at) / turns);
            if (!isPost || Math.abs(turn % 2) !== (leg + 1) % 2) continue;

            const heading = headingOut(context, at);
            const [alongX, alongZ] = [Math.cos(heading), -Math.sin(heading)];
            const beside = (by: number, out = 0): Vec2 =>
                outward(context, [at[0] + alongX * by, at[1] + alongZ * by], out);
            const pose = { yaw: heading };
            if (isWithin(at, 1)) {
                const position = beside(0, isLast ? 0 : 0.7);
                addTerraceBench(context, { position, turns: 0, decay: 'whole', pose }, 1.6);
                if (isResort) plantTurn(context, beside, isLast);
                context.addSight(beside(0, 3), 3, 'wondrous');
            }
            // The rock is highest where the leg over it has turned the other way.
            const foot = outward(context, at, inner - across + 0.05);
            const over = dropTo(leg, turn * turns);
            if (!isResort || !isWithin(foot, 1.6)) continue;

            const half = random.pick([2.7, 2.7, 3.5]);
            if (over > 8.9) addCliffHouse(context, { position: foot, yaw: heading }, { half, isTall: true });
            else if (over > 4.6) addCliffHouse(context, { position: foot, yaw: heading }, { half: 2.4, isTall: false });
        }
    }
};

/** Flowers that hang from the tops of the rock, and scrub that has a hold on it. */
const growOnRock = (context: ChunkContext, isResort: boolean): void => {
    const { random } = context;
    const { legs, rock } = windingWay;
    for (let leg = 0; leg < legs; leg++) {
        const [foot] = legAcross(leg);
        const high = leg ? rock.between : rock.first;
        for (const run of lineAcross(context, foot - high * 0.55)) {
            const at = middleOfRun(run);
            if (!random.chance(0.2) || dropTo(leg, alongOf(context, at)) < 1.6) continue;

            const share = random.range(-0.3, 0.4) * high;
            const [x, z] = outward(context, at, share);
            const y = context.groundHeight([x, z]) + 0.25;
            const isInFlower = random.chance(isResort ? 0.5 : 0);
            const leaves = isInFlower ? 'bougainvillea' : random.weighted({ foliageOlive: 3, leaf: 2, foliageDark: 2 });
            const wide = random.range(0.4, 0.85);
            const [cx, cz] = outward(context, [x, z], 0.35);
            addLeafClump(context, leaves, [cx, y, cz], { radii: [wide, wide * 0.8, wide], cover: 0.8 });
        }
    }
};

/** Keeps the whole of the face, and the water under it, clear of what is set down about the land. */
const keepClear = (context: ChunkContext): void => {
    const { size, terrain } = context;
    for (let x = 0.5; x < size; x++)
        for (let z = 0.5; z < size; z++) {
            const out = outFrom(terrain, [x, z]);
            if (out === undefined || pastBrink(out) < -0.6) continue;

            context.placement.reserve(rectAround([x, z], 0.5));
        }
};

/** A path back and forth down a high cliff over the sea, a turn, a bench and the water at the end of every leg of it. */
const windingCliff: Archetype = {
    zone: 'sea',
    label: 'The path down the cliff',
    weight: 1,
    relief: 0,
    offshore: { deep: [-1e6, 8.5] },
    landsEnd: 'winding',
    holdsOddities: false,
    build: (context) => {
        const style = shoreOfRoom(context);
        const shore: Clifftop = clifftops[style];
        const isResort = style === 'resort';
        const { legs, rock } = windingWay;
        for (let leg = 0; leg < legs; leg++) {
            const [inner] = legAcross(leg);
            drawBank(context, [inner - (leg ? rock.between : rock.first), inner], {
                own: shore.rock,
                broad: 0.5,
                isSteep: (along) => dropTo(leg, along) > leastDrop,
            });
        }
        drawBank(context, [windingFace - rock.last, windingFace], {
            own: shore.rock,
            broad: 1.6,
            isSteep: () => true,
        });
        keepClear(context);
        raiseRails(context, shore, isResort);
        if (style !== 'ice') layTreads(context);
        furnishTurns(context, isResort);
        growOnRock(context, isResort);
        const brink = lineAcross(context, -0.1);
        if (isResort) {
            raiseColonnade(context, brink, (at) => dropTo(0, alongOf(context, at)) < leastDrop);
            plantTerrace(context, 4, { cypress: 1, agave: 2, lemon: 3 });
            plantScrub(context, 14);
        }
        const seen = middleRun(context, brink);
        if (seen) context.addSight(outward(context, middleOfRun(seen), 2), 3, 'wondrous');
    },
};

export const seaWindingArchetypes = { windingCliff };
