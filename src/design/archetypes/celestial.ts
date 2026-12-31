import type { ChunkContext } from '../../construction/ChunkContext';
import { addGardenBasin, addMarbleBed, addTabernacle } from '../../construction/elements/gardenPieces';
import { addDome, addDomeRibs, addRoundRoom, openCeilingOverCircle } from '../../construction/elements/rotunda';
import { addClusteredPier } from '../../construction/elements/sacred';
import { addSkylight } from '../../construction/elements/structure';
import {
    addBlossomTree,
    addGoldenAltar,
    addGoldenTree,
    addLightColumn,
    addReliquary,
} from '../../construction/props/sacredProps';
import { polar } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { buildSpiralHall } from './levels';
import { axisFrame, claimFreeSpot, preferredAxis } from './recipes';

/** Soft gold light from a bright ceiling, `count` lamps spread over the chunk at `height`. */
const goldenGlow = (context: ChunkContext, count: number, height: number): void => {
    const { random, size } = context;
    for (let lamp = 0; lamp < count; lamp++)
        context.addLight([random.range(3, size - 3), height, random.range(3, size - 3)], {
            color: 0xffe2a0,
            candela: 9,
            fill: true,
            behavior: steadyLight,
        });
};

/** Rings of gold inlaid in the marble floor round `center`, one for each pair of radii. */
const inlayRings = (context: ChunkContext, center: [number, number], radii: [number, number][]): void => {
    for (const [inner, outer] of radii) context.mesh.disc('spireGold', center, [inner, outer], 0.012);
};

/** A gabled tabernacle of marble in each free corner of the room, its gilt niche turned to the middle. */
const cornerTabernacles = (context: ChunkContext): void => {
    const { size, placement } = context;
    for (const x of [2.05, size - 2.05])
        for (const z of [2.05, size - 2.05])
            if (placement.claim(rectAround([x, z], 0.95), { ignoreCorners: true }))
                addTabernacle(context, {
                    position: [x, z],
                    turns: 0,
                    pose: { yaw: Math.atan2(size / 2 - x, size / 2 - z) },
                });
};

/**
 * A hall of golden trees: white-trunked, gilt-limbed trees standing in a marble floor inlaid with gold, their
 * crowns of gold leaf filling a high, glowing vault.
 */
const goldenGrove: Archetype = {
    zone: 'celestial',
    label: 'Hall of golden trees',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([9, 10, 11]));
        const middle = size / 2;
        inlayRings(
            context,
            [middle, middle],
            [
                [2.2, 2.4],
                [5.2, 5.4],
            ],
        );
        const trees = random.integer(5, 8);
        for (let tree = 0; tree < trees; tree++) {
            const spot = claimFreeSpot(context, random, [0.9, 0.9], { clearance: 1.3, margin: 1.6 });
            if (spot) addGoldenTree(context, spot, context.ceilingHeight - random.range(1.2, 2));
        }
        goldenGlow(context, 3, context.ceilingHeight - 0.5);
    },
};

/**
 * A stair that winds up round a shaft of gold light, a pillar of glow from floor to ceiling in its middle where
 * the floor allows. A room built to climb.
 */
const spireStair: Archetype = {
    zone: 'celestial',
    label: 'Spire stair',
    weight: 1.6,
    connector: 1,
    build: (context) => {
        buildSpiralHall(context);
        const { size, placement } = context;
        const core = rectAround([size / 2, size / 2], 0.9);
        inlayRings(
            context,
            [size / 2, size / 2],
            [
                [1.1, 1.25],
                [6.6, 6.75],
            ],
        );
        cornerTabernacles(context);
        if (placement.claim(core)) addLightColumn(context, [size / 2, size / 2], 0.7, context.ceilingHeight - 0.4);
        goldenGlow(context, 2, context.ceilingHeight - 0.5);
    },
};

/**
 * A sanctuary: a round hall under a coffered dome of gold-ribbed vault on a drum, open at the oculus to one
 * beam of light that falls on the golden altar, a ring of slender white piers round it under a ring beam, and
 * gold rings inlaid in the floor.
 */
