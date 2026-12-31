import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { alongToFaceX, drawInWallFrame } from '../../construction/elements/facadeSite';
import { addGlow } from '../../construction/elements/lighting';
import { addStall, addVaultLamp, type Bearing, type StallTenant, stall } from '../../construction/props/buriedProps';
import { drawSkull } from '../../construction/props/catacombProps';
import { addLadder } from '../../construction/props/rockProps';
import type { Vec2, Vec3 } from '../../types/geometry';
import { fireLight, flickeringLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { edgeWallPoints, type WallPoint } from './catacombKit';
import { footprintOf, forwardOf, layTrails } from './recipes';

/** The two halls of the catacombs whose walls are full of people: one laid away in niches, one stood up. */

/**
 * The niches of the tower of the dead: the height their lowest row starts at, over every way through, how high they go, how far
 * apart they are, and how deep the stone between them stands out of the wall.
 */
const niches = { foot: 3.7, top: 23.7, pitch: 1, depth: 0.34, columns: 14, inset: 1 } as const;

/** The niche left empty: two niches knocked into one, as long as a bed, at the head of the ladder. */
type EmptyNiche = { side: Side; column: number; row: number };

const isEmptyNiche = (empty: EmptyNiche | undefined, side: Side, column: number, row: number): boolean =>
    empty?.side === side && empty.row === row && (column === empty.column || column === empty.column + 1);

/** One wall of the tower: ledges and posts of stone over the dark, some niches walled up, and a lamp in every fourth or fifth. */
const drawNiches = (context: ChunkContext, side: Side, empty: EmptyNiche | undefined): void => {
    const { mesh, random } = context;
    const { foot, top, pitch, depth, columns, inset } = niches;
    const rows = Math.round((top - foot) / pitch);
    const lamps: Vec3[] = [];
    mesh.box('inkBlack', [inset, foot, 0], [inset + columns, top, 0.015], ['n', 'top', 'bottom', 'e', 'w']);
    for (let row = 0; row <= rows; row++)
        mesh.box(
            'cryptStone',
            [inset - 0.08, foot + row * pitch - 0.1, 0],
            [inset + columns + 0.08, foot + row * pitch, row === 0 ? depth + 0.14 : depth],
            ['n'],
        );
    for (let column = 0; column <= columns; column++) {
        const x = inset + column * pitch;
        const parted = empty?.side === side && column === empty.column + 1;
        for (const [from, to] of parted
            ? [
                  [foot, foot + empty.row * pitch - 0.1],
                  [foot + (empty.row + 1) * pitch, top],
              ]
            : [[foot, top]])
            mesh.box('cryptStone', [x - 0.07, from, 0], [x + 0.07, to, depth - 0.03], ['n', 'top', 'bottom']);
    }
    for (let row = 0; row < rows; row++)
        for (let column = 0; column < columns; column++) {
            if (isEmptyNiche(empty, side, column, row)) continue;

            const [x, y] = [inset + (column + 0.5) * pitch, foot + row * pitch];
            const roll = random.next();
            if (roll < 0.3)
                mesh.box(
                    'cryptStone',
                    [x - 0.43, y, depth - 0.12],
                    [x + 0.43, y + 0.9, depth - 0.08],
                    ['n', 'top', 'bottom', 'e', 'w'],
                );
            else if (roll < 0.53) lamps.push([x + random.range(-0.24, 0.24), y, depth - 0.1]);
            else if (roll < 0.62 && row < 5)
                drawSkull(mesh, [x + random.range(-0.2, 0.2), y, 0.18], random.range(-0.5, 0.5));
        }
    for (const [x, y, z] of lamps)
        mesh.cylinder('brass', [x, z], 0.06, [y, y + 0.05], { segments: 5, topRadius: 0.075, capped: false });
    addGlow(context, 'amberGlow', { behavior: flickeringLight }, (slot) => {
        for (const [x, y, z] of lamps) mesh.cylinder(slot, [x, z], 0.06, [y + 0.05, y + 0.2], { segments: 5 });
    });
};

/** A bed made up in the empty niche, a light left on beside it, and the ladder up to it. */
const makeUpNiche = (context: ChunkContext, { side, column, row }: EmptyNiche): void => {
    const { mesh } = context;
    const { foot, pitch, depth, inset } = niches;
    const [x0, y] = [inset + column * pitch + 0.1, foot + row * pitch];
    drawInWallFrame(mesh, side, 0, () => {
        mesh.box('catacombRock', [x0 - 0.03, y, 0.015], [x0 + 1.83, y + 0.9, 0.03], ['n']);
        mesh.roundedBox('linen', [x0 + 0.02, y, 0.03], [x0 + 1.78, y + 0.13, depth + 0.02], 0.03, 2);
        mesh.roundedBox('linen', [x0 + 1.32, y + 0.12, 0.05], [x0 + 1.74, y + 0.24, depth - 0.02], 0.05, 2);
        // The covers turned back.
        mesh.orientedBox('linen', [x0 + 1.02, y + 0.15, depth / 2 + 0.02], [0.3, 0.035, depth - 0.02], [0, 0, 0.12]);
        mesh.box('linen', [x0 + 0.04, y - 0.22, depth + 0.012], [x0 + 0.95, y + 0.12, depth + 0.024], ['n']);
        addGlow(
            context,
            'nakedFlame',
            { behavior: fireLight, lightPosition: [x0 + 1.05, y + 0.6, depth + 0.5], candela: 9 },
            (slot) => mesh.flame(slot, [x0 + 1.2, y + 0.3, 0.1], 0.14, 20),
        );
    });
};

/** A stretch of solid wall for the ladder to go up, and the empty niche over it. */
const placeLadder = (context: ChunkContext): EmptyNiche | undefined => {
    const { random, placement } = context;
    const row = random.integer(4, 5);
    const height = niches.foot + row * niches.pitch + 0.55;
    for (const { side, position, turns } of random.shuffle(ladderSpots(context))) {
        const [dx, dz] = forwardOf(turns);
        // It leans back a tenth of its height, onto the ledge the niche opens over.
        const out = height * 0.1 + niches.depth + 0.1;
        const foot: Vec2 = [position[0] + dx * out, position[1] + dz * out];
        if (!placement.claim(footprintOf({ position: foot, turns }, [0.8, 0.7]), { borderMargin: 0.1 })) continue;

        addLadder(context, { position: foot, turns }, height);
        const along = side === 'n' || side === 's' ? position[0] : position[1];
        const x = alongToFaceX(side, along);
        const column = Math.min(niches.columns - 2, Math.max(0, Math.round((x - niches.inset) / niches.pitch) - 1));
        return { side, column, row };
    }
    return undefined;
};

const ladderSpots = (context: ChunkContext): (WallPoint & { side: Side })[] =>
    edgeWallPoints(context, 2, 1.6).map((point) => {
        const [dx, dz] = forwardOf(point.turns);
        const side: Side = dz > 0.5 ? 'n' : dz < -0.5 ? 's' : dx > 0.5 ? 'w' : 'e';
        return { ...point, side };
    });

/**
 * A tower of the dead: the low galleries let out into a shaft of a room, its four walls niche over niche until they are lost
 * in the dark, a small lamp still burning in one after another all the way up. Its floor is bare. One ladder stands
 * against the wall, and at its head a niche has been made up as a bed.
 */
const columbarium: Archetype = {
    zone: 'catacombs',
    label: 'Tower of the dead',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { size, mesh } = context;
        context.raiseCeiling(25);
        layTrails(context, [size / 2, size / 2], 1);
        const empty = placeLadder(context);
        for (const side of sides) drawInWallFrame(mesh, side, 0, () => drawNiches(context, side, empty));
        if (empty) makeUpNiche(context, empty);
        for (const [index, side] of sides.entries())
            for (const height of [6, 14]) {
                const [x, y, z] = wallFacePoint(side, size / 2 + (index % 2 ? 3 : -3), height + index * 1.3, 2.4);
                context.addLight([x, y, z], { color: 0xffb35c, candela: 13, behavior: fireLight, fill: true });
            }
        context.addSight([size / 2, size / 2], 1.5, 'wondrous');
    },
};

