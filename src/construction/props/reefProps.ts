import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * What grows on the bed of the sea while there is still day down there, what hangs in the water over it, and what was
 * moored to it. Each plant and animal is a few thin shapes: they are met by the hundred.
 */

/** A point `away` metres from `at` round to `turn`, on the ground there raised by `up`. */
const groundBy = (context: ChunkContext, at: Vec2, turn: number, away: number, up = 0): Vec3 => {
    const point: Vec2 = [at[0] + Math.cos(turn) * away, at[1] + Math.sin(turn) * away];
    return [point[0], context.groundHeight(point) + up, point[1]];
};

/** Whether a point lies in the room, `margin` metres from its border. */
const isInRoom = ({ size }: ChunkContext, [x, , z]: Vec3, margin = 0.15): boolean =>
    Math.min(x, z) > margin && Math.max(x, z) < size - margin;

/**
 * A fan of coral as tall as `height`, grown flat across the way the water comes, `across`, so that all the fans of a place
 * stand alike: a stem that forks and forks again, each twig in the one plane.
 */
export const addSeaFan = (
    context: ChunkContext,
    at: Vec2,
    { height, across, material }: { height: number; across: number; material: MaterialKey },
): void => {
    const { mesh, random } = context;
    const [x, z] = [Math.cos(across), Math.sin(across)];
    const ground = context.groundHeight(at) - 0.03;
    const point = (aside: number, up: number): Vec3 => [at[0] + x * aside, ground + up, at[1] + z * aside];
    const grow = (from: Vec2, heading: number, long: number, thick: number, forks: number): void => {
        const to: Vec2 = [from[0] + Math.sin(heading) * long, from[1] + Math.cos(heading) * long];
        mesh.taperedTube(material, point(...from), point(...to), [thick, thick * 0.68], 4, true);
        if (forks === 0) return;

        const spread = random.range(0.3, 0.5);
        for (const side of forks > 2 ? [-1, 0, 1] : [-1, 1])
            grow(to, heading * 0.8 + side * spread, long * random.range(0.62, 0.85), thick * 0.66, forks - 1);
    };
    grow([0, 0], random.range(-0.12, 0.12), height * 0.3, 0.012 + height * 0.016, 4);
};

/** Pipes of sponge standing close together out of one foot, `size` metres at the tallest, each open at the top and dark inside. */
export const addSponge = (context: ChunkContext, at: Vec2, size: number, material: MaterialKey): void => {
    const { mesh, random } = context;
    for (let pipe = random.integer(3, 7); pipe > 0; pipe--) {
        const [turn, away] = [random.range(0, Math.PI * 2), size * random.range(0.05, 0.32)];
        const foot = groundBy(context, at, turn, away, -0.05);
        const tall = size * random.range(0.35, 1);
        const wide = 0.03 + tall * random.range(0.1, 0.16);
        const lean = tall * random.range(0.05, 0.3);
        const mouth: Vec3 = [foot[0] + Math.cos(turn) * lean, foot[1] + tall, foot[2] + Math.sin(turn) * lean];
        mesh.taperedTube(material, foot, mouth, [wide * 0.62, wide], 8);
        mesh.ellipsoid('spongeMouth', mouth, [wide * 0.8, 0.012, wide * 0.8], [0, 1, 0], 0, 8);
    }
};

/** Anemones over a patch `radius` metres across: a stout foot each, and a crown of arms that the surge combs one way. */
export const addAnemones = (context: ChunkContext, at: Vec2, radius: number, count: number): void => {
    const { mesh, random } = context;
    for (let each = 0; each < count; each++) {
        const foot = groundBy(context, at, random.range(0, Math.PI * 2), radius * Math.sqrt(random.next()), -0.02);
        if (!isInRoom(context, foot)) continue;

        const size = random.range(0.07, 0.2);
        const crown: Vec3 = [foot[0], foot[1] + size * 1.1, foot[2]];
        mesh.taperedTube('anemoneFoot', foot, crown, [size * 0.62, size * 0.5], 7);
        const arms = 11;
        for (let arm = 0; arm < arms; arm++) {
            const turn = (arm / arms) * Math.PI * 2 + random.range(-0.2, 0.2);
            const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
            const [out, up] = [size * random.range(0.9, 1.5), size * random.range(0.4, 1.1)];
            const root: Vec3 = [crown[0] + dx * size * 0.34, crown[1] - 0.01, crown[2] + dz * size * 0.34];
            const tip: Vec3 = [root[0] + dx * out, root[1] + up, root[2] + dz * out];
            mesh.taperedTube('paleFlesh', root, tip, [size * 0.1, size * 0.045], 3, true);
        }
    }
};

