import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { addDome, openCeilingOverCircle } from '../../construction/elements/rotunda';
import { addTabletChair } from '../../construction/props/lectureProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { claimClear } from './schoolKit';

const dome = { radius: 7.4, spring: 3.2, rise: 6.2 };

/** The point of the dome's inside at `angle` round it and `climb` (0 at its foot, 1 overhead), `off` metres in front of it. */
const onDome = (centre: Vec2, angle: number, climb: number, off = 0.06): Vec3 => {
    const phi = (climb * Math.PI) / 2;
    const [x, z] = polar(centre, angle, (dome.radius - off) * Math.cos(phi));
    return [x, dome.spring + (dome.rise - off) * Math.sin(phi), z];
};

/** The night the projector throws: stars thick along a band of milky way, a few constellations joined by lines. */
const projectedStars = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random } = context;
    const star = (at: Vec3, reach: number) => {
        const toMiddle: Vec3 = [centre[0] - at[0], 1.4 - at[1], centre[1] - at[2]];
        const length = Math.hypot(...toMiddle);
        const normal = toMiddle.map((value) => value / length) as Vec3;
        const flat = Math.hypot(normal[0], normal[2]) || 1;
        const across: Vec3 = [normal[2] / flat, 0, -normal[0] / flat];
        const up: Vec3 = [
            normal[1] * across[2] - normal[2] * across[1],
            normal[2] * across[0] - normal[0] * across[2],
            normal[0] * across[1] - normal[1] * across[0],
        ];
        const corner = (a: number, b: number): Vec3 =>
            at.map((value, axis) => value + (across[axis] * a + up[axis] * b) * reach) as Vec3;
        mesh.quad('islandStar', [corner(-1, 0), corner(0, -1), corner(1, 0), corner(0, 1)], normal);
    };
    const milky = random.range(0, Math.PI * 2);
    for (let count = 0; count < 420; count++) {
        const inBand = random.chance(0.55);
        const climb = Math.asin(random.range(0.09, 0.995)) / (Math.PI / 2);
        const side = random.chance(0.5) ? 0 : Math.PI;
        const angle = inBand ? milky + side + random.range(-0.3, 0.3) * (1 + climb * 2) : random.range(0, Math.PI * 2);
        star(onDome(centre, angle, climb), random.chance(0.07) ? 0.05 : random.range(0.012, 0.026));
    }
    for (let figure = 0; figure < 7; figure++) {
        let [angle, climb] = [(figure / 7) * Math.PI * 2 + random.range(-0.2, 0.2), random.range(0.28, 0.6)];
        let previous: Vec3 | undefined;
        for (let point = 0; point < random.integer(4, 7); point++) {
            const at = onDome(centre, angle, climb, 0.09);
            star(at, 0.055);
            if (previous) mesh.tube('crystalGlow', previous, at, 0.007, 3);
            previous = at;
            angle += random.range(-0.22, 0.22);
            climb = Math.min(0.85, Math.max(0.16, climb + random.range(-0.13, 0.13)));
        }
    }
};

/** The town the night stands over: roofs, chimneys and poplars cut out in black round the foot of the dome. */
const cutOutSkyline = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random } = context;
    const pieces = 56;
    for (let piece = 0; piece < pieces; piece++) {
        const from = (piece / pieces) * Math.PI * 2;
        const to = ((piece + 1) / pieces) * Math.PI * 2;
        const [a, b] = [polar(centre, from, dome.radius - 0.12), polar(centre, to, dome.radius - 0.12)];
        const kind = random.weighted({ roof: 3, block: 3, tree: 2, low: 3 });
        const height = { roof: 0.3, block: random.range(0.35, 0.8), tree: 0.12, low: 0.14 }[kind];
        const base = dome.spring - 0.1;
        const inward: Vec3 = [-Math.cos(from), 0, -Math.sin(from)];
        const at = ([x, z]: Vec2, y: number): Vec3 => [x, base + y, z];
        mesh.quad('rubber', [at(a, 0), at(b, 0), at(b, height), at(a, height)], inward);
        const middle: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const peak = kind === 'roof' ? 0.65 : random.range(0.7, 1.15);
        if (kind === 'roof' || kind === 'tree')
            mesh.triangle('rubber', [at(a, height), at(b, height), at(middle, peak)], inward);
    }
};

