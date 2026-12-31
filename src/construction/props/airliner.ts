import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp, middleOfSpan } from '../../shared/math';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addFlight } from '../elements/stairs';

/**
 * A small propeller airliner in its own frame, its nose to -z and its door on the +x side: how thick its body is and how
 * high its middle rides, its floor, where the cabin starts and ends, and the door.
 */
const airliner = {
    radius: 1.56,
    axis: 2.12,
    floor: 1.32,
    cabin: [-3.7, 3.7],
    nose: -6.4,
    tail: 6.7,
    door: [2.1, 3.45],
    doorTop: 3.32,
} as const;

const sides = 20;

/** How the body narrows from the cabin to the nose and to the tail: how far along, what share of its thickness, and how much higher. */
const noseRings: readonly (readonly [number, number, number])[] = [
    [-3.7, 1, 0],
    [-4.6, 0.95, -0.03],
    [-5.4, 0.78, -0.12],
    [-6.05, 0.48, -0.24],
    [-6.4, 0.08, -0.32],
];
const tailRings: readonly (readonly [number, number, number])[] = [
    [3.7, 1, 0],
    [4.9, 0.78, 0.28],
    [6, 0.44, 0.64],
    [6.7, 0.1, 0.94],
];

/** The point of the body at `angle` round it, `z` along it. */
const skin = (angle: number, z: number, share = 1, lift = 0): Vec3 => [
    Math.cos(angle) * airliner.radius * share,
    airliner.axis + lift + Math.sin(angle) * airliner.radius * share,
    z,
];

const facetAngle = (facet: number): number => ((facet + 0.5) / sides) * Math.PI * 2;

/** The white skin of the cabin and its lining, in panels between `z0` and `z1`, with nothing where the door is. */
const cabinSkin = ({ mesh }: ChunkContext): void => {
    const { cabin, door, floor, doorTop } = airliner;
    for (const [z0, z1] of [
        [cabin[0], door[0]],
        [door[0], door[1]],
        [door[1], cabin[1]],
    ])
        for (let facet = 0; facet < sides; facet++) {
            const [a, b] = [facetAngle(facet), facetAngle(facet + 1)];
            const middle = (a + b) / 2;
            const height = airliner.axis + Math.sin(middle) * airliner.radius;
            if (z0 === door[0] && Math.cos(middle) > 0 && height > floor && height < doorTop) continue;

            const out: Vec3 = [Math.cos(middle), Math.sin(middle), 0];
            const paint: MaterialKey = height > 1.3 && height < 1.75 ? 'paintRed' : 'plasticWhite';
            mesh.quad(paint, [skin(a, z0), skin(b, z0), skin(b, z1), skin(a, z1)], out);
            if (height < floor - 0.1) continue;

            mesh.quad(
                height > 3.2 ? 'heavenWhite' : 'plasticBeige',
                [skin(a, z0, 0.95), skin(b, z0, 0.95), skin(b, z1, 0.95), skin(a, z1, 0.95)],
                [-out[0], -out[1], 0],
            );
        }
};

/** The ends of the body: the nose with its black point and its panes, and the tail with its fin and its planes. */
const ends = ({ mesh }: ChunkContext): void => {
    for (const rings of [noseRings, tailRings])
        for (let ring = 0; ring + 1 < rings.length; ring++) {
            const [a, b] = [rings[ring], rings[ring + 1]];
            for (let facet = 0; facet < sides; facet++) {
                const [from, to] = [facetAngle(facet), facetAngle(facet + 1)];
                const middle = (from + to) / 2;
                const isPane = rings === noseRings && ring === 1 && Math.sin(middle) > 0.3 && Math.sin(middle) < 0.86;
                const isPoint = rings === noseRings && ring === 3;
                mesh.quad(
                    isPane ? 'inkBlack' : isPoint ? 'metalDark' : 'plasticWhite',
                    [
                        skin(from, a[0], a[1], a[2]),
                        skin(to, a[0], a[1], a[2]),
                        skin(to, b[0], b[1], b[2]),
                        skin(from, b[0], b[1], b[2]),
                    ],
                    [Math.cos(middle), Math.sin(middle), rings === noseRings ? -0.3 : 0.3],
                );
            }
        }
    const plane = (outline: readonly Vec3[], thick: Vec3, paint: MaterialKey): void => {
        for (const way of [-1, 1]) {
            const face = outline.map((point) => point.map((part, axis) => part + thick[axis] * way) as Vec3);
            mesh.quad(paint, [face[0], face[1], face[2], face[3]], thick.map((part) => part * way * 20) as Vec3);
        }
    };
    plane(
        [
            [0, 3.1, 4.3],
            [0, 6.3, 6.2],
            [0, 6.3, 7.2],
            [0, 3.1, 6.6],
        ],
        [0.05, 0, 0],
        'paintRed',
    );
    for (const side of [-1, 1])
        plane(
            [
                [0, 6.2, 6],
                [side * 2.5, 6.25, 6.6],
                [side * 2.5, 6.25, 7.2],
                [0, 6.2, 7.2],
            ],
            [0, 0.05, 0],
            'plasticWhite',
        );
};