/** What a stretch of the catacombs dressed its dead in. */
const shrouds = ['shroudBrown', 'shroudGrey', 'shroudLinen'] as const;

/** How high the floors of the two rows of stalls are. */
const stallFloors = [0.42, 2.62] as const;

/**
 * A corridor of the dead: a tall hall with nobody buried in it. They stand in two rows of stalls along every wall, dressed
 * alike and roped at the waist, their heads bowed towards the one lamp in the middle. One stall is empty, and one of
 * them is looking up.
 */
const standingDead: Archetype = {
    zone: 'catacombs',
    label: 'Corridor of the dead',
    weight: 1.8,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement, mesh } = context;
        context.raiseCeiling(5.6);
        const middle: Vec2 = [size / 2, size / 2];
        layTrails(context, middle, 1);
        const cloth = wingRandom(context.info, 'shrouds').pick(shrouds);
        const stalls = edgeWallPoints(context, stall.width + 0.02, 0.5).filter(({ position, turns }) => {
            const [dx, dz] = forwardOf(turns);
            const at: Vec2 = [position[0] + dx * 0.3, position[1] + dz * 0.3];
            return placement.claim(footprintOf({ position: at, turns }, [stall.width - 0.06, 0.6]), {
                borderMargin: 0,
                ignoreCorners: true,
            });
        });
        const vacant = random.integer(0, Math.max(0, stalls.length - 1));
        const awake = (vacant + random.integer(2, Math.max(2, stalls.length - 2))) % Math.max(1, stalls.length);
        mesh.withoutRefinement(() => {
            for (const [index, { position, turns }] of stalls.entries()) {
                for (const [row, foot] of stallFloors.entries()) {
                    const bearing: Bearing =
                        row === 0 && index === awake ? 'up' : random.chance(0.15) ? 'leaning' : 'bowed';
                    const tenant: StallTenant = row === 0 && index === vacant ? 'nobody' : { cloth, bearing };
                    addStall(context, { position, turns }, foot, tenant);
                }
                context.withFrame({ position, turns }, () => {
                    const half = stall.width / 2;
                    mesh.box('cryptStone', [-half, 0, 0], [half, stallFloors[0] - 0.1, stall.depth - 0.05], ['n']);
                    const crown = stallFloors[1] + stall.height;
                    mesh.box('cryptStone', [-half, crown, 0], [half, crown + 0.22, stall.depth + 0.08], ['n']);
                    context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: stall.depth }, { top: crown });
                });
            }
        });
        addVaultLamp(context, middle, 2.75, 20);
        context.addSight(middle, 1.5, 'sombre');
    },
};

export const catacombWallArchetypes = { columbarium, standingDead } satisfies Record<string, Archetype>;