/** A meadow of sea grass `radius` metres across, its blades all lying over the way the water last went, thin at its edge. */
export const addSeaGrass = (
    context: ChunkContext,
    at: Vec2,
    { radius, tall, material }: { radius: number; tall: number; material: 'seaGrass' | 'kelp' | 'kelpDark' },
): void => {
    const { mesh, random } = context;
    const streams = random.range(0, Math.PI * 2);
    for (let blade = Math.round(radius * radius * 34); blade > 0; blade--) {
        const away = radius * Math.sqrt(random.next());
        const foot = groundBy(context, at, random.range(0, Math.PI * 2), away, -0.02);
        if (!isInRoom(context, foot)) continue;

        const heading = streams + random.range(-0.5, 0.5);
        const [x, z] = [Math.cos(heading), Math.sin(heading)];
        const long = tall * random.range(0.5, 1) * (1.1 - 0.5 * (away / radius));
        const wide = random.range(0.007, 0.012);
        const point = (t: number, side: number): Vec3 => [
            foot[0] + x * long * 0.55 * t * t - z * wide * side,
            foot[1] + long * (t - 0.24 * t * t),
            foot[2] + z * long * 0.55 * t * t + x * wide * side,
        ];
        const tip = point(1, 0);
        mesh.strip(material, [point(0, -1), point(0.55, -1), tip], [point(0, 1), point(0.55, 1), tip], [0, 1, 0]);
    }
};

/** Urchins gathered on whatever they are eating bare, black, all needles. */
export const addUrchins = (context: ChunkContext, at: Vec2, radius: number, count: number): void => {
    const { mesh, random } = context;
    for (let each = 0; each < count; each++) {
        const foot = groundBy(context, at, random.range(0, Math.PI * 2), radius * Math.sqrt(random.next()));
        if (!isInRoom(context, foot)) continue;

        const size = random.range(0.035, 0.065);
        const heart: Vec3 = [foot[0], foot[1] + size * 0.7, foot[2]];
        mesh.ellipsoid('urchin', heart, [size, size * 0.8, size], [0, 1, 0], 0, 6);
        for (let needle = 0; needle < 18; needle++) {
            // Spread evenly over the upper side of a ball.
            const up = 1 - (needle + 0.5) / 15;
            const turn = needle * 2.39996;
            const round = Math.sqrt(Math.max(0, 1 - up * up));
            const way: Vec3 = [Math.cos(turn) * round, up, Math.sin(turn) * round];
            const long = size * random.range(2.4, 3.6);
            const aside: Vec3 = [-Math.sin(turn) * 0.004, 0, Math.cos(turn) * 0.004];
            mesh.triangle(
                'urchin',
                [
                    [heart[0] + aside[0], heart[1], heart[2] + aside[2]],
                    [heart[0] - aside[0], heart[1], heart[2] - aside[2]],
                    [heart[0] + way[0] * long, heart[1] + way[1] * long, heart[2] + way[2] * long],
                ],
                [Math.cos(turn), 0.2, Math.sin(turn)],
            );
        }
    }
};

