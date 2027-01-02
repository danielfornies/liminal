import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addEdgeGuard } from '../../construction/elements/organic';
import { facing, normalOf } from '../../construction/elements/ramps';
import { rectKeepout } from '../../construction/elements/rock';
import { layRoughRock } from '../../construction/elements/rockFloor';
import { circlePoints } from '../../construction/elements/rotunda';
import { sideAngle } from '../../construction/elements/windingShaft';
import { drawBanked } from '../../construction/props/hellProps';
import type { Quad } from '../../construction/quads';
import { groundDistance, polar } from '../../shared/geometry';
import { clamp, lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { clearings, passagesAlong } from './cave';
import { carve, dressRock, glowOver } from './hell';
import { layTrails } from './recipes';

/** The pit's measures: its radius, how wide each circle of it is, how many there are, and half the cleft that parts them. */
const pit = { radius: 6.3, width: 1.4, circles: 3, cleft: 2.2 } as const;

/** How far along its outside each circle runs level, where the way steps in to it. */
const level = 1.5;

/** How far apart those in a bank stand, how far out of it they come, and how far the ground may fall away with nobody at its edge. */
const crowd = { apart: 0.6, proud: 0.24, step: 0.3 } as const;

/**
 * One circle: a horseshoe of rock from one side of the cleft round to the other, falling from `from` to `to`. `turn` is 1
 * where it is walked the way angles grow. Angles are measured from the middle of the cleft.
 */
type Circle = {
    inner: number;
    outer: number;
    gap: number;
    turn: 1 | -1;
    from: number;
    to: number;
    head: number;
    foot: number;
};

/** How far round from the middle of the cleft a circle of that outer radius begins. */
const gapOf = (outer: number): number => Math.asin(pit.cleft / (outer - pit.width / 2));

/** The circles down to `depth`, each as steep as the others, each setting out from where the last one ends. */
const planCircles = (depth: number, first: 1 | -1): Circle[] => {
    const rings = Array.from({ length: pit.circles }, (_, index) => {
        const outer = pit.radius - index * pit.width;
        const gap = gapOf(outer);
        const head = level / outer;
        // Level as far round as the next one's own level stretch, which begins further from the cleft.
        const next = outer - pit.width;
        const foot = index + 1 < pit.circles ? gapOf(next) - gap + level / next : level / outer;
        const falls = (Math.PI * 2 - gap * 2 - head - foot) * (outer - pit.width / 2);
        return { outer, inner: next, gap, head, foot, falls, turn: (index % 2 ? -first : first) as 1 | -1 };
    });
    const whole = rings.reduce((sum, { falls }) => sum + falls, 0);
    let from = 0;
    return rings.map(({ falls, ...ring }) => {
        const to = from - (depth * falls) / whole;
        const circle = { ...ring, from, to };
        from = to;
        return circle;
    });
};

/** How high a circle stands at `angle` from the middle of the cleft, 0 to a whole turn; undefined in the cleft itself. */
const heightAt = ({ gap, turn, from, to, head, foot }: Circle, angle: number): number | undefined => {
    const along = (turn === 1 ? angle : Math.PI * 2 - angle) - gap;
    const whole = Math.PI * 2 - gap * 2;
    if (along < -1e-6 || along > whole + 1e-6) return undefined;

    const share = clamp((along - head) / (whole - head - foot), 0, 1);
    return lerp(from, to, share);
};

/** The angles a circle is cut at, from one side of the cleft to the other. */
const cutsOf = ({ gap }: Circle): number[] => {
    const pieces = 40;
    return Array.from({ length: pieces + 1 }, (_, cut) => gap + ((Math.PI * 2 - gap * 2) * cut) / pieces);
};

/** The pit as it is cut: a point of it by its angle from the middle of the cleft and how far out it lies, and the height of its floor. */
type Pit = { place: (angle: number, out: number) => Vec2; foot: number };

/** A stretch of a brink with a drop in front of it: where along it the ground stands how high. */
type Brink = { path: Vec3[]; towards: Vec2 };

/** Draws a circle: its way, the bank under its brink down to the floor of the pit, and its two ends in the cleft. */
const layCircle = (context: ChunkContext, circle: Circle, { place, foot }: Pit): void => {
    const { mesh } = context;
    const { floor, wallUpper: wall } = context.info.zone.materials;
    const { inner, outer } = circle;
    const at = (angle: number, out: number, y: number): Vec3 => {
        const [x, z] = place(angle, out);
        return [x, y, z];
    };
    const [cx, cz] = place(0, 0);
    const cuts = cutsOf(circle).map((angle) => ({ angle, y: heightAt(circle, angle) ?? foot }));
    for (let piece = 0; piece + 1 < cuts.length; piece++) {
        const [a, b] = [cuts[piece], cuts[piece + 1]];
        const top: Quad = [
            at(a.angle, inner, a.y),
            at(a.angle, outer, a.y),
            at(b.angle, outer, b.y),
            at(b.angle, inner, b.y),
        ];
        layRoughRock(context, floor, top, 'molten');
        context.addFloorPolygon(top);
        const low = Math.min(a.y, b.y);
        if (low < foot + 0.02) continue;

        const bank: Quad = [at(a.angle, inner, foot), at(b.angle, inner, foot), top[3], top[0]];
        mesh.quad(wall, bank, facing(normalOf(bank), [cx - bank[0][0], 0, cz - bank[0][2]]));
        context.addPolygonCollider(
            top.map(([x, , z]): Vec2 => [x, z]),
            { bottom: foot - 0.5, top: low - 0.02 },
        );
    }
    for (const [end, beyond] of [
        [cuts[0], -0.1],
        [cuts[cuts.length - 1], 0.1],
    ] as const) {
        if (end.y < foot + 0.02) continue;

        const face: Quad = [
            at(end.angle, inner, foot),
            at(end.angle, outer, foot),
            at(end.angle, outer, end.y),
            at(end.angle, inner, end.y),
        ];
        const [x, , z] = at(end.angle + beyond, outer, 0);
        mesh.quad(wall, face, facing(normalOf(face), [x - face[1][0], 0, z - face[1][2]]));
    }
};

/** Every stretch of ground in the pit with a drop beside it: the mouth, the brink of each circle, and its ends in the cleft. */
const brinksOf = (circles: readonly Circle[], { place, foot }: Pit): Brink[] => {
    const [first] = circles;
    const center = place(0, 0);
    const point = (angle: number, out: number, y: number): Vec3 => {
        const [x, z] = place(angle, out);
        return [x, y, z];
    };
    const round = (out: number, heightOf: (angle: number) => number | undefined): Brink[] => {
        const steps = Math.ceil((Math.PI * 2 * out) / 0.3);
        const runs: Vec3[][] = [[]];
        for (let step = 0; step <= steps; step++) {
            const angle = (step / steps) * Math.PI * 2;
            const y = heightOf(angle);
            if (y !== undefined) runs[runs.length - 1].push(point(angle, out, y));
            else if (runs[runs.length - 1].length) runs.push([]);
        }
        return runs.filter((path) => path.length > 1).map((path) => ({ path, towards: center }));
    };
    const entered = (angle: number) => {
        const along = (first.turn === 1 ? angle : Math.PI * 2 - angle) - first.gap;
        return along > 0 && along < first.head;
    };
    const mouth = round(pit.radius, (angle) => (entered(angle) ? undefined : 0));
    const inner = circles.flatMap((circle, index) =>
        round(circle.inner, (angle) => {
            const y = heightAt(circle, angle);
            const next = circles[index + 1];
            const below = (next && heightAt(next, angle)) ?? foot;
            return y === undefined || y - below < crowd.step ? undefined : y;
        }),
    );
    const ends = circles.flatMap((circle) =>
        [circle.gap, Math.PI * 2 - circle.gap].flatMap((angle, index): Brink[] => {
            const y = heightAt(circle, angle) ?? foot;
            if (y - foot < crowd.step) return [];

            const path = [circle.inner, circle.outer].map((out) => point(angle, out, y));
            return [{ path, towards: place(angle + (index ? 0.4 : -0.4), circle.outer) }];
        }),
    );
    return [...mouth, ...inner, ...ends];
};

/**
 * People standing in the bank under a brink, shoulder to shoulder, looking down past their own feet. They are what stops anybody
 * going over it. The one reached once as many as `turned` says have gone by faces the other way, and looks at whoever is there.
 */
const crowdBrink = (context: ChunkContext, { path, towards }: Brink, turned: { left: number }): void => {
    const { mesh, random } = context;
    let ahead = crowd.apart / 2;
    for (let index = 0; index + 1 < path.length; index++) {
        const [a, b] = [path[index], path[index + 1]];
        const long = groundDistance(a, b);
        const across: Vec2 = [-(b[2] - a[2]) / long, (b[0] - a[0]) / long];
        const faces = across[0] * (towards[0] - a[0]) + across[1] * (towards[1] - a[2]) > 0 ? 1 : -1;
        const [ox, oz] = [across[0] * faces, across[1] * faces];
        const off = (point: Vec3): Vec2 => [point[0] + ox * crowd.proud * 0.5, point[2] + oz * crowd.proud * 0.5];
        addEdgeGuard(context, off(a), off(b), [a[1], b[1]], { style: 'none' });
        for (; ahead < long; ahead += crowd.apart * random.range(0.92, 1.08)) {
            const share = ahead / long;
            const position: Vec2 = [lerp(a[0], b[0], share), lerp(a[2], b[2], share)];
            const hasTurned = turned.left === 0;
            turned.left--;
            const yaw = Math.atan2(ox, oz) + (hasTurned ? Math.PI : random.range(-0.3, 0.3));
            const pose = { yaw, scale: hasTurned ? 1.12 : random.range(0.9, 1.2) };
            mesh.withFrame(
                { position, turns: 0, pose },
                () => drawBanked(context, 'hellBasalt', hasTurned),
                lerp(a[1], b[1], share),
            );
        }
        ahead -= long;
    }
};

/** A sheet of ice over the floor of the pit, split across, and cold light coming up out of it as far as the mouth. */
const freezeFloor = (context: ChunkContext, { place, foot }: Pit): void => {
    const { mesh, random } = context;
    const center = place(0, 0);
    const spread = pit.radius - pit.circles * pit.width - 0.06;
    mesh.disc('riverIce', center, [0, spread], foot + 0.02);
    for (let crack = 0; crack < 7; crack++) {
        let [angle, out] = [(crack / 7) * Math.PI * 2 + random.range(-0.3, 0.3), 0.05];
        let from = polar(center, angle, out);
        while (out < spread - 0.3) {
            out = Math.min(spread - 0.1, out + random.range(0.3, 0.6));
            angle += random.range(-0.24, 0.24);
            const to = polar(center, angle, out);
            const width = 0.035 * (1 - out / (spread * 1.15));
            const side = polar([0, 0], angle + Math.PI / 2, width);
            const corners: Quad = [
                [from[0] - side[0], foot + 0.028, from[1] - side[1]],
                [from[0] + side[0], foot + 0.028, from[1] + side[1]],
                [to[0] + side[0], foot + 0.028, to[1] + side[1]],
                [to[0] - side[0], foot + 0.028, to[1] - side[1]],
            ];
            mesh.quad('iceGlow', corners, [0, 1, 0]);
            from = to;
        }
    }
    for (let y = foot + 1.1; y < 1; y += 5)
        context.addLight([center[0], y, center[1]], { color: 0x74bcff, candela: 60, behavior: steadyLight });
};

/**
 * The circles: a pit cut in rings, each a horseshoe of rock lower than the last and walked the other way round, parted by a
 * cleft with the way on at its foot. Everybody who was ever sent here stands in the banks, looking down. There is ice at the
 * bottom, the one cold thing in hell, and all the light there is comes off it.
 */
const hellCircles: Archetype = {
    zone: 'hell',
    label: 'The circles',
    holdsOddities: false,
    weight: 0.5,
    takesStairs: false,
    descender: { weight: 3, drops: [4.5, 27] },
    build: (context) => {
        const { random, size } = context;
        const roof = random.range(8.5, 10.5);
        context.raiseCeiling(roof + 1.2);
        const center: Vec2 = [size / 2, size / 2];
        const trails = layTrails(context, [size / 2, 1.3], 0.9);
        const hole = rectAround(center, pit.radius);
        const { depth, descent } = addDescendingShaft(context, hole, {
            fallback: random.pick([12, 18]),
            wall: context.info.zone.materials.wallUpper,
            floor: context.info.zone.materials.floor,
            round: circlePoints(center, pit.radius, 48),
        });
        const cleft = descent ? sideAngle[descent.side] : random.range(0, Math.PI * 2);
        const cut: Pit = { place: (angle, out) => polar(center, cleft + angle, out), foot: -depth };
        const circles = planCircles(depth, random.pick([1, -1]));
        for (const circle of circles) layCircle(context, circle, cut);
        const turned = { left: random.integer(70, 100) };
        for (const brink of brinksOf(circles, cut)) crowdBrink(context, brink, turned);
        freezeFloor(context, cut);
        const cave = carve(context, [
            { kind: 'chamber', center, radii: [size / 2 - 1.6, size / 2 - 1.6], turn: 0, roof },
            ...clearings([rectKeepout(hole, 1.2)], 4.5),
            ...passagesAlong(trails, 1.2, 3.4),
        ]);
        glowOver(context, [[center[0], roof - 1, center[1]]], 14);
        dressRock(context, cave, trails, { ordeal: 'bare' });
        context.addSight(center, pit.radius, 'dreadful');
    },
};

export const hellCirclesArchetypes = { hellCircles } satisfies Record<string, Archetype>;
