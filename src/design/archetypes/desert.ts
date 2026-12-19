import type { ChunkContext } from '../../construction/ChunkContext';
import { addSunkenFloor } from '../../construction/elements/platforms';
import { addFlight } from '../../construction/elements/stairs';
import { addArcade } from '../../construction/elements/vaults';
import { signedArea } from '../../construction/MeshBatcher';
import { addStreetLamp } from '../../construction/props/cityProps';
import {
    addBentSign,
    addColumnStump,
    addDrum,
    addLoneDoorframe,
    addLotChair,
    addParkBench,
    addPicnicTable,
    addSlabPile,
    addSwingSet,
    addTrolley,
    addTyres,
    addWallFragment,
} from '../../construction/props/outdoorProps';
import { addLounger } from '../../construction/props/spaProps';
import { expandRect, rectAround, subtractRects } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { solidForms, stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { askew, axisFrame, preferredAxis, randomTurns } from './recipes';

/** A free spot `radius` around, away from the chunk's border, or null. */
const freeSpot = (context: ChunkContext, radius: number): Vec2 | null => {
    const { random, size } = context;
    for (let attempt = 0; attempt < 8; attempt++) {
        const position: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
        if (context.placement.claim(rectAround(position, radius))) return position;
    }
    return null;
};

/** Things the sand has half swallowed. Each sinks into the dune it lands on, tilted as it settled. */
const relics = {
    column: (context: ChunkContext, position: Vec2) =>
        addColumnStump(
            context,
            {
                position,
                turns: 0,
                elevation: context.groundHeight(position) - context.random.range(0.2, 0.8),
                pose: askew(context.random, Math.PI, 0.18),
            },
            { height: context.random.range(1, 3.6) },
        ),
    lamp: (context: ChunkContext, position: Vec2) =>
        addStreetLamp(
            context,
            {
                position,
                turns: randomTurns(context.random),
                elevation: context.groundHeight(position) - context.random.range(1.2, 2.2),
                pose: askew(context.random, 0.5, 0.2),
            },
            { state: 'dead' },
        ),
    doorframe: (context: ChunkContext, position: Vec2) => {
        context.flatten(rectAround(position, 1.2));
        addLoneDoorframe(context, {
            position,
            turns: randomTurns(context.random),
            elevation: 0,
            pose: askew(context.random, 0.4, 0.06),
        });
    },
    lounger: (context: ChunkContext, position: Vec2) =>
        addLounger(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.08, 0.25),
            pose: askew(context.random, Math.PI, 0.12),
        }),
    chair: (context: ChunkContext, position: Vec2) =>
        addLotChair(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.05, 0.2),
            pose: askew(context.random, Math.PI, 0.08),
        }),
    bench: (context: ChunkContext, position: Vec2) =>
        addParkBench(
            context,
            {
                position,
                turns: randomTurns(context.random),
                elevation: context.groundHeight(position) - context.random.range(0.05, 0.25),
                pose: askew(context.random, 0.4, 0.08),
            },
            context.random.range(1.4, 2),
        ),
    picnic: (context: ChunkContext, position: Vec2) =>
        addPicnicTable(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.05, 0.3),
            pose: askew(context.random, 0.4, 0.08),
        }),
    slabs: (context: ChunkContext, position: Vec2) =>
        addSlabPile(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.1, 0.4),
            pose: askew(context.random, 0.3, 0.06),
        }),
    swings: (context: ChunkContext, position: Vec2) =>
        addSwingSet(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.1, 0.4),
            pose: askew(context.random, 0.3, 0.05),
        }),
    tyres: (context: ChunkContext, position: Vec2) =>
        addTyres(context, {
            position,
            turns: 0,
            elevation: context.groundHeight(position) - context.random.range(0, 0.12),
            pose: askew(context.random, Math.PI, 0.1),
        }),
    drum: (context: ChunkContext, position: Vec2) =>
        addDrum(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.05, 0.3),
            pose: askew(context.random, Math.PI, 0.1),
        }),
    sign: (context: ChunkContext, position: Vec2) =>
        addBentSign(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.2, 0.8),
            pose: askew(context.random, 0.8, 0.14),
        }),
    trolley: (context: ChunkContext, position: Vec2) =>
        addTrolley(context, {
            position,
            turns: randomTurns(context.random),
            elevation: context.groundHeight(position) - context.random.range(0.05, 0.2),
            pose: askew(context.random, Math.PI, 0.1),
        }),
} as const;

