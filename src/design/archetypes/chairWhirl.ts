import type { ChunkContext } from '../../construction/ChunkContext';
import { addSkylight } from '../../construction/elements/structure';
import { drawPlate } from '../../construction/elements/turnedParts';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';

const height = 12;
const shells: readonly MaterialKey[] = ['plasticRed', 'plasticYellow', 'paintBlue', 'enamelGreen', 'plasticBeige'];

/** How far out the whirl reaches at `up` metres: a waist no wider than a person, opening out as it climbs. */
const reachAt = (up: number): number => 0.55 + 4.9 * (up / height) ** 1.35;

/** The one bent sheet of plastic a chair's seat and back are moulded from, dished between its edges. */
const chairShell: readonly Vec3[][] = (
    [
        [0.21, -0.035, 0.18],
        [0.15, 0.008, 0.2],
        [-0.14, -0.012, 0.19],
        [-0.215, 0.09, 0.17],
        [-0.245, 0.3, 0.19],
        [-0.285, 0.43, 0.15],
    ] as const
).map(([z, y, half], row) => {
    const dished = row < 3 ? 0.02 : 0;
    return [-half, 0, half].map((x): Vec3 => [x, x ? y : y - dished, x || row < 3 ? z : z - 0.03]);
});

/** A pupil's chair about its own middle, few enough triangles that a school of them can be in the air at once. */
const chair = ({ mesh }: ChunkContext, shell: MaterialKey): void => {
    mesh.weighing(24, () => drawPlate(mesh, shell, chairShell));
    for (const x of [-0.17, 0.17]) {
        mesh.tube('metalPaint', [x, -0.42, 0.18], [x, 0, 0.13], 0.012, 4);
        mesh.tube('metalPaint', [x, -0.42, -0.2], [x, 0.3, -0.22], 0.012, 4);
        mesh.tube('metalPaint', [x, -0.42, 0.18], [x, -0.42, -0.2], 0.012, 4);
    }
};

/**
 * One storey of the whirl, `[from, to]` metres up, all of it going round together: chairs flung round in a coil, and
 * loose pages between them.
 */
const storey = (context: ChunkContext, [x, z]: Vec2, [from, to]: Vec2, chairs: number): void => {
    const { mesh, random } = context;
    const rate = 0.075 / (1 + from * 0.28);
    mesh.driven({ kind: 'turn', pivot: [x, 0, z], axis: [0, 1, 0], rate, phase: 0 }, () => {
        for (let flung = 0; flung < chairs; flung++) {
            const up = from + ((flung + random.next()) / chairs) * (to - from);
            const angle = up * 2.1 + (flung % 3) * ((Math.PI * 2) / 3) + random.range(-0.35, 0.35);
            const out = reachAt(up) + random.range(-0.25, 0.3);
            const tumble = Math.min(1, up / 3);
            const pose = {
                yaw: random.range(0, Math.PI * 2),
                pitch: random.range(-1.5, 1.5) * tumble,
                roll: random.range(-1.5, 1.5) * tumble,
            };
            mesh.withFrame(
                { position: [x + Math.cos(angle) * out, z + Math.sin(angle) * out], turns: 0, pose },
                () => chair(context, random.pick(shells)),
                up + 0.42,
            );
        }
        for (let page = 0; page < chairs * 0.3; page++) {
            const up = random.range(from, to);
            const angle = random.range(0, Math.PI * 2);
            const out = reachAt(up) + random.range(-0.4, 0.9);
            mesh.orientedBox(
                'plasticWhite',
                [x + Math.cos(angle) * out, up + 0.3, z + Math.sin(angle) * out],
                [0.21, 0.003, 0.3],
                [random.range(-1.2, 1.2), random.range(0, 6), random.range(-1.2, 1.2)],
            );
        }
    });
};

/** The desks, still in the rings they were pushed out to, every one of them turned to the middle and none with its chair. */
const desks = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random, placement } = context;
    for (const [ring, radius] of [4.7, 6.5].entries())
        for (let place = 0; place < 10 + ring * 5; place++) {
            const angle = ((place + ring * 0.5) / (10 + ring * 5)) * Math.PI * 2;
            const at: Vec2 = [centre[0] + Math.cos(angle) * radius, centre[1] + Math.sin(angle) * radius];
            if (!context.isClear(rectAround(at, 0.6)) || !placement.claim(rectAround(at, 0.46))) continue;

            const pose = { yaw: -angle + Math.PI / 2 + random.range(-0.12, 0.12) };
            context.withFrame({ position: at, turns: 0, pose }, () => {
                mesh.box('deskOak', [-0.36, 0.68, -0.25], [0.36, 0.715, 0.25]);
                mesh.box('metalPaint', [-0.32, 0.55, -0.22], [0.32, 0.565, 0.22]);
                for (const [x, z] of [
                    [-0.33, -0.22],
                    [0.33, -0.22],
                    [-0.33, 0.22],
                    [0.33, 0.22],
                ])
                    mesh.tube('metalPaint', [x, 0, z], [x, 0.68, z], 0.014, 4);
                context.addBoxCollider({ x0: -0.36, z0: -0.25, x1: 0.36, z1: 0.25 }, { top: 0.72 });
            });
        }
};

/**
 * A school hall with every chair it had going round in the air: a waterspout of them, narrow where it touches the
 * floor and as wide as the hall at the top, turning so slowly that it makes no sound, up into the daylight.
 */
const chairWhirl: Archetype = {
    zone: 'school',
    label: 'Whirl of chairs',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh, placement } = context;
        context.raiseCeiling(height);
        const centre: Vec2 = [size / 2, size / 2];
        placement.reserve(rectAround(centre, 1.9));
        context.addCircleCollider(centre, 1.55);
        mesh.level('officeParquet', { x0: 0.1, z0: 0.1, x1: size - 0.1, z1: size - 0.1 }, 0.008);
        mesh.withoutRefinement(() => {
            for (const [from, to, chairs] of [
                [0, 2.2, 12],
                [2.2, 4.6, 24],
                [4.6, 7.4, 44],
                [7.4, 11.2, 74],
            ])
                storey(context, centre, [from, to], chairs);
            desks(context, centre);
        });
        addSkylight(context, rectAround(centre, 3.4), { mullionSpacing: 1.7, sunbeam: false });
        context.addLight([centre[0], 5.5, centre[1]], {
            color: 0xf2f5ff,
            candela: 30,
            behavior: steadyLight,
            fill: true,
        });
        context.addSight([centre[0], centre[1]], 3, 'wondrous');
    },
};

export const chairWhirlArchetypes = { chairWhirl } satisfies Record<string, Archetype>;
