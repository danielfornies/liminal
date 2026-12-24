import type { ChunkContext } from '../../construction/ChunkContext';
import { addLeafClump } from '../../construction/elements/nature';
import { polar } from '../../construction/elements/organic';
import { addSkylight } from '../../construction/elements/structure';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { alongHeading, axisFrame, preferredAxis } from './recipes';
import { palmInTub } from './winterGarden';

/** The cage: how far out its bars stand, how high they rise before they curve in, its crown, and how many bars. */
const cage = { radius: 4.1, spring: 5, crown: 8.7, bars: 44 } as const;

/** Half the angle left open by its door, and by the hole in the bars across from it. */
const [doorHalf, holeHalf] = [0.2, 0.2];

/** How far an angle lies from another, from -π to π. */
const apart = (angle: number, from: number): number => Math.atan2(Math.sin(angle - from), Math.cos(angle - from));

/** How far round, and how far out, a bar `off` the middle of the hole has been bent at height `y`: most at the foot, torn out of its ring. */
const bent = (off: number, y: number): { round: number; out: number } => {
    const share = Math.exp(-((off / 0.2) ** 2)) * Math.max(0, 1 - Math.max(0, y - 1.5) / 2.1) ** 1.4;
    return { round: Math.sign(off || 1) * 0.27 * share, out: 0.75 * share };
};

/** Every bar from the floor up and over to the crown, but where the door hangs and where something went out. */
const bars = ({ mesh }: ChunkContext, centre: Vec2, door: number): void => {
    const { radius, spring, crown, bars: count } = cage;
    for (let bar = 0; bar < count; bar++) {
        const angle = door + (bar / count) * Math.PI * 2;
        const atDoor = Math.abs(apart(angle, door)) < doorHalf + 0.02;
        const off = apart(angle, door + Math.PI);
        const broken = Math.abs(off) < 0.6;
        const heights = atDoor ? [2.6, spring] : broken ? [0, 0.7, 1.5, 2.1, 2.7, 3.3, 4, spring] : [0, spring];
        const at = (y: number): Vec3 => {
            const { round, out } = broken ? bent(off, y) : { round: 0, out: 0 };
            const [x, z] = polar(centre, angle + round, radius + out);
            return [x, y, z];
        };
        // The middle one has gone altogether, but for what hangs from above.
        const whole = broken && Math.abs(off) < 0.05 ? heights.slice(5) : heights;
        for (let part = 0; part + 1 < whole.length; part++)
            mesh.tube('brass', at(whole[part]), at(whole[part + 1]), 0.022, 5);
        const over = (step: number): Vec3 => {
            const share = (step / 6) * 0.94 * (Math.PI / 2);
            const [x, z] = polar(centre, angle, radius * Math.cos(share));
            return [x, spring + (crown - spring) * Math.sin(share), z];
        };
        for (let step = 0; step < 6; step++) mesh.tube('brass', over(step), over(step + 1), 0.022, 5);
    }
    const [x, z] = centre;
    mesh.disc('brass', centre, [radius - 0.09, radius + 0.09], 0.012);
    for (const y of [2.6, spring]) mesh.torus('brass', [x, y, z], radius, 0.045);
    mesh.torus('brass', [x, crown - 0.02, z], radius * 0.1, 0.06);
    mesh.torus('brass', [x, crown + 0.55, z], 0.42, 0.05, { axis: 'x' });
};

/** Its door, taller than anyone, standing open against the bars outside. */
const openDoor = (context: ChunkContext, centre: Vec2, door: number): void => {
    const { mesh } = context;
    const hinge = polar(centre, door + doorHalf, cage.radius);
    const swing = door + 0.55;
    const post = (share: number): Vec2 => polar(hinge, swing, share * 1.6);
    for (let bar = 0; bar <= 6; bar++) {
        const [x, z] = post(bar / 6);
        mesh.tube('brass', [x, 0.06, z], [x, 2.5, z], bar % 6 ? 0.02 : 0.034, 5);
    }
    const [from, to] = [post(0), post(1)];
    for (const y of [0.06, 1.2, 2.5]) mesh.tube('brass', [from[0], y, from[1]], [to[0], y, to[1]], 0.03, 5);
    context.addSegmentCollider(from, to, 0.05);
};

