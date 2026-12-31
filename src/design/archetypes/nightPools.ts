import { otherAxis } from '../../construction/edgeFrame';
import { addBulb, addPendant } from '../../construction/elements/lighting';
import { addPool } from '../../construction/elements/pool';
import { addFlight } from '../../construction/elements/stairs';
import { addSkylight } from '../../construction/elements/structure';
import { addArcade, addBarrelVault, addDropCeiling } from '../../construction/elements/vaults';
import {
    addBench,
    addFootBath,
    addLifeguardChair,
    addShowerColumn,
    addSpaStool,
    addTowelStand,
} from '../../construction/props/spaProps';
import { lerp, middleOfSpan } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { addCubicleRow, furnishPoolside } from './bathRecipes';
import { nightPlaceArchetypes } from './nightPlaces';
import { addPiers, darkFinish, glowFromBelow, loungersAlong } from './nightRecipes';
import { axisFrame, gridCenters, nudged, poolSite, preferredAxis } from './recipes';

/**
 * A leisure lagoon at night: a pool of free shape, shallow where bathers wade in and deep at the far end, a
 * lifeguard's chair on its deck, and where it is entered a foot bath and a shower post to rinse at.
 */
const nightLagoon: Archetype = {
    zone: 'nightPools',
    label: 'Night lagoon',
    weight: 3,
    build: (context) => {
        const { random } = context;
        const [length, width] = [random.range(9, 10.6), random.range(6, 7.4)];
        const { frame, along, across, rect: pool } = poolSite(context, preferredAxis(context), [length, width]);
        addPool(context, pool, {
            depth: random.range(1.6, 2.2),
            copingWidth: 0.5,
            stepsFrom: frame.startSide,
            ladders: [{ side: frame.endSide, along: across }],
            finish: darkFinish,
            shape: 'varied',
        });
        glowFromBelow(context, pool, 2);
        const chair = frame.point(along[1] - length / 4, across + width / 2 + 1.6);
        if (context.placement.claim(rectAround(chair, 0.6)))
            addLifeguardChair(context, { position: chair, turns: frame.facingAcross(-1) });
        const rinse = frame.point(1.5, across);
        if (context.placement.claim(frame.rect([0.7, 2.3], [across - 1.9, across + 1.9]), { ignoreDoorways: true })) {
            addFootBath(context, { position: rinse, turns: frame.facingAlong(1) }, 2);
            addShowerColumn(context, { position: frame.point(1.3, across - 1.6), turns: frame.facingAlong(1) });
        }
        for (const share of [0.25, 0.75]) {
            const opening = rectAround(frame.point(lerp(along[0], along[1], share), across), 1.1);
            addSkylight(context, opening, { mullionSpacing: 0.75, beam: 'moonShaft' });
        }
        loungersAlong(context, frame, across - width / 2 - 1.7, 1);
        loungersAlong(context, frame, across + width / 2 + 1.7, -1);
        if (random.chance(0.5)) addPendant(context, frame.point(1.6, 1.6), 2.6);
        furnishPoolside(context);
    },
};

/**
 * A bath hall in the manner of a Victorian town's: a long pool down a pointed vault, arcades either side and a
 * lower aisle behind each with its row of changing cubicles, doors onto the poolside, and benches between the arches.
 */