/** Sea pens stood in the mud like quills in a desk, every one turned the way of the others, `heading`. */
export const addSeaPens = (context: ChunkContext, at: Vec2, radius: number, count: number, heading: number): void => {
    const { mesh, random } = context;
    const [x, z] = [Math.cos(heading), Math.sin(heading)];
    for (let each = 0; each < count; each++) {
        const foot = groundBy(context, at, random.range(0, Math.PI * 2), radius * Math.sqrt(random.next()), -0.04);
        if (!isInRoom(context, foot)) continue;

        const tall = random.range(0.35, 0.95);
        const stem = (t: number): Vec3 => [
            foot[0] + x * tall * 0.24 * t * t,
            foot[1] + tall * t,
            foot[2] + z * tall * 0.24 * t * t,
        ];
        mesh.taperedTube('paleFlesh', foot, stem(1), [0.014 * tall + 0.004, 0.004], 4, true);
        const barbs = 6;
        for (const side of [-1, 1]) {
            const edge = Array.from({ length: barbs + 1 }, (_, barb): Vec3 => {
                const t = 0.32 + 0.68 * (barb / barbs);
                const wide = tall * 0.15 * Math.sin(Math.PI * (0.12 + 0.86 * (barb / barbs)));
                const [px, py, pz] = stem(t);
                return [px - z * side * wide, py + wide * 0.75, pz + x * side * wide];
            });
            const along = Array.from({ length: barbs + 1 }, (_, barb) => stem(0.32 + 0.68 * (barb / barbs)));
            // The same flesh as its stem, and seen from either side.
            mesh.strip('paleFlesh', along, edge, [x, 0.2, z]);
            mesh.strip('paleFlesh', along, edge, [-x, -0.2, -z]);
        }
    }
};

/**
 * A shoal that has stopped: `count` fish hanging in the water `up` metres over the bed, none of them moving but as the
 * water moves them, and every one of them facing the same way, `heading`, as a sharks' tooth points north.
 */
export const addStoppedShoal = (
    context: ChunkContext,
    at: Vec2,
    { count, up, heading, spread }: { count: number; up: number; heading: number; spread: number },
): void => {
    const { mesh, random } = context;
    const [x, z] = [Math.sin(heading), Math.cos(heading)];
    const ground = context.groundHeight(at);
    for (let fish = 0; fish < count; fish++) {
        const [turn, away] = [random.range(0, Math.PI * 2), spread * Math.sqrt(random.next())];
        const middle: Vec3 = [
            at[0] + Math.cos(turn) * away,
            ground + up + random.range(-0.5, 0.5) * up * (1.1 - away / spread),
            at[1] + Math.sin(turn) * away,
        ];
        if (!isInRoom(context, middle, 0.3)) continue;

        const long = random.range(0.22, 0.36);
        const point = (ahead: number, over: number, aside = 0): Vec3 => [
            middle[0] + x * ahead * long + z * aside * long,
            middle[1] + over * long,
            middle[2] + z * ahead * long - x * aside * long,
        ];
        const [nose, back, belly, root] = [point(0.5, 0.02), point(0.08, 0.17), point(0.05, -0.16), point(-0.36, 0)];
        for (const side of [-1, 1]) {
            const flank = point(0.1, 0, side * 0.075);
            const out: Vec3 = [z * side, 0.1, -x * side];
            for (const [a, b] of [
                [nose, back],
                [back, root],
                [root, belly],
                [belly, nose],
            ] as const)
                mesh.triangle('fishSkin', [a, b, flank], out);
            mesh.triangle('fishSkin', [root, point(-0.56, 0.15), point(-0.56, -0.15)], out);
        }
    }
};

/** A jar of the kind wine went to sea in, `tall` metres high, lying however it came to rest and half full of sand. */
export const addAmphora = (context: ChunkContext, placement: PropPlacement, tall: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const isBroken = random.chance(0.3);
        const profile: Vec2[] = [
            [0.02, 0],
            [0.05, 0.03],
            [0.13, 0.2],
            [0.19, 0.42],
            [0.18, 0.58],
            [0.09, 0.72],
            ...(isBroken
                ? []
                : ([
                      [0.06, 0.78],
                      [0.06, 0.95],
                      [0.085, 1],
                  ] as Vec2[])),
        ];
        mesh.lathe(
            'terracotta',
            [0, 0, 0],
            profile.map(([wide, up]): Vec2 => [wide * tall, up * tall]),
            10,
        );
        mesh.ellipsoid(
            'spongeMouth',
            [0, tall * (isBroken ? 0.715 : 0.985), 0],
            [tall * 0.07, 0.01, tall * 0.07],
            [0, 1, 0],
            0,
            8,
        );
        if (isBroken) return;

        for (const side of [-1, 1]) {
            const at = (wide: number, up: number): Vec3 => [side * wide * tall, up * tall, 0];
            const handle = [at(0.06, 0.93), at(0.15, 0.9), at(0.16, 0.76), at(0.12, 0.66)];
            for (let part = 0; part < handle.length - 1; part++)
                mesh.tube('terracotta', handle[part], handle[part + 1], tall * 0.02, 5);
        }
    });