/** A flight feather as long as someone is tall, lying where it fell, its tip curling up off the floor. */
const feather = ({ mesh }: ChunkContext, foot: Vec2, heading: number, length: number): void => {
    const at = (share: number, side: number): Vec3 => {
        const [x, z] = polar(foot, heading + share * 0.25, share * length);
        const [px, pz] = polar([x, z], heading + Math.PI / 2, side * length * 0.1 * Math.sin(Math.PI * share ** 0.6));
        return [px, 0.02 + 0.3 * share ** 3 - Math.abs(side) * 0.012, pz];
    };
    const steps = 9;
    for (let step = 0; step < steps; step++) {
        const [a, b] = [step / steps, (step + 1) / steps];
        mesh.tube('fairCream', at(a, 0), at(b, 0), 0.011 * (1.1 - a), 4);
        if (step === 0) continue;

        for (const side of [-1, 1]) {
            // A split in the vane here and there.
            const near = a + (step % 4 === 2 && side > 0 ? 0.035 : 0);
            const vane: [Vec3, Vec3, Vec3, Vec3] = [at(near, 0), at(b, 0), at(b, side), at(near, side)];
            mesh.quad('inkBlack', vane, [0, 1, 0]);
            mesh.quad('inkBlack', vane, [0, -1, 0]);
        }
    }
};

/** What it was kept with: a perch on ropes at twice your height, worn through where it gripped, and a dish to drink from. */
const keep = (context: ChunkContext, centre: Vec2, door: number): void => {
    const { mesh } = context;
    const pivot: Vec3 = [centre[0], cage.crown - 0.1, centre[1]];
    const [half, height] = [1.5, 2.75];
    const along = (reach: number, y: number): Vec3 => {
        const [x, z] = polar(centre, door + Math.PI / 2, reach);
        return [x, y, z];
    };
    context.hanging({ pivot, length: pivot[1] - height }, () => {
        for (const side of [-1, 1]) mesh.tube('rope', pivot, along(side * (half - 0.12), height), 0.02, 5);
        mesh.taperedTube('oakBeam', along(-half, height), along(half, height), [0.11, 0.1], 10);
        for (const reach of [-0.62, -0.5, -0.38, 0.4, 0.52, 0.64])
            mesh.ellipsoid('fairCream', along(reach, height + 0.075), [0.022, 0.05, 0.075], [0, 1, 0], 0, 6);
    });
    const dish = polar(centre, door + 1.9, 2.5);
    mesh.lathe(
        'terracotta',
        [dish[0], 0, dish[1]],
        [
            [0.5, 0],
            [0.72, 0.3],
            [0.8, 0.32],
            [0.76, 0.27],
            [0.7, 0.24],
        ],
        28,
    );
    mesh.disc('darkWater', dish, [0, 0.73], 0.25);
    context.addCircleCollider(dish, 0.78, { top: 0.32 });
};

/**
 * A birdcage as high as the glass roof, its door standing open on one side and its bars bent outward on the other. A perch
 * still swings in it at twice your height, and what it moulted lies on the floor, each feather as long as you are.
 */
const openCage: Archetype = {
    zone: 'winterGarden',
    label: 'The open cage',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        context.raiseCeiling(10);
        const centre: Vec2 = [size / 2, size / 2];
        const door = alongHeading(axisFrame(preferredAxis(context))) + (random.chance(0.5) ? Math.PI : 0);
        placement.reserve(rectAround(centre, cage.radius + 0.2));
        addSkylight(context, rectAround(centre, 3), { mullionSpacing: 1.2 });
        placement.reserve(rectAround(polar(centre, door + 0.3, cage.radius + 1), 1.2));
        mesh.withoutRefinement(() => {
            bars(context, centre, door);
            openDoor(context, centre, door);
            keep(context, centre, door);
            for (const [turn, reach, length] of [
                [0.5, 2.1, 1.75],
                [2.9, 1.2, 1.5],
                [-1.3, 2.6, 1.2],
                [Math.PI + 0.1, 5.1, 1.6],
            ])
                feather(context, polar(centre, door + turn, reach), random.range(0, Math.PI * 2), length);
        });
        const step = (Math.PI * 2) / cage.bars;
        for (let bar = 0; bar < cage.bars; bar++) {
            const [a, b] = [door + bar * step, door + (bar + 1) * step];
            const inGap = [a, b].some(
                (angle) =>
                    Math.abs(apart(angle, door)) < doorHalf - 0.01 ||
                    Math.abs(apart(angle, door + Math.PI)) < holeHalf - 0.01,
            );
            if (!inGap) context.addSegmentCollider(polar(centre, a, cage.radius), polar(centre, b, cage.radius), 0.04);
        }
        // What has climbed the bars since.
        for (const turn of [1.25, 1.46, -1.75, 2.35])
            for (let up = random.integer(2, 4); up > 0; up--) {
                const [x, z] = polar(centre, door + turn + random.range(-0.06, 0.06), cage.radius);
                addLeafClump(context, 'leaf', [x, up * random.range(0.8, 1.05) - 0.5, z], {
                    radii: [0.42, 0.55, 0.42],
                });
            }
        for (const z of [2, size - 2]) for (const x of [2, size - 2]) palmInTub(context, [x, z]);
        context.addSight(centre, 3, 'dreadful');
    },
};

export const openCageArchetypes = { openCage } satisfies Record<string, Archetype>;
