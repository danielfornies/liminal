import type { ChunkContext } from '../../construction/ChunkContext';
import { discKeepout, trailKeepouts } from '../../construction/elements/rock';
import { addRockBlob, addSandDrift } from '../../construction/props/rockProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { courtPoints, cutSlot, openCourt, sunInto } from './canyon';
import { pointsOf } from './recipes';

/** A stone of the stack: how high its middle is, how far it hangs off the line of the others, and its size. */
type Poised = { up: number; off: Vec2; radii: Vec3; material: MaterialKey };

/** The stones from the foot up, the first as broad as a room and high enough to walk under. */
const stones: Poised[] = [
    { up: 4.1, off: [0.3, -0.2], radii: [2.5, 1.25, 2.2], material: 'canyonRock' },
    { up: 6.2, off: [-0.6, 0.25], radii: [1.3, 1, 1.15], material: 'canyonRockPale' },
    { up: 8.4, off: [0.5, 0.15], radii: [2, 1.25, 1.7], material: 'canyonRockBuff' },
    { up: 10.35, off: [-0.25, -0.2], radii: [0.75, 0.8, 0.85], material: 'canyonRockPale' },
    { up: 11.45, off: [-0.1, -0.1], radii: [0.34, 0.42, 0.32], material: 'canyonRock' },
];

/** The waist the whole stack stands on, worn by the wind to the thickness of a man. */
const drawWaist = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const outline = (radius: number): Vec2[] =>
        Array.from({ length: 11 }, (_, corner) => {
            const angle = (corner / 11) * Math.PI * 2;
            const reach = radius * random.range(0.84, 1.16);
            return [Math.cos(angle) * reach, Math.sin(angle) * reach];
        });
    const bands: [number, number, number][] = [
        [-0.3, 0.55, 1.25],
        [0.55, 1.15, 0.86],
        [1.15, 1.9, 0.58],
        [1.9, 2.5, 0.46],
        [2.5, 3.2, 0.74],
    ];
    for (const [low, high, radius] of bands)
        mesh.prism(random.pick(['canyonRock', 'canyonRockBuff'] as const), outline(radius), [low, high], {
            hidden: ['bottom'],
        });
};

/**
 * Five boulders balanced one on another in a court of the canyon, the lowest as broad as a room and all of it on a waist
 * no thicker than a man. The way on goes under it.
 */
const poisedStones: Archetype = {
    zone: 'canyon',
    label: 'Balanced stones',
    weight: 1.6,
    holdsOddities: false,
    build: (context) => {
        const { random, placement } = context;
        const radius = 6.3;
        const { hub, trails } = openCourt(context, radius);
        const feet = cutSlot(context, [...trailKeepouts(trails, 1.1), discKeepout(hub, radius)], { minimum: 13 });
        placement.reserve(rectAround(hub, 1.6));
        const yaw = random.range(0, Math.PI * 2);
        context.withFrame({ position: hub, turns: 0, pose: { yaw } }, () => {
            drawWaist(context);
            for (const { up, off, radii, material } of stones)
                addRockBlob(context, [off[0], up, off[1]], radii, material, 0.13, up < 9 ? 3 : 2);
            context.addCircleCollider([0, 0], 1.15);
        });
        for (let drift = 0; drift < 3; drift++) {
            const angle = random.range(0, Math.PI * 2);
            const at: Vec2 = [hub[0] + Math.cos(angle) * 5.5, hub[1] + Math.sin(angle) * 5.5];
            addSandDrift(context, at, random.range(1, 1.8), angle);
        }
        sunInto(context, feet, [...courtPoints(hub, radius), ...pointsOf(trails)], 3);
        context.addSight(hub, 3, 'wondrous');
    },
};

export const poisedStonesArchetypes = { poisedStones } satisfies Record<string, Archetype>;