type Relic = keyof typeof relics;

/** The room a relic of each kind wants clear round it. */
const relicRoom: Record<Relic, number> = {
    column: 0.9,
    lamp: 0.9,
    doorframe: 0.9,
    lounger: 1.1,
    chair: 0.7,
    bench: 1.2,
    picnic: 1.7,
    slabs: 1.8,
    swings: 2,
    tyres: 0.6,
    drum: 0.6,
    sign: 0.5,
    trolley: 0.9,
};

/** Leaves up to `count` relics of `kinds` in free sand. */
const scatterRelics = (context: ChunkContext, count: number, kinds: readonly Relic[]): void => {
    for (let relic = 0; relic < count; relic++) {
        const kind = context.random.pick(kinds);
        const position = freeSpot(context, relicRoom[kind]);
        if (position) relics[kind](context, position);
    }
};

const dunes: Archetype = {
    zone: 'desert',
    label: 'Open dunes',
    weight: 4,
    build: (context) => {
        const { random } = context;
        scatterRelics(context, random.integer(0, 4), [
            'column',
            'column',
            'lamp',
            'doorframe',
            'lounger',
            'chair',
            'bench',
            'picnic',
            'slabs',
            'swings',
            'tyres',
            'drum',
            'sign',
            'trolley',
        ]);
    },
};

const drainedPool: Archetype = {
    zone: 'desert',
    label: 'Drained pool',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const pit = frame.rect([middle - 4.6, middle + 4.6], [middle - 2.4, middle + 2.4]);
        context.flatten(expandRect(pit, 3));
        addSunkenFloor(context, pit, { depth: 1.7, floor: 'poolTile', wall: 'poolTile', stairs: [frame.startSide] });
        for (const strip of subtractRects(expandRect(pit, 0.4), [pit])) context.mesh.level('coping', strip, 0.03);
        const [lx, lz] = frame.point(middle + 3, middle + 2.4);
        for (const offset of [-0.25, 0.25]) {
            const [x, z] = frame.axis === 'x' ? [lx + offset, lz] : [lx, lz + offset];
            const inward = frame.axis === 'x' ? [0, -0.16] : [-0.16, 0];
            context.mesh.tube(
                'chrome',
                [x + inward[0], -1.2, z + inward[1]],
                [x + inward[0], 0.85, z + inward[1]],
                0.022,
            );
            context.mesh.tube(
                'chrome',
                [x + inward[0], 0.85, z + inward[1]],
                [x - inward[0] * 2, 0.85, z - inward[1] * 2],
                0.022,
            );
            context.mesh.tube(
                'chrome',
                [x - inward[0] * 2, 0.03, z - inward[1] * 2],
                [x - inward[0] * 2, 0.85, z - inward[1] * 2],
                0.022,
            );
        }
        for (const along of [middle - 3, middle, middle + 3]) {
            const position = frame.point(along, middle - 4.2);
            if (random.chance(0.65) && context.placement.claim(rectAround(position, 1.3)))
                addLounger(context, {
                    position: [position[0] + random.range(-0.3, 0.3), position[1] + random.range(-0.3, 0.3)],
                    turns: frame.facingAcross(1),
                    elevation: 0,
                    pose: askew(random, 0.3),
                });
        }
        // A bench or chairs on the far deck, facing the pit, drifted over with sand.
        const far = frame.point(random.range(middle - 3, middle + 3), middle + 4.3);
        if (random.chance(0.6) && context.placement.claim(rectAround(far, 1.2, 0.8)))
            addParkBench(
                context,
                { position: far, turns: frame.facingAcross(-1), elevation: 0, pose: askew(random, 0.1) },
                random.range(1.5, 2),
            );
        const chair = frame.point(random.range(middle - 4, middle + 4), middle - random.range(3.4, 3.8));
        if (random.chance(0.4) && context.placement.claim(rectAround(chair, 0.5)))
            addLotChair(context, {
                position: chair,
                turns: randomTurns(random),
                elevation: 0,
                pose: askew(random, 0.6),
            });
        // Whatever was left in the deep end when the water went.
        const deep = frame.point(middle + random.range(1.5, 3.4), middle + random.range(-1.2, 1.2));
        if (random.chance(0.6) && context.placement.claim(rectAround(deep, 0.6)))
            (random.chance(0.5) ? addTyres : addDrum)(context, {
                position: deep,
                turns: randomTurns(random),
                elevation: -1.7,
                pose: askew(random, Math.PI),
            });
    },
};

