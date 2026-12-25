import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { layGardenPaths, plantJungle } from './gardenKit';

/** The basin: how far its brick rim stands out, how high that is, and where the water lies in it. */
const basin = { radius: 5.2, rim: 0.52, water: 0.4 } as const;

/** A leaf as broad as a table lying on the water, its edge turned up all round but for the notch it opens by. */
const pad = ({ mesh, random }: ChunkContext, [x, z]: Vec2, radius: number): void => {
    const y = basin.water + 0.02;
    const notch = random.range(0, Math.PI * 2);
    const steps = 22;
    const at = (step: number, reach: number, up: number): Vec3 => {
        const [px, pz] = polar([x, z], notch + 0.12 + (step / steps) * (Math.PI * 2 - 0.24), reach);
        return [px, y + up, pz];
    };
    for (let step = 0; step < steps; step++) {
        const material = step % 2 ? 'leaf' : 'leafPale';
        mesh.triangle(material, [[x, y, z], at(step, radius, 0), at(step + 1, radius, 0)], [0, 1, 0]);
        const rim: [Vec3, Vec3, Vec3, Vec3] = [
            at(step, radius, 0),
            at(step + 1, radius, 0),
            at(step + 1, radius + 0.03, 0.13),
            at(step, radius + 0.03, 0.13),
        ];
        const [nx, nz] = polar([0, 0], notch + (step / steps) * Math.PI * 2, 1);
        mesh.quad('fairPlum', rim, [nx, 0, nz]);
        mesh.quad('leaf', rim, [-nx, 0, -nz]);
        // The ribs under its skin, showing through.
        if (step % 2) mesh.tube('leafPale', [x, y + 0.004, z], at(step, radius * 0.97, 0.004), 0.012, 3);
    }
};

/** A flower on the water as big as a chair, white or pink, three rings of pointed petals round a gold heart. */
const lily = ({ mesh, random }: ChunkContext, [x, z]: Vec2): void => {
    const material = random.pick(['heavenWhite', 'blossomPinkShade', 'blossomPinkShade'] as const);
    for (let ring = 0; ring < 3; ring++) {
        const [count, lift, long] = [11 - ring * 2, 0.3 + ring * 0.42, 0.62 - ring * 0.1];
        for (let each = 0; each < count; each++) {
            const angle = ((each + ring / 2) / count) * Math.PI * 2;
            const [c, s, out, up] = [Math.cos(angle), Math.sin(angle), Math.cos(lift), Math.sin(lift)];
            const middle = 0.1 + long / 2;
            mesh.ellipsoid(
                material,
                [x + c * out * middle, basin.water + 0.08 + up * middle, z + s * out * middle],
                [long / 2, 0.018, 0.1],
                [-c * up, out, -s * up],
                -angle,
                7,
            );
        }
    }
    mesh.ellipsoid('fairYellow', [x, basin.water + 0.2, z], [0.13, 0.13, 0.13], [0, 1, 0], 0, 9);
};

/** What someone left on the largest leaf: a table laid for one, and a chair drawn back from it. */
const tea = ({ mesh }: ChunkContext, [x, z]: Vec2): void => {
    const y = basin.water + 0.03;
    mesh.cylinder('heavenWhite', [x, z], 0.42, [y + 0.68, y + 0.71], { segments: 20 });
    mesh.tube('gardenIron', [x, y, z], [x, y + 0.68, z], 0.025, 6);
    for (let foot = 0; foot < 3; foot++) {
        const [fx, fz] = polar([x, z], (foot / 3) * Math.PI * 2, 0.26);
        mesh.tube('gardenIron', [x, y + 0.16, z], [fx, y, fz], 0.018, 4);
    }
    mesh.lathe(
        'fairCream',
        [x + 0.12, y + 0.71, z],
        [
            [0.02, 0],
            [0.045, 0.02],
            [0.055, 0.07],
        ],
        12,
    );
    mesh.ellipsoid('fairCream', [x - 0.12, y + 0.8, z + 0.05], [0.09, 0.085, 0.09], [0, 1, 0], 0, 12);
    const [cx, cz] = [x - 0.2, z - 0.72];
    mesh.cylinder('gardenIron', [cx, cz], 0.2, [y + 0.43, y + 0.46], { segments: 14 });
    for (const [dx, dz] of [
        [-0.14, -0.14],
        [0.14, -0.14],
        [-0.14, 0.14],
        [0.14, 0.14],
    ])
        mesh.tube('gardenIron', [cx + dx, y, cz + dz], [cx + dx * 0.9, y + 0.44, cz + dz * 0.9], 0.013, 4);
    mesh.torus('gardenIron', [cx, y + 0.7, cz - 0.18], 0.2, 0.014, { axis: 'z' });
};