/** An anchor taller than whoever finds it, one fluke in the bed, a few links of its chain gone off into the sand. */
export const addAnchor = (context: ChunkContext, placement: PropPlacement, tall: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const thick = tall * 0.045;
        mesh.taperedTube('seaRust', [0, 0.1, 0], [0, tall, 0], [thick * 1.4, thick], 7);
        mesh.torus('seaRust', [0, tall + thick * 2, 0], thick * 2.4, thick * 0.6, { axis: 'z' });
        mesh.tube('seaRust', [0, tall * 0.88, -tall * 0.36], [0, tall * 0.88, tall * 0.36], thick * 0.7, 6, true);
        const arm = Array.from({ length: 9 }, (_, step): Vec3 => {
            const turn = (step / 8 - 0.5) * 2.1;
            return [Math.sin(turn) * tall * 0.42, tall * 0.42 - Math.cos(turn) * tall * 0.38, 0];
        });
        for (let part = 0; part < 8; part++) mesh.tube('seaRust', arm[part], arm[part + 1], thick * 1.1, 6);
        for (const [tip, side] of [
            [arm[0], -1],
            [arm[8], 1],
        ] as const)
            mesh.orientedBox(
                'seaRust',
                [tip[0] - side * tall * 0.03, tip[1] - tall * 0.02, 0],
                [tall * 0.03, tall * 0.2, tall * 0.17],
                [0, 0, side * -0.7],
            );
        context.addCircleCollider([0, 0], tall * 0.3);
    });

/** How a chain hangs in the water: a thread of it, drawn as one link in so many metres would be. */
const mooring = (context: ChunkContext, from: Vec3, to: Vec3): void => {
    const { mesh } = context;
    const links = Math.max(2, Math.round((to[1] - from[1]) / 0.8));
    for (let link = 0; link < links; link++) {
        const at = (t: number): Vec3 => [
            from[0] + (to[0] - from[0]) * t * t,
            from[1] + (to[1] - from[1]) * t,
            from[2] + (to[2] - from[2]) * t * t,
        ];
        mesh.tube('seaRust', at(link / links), at((link + 1) / links), 0.018, 4);
    }
};

/** Something round and horned, moored to a block on the bed so that it hangs `height` metres over it. It is still waiting. */
export const addSeaMine = (context: ChunkContext, at: Vec2, height: number): void => {
    const { mesh, random } = context;
    const ground = context.groundHeight(at);
    mesh.box('seaConcrete', [at[0] - 0.4, ground - 0.2, at[1] - 0.4], [at[0] + 0.4, ground + 0.3, at[1] + 0.4]);
    const drift: Vec2 = [random.range(-0.06, 0.06) * height, random.range(-0.06, 0.06) * height];
    const heart: Vec3 = [at[0] + drift[0], ground + height, at[1] + drift[1]];
    const radius = 0.52;
    mooring(context, [at[0], ground + 0.3, at[1]], [heart[0], heart[1] - radius, heart[2]]);
    mesh.ellipsoid('seaRust', heart, [radius, radius, radius], [0, 1, 0], 0, 16);
    for (const [ring, count, turned] of [
        [0.72, 5, 0],
        [0.05, 7, 0.4],
        [-0.55, 5, 0.9],
    ])
        for (let horn = 0; horn < count; horn++) {
            const turn = turned + (horn / count) * Math.PI * 2;
            const round = Math.sqrt(1 - ring * ring);
            const way: Vec3 = [Math.cos(turn) * round, ring, Math.sin(turn) * round];
            const out = (reach: number): Vec3 => [
                heart[0] + way[0] * reach,
                heart[1] + way[1] * reach,
                heart[2] + way[2] * reach,
            ];
            mesh.taperedTube('wreckIron', out(radius * 0.96), out(radius * 1.3), [0.05, 0.035], 5);
        }
    context.addCircleCollider(at, 0.5);
};

