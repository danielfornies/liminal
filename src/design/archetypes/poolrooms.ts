import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { addPool, addRoundPool, type PoolFinish } from '../../construction/elements/pool';
import { addSpiralStair } from '../../construction/elements/stairs';
import { addSkylight } from '../../construction/elements/structure';
import { addDoorToNowhere, addPaintedSky, addPlainChair } from '../../construction/elements/surreal';
import { addBed, addLampTable } from '../../construction/props/grandProps';
import {
    addBench,
    addLounger,
    addPlant,
    addPoolsideTable,
    addSpaStool,
    addTowelStand,
} from '../../construction/props/spaProps';
import { buildInteriorWall } from '../../construction/walls';
import { rectAround, rectOf } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { sides } from '../../types/world';
import { facingAlong, turnsToMiddle } from '../seating';
import { spiralOf, stairLookFor } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { anyWay, axisFrame, nudged, preferredAxis, randomTurns } from './recipes';

/** Pale tile under water clearer than water. */
const dreamFinish: Partial<PoolFinish> = { tile: 'dreamPoolTile', water: 'dreamWater', coping: 'dreamFloor' };

/** A square of soft light set flush in the ceiling, as bright as an overcast sky. */
const addLightPanel = (context: ChunkContext, [x, z]: Vec2, half: number): void => {
    const top = context.ceilingHeight - 0.006;
    context.mesh.level('troffer', rectAround([x, z], half), top, 'down');
    context.addLight([x, top - 0.5, z], { color: 0xfff6ea, candela: half * half * 14, behavior: steadyLight });
};

/** A square tiled pillar from `bottom` up to `top`, stopping anyone between those heights. */
const addPillar = (context: ChunkContext, [x, z]: Vec2, half: number, [bottom, top]: Vec2): void => {
    context.mesh.box('dreamWall', [x - half, bottom, z - half], [x + half, top, z + half]);
    context.addBoxCollider(rectAround([x, z], half), { bottom, top });
};

/** On the dry walk: a lounger left at an angle, a bench, a plant that has outlived everyone. */
const leaveOnDryWalk = (context: ChunkContext): void => {
    const { size, random } = context;
    for (const [x, z] of [
        [1.2, 1.2],
        [size - 1.2, 1.2],
        [1.2, size - 1.2],
        [size - 1.2, size - 1.2],
    ] as Vec2[]) {
        const roll = random.next();
        if (roll > 0.6 || !context.placement.claim(rectAround([x, z], 1.1))) continue;

        if (roll < 0.15) addPlant(context, { position: [x, z], turns: 0 }, random.range(0.8, 1.6));
        else if (roll < 0.27) addBench(context, anyWay(random, [x, z]), random.range(1.4, 2));
        else if (roll < 0.34) addSpaStool(context, anyWay(random, [x, z]));
        else if (roll < 0.41) addTowelStand(context, anyWay(random, [x, z]));
        else if (roll < 0.47) addPoolsideTable(context, anyWay(random, [x, z]));
        else addLounger(context, anyWay(random, [x, z]));
    }
};

/**
 * A white hall flooded to the knee from wall to wall but for a walk round its edge, square pillars
 * standing in the water up into the light. One or two of them do not reach the water at all.
 */
const wadingHall: Archetype = {
    zone: 'poolrooms',
    label: 'Wading hall',
    takesStairs: false,
    weight: 3,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const inset = random.pick([2.4, 2.8]);
        const depth = random.range(0.55, 0.85);
        addPool(context, rectOf(inset, inset, size - inset, size - inset), {
            depth,
            copingWidth: 0.3,
            stepsFrom: random.pick(sides),
            finish: dreamFinish,
        });
        const spacing = random.pick([3.6, 4]);
        const lines = [size / 2 - spacing, size / 2, size / 2 + spacing];
        for (const x of lines) {
            for (const z of lines) {
                const roll = random.next();
                if (roll < 0.15) continue;

                const bottom = roll < 0.27 ? worldConfig.waterLevel + random.range(0.9, 1.7) : -depth;
                addPillar(context, [x, z], 0.36, [bottom, ceilingHeight]);
            }
        }
        const bays = [size / 2 - spacing / 2, size / 2 + spacing / 2];
        const skylights = random.chance(0.5);
        for (const x of bays) {
            for (const z of bays) {
                if (skylights) addSkylight(context, rectAround([x, z], 1), { mullionSpacing: 1 });
                else addLightPanel(context, [x, z], 0.8);
            }
        }
        for (const x of [1.2, size - 1.2]) {
            for (const z of [1.2, size - 1.2]) if (random.chance(0.5)) addLightPanel(context, [x, z], 0.45);
        }
        leaveOnDryWalk(context);
    },
};