/** The wings, over the cabin roof and out to either side, an engine under each with its propeller stopped. */
const wings = ({ mesh, random }: ChunkContext): void => {
    const top = airliner.axis + airliner.radius;
    for (const side of [-1, 1]) {
        const [root, tip] = [side * 0.2, side * 7.1];
        const outline = (x: number, lead: number, trail: number, y: number, thick: number): Vec3[] => [
            [x, y, lead],
            [x, y + thick, lerp(lead, trail, 0.3)],
            [x, y + thick * 0.2, trail],
            [x, y - thick * 0.4, lerp(lead, trail, 0.35)],
        ];
        const [a, b] = [outline(root, -1.5, 0.75, top, 0.2), outline(tip, -0.75, 0.35, top + 0.3, 0.09)];
        for (let edge = 0; edge < 4; edge++) {
            const next = (edge + 1) % 4;
            mesh.quad(
                'plasticWhite',
                [a[edge], b[edge], b[next], a[next]],
                [0, edge < 2 ? 1 : -1, edge === 0 ? -0.6 : 0.1],
            );
        }
        mesh.triangle('paintRed', [b[0], b[1], b[2]], [side, 0, 0]);
        mesh.triangle('paintRed', [b[0], b[2], b[3]], [side, 0, 0]);
        const [x, y] = [side * 2.75, top - 0.12];
        mesh.taperedTube('plasticWhite', [x, y, -2.35], [x, y, -1.2], [0.24, 0.38], 12);
        mesh.taperedTube('plasticWhite', [x, y, -1.2], [x, y + 0.12, 1.4], [0.38, 0.06], 12);
        mesh.taperedTube('metalDark', [x, y, -2.78], [x, y, -2.35], [0.02, 0.2], 10);
        const turn = random.range(0, 2);
        for (let blade = 0; blade < 4; blade++) {
            const angle = turn + (blade * Math.PI) / 2;
            mesh.orientedBox(
                'inkBlack',
                [x + Math.cos(angle) * 0.66, y + Math.sin(angle) * 0.66, -2.52],
                [1.15, 0.17, 0.025],
                [0.35, 0, angle],
            );
        }
    }
};

/** The wheels it stands on: a pair under the nose and one either side, folded down out of the belly. */
const wheels = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const [x, z, radius] of [
        [-0.14, -4.6, 0.26],
        [0.14, -4.6, 0.26],
        [-1.25, 0.5, 0.37],
        [1.25, 0.5, 0.37],
    ]) {
        mesh.tube('rubber', [x - 0.09, radius, z], [x + 0.09, radius, z], radius, 14, true);
        mesh.tube('metalPaint', [x - 0.1, radius, z], [x + 0.1, radius, z], radius * 0.5, 10, true);
        mesh.tube('metalDark', [x, radius, z], [x * 0.7, 1, z], 0.05, 6);
    }
};

/** A seat of the cabin facing the nose, a cloth over its head, its belt lying open on it. */
const seat = ({ mesh, random }: ChunkContext, x: number, z: number): void => {
    const { floor } = airliner;
    mesh.box('chintzBlue', [x - 0.22, floor + 0.3, z - 0.24], [x + 0.22, floor + 0.44, z + 0.2]);
    mesh.orientedBox('chintzBlue', [x, floor + 0.78, z + 0.27], [0.44, 0.76, 0.11], [0.13, 0, 0]);
    mesh.orientedBox('linen', [x, floor + 1.02, z + 0.25], [0.3, 0.24, 0.125], [0.13, 0, 0]);
    mesh.box('metalDark', [x - 0.18, floor, z - 0.16], [x + 0.18, floor + 0.3, z - 0.1]);
    mesh.box('metalDark', [x - 0.18, floor, z + 0.08], [x + 0.18, floor + 0.3, z + 0.14]);
    for (const side of [-1, 1]) {
        mesh.box(
            'metalDark',
            [x + side * 0.24 - 0.02, floor + 0.55, z - 0.18],
            [x + side * 0.24 + 0.02, floor + 0.59, z + 0.2],
        );
        mesh.orientedBox(
            'metalPaint',
            [x + side * 0.1, floor + 0.45, z - 0.04],
            [0.16, 0.008, 0.04],
            [0, random.range(-0.7, 0.7), 0],
        );
    }
};

