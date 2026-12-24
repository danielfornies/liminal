import type { ChunkContext } from '../../construction/ChunkContext';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { blossomTrees, drawPaths, flowerBeds, layPaths } from './heavenFields';

/** What the kites are sewn from: a cloth for one half and a cloth for the other, and the bows on the tail. */
const cloths: readonly (readonly [MaterialKey, MaterialKey])[] = [
    ['fairRed', 'fairYellow'],
    ['fairTeal', 'fairCream'],
    ['fairBlue', 'clownWhite'],
    ['magentaCloth', 'fairYellow'],
    ['fairYellow', 'fairTeal'],
    ['fairCream', 'fairRed'],
];

const plus = (a: Vec3, b: Vec3, by = 1): Vec3 => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
const unit = (v: Vec3): Vec3 => v.map((part) => part / Math.hypot(...v)) as Vec3;
const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

/** A kite `half` a metre and more across at `at`, leaning on the wind that blows along `wind`, its tail streaming from it. */
const kite = (
    { mesh }: ChunkContext,
    at: Vec3,
    wind: Vec3,
    half: number,
    [one, other]: (typeof cloths)[number],
): void => {
    const face = unit([-wind[0] * 0.8, -0.75, -wind[2] * 0.8]);
    const nose = unit(plus([0, 1, 0], face, -face[1]));
    const side = cross(nose, face);
    const point = (across: number, up: number, out = 0): Vec3 =>
        plus(plus(plus(at, side, across * half), nose, up * half), face, out * half);
    const [head, tail, left, right] = [point(0, 1), point(0, -1.9), point(-1, 0.15, -0.16), point(1, 0.15, -0.16)];
    const heart = point(0, 0.15);
    for (const [cloth, corners] of [
        [one, [head, left, heart]],
        [other, [head, right, heart]],
        [other, [tail, left, heart]],
        [one, [tail, right, heart]],
    ] as const)
        for (const way of [1, -1])
            mesh.triangle(cloth, [corners[0], corners[1], corners[2]], [face[0] * way, face[1] * way, face[2] * way]);
    mesh.tube('oakBeam', head, tail, 0.012, 4);
    mesh.tube('oakBeam', left, right, 0.012, 4);
    let from = tail;
    for (let joint = 1; joint <= 9; joint++) {
        const sway = Math.sin(joint * 0.9) * 0.16;
        const to = plus(plus(from, [wind[0] * 0.26, -0.2 + joint * 0.012, wind[2] * 0.26]), side, sway);
        mesh.tube('rope', from, to, 0.008, 3);
        if (joint % 2 === 0)
            for (const way of [1, -1]) {
                const bow = (across: number, up: number): Vec3 => plus(plus(to, side, across), nose, up);
                for (const facing of [1, -1])
                    mesh.triangle(
                        joint % 4 ? one : other,
                        [to, bow(way * 0.15, 0.07), bow(way * 0.15, -0.07)],
                        [face[0] * facing, face[1] * facing, face[2] * facing],
                    );
            }
        from = to;
    }
};

/** A string sagging down from its kite to a loop at the height of somebody's hand. */
const string = ({ mesh }: ChunkContext, hand: Vec3, at: Vec3): void => {
    const steps = 7;
    const along = (step: number): Vec3 => {
        const share = step / steps;
        return [
            hand[0] + (at[0] - hand[0]) * share,
            hand[1] + (at[1] - hand[1]) * share - Math.sin(share * Math.PI) * 0.09 * (at[1] - hand[1]),
            hand[2] + (at[2] - hand[2]) * share,
        ];
    };
    for (let step = 0; step < steps; step++) mesh.tube('plasticWhite', along(step), along(step + 1), 0.007, 3);
    mesh.torus('plasticWhite', [hand[0], hand[1] - 0.05, hand[2]], 0.05, 0.007, { axis: 'z' });
    mesh.cylinder('oakBeam', [hand[0], hand[2]], 0.028, [hand[1] - 0.17, hand[1] - 0.05], { segments: 8 });
};

/**
 * A meadow full of kites, every one leaning on the same wind. Their strings come down to about the height of a hand, some of
 * a tall one and some of a child's, and end there in a loop, taut, with nobody holding them.
 */
const kiteMeadow: Archetype = {
    zone: 'meadow',
    label: 'Kites with nobody',
    weight: 1.7,
    build: (context) => {
        const { random, size, placement, mesh } = context;
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        const paths = layPaths(context, hub);
        drawPaths(context, paths, hub);
        // One wind over the whole meadow, whichever of its rooms you are in.
        const wind: Vec3 = [Math.cos(0.7), 0, Math.sin(0.7)];
        mesh.withoutRefinement(() => {
            for (let flown = 0, attempt = 0; attempt < 90 && flown < 13; attempt++) {
                const spot: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
                if (!placement.claim(rectAround(spot, 0.35), { borderMargin: 0.2 })) continue;

                // Now and then a small one is held right beside a big one.
                const child = random.chance(0.4);
                const hand: Vec3 = [spot[0], context.groundHeight(spot) + (child ? 0.78 : 1.22), spot[1]];
                const up = child ? random.range(5, 9) : random.range(8, 21);
                const at: Vec3 = plus([hand[0], hand[1] + up, hand[2]], wind, up * random.range(0.45, 0.7));
                const palette = random.pick(cloths);
                const half = child ? 0.5 : random.range(0.7, 1.05);
                mesh.driven(
                    {
                        kind: 'rock',
                        pivot: hand,
                        axis: wind,
                        angle: 0.035,
                        rate: random.range(0.06, 0.11),
                        phase: random.next(),
                    },
                    () => {
                        kite(context, at, wind, half, palette);
                        string(context, hand, at);
                    },
                );
                flown++;
            }
        });
        blossomTrees(context, 1);
        flowerBeds(context, random.integer(6, 9), 0.3);
        context.addSight(hub, 2.5, 'nostalgic');
    },
};

export const kiteMeadowArchetypes = { kiteMeadow } satisfies Record<string, Archetype>;