/**
 * A round pool stepping down in rings under a ceiling painted as a summer sky. In the middle of the
 * water stands a door, lit from the side you are not on.
 */
const skyBasin: Archetype = {
    zone: 'poolrooms',
    label: 'Sky basin',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const center: Vec2 = [size / 2, size / 2];
        const radius = random.range(4, 4.8);
        const depth = random.range(1.3, 1.6);
        addRoundPool(context, center, radius, { depth, steps: 3, finish: dreamFinish });
        addPaintedSky(context, rectOf(1.6, 1.6, size - 1.6, size - 1.6));
        addDoorToNowhere(
            context,
            { position: center, turns: randomTurns(random), elevation: -depth },
            { fill: random.pick(['light', 'sky'] as const), width: 1.1, height: 2.9 },
        );
        const corners: [Vec2, QuarterTurns][] = [
            [[2.2, 2.2], 0],
            [[size - 2.2, 2.2], 0],
            [[2.2, size - 2.2], 2],
            [[size - 2.2, size - 2.2], 2],
        ];
        // Loungers in the corners, looking out over the pool and the door standing in it.
        for (const [position] of corners) {
            const facing = facingAlong([center[0] - position[0], center[1] - position[1]]);
            if (!random.chance(0.55) || !context.placement.claim(rectAround(position, 1.1))) continue;

            if (random.chance(0.7)) addLounger(context, nudged(random, { position, ...facing }, 0.35, 0.2));
            else addBench(context, nudged(random, { position, ...facing }, 0.35, 0.2), random.range(1.4, 2));
            const beside: Vec2 = [position[0] + (position[0] < center[0] ? 1 : -1) * 1.1, position[1]];
            if (random.chance(0.3) && context.placement.claim(rectAround(beside, 0.3)))
                addPoolsideTable(context, { position: beside, turns: randomTurns(random) });
        }
    },
};

/** A tube slide coiling down from `start` round `hub`, then straight out over the water to `end`. */
const addSlide = (
    context: ChunkContext,
    hub: Vec2,
    [radius, startAngle, turns]: Vec3,
    heights: Vec2,
    end: Vec2,
    material: 'plasticWhite' | 'plasticYellow' | 'plasticRed',
): void => {
    const { mesh } = context;
    const tube = 0.42;
    const coil = Math.round(turns * 28);
    const points: Vec3[] = Array.from({ length: coil + 1 }, (_, step) => {
        const t = step / coil;
        const [x, z] = polar(hub, startAngle + t * turns * Math.PI * 2, radius);
        return [x, heights[0] + (heights[1] - heights[0]) * t * 0.85, z];
    });
    const last = points[points.length - 1];
    for (let step = 1; step <= 4; step++) {
        const t = step / 4;
        points.push([
            last[0] + (end[0] - last[0]) * t,
            last[1] + (heights[1] - last[1]) * t,
            last[2] + (end[1] - last[2]) * t,
        ]);
    }
    for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        mesh.tube(material, a, b, tube, 16);
        mesh.sphere(material, b, tube, 16);
        const low = Math.min(a[1], b[1]) - tube;
        if (low < 2.2)
            context.addSegmentCollider([a[0], a[2]], [b[0], b[2]], tube, {
                bottom: low,
                top: Math.max(a[1], b[1]) + tube,
            });
    }
    mesh.sphere(material, points[0], tube, 16);
    for (let i = 7; i < coil; i += 7) {
        const [x, y, z] = points[i];
        if (y - tube > 0.3) mesh.tube('chrome', [x, 0, z], [x, y - tube, z], 0.04, 8);
    }
};

/**
 * A tall tiled hall with a spiral stair round a pillar, and from its top a tube slide coiling down
 * into a deep pool. Nobody has ever come down it.
 */
const slideHall: Archetype = {
    zone: 'poolrooms',
    label: 'Waterslide',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        const { random } = context;
        context.raiseCeiling(8);
        const frame = axisFrame(preferredAxis(context));
        const middle = context.size / 2;
        const alongAngle = frame.axis === 'x' ? 0 : Math.PI / 2;
        const tower = frame.point(4.4, middle);
        const top = 3.6;
        const sweep = Math.PI * 3;
        addSpiralStair(context, {
            center: tower,
            inner: 0.35,
            outer: 1.6,
            startAngle: alongAngle - sweep,
            sweep,
            from: 0,
            to: top,
            ...spiralOf(stairLookFor(context)),
            post: 'dreamWall',
        });
        context.placement.reserve(rectAround(tower, 2));
        const pool = frame.rect([9.6, 14.2], [3.6, 12.4]);
        addPool(context, pool, {
            depth: 1.8,
            copingWidth: 0.4,
            ladders: [{ side: frame.endSide, along: middle }],
            finish: dreamFinish,
        });
        const hub = frame.point(7.6, middle);
        addSlide(
            context,
            hub,
            [1.5, alongAngle + Math.PI, 1.5],
            [top + 0.35, worldConfig.waterLevel + 0.3],
            frame.point(11, middle),
            random.pick(['plasticWhite', 'plasticYellow', 'plasticRed'] as const),
        );
        context.placement.reserve(rectAround(hub, 2));
        for (const along of [3, 8, 13])
            for (const across of [3, 13]) addLightPanel(context, frame.point(along, across), 0.7);
        addSkylight(context, rectAround(frame.point(11.9, middle), 1.4), { mullionSpacing: 0.9 });
    },
};

