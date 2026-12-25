import { addBacklitPanel } from '../../construction/elements/backlit';
import { addSkylight } from '../../construction/elements/structure';
import { addCastBench } from '../../construction/props/castProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { QuarterTurns, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { dimLights } from './brutalistKit';
import { axisFrame, axisFrameTowards, footprintOf, preferredAxis, twinsIn } from './recipes';

/** Halls made of one great mass of concrete each: a field of blocks, a wall with one slit of light in it, a pile. */

/** The blocks of a field: how long and wide each stands, and how far apart, so that the lanes run on into the next hall. */
const field = { long: 2.3, wide: 0.95, pitch: [3.2, 2] } as const;

/**
 * A field of blocks in a strict grid, all of one stone and one size on the floor, with lanes a body wide between them.
 * Only their height changes: knee high at the edge of a rise and well over a head in the middle of it, in one long swell
 * that rolls on from hall to hall, so that whoever walks in goes under without noticing where.
 */
const monolithField: Archetype = {
    zone: 'brutalist',
    label: 'Monolith field',
    weight: 1.2,
    build: (context) => {
        const { size, placement, mesh, info, origin } = context;
        context.standAlone();
        const wing = wingRandom(info, 'monolith field');
        const material = wing.pick([
            'hallBushDark',
            'basalt',
            'boardConcrete',
        ] as const satisfies readonly MaterialKey[]);
        const frame = axisFrame(wing.chance(0.5) ? 'x' : 'z');
        const swell = hash(info.worldSeed, 'monolith swell');
        const [along, across] = field.pitch;
        for (let row = along / 2; row < size; row += along)
            for (let lane = across / 2; lane < size; lane += across) {
                const position = frame.point(row, lane);
                const half: Vec2 =
                    frame.axis === 'x' ? [field.long / 2, field.wide / 2] : [field.wide / 2, field.long / 2];
                const rect = rectAround(position, ...half);
                if (!placement.claim(rect, { borderMargin: 0.05 })) continue;

                const [x, z] = [origin[0] + position[0], origin[1] + position[1]];
                const height =
                    2.3 + 1.9 * valueNoise(x / 13, z / 13, swell) + 0.35 * valueNoise(x / 3, z / 3, swell + 1);
                // Each top tilts a little its own way, as the ground under them might.
                const tilt = 0.05 * valueNoise(x / 2, z / 2, swell + 2);
                mesh.withFrame({ position, turns: 0, pose: { pitch: tilt, roll: -tilt * 0.7 } }, () =>
                    mesh.box(
                        material,
                        [-half[0], -0.15, -half[1]],
                        [half[0], Math.max(0.75, height), half[1]],
                        ['bottom'],
                    ),
                );
                context.addBoxCollider(rect);
            }
        dimLights(context, 5.4, 0.55);
    },
};

/** The great wall of a hall of one light: how far down the room it stands, how wide and thick, and the slit in it. */
const litWall = { along: 12.2, half: 5.2, depth: 0.7, slit: 0.32 } as const;

/**
 * A bare dark hall with one wall standing free across its end, near the full height of the room, split from the floor to
 * its top by a slit no wider than a hand is long. All the light there is comes through that. Ranks of the same bench, either
 * side of an aisle, are turned to it. There is a way round behind the wall, to whatever is so bright.
 */