/** The star projector: two pierced globes on a cradle of struts over a round plinth, every hole of it alight. */
const starProjector = (context: ChunkContext, centre: Vec2): void =>
    context.withFrame({ position: centre, turns: 0, pose: { yaw: context.random.range(0, Math.PI) } }, () => {
        const { mesh } = context;
        mesh.cylinder('metalDark', [0, 0], 0.85, [0, 0.16], { segments: 20 });
        mesh.cylinder('metalPaint', [0, 0], 0.5, [0.16, 0.75], { segments: 16, topRadius: 0.38 });
        for (const x of [-0.62, 0.62]) {
            mesh.tube('metalDark', [x * 0.5, 0.7, 0], [x, 1.75, 0], 0.05, 8);
            mesh.sphere('chrome', [x, 1.75, 0], 0.09, 8);
        }
        const tilt = 0.75;
        const along = (reach: number): Vec3 => [0, 1.75 + Math.sin(tilt) * reach, Math.cos(tilt) * reach];
        mesh.tube('metalDark', [-0.62, 1.75, 0], [0.62, 1.75, 0], 0.045, 8);
        for (const spoke of [-0.2, 0, 0.2])
            mesh.tube(
                'metalDark',
                [spoke, ...along(-0.9).slice(1)] as Vec3,
                [spoke, ...along(0.9).slice(1)] as Vec3,
                0.022,
                6,
            );
        for (const end of [-1, 1]) {
            const globe = along(end * 0.95);
            mesh.sphere('metalDark', globe, 0.42, 20);
            for (let lens = 0; lens < 22; lens++) {
                const y = 1 - (2 * (lens + 0.5)) / 22;
                const turn = lens * 2.39996;
                const flat = Math.sqrt(1 - y * y);
                const at: Vec3 = [
                    globe[0] + Math.cos(turn) * flat * 0.42,
                    globe[1] + y * 0.42,
                    globe[2] + Math.sin(turn) * flat * 0.42,
                ];
                mesh.sphere('islandStar', at, 0.028, 5);
            }
        }
        context.addCircleCollider([0, 0], 0.9);
    });

/** Seats in rings round the projector, all turned to it, broken by four ways in. */
const ringsOfSeats = (context: ChunkContext, centre: Vec2): void => {
    const { random } = context;
    for (const radius of [2.5, 3.7, 4.9, 6.1]) {
        const count = Math.floor((radius * Math.PI * 2) / 0.72);
        for (let seat = 0; seat < count; seat++) {
            const angle = (seat / count) * Math.PI * 2;
            const position = polar(centre, angle, radius);
            const [x, z] = [Math.abs(position[0] - centre[0]), Math.abs(position[1] - centre[1])];
            if (Math.min(x, z) < 1 || !random.chance(0.95)) continue;
            if (!context.isUnoccupied(rectAround(position, 0.35)))
                continue;

            const yaw = Math.atan2(centre[0] - position[0], centre[1] - position[1]);
            addTabletChair(context, { position, turns: 0, pose: { yaw: yaw + random.range(-0.06, 0.06) } });
        }
    }
};

/**
 * A planetarium: a low dark room that opens overhead into a dome of night, a black town cut out round its foot,
 * constellations joined by lines, and in the middle, ringed by empty seats, the two-headed projector still running.
 */
const planetarium: Archetype = {
    zone: 'school',
    label: 'Planetarium',
    weight: 1.5,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh } = context;
        const centre: Vec2 = [size / 2, size / 2];
        // No ducts or sprinklers run across the open dome.
        context.fitsItsCeiling = true;
        openCeilingOverCircle(context, dome.radius, context.ceilingHeight);
        addDome(context, centre, dome.radius, [dome.spring, dome.rise], { material: 'islandDusk', rings: 9 });
        projectedStars(context, centre);
        cutOutSkyline(context, centre);
        mesh.torus('ledAmber', [centre[0], dome.spring - 0.14, centre[1]], dome.radius - 0.14, 0.02);
        claimClear(context, rectAround(centre, 1), 0);
        starProjector(context, centre);
        ringsOfSeats(context, centre);
        for (let lamp = 0; lamp < 4; lamp++) {
            const [x, z] = polar(centre, (lamp / 4) * Math.PI * 2 + Math.PI / 4, 4.6);
            context.addLight([x, 3, z], { color: 0x8a8cff, candela: 5, behavior: steadyLight, fill: true });
        }
    },
};

export const schoolPlanetariumArchetypes = { planetarium } satisfies Record<string, Archetype>;