const sanctuary: Archetype = {
    zone: 'celestial',
    label: 'Sanctuary',
    weight: 1.3,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(random.pick([8, 9]));
        const ceiling = context.ceilingHeight;
        const middle = size / 2;
        const centre: Vec2 = [middle, middle];
        inlayRings(context, centre, [
            [1.6, 1.75],
            [3.4, 3.55],
            [4.9, 5],
        ]);
        const radius = 7.4;
        addRoundRoom(context, { radius, height: ceiling, inner: 'spireMarble' });
        const rise = random.range(4.6, 5.6);
        const oculus = random.range(1.3, 1.8);
        const collarTop = ceiling + rise + 1.2;
        openCeilingOverCircle(context, radius + 0.2, ceiling);
        addDome(context, centre, radius - 0.2, [ceiling, rise], {
            oculus,
            collarTop,
            rings: 10,
            material: 'spireVault',
        });
        context.withDetail('domeRibs', () =>
            addDomeRibs(context, centre, radius - 0.2, [ceiling, rise], {
                oculus,
                meridians: 16,
                hoops: 3,
                material: 'spireGold',
            }),
        );
        context.mesh.torus('spireGold', [middle, ceiling + 0.03, middle], radius - 0.22, 0.1, { axis: 'y' });
        context.mesh.disc('sky', centre, [0, oculus], collarTop, 'down');
        context.addDaylight(rectAround(centre, 2.4), collarTop - 1);
        const frame = axisFrame(preferredAxis(context));
        const altar = frame.rect([middle - 1.4, middle + 1.4], [middle - 0.8, middle + 0.8]);
        if (placement.claim(altar))
            addGoldenAltar(context, { position: [middle, middle], turns: frame.facingAcross(1) }, 2.2);
        context.addBeam(rectAround([middle, middle], 0.9), collarTop - 0.3, 'spireShaft');
        context.addLight([middle, ceiling - 0.6, middle], {
            color: 0xfff0c0,
            candela: 14,
            fill: true,
            behavior: steadyLight,
        });
        const ringRadius = 4.2;
        for (let pier = 0; pier < 8; pier++) {
            const angle = (pier / 8) * Math.PI * 2;
            addClusteredPier(context, polar([middle, middle], angle, ringRadius), {
                height: ceiling - 0.4,
                radius: 0.3,
                material: 'spireMarble',
                capital: 'spireGold',
            });
        }
        context.mesh.torus('spireMarble', [middle, ceiling - 0.25, middle], ringRadius, 0.18, { axis: 'y' });
    },
};

/**
 * A garden under a roof of nothing but sky: white blossom trees in four marble beds round a basin, in the plain light of
 * day, the walls without a window going up round them.
 */
const terraceGarden: Archetype = {
    zone: 'celestial',
    label: 'Blossom garden',
    weight: 1.5,
    build: (context) => {
        const { random, size, placement } = context;
        const middle = size / 2;
        // Gilded walls would hold the sky dark, so the garden is always walled in white.
        context.finishIn({ wallLower: 'spireMarble', wallUpper: 'spireMarble' });
        addSkylight(context, rectAround([middle, middle], 6.4), { mullionSpacing: 3.2, sunbeam: false });
        for (const [x, z] of [
            [4, 4],
            [12, 12],
        ])
            context.addLight([x, 11, z], { color: 0xe4efff, candela: 90, fill: true, behavior: steadyLight });
        for (const radius of [3.2, 6])
            context.mesh.disc('spireGoldDeep', [middle, middle], [radius, radius + 0.12], 0.012);
        // Four beds of white marble quarter the garden, as a cloister garth or a paradise garden is quartered,
        // round a basin where the walks cross.
        if (placement.claim(rectAround([middle, middle], 1.3))) addGardenBasin(context, [middle, middle]);
        for (const x of [middle - 3.7, middle + 3.7])
            for (const z of [middle - 3.7, middle + 3.7])
                if (placement.claim(rectAround([x, z], 1.7))) {
                    addMarbleBed(context, [x, z], 1.5);
                    context.withFrame({ position: [x, z], turns: 0, elevation: 0.45 }, () =>
                        addBlossomTree(context, [0, 0], random.range(3.2, 4)),
                    );
                }
        const trees = random.integer(0, 2);
        for (let tree = 0; tree < trees; tree++) {
            const spot = claimFreeSpot(context, random, [0.8, 0.8], { clearance: 1.2, margin: 1.5 });
            if (spot) addBlossomTree(context, spot, random.range(3.4, 4.6));
        }
    },
};

/**
 * A chamber made like the inside of a casket: round, gold from the floor to the point of its hive of a vault, without a
 * window or a lamp. The small gold house in the middle is lit from within, and is all the light there is.
 */
const reliquary: Archetype = {
    zone: 'celestial',
    label: 'Reliquary',
    weight: 1,
    takesStairs: false,
    worksWalls: true,
    holdsOddities: false,
    build: (context) => {
        const { size, placement, mesh } = context;
        const middle = size / 2;
        const centre: Vec2 = [middle, middle];
        const [radius, spring, rise] = [6.4, 3.9, 9.5];
        addRoundRoom(context, { radius, height: spring, inner: 'spireGoldDeep' });
        openCeilingOverCircle(context, radius + 0.2, spring);
        addDome(context, centre, radius - 0.2, [spring, rise], { rings: 12, material: 'spireGoldDeep' });
        context.withDetail('domeRibs', () =>
            addDomeRibs(context, centre, radius - 0.2, [spring, rise], {
                oculus: 0.5,
                meridians: 12,
                hoops: 5,
                material: 'spireGold',
            }),
        );
        mesh.torus('spireGold', [middle, spring, middle], radius - 0.22, 0.12, { axis: 'y' });
        inlayRings(context, centre, [
            [1.9, 2.05],
            [4.4, 4.55],
        ]);
        placement.reserve(rectAround(centre, 1.2));
        addReliquary(context, { position: centre, turns: axisFrame(preferredAxis(context)).facingAcross(1) });
        context.addSight(centre, 1.2, 'tender');
    },
};

export const celestialArchetypes = { goldenGrove, spireStair, sanctuary, terraceGarden, reliquary } satisfies Record<
    string,
    Archetype
>;