const sandRuins: Archetype = {
    zone: 'desert',
    label: 'Ruined colonnade',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(5.5, 10.5);
        const [start, end] = [3, size - 3];
        context.flatten(frame.rect([start - 1, end + 1], [across - 2, across + 2]));
        addArcade(context, frame.point(start, across), frame.point(end, across), {
            bays: 3,
            springHeight: 2.6,
            top: random.range(4.4, 5.2),
            thickness: 0.7,
            material: 'sandstone',
        });
        context.placement.reserve(frame.rect([start, end], [across - 0.6, across + 0.6]));
        const fragmentAcross = across > 8 ? across - 4 : across + 4;
        const fragmentStart = random.range(3, 7);
        context.flatten(
            frame.rect([fragmentStart - 1, fragmentStart + 5], [fragmentAcross - 1.5, fragmentAcross + 1.5]),
        );
        addWallFragment(
            context,
            frame.point(fragmentStart, fragmentAcross),
            frame.point(fragmentStart + random.range(2.5, 4), fragmentAcross),
            {
                height: random.range(1.5, 3),
            },
        );
        context.placement.reserve(
            frame.rect([fragmentStart, fragmentStart + 4], [fragmentAcross - 0.5, fragmentAcross + 0.5]),
        );
        scatterRelics(context, random.integer(1, 4), [
            'column',
            'column',
            'column',
            'sign',
            'tyres',
            'drum',
            'bench',
            'slabs',
            'chair',
        ]);
    },
};

const outlineOf = ({ x0, z0, x1, z1 }: Rect): Vec2[] => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
];

/** One drop of a stepwell: the wall round `rim` from `floor` up to `top`, stopping those below from walking through it. */
const stepwellWall = (context: ChunkContext, rim: Rect, [floor, top]: Vec2): void => {
    const outline = outlineOf(rim);
    context.mesh.wall('sandstone', outline, [floor, top], signedArea(outline) > 0 ? 1 : -1, { closed: true });
    const inner = outlineOf(expandRect(rim, -0.06));
    for (let i = 0; i < 4; i++)
        context.addSegmentCollider(inner[i], inner[(i + 1) % 4], 0.06, { bottom: floor - 1, top: top - 0.02 });
};

/**
 * Where the sand round a stepwell's rim lies above the floor plane, as it may on a slope, the masonry rises
 * to meet it, so the cut never shows; underfoot the rim stays at the plane.
 */