const vaultedBaths: Archetype = {
    zone: 'nightPools',
    label: 'Vaulted baths',
    weight: 2,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const middle = size / 2;
        const half = 3;
        const preferred = preferredAxis(context);
        // The vault stands on its arcades only where no stair runs through them; else the hall is left open.
        const vaulted = [preferred, otherAxis(preferred)].find((axis) =>
            context.clearOfStairs(axisFrame(axis).rect([0, size], [middle - half - 0.3, middle + half + 0.3])),
        );
        const { frame, rect: pool } = poolSite(context, vaulted ?? preferred, [size - 4.8, 3], { slides: !vaulted });
        if (vaulted) {
            addBarrelVault(context, frame.rect([0, size], [middle - half, middle + half]), frame.axis, {
                springHeight: ceilingHeight - half,
                material: 'nightTile',
            });
            for (const across of [middle - half, middle + half]) {
                addArcade(context, frame.point(0, across), frame.point(size, across), {
                    bays: 4,
                    springHeight: 2.4,
                    top: ceilingHeight,
                    material: 'darkPlaster',
                });
            }
        }
        const aisles: Vec2[] = [
            [0, middle - half - 0.25],
            [middle + half + 0.25, size],
        ];
        for (const aisle of aisles) {
            if (vaulted) addDropCeiling(context, frame.rect([0, size], aisle), 4.2, 'darkPlaster');
            const across = middleOfSpan(aisle);
            for (const along of gridCenters(size, 4)) {
                if (random.chance(0.7)) addPendant(context, frame.point(along, across), 2.9);
            }
        }
        addPool(context, pool, {
            depth: random.range(1.3, 1.6),
            copingWidth: 0.3,
            laneCount: 2,
            stepsFrom: frame.endSide,
            finish: darkFinish,
        });
        glowFromBelow(context, pool, 2);
        // Cubicles against the outer wall of each aisle, a way left through them at the middle; benches between the
        // arches in front, facing the water, and a stool or a stand left by one.
        for (const [index, aisle] of aisles.entries()) {
            const across = middleOfSpan(aisle);
            if (random.chance(0.7))
                addCubicleRow(context, frame, {
                    across: index === 0 ? 0.35 : size - 0.35,
                    facing: index === 0 ? 1 : -1,
                    gap: [middle - 1.6, middle + 1.6],
                });
            const turns = frame.facingAcross(index === 0 ? 1 : -1);
            for (const along of gridCenters(size, 4)) {
                if (!random.chance(0.4)) continue;

                const at = along + random.range(-0.5, 0.5);
                const position = frame.point(at, across);
                if (!context.placement.claim(frame.rect([at - 1, at + 1], [across - 0.5, across + 0.5]))) continue;

                if (random.chance(0.75))
                    addBench(context, nudged(random, { position, turns }, 0.1), random.range(1.4, 2));
                else if (random.chance(0.5)) addTowelStand(context, { position, turns });
                else addSpaStool(context, { position, turns });
            }
        }
    },
};

/**
 * A tall dark hall where a stair as wide as a road walks straight down into deep water, between piers
 * standing in the pool, and goes on below the surface.
 */
const drownedStair: Archetype = {
    zone: 'nightPools',
    label: 'Drowned stair',
    weight: 1.5,
    build: (context) => {
        const { random } = context;
        context.raiseCeiling(random.pick([10.5, 12]));
        const depth = random.pick([3.24, 3.6]);
        const half = 3.6;
        const site = poolSite(context, preferredAxis(context), [10, half * 2]);
        const { frame, across, rect: pool } = site;
        const [start, end] = site.along;
        addPool(context, pool, { depth, copingWidth: 0.5, finish: darkFinish, underwaterLights: false });
        const [ax, az] = frame.point(0, 0);
        const [bx, bz] = frame.point(1, 0);
        addFlight(context, {
            start: frame.point(start, across),
            heading: Math.atan2(bz - az, bx - ax),
            width: 4.4,
            from: 0,
            to: -depth + 0.18,
            material: 'nightPoolTile',
            sideMaterial: 'nightTile',
            support: { kind: 'solid', base: -depth },
            left: false,
            right: false,
            wet: true,
        });
        addPiers(
            context,
            [start + 2.4, start + 5.4, start + 8.4]
                .filter((along) => along < end - 0.6)
                .flatMap((along) => [frame.point(along, across - 2.9), frame.point(along, across + 2.9)]),
            -depth,
        );
        glowFromBelow(context, rectAround(frame.point(end - 2.5, across), 1.6), 1);
        for (const along of [start + 2.4, end - 1.6]) {
            const [x, z] = frame.point(along, across + random.pick([-1.4, 1.4]));
            addBulb(context, [x, random.range(3.2, 4.6), z], {
                material: 'poolLightDim',
                candela: 5,
                cableTop: context.ceilingHeight,
            });
        }
        loungersAlong(context, frame, across - half - 1.7, 1);
        loungersAlong(context, frame, across + half + 1.7, -1);
    },
};

export const nightPoolArchetypes = {
    nightLagoon,
    vaultedBaths,
    drownedStair,
    ...nightPlaceArchetypes,
} satisfies Record<string, Archetype>;