/** The cabin: its floor, one seat either side of the aisle in rows, a window by each and a reading lamp over it, lit here and there. */
const cabin = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const { floor, cabin: along, door, radius, axis } = airliner;
    const half = Math.sqrt((radius * 0.95) ** 2 - (axis - floor) ** 2);
    mesh.box('magentaCloth', [-half, floor - 0.06, along[0]], [half, floor, along[1]]);
    for (const [end, way] of [
        [along[0], 1],
        [along[1], -1],
    ])
        for (let facet = 0; facet < sides; facet++)
            mesh.triangle(
                'plasticBeige',
                [[0, axis, end], skin(facetAngle(facet), end, 0.96), skin(facetAngle(facet + 1), end, 0.96)],
                [0, 0, way],
            );
    context.addFloorRegion({ x0: -half + 0.05, z0: along[0], x1: half + 0.4, z1: along[1] }, floor);
    context.addBoxCollider(
        { x0: -half, z0: along[0], x1: half, z1: along[1] },
        { bottom: floor - 0.5, top: floor - 0.02 },
    );
    for (let row = 0; row < 7; row++)
        for (const side of [-1, 1]) {
            const z = along[0] + 0.75 + row * 0.86;
            const window = facetAngle(side > 0 ? 0 : sides / 2);
            const [x, y] = [Math.cos(window) * radius, axis + 0.24];
            for (const [reach, glass] of [
                [1.004, 'inkBlack'],
                [0.94, 'backlitMilk'],
            ] as const)
                mesh.box(
                    glass,
                    [side * Math.abs(x) * reach - 0.02, y - 0.17, z - 0.13],
                    [side * Math.abs(x) * reach + 0.02, y + 0.17, z + 0.13],
                );
            if (side > 0 && z > door[0] - 0.4) continue;

            seat(context, side * 0.86, z);
            context.addBoxCollider(
                { x0: side * 0.86 - 0.26, z0: z - 0.25, x1: side * 0.86 + 0.26, z1: z + 0.36 },
                { bottom: floor, top: floor + 1.15 },
            );
            if (random.chance(0.45)) mesh.sphere('amberGlow', [side * 0.78, floor + 1.92, z - 0.1], 0.035, 6);
        }
};

/**
 * A propeller airliner standing on its wheels with its cabin lit and its door let down as a stair, and nobody aboard. The
 * cabin can be walked from the door to the front.
 */
export const addAirliner = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const { radius, floor, door, cabin: along, nose, tail } = airliner;
        mesh.withoutRefinement(() => {
            cabinSkin(context);
            ends(context);
            wings(context);
            wheels(context);
            cabin(context);
        });
        const middle = middleOfSpan(door);
        addFlight(context, {
            start: [radius + 1.72, middle],
            heading: Math.PI,
            width: 1.2,
            from: 0,
            to: floor,
            tread: 0.25,
            material: 'metalPaint',
            sideMaterial: 'plasticWhite',
            left: { height: 0.85 },
            right: { height: 0.85 },
        });
        // Its sides, inside and out, but for the door.
        const wall = (from: Vec2, to: Vec2): void => context.addSegmentCollider(from, to, 0.1, { bottom: 0, top: 3.6 });
        wall([-radius + 0.12, along[0]], [-radius + 0.12, along[1]]);
        wall([radius - 0.12, along[0]], [radius - 0.12, door[0]]);
        wall([radius - 0.12, door[1]], [radius - 0.12, along[1]]);
        for (const end of along) wall([-radius, end], [radius, end]);
        context.addBoxCollider({ x0: -1, z0: nose, x1: 1, z1: along[0] }, { bottom: 0, top: 3.4 });
        context.addBoxCollider({ x0: -0.8, z0: along[1], x1: 0.8, z1: tail }, { bottom: 1.4, top: 4 });
        context.addLight([0, floor + 1.7, -1.2], { color: 0xffdca8, candela: 7, behavior: steadyLight });
    });