/** A float on a long line from a stone on the bed, `height` metres up, where a boat once knew to come back to. */
export const addMooredFloat = (context: ChunkContext, at: Vec2, height: number, paint: MaterialKey): void => {
    const { mesh, random } = context;
    const ground = context.groundHeight(at);
    const top: Vec3 = [
        at[0] + random.range(-0.05, 0.05) * height,
        ground + height,
        at[1] + random.range(-0.05, 0.05) * height,
    ];
    mooring(context, [at[0], ground, at[1]], top);
    mesh.ellipsoid(paint, [top[0], top[1] + 0.2, top[2]], [0.2, 0.27, 0.2], [0, 1, 0], 0, 10);
    mesh.ellipsoid('seaConcrete', [at[0], ground + 0.05, at[1]], [0.32, 0.2, 0.28], [0, 1, 0], random.range(0, 3), 8);
};

/**
 * A finger of ice let down from the surface to the bed, `height` metres long: brine so cold that the sea froze round it as
 * it sank. Where it touched, the ice has run out over the bed.
 */
export const addBrineFinger = (context: ChunkContext, at: Vec2, height: number): void => {
    const { mesh, random } = context;
    const ground = context.groundHeight(at);
    const joints = Math.max(4, Math.round(height / 0.7));
    const [a, b] = [random.range(0, 6), random.range(0, 6)];
    const point = (t: number): Vec3 => [
        at[0] + Math.sin(t * 5 + a) * 0.14 * height * 0.2,
        ground + t * height,
        at[1] + Math.sin(t * 4.1 + b) * 0.14 * height * 0.2,
    ];
    const wide = (t: number): number => 0.035 + 0.2 * t * t * (0.8 + 0.2 * Math.sin(t * 23 + a));
    for (let joint = 0; joint < joints; joint++) {
        const [t0, t1] = [joint / joints, (joint + 1) / joints];
        mesh.taperedTube('riverIce', point(t0), point(t1), [wide(t0), wide(t1)], 7);
    }
    const arms = random.integer(5, 8);
    for (let arm = 0; arm < arms; arm++) {
        const turn = (arm / arms) * Math.PI * 2 + random.range(-0.3, 0.3);
        let from = groundBy(context, at, turn, 0, 0.02);
        const reach = random.range(0.6, 1.7);
        for (let part = 1; part <= 3; part++) {
            const to = groundBy(context, at, turn + random.range(-0.25, 0.25), (reach * part) / 3, 0.02);
            if (!isInRoom(context, to)) break;

            mesh.taperedTube('riverIce', from, to, [0.09 / part, 0.09 / (part + 1)], 5);
            from = to;
        }
    }
    context.addCircleCollider(at, 0.2);
};

/** Shells crowded edge to edge round the shore of a lake `radius` metres across that lies `up` over the ground at `at`. */
export const addShellShore = (context: ChunkContext, at: Vec2, radius: (turn: number) => number, up: number): void => {
    const { mesh, random } = context;
    for (let shell = 0; shell < 210; shell++) {
        const turn = random.range(0, Math.PI * 2);
        const away = radius(turn) + Math.abs(random.range(-1, 1)) ** 1.6 * 0.95 - 0.08;
        const foot: Vec2 = [at[0] + Math.cos(turn) * away, at[1] + Math.sin(turn) * away];
        const lies: Vec3 = [foot[0], Math.max(up, context.groundHeight(foot)) + 0.02, foot[1]];
        if (!isInRoom(context, lies)) continue;

        const long = random.range(0.05, 0.12);
        mesh.ellipsoid(
            random.chance(0.7) ? 'urchin' : 'seaBone',
            lies,
            [long * 0.45, long, long * 0.3],
            [random.range(-0.7, 0.7), 1, random.range(-0.7, 0.7)],
            random.range(0, 3),
            5,
        );
    }
};