/** What fills one quarter of the tiled quarters. */
type Vignette = (context: ChunkContext, bay: Rect, center: Vec2) => void;

const vignettes: Vignette[] = [
    (context, _bay, center) =>
        addPool(context, rectAround(center, 1.5, 1.2), {
            depth: 1.2,
            copingWidth: 0.25,
            stepsFrom: context.random.pick(sides),
            finish: dreamFinish,
        }),
    (context, _bay, center) =>
        addDoorToNowhere(context, { position: center, turns: randomTurns(context.random) }, { fill: 'light' }),
    (context, bay, center) => {
        addPaintedSky(context, bay);
        if (context.placement.claim(rectAround(center, 0.5, 1.1))) addLounger(context, anyWay(context.random, center));
    },
    (context, _bay, center) => {
        if (!context.placement.claim(rectAround(center, 1.4))) return;
        addBed(context, { position: center, turns: randomTurns(context.random) });
        addLampTable(context, nudged(context.random, { position: [center[0] + 1.25, center[1] - 1.1], turns: 0 }, 0.5));
    },
    (context, _bay, center) => {
        if (context.placement.claim(rectAround(center, 0.4)))
            addPlainChair(
                context,
                nudged(context.random, { position: center, turns: turnsToMiddle(context, center) }, 0.5),
            );
    },
    (context, _bay, center) =>
        addPool(context, rectAround(center, 1.9), { depth: 0.4, copingWidth: 0.2, finish: dreamFinish }),
    (context, _bay, center) => {
        if (!context.placement.claim(rectAround(center, 1.2, 0.9))) return;
        addLounger(context, anyWay(context.random, [center[0] - 0.5, center[1]]));
        addPoolsideTable(context, anyWay(context.random, [center[0] + 0.5, center[1]]));
    },
    (context, _bay, center) => {
        if (!context.placement.claim(rectAround(center, 1, 0.8))) return;
        addBench(context, anyWay(context.random, center), 1.6);
        addTowelStand(context, anyWay(context.random, [center[0], center[1] - 1.2]));
    },
    (context, _bay, center) => {
        if (!context.placement.claim(rectAround(center, 0.9))) return;
        addSpaStool(context, anyWay(context.random, center));
        addPlant(context, anyWay(context.random, [center[0] + 0.9, center[1]]), 1.2);
    },
];

/**
 * Four tiled rooms that are really one, their walls stopping short of each other: one holds a pool, one
 * a bed, one a sky, one a door full of light. Each time the arrangement is different.
 */
const tiledQuarters: Archetype = {
    zone: 'poolrooms',
    label: 'Tiled quarters',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const middle = size / 2;
        const height = random.chance(0.5) ? ceilingHeight : 3;
        const runs: Vec2[] = [
            [2.6, middle - 1.4],
            [middle + 1.4, size - 2.6],
        ];
        for (const [from, to] of runs) {
            buildInteriorWall(context, [from, middle], [to, middle], { height, thickness: 0.3 });
            buildInteriorWall(context, [middle, from], [middle, to], { height, thickness: 0.3 });
        }
        const choices = random.shuffle([...vignettes]);
        const bays = [
            rectOf(1.2, 1.2, middle - 0.8, middle - 0.8),
            rectOf(middle + 0.8, 1.2, size - 1.2, middle - 0.8),
            rectOf(1.2, middle + 0.8, middle - 0.8, size - 1.2),
            rectOf(middle + 0.8, middle + 0.8, size - 1.2, size - 1.2),
        ];
        bays.forEach((bay, index) => {
            const center: Vec2 = [(bay.x0 + bay.x1) / 2, (bay.z0 + bay.z1) / 2];
            choices[index](context, bay, center);
            const light: Vec2 = [
                center[0] + (center[0] < middle ? -1.4 : 1.4),
                center[1] + (center[1] < middle ? -1.4 : 1.4),
            ];
            addLightPanel(context, light, 0.6);
        });
    },
};

export const poolroomArchetypes = { wadingHall, skyBasin, slideHall, tiledQuarters } satisfies Record<
    string,
    Archetype
>;