const stepwellLip = (context: ChunkContext, rim: Rect, center: Vec2): void => {
    const corners = outlineOf(rim);
    const steps = 8;
    corners.forEach(([x0, z0], index) => {
        const [x1, z1] = corners[(index + 1) % 4];
        const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        const inward = Math.hypot(center[0] - mx, center[1] - mz);
        const normal: Vec3 = [(center[0] - mx) / inward, 0, (center[1] - mz) / inward];
        for (let step = 0; step < steps; step++) {
            const at = (t: number): Vec2 => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
            const [a, b] = [at(step / steps), at((step + 1) / steps)];
            const [ha, hb] = [a, b].map((point) => context.groundHeight(point) + 0.04);
            if (ha <= 0.05 && hb <= 0.05) continue;
            context.mesh.quad(
                'sandstone',
                [
                    [a[0], 0, a[1]],
                    [b[0], 0, b[1]],
                    [b[0], Math.max(0, hb), b[1]],
                    [a[0], Math.max(0, ha), a[1]],
                ],
                normal,
            );
        }
    });
};

/**
 * A square stepwell sunk in the sand: terraces narrowing as they fall to a dry floor, a short stair
 * from each to the next, turning a quarter round the well each time.
 */
const stepwell: Archetype = {
    zone: 'desert',
    label: 'Stepwell',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const center: Vec2 = [size / 2, size / 2];
        const rims = [6.4, 4.2, 2].map((half) => rectAround(center, half));
        const drop = 1.08;
        context.flatten(expandRect(rims[0], 2));
        context.floorHoles.push(rims[0]);
        context.placement.reserve(expandRect(rims[0], 0.4));
        // The way in leaves from the side where the sand lies nearest the rim's height.
        const rimGround = (side: number) => {
            const heading = (side * Math.PI) / 2 + Math.PI / 2;
            const reach = rims[0].x1 - center[0] + 0.3;
            return context.groundHeight([center[0] - Math.cos(heading) * reach, center[1] - Math.sin(heading) * reach]);
        };
        const firstSide = [0, 1, 2, 3]
            .map((side) => ({ side, ground: Math.abs(rimGround(side)) + random.range(0, 0.15) }))
            .sort((a, b) => a.ground - b.ground)[0].side;
        stepwellLip(context, rims[0], center);
        rims.forEach((rim, level) => {
            const [top, floor] = [-level * drop, -(level + 1) * drop];
            stepwellWall(context, rim, [floor, top]);
            const inner = rims[level + 1];
            context.mesh.polygon('sandstone', outlineOf(rim), floor, 'up', inner ? [outlineOf(inner)] : []);
            for (const rect of inner ? subtractRects(rim, [inner]) : [rim]) context.addFloorRegion(rect, floor);
            const side = (firstSide + level) % 4;
            const heading = (side * Math.PI) / 2 + Math.PI / 2;
            const half = (rim.x1 - rim.x0) / 2;
            const along = random.range(-half * 0.4, half * 0.4);
            const start: Vec2 = [
                center[0] - Math.cos(heading) * half - Math.sin(heading) * along,
                center[1] - Math.sin(heading) * half + Math.cos(heading) * along,
            ];
            // The first flight leaves from the sand at the rim, within a step of where the slope has it.
            const outside: Vec2 = [start[0] - Math.cos(heading) * 0.3, start[1] - Math.sin(heading) * 0.3];
            const sand = Math.min(context.groundHeight(outside), 0.4);
            addFlight(context, {
                start,
                heading,
                width: 1.4,
                from: level === 0 ? Math.max(top, sand) : top,
                to: floor,
                ...stairOf(stairLookFor(context, { allowed: solidForms })),
                left: false,
                right: false,
            });
        });
        for (const [dx, dz] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]) {
            if (random.chance(0.6)) {
                const position: Vec2 = [center[0] + dx * 7.2, center[1] + dz * 7.2];
                addColumnStump(
                    context,
                    {
                        position,
                        turns: randomTurns(random),
                        elevation: context.groundHeight(position) - random.range(0, 0.3),
                        pose: askew(random, Math.PI, 0.1),
                    },
                    { height: random.range(0.6, 3.4) },
                );
            }
        }
    },
};

export const desertArchetypes = { dunes, drainedPool, sandRuins, stepwell } satisfies Record<string, Archetype>;