/** The basin itself, brick with a stone lip to sit on, and the iron ribs going up from it to a ring in the glass. */
const pool = (context: ChunkContext, centre: Vec2): void => {
    const { mesh } = context;
    const { radius, rim, water } = basin;
    const [x, z] = centre;
    mesh.lathe(
        'terracotta',
        [x, 0, z],
        [
            [radius, 0],
            [radius, rim - 0.06],
        ],
        44,
    );
    mesh.lathe(
        'coping',
        [x, 0, z],
        [
            [radius + 0.06, rim - 0.06],
            [radius + 0.06, rim],
            [radius - 0.34, rim],
            [radius - 0.34, water - 0.1],
        ],
        44,
    );
    mesh.disc('stillBlackWater', centre, [0, radius - 0.3], water);
    for (let rib = 0; rib < 8; rib++) {
        const angle = ((rib + 0.5) / 8) * Math.PI * 2;
        const at = (share: number): Vec3 => {
            const [px, pz] = polar(centre, angle, (radius - 0.15) * Math.cos(share * 1.2));
            return [px, rim + 4.6 * Math.sin((share * Math.PI) / 2), pz];
        };
        for (let length = 0; length < 7; length++)
            mesh.tube('gardenIron', at(length / 7), at((length + 1) / 7), 0.035, 5);
    }
    mesh.torus('gardenIron', [x, rim + 4.6, z], (radius - 0.15) * Math.cos(1.2), 0.05);
    context.addCircleCollider(centre, radius);
    for (let seat = 0; seat < 8; seat++) {
        const [sx, sz] = polar(centre, (seat / 8) * Math.PI * 2, radius - 0.14);
        context.addSeat([sx, rim, sz], { posture: 'upright' });
    }
};

/** The path running round the basin between its rim and the planting, joined to every way in. */
const ringPath = (context: ChunkContext, centre: Vec2): void => {
    const [inner, outer] = [basin.radius, basin.radius + 1.25];
    layGardenPaths(context, centre, { clearing: outer });
    for (let piece = 0; piece < 40; piece++)
        context.placement.reserve(rectAround(polar(centre, (piece / 40) * Math.PI * 2, (inner + outer) / 2), 0.55));
};

/**
 * The lily house: a round basin under iron ribs, leaves as broad as tables lying on black water with their edges turned up,
 * flowers as big as chairs, a jungle in the corners behind, and on the largest leaf a table somebody has laid for tea.
 */
export const lilyHouse: Archetype = {
    zone: 'winterGarden',
    label: 'Lily house',
    weight: 1.8,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh } = context;
        const centre: Vec2 = [size / 2, size / 2];
        context.finishIn({ floor: 'plotSoil' });
        ringPath(context, centre);
        mesh.withoutRefinement(() => {
            pool(context, centre);
            const lying: { at: Vec2; radius: number }[] = [];
            for (let attempt = 0; attempt < 160 && lying.length < 16; attempt++) {
                const radius = lying.length ? random.range(0.5, 1.15) : 1.45;
                const at = polar(centre, random.range(0, Math.PI * 2), random.range(0, basin.radius - 0.55 - radius));
                if (
                    lying.some(
                        (other) => Math.hypot(other.at[0] - at[0], other.at[1] - at[1]) < other.radius + radius + 0.06,
                    )
                )
                    continue;

                lying.push({ at, radius });
                pad(context, at, radius);
            }
            tea(context, lying[0].at);
            for (let flower = 0, attempt = 0; flower < 6 && attempt < 90; attempt++) {
                const at = polar(centre, random.range(0, Math.PI * 2), random.range(0, basin.radius - 0.9));
                if (lying.some((other) => Math.hypot(other.at[0] - at[0], other.at[1] - at[1]) < other.radius + 0.42))
                    continue;

                lying.push({ at, radius: 0.42 });
                lily(context, at);
                flower++;
            }
        });
        plantJungle(context, { crowns: [3.4, 6.5], palms: 24 });
        context.addSight(centre, 3, 'tender');
    },
};