const oneLight: Archetype = {
    zone: 'brutalist',
    label: 'Hall of one light',
    takesStairs: false,
    weight: 1.3,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh, placement } = context;
        context.standAlone();
        const axis = preferredAxis(context);
        const frame = random.chance(0.5) ? axisFrame(axis) : axisFrameTowards(axis === 'x' ? 'w' : 'n');
        const top = Math.min(context.headroom, context.ceilingHeight) - 0.9;
        const middle = size / 2 + random.pick([-1.2, 0, 1.2]);
        const { along, half, depth, slit } = litWall;
        for (const [from, to] of [
            [size / 2 - half, middle - slit / 2],
            [middle + slit / 2, size / 2 + half],
        ] as const) {
            const rect = frame.rect([along, along + depth], [from, to]);
            placement.reserve(rect);
            mesh.box('boardConcrete', [rect.x0, 0, rect.z0], [rect.x1, top, rect.z1], ['bottom']);
            context.addWallCollider(rect);
        }
        const gap = frame.rect([along, along + depth], [middle - slit / 2, middle + slit / 2]);
        context.addWallCollider(gap, true);
        // The glass stands at the back of the slit, lit both ways.
        const back = along + depth - 0.04;
        const [low, high] = [frame.point(back, middle - slit / 2), frame.point(back, middle + slit / 2)];
        for (const [from, to] of [
            [low, high],
            [high, low],
        ] as const)
            addBacklitPanel(context, from, to, [0, top], { glass: 'backlitMilk', strength: 9 });
        const alike = twinsIn(context);
        const turns = frame.facingAlong(1);
        for (const row of [3.4, 5.2, 7, 8.8])
            for (const side of [-1, 1] as const) {
                const placed = { position: frame.point(row, middle + side * 2.3), turns };
                if (placement.claim(footprintOf(placed, [2.8, 0.7]), { borderMargin: 0.6 }))
                    alike(() => addCastBench(context, placed, 2.6));
            }
        context.addSight(frame.point(along, middle), 3, 'wondrous');
    },
};

/** The courses of a pile, from the floor up: how many blocks, how far out they stand and how high they reach. */
const courses = [
    { blocks: 7, reach: 3.7, from: 0, height: 2.35, size: [2.5, 1.9] },
    { blocks: 6, reach: 3.3, from: 2.3, height: 1.9, size: [3.1, 2.1] },
    { blocks: 5, reach: 2.6, from: 4.15, height: 1.7, size: [2.9, 1.8] },
] as const;

/**
 * Blocks of concrete the size of vans, piled round nothing as if they had been dropped there and had held: each course is
 * turned against the one under it, corners hang out over the floor, and light shows between them. Two gaps in the lowest
 * course let a body in, to a small bare chamber under a shaft of day.
 */
const piledBlocks: Archetype = {
    zone: 'brutalist',
    label: 'Piled blocks',
    takesStairs: false,
    weight: 1,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement, mesh } = context;
        context.standAlone();
        const middle: Vec2 = [size / 2, size / 2];
        addSkylight(context, rectAround(middle, 1.4), { mullionSpacing: 3, shaftHeight: 2.5 });
        context.addLight([middle[0], 5.6, middle[1]], { color: 0xe8eef2, candela: 20, behavior: steadyLight });
        const turned = random.range(0, Math.PI * 2);
        const gap = random.integer(0, 1);
        courses.forEach(({ blocks, reach, from, height, size: [wide, deep] }, course) => {
            for (let block = 0; block < blocks; block++) {
                if (course === 0 && (block === gap || block === gap + 3)) continue;

                const angle = turned + ((block + course * 0.5) / blocks) * Math.PI * 2;
                const position: Vec2 = [middle[0] + Math.sin(angle) * reach, middle[1] + Math.cos(angle) * reach];
                const pose = { yaw: angle + random.range(-0.3, 0.3) };
                const half: Vec2 = [(wide * random.range(0.9, 1.1)) / 2, (deep * random.range(0.9, 1.15)) / 2];
                const top = from + height * random.range(0.97, 1.12);
                context.withFrame({ position, turns: 0, pose }, () => {
                    mesh.box(
                        'boardConcrete',
                        [-half[0], from, -half[1]],
                        [half[0], top, half[1]],
                        from ? [] : ['bottom'],
                    );
                    if (!from) context.addBoxCollider({ x0: -half[0], z0: -half[1], x1: half[0], z1: half[1] });
                });
            }
        });
        placement.reserve(rectAround(middle, 5.2));
        const seat = { position: middle, turns: random.integer(0, 3) as QuarterTurns };
        addCastBench(context, seat, 1.2);
        context.addSight(middle, 5, 'wondrous');
        dimLights(context, 5.4, 1);
    },
};

export const brutalistMassArchetypes = { monolithField, oneLight, piledBlocks } satisfies Record<string, Archetype>;
