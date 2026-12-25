import type { ChunkContext } from '../../construction/ChunkContext';
import { addNeonTube } from '../../construction/elements/fittings';
import { addGlow } from '../../construction/elements/lighting';
import { neonColors } from '../../construction/props/cityProps';
import { addPlushToy, plushKinds } from '../../construction/props/plushToys';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { type AxisFrame, askew, axisFrame, layTrails, preferredAxis } from './recipes';

/** How high the machine's roof is, and how far from the middle its claw runs each way along the gantry. */
const machine = { roof: 7.2, run: 3.4 } as const;

/** What the prizes are sewn from: the cloth, and the paler cloth of a belly and an ear. */
const cloths: readonly (readonly [MaterialKey, MaterialKey])[] = [
    ['magentaCloth', 'fairCream'],
    ['fairYellow', 'clownWhite'],
    ['fairTeal', 'fairCream'],
    ['fairBlue', 'clownWhite'],
    ['fairRed', 'fairCream'],
    ['clownWhite', 'magentaCloth'],
];

/** One finger of the claw, folded out from the hub at `angle`: a flat steel arm, an elbow, and a point honed to nothing. */
const finger = ({ mesh }: ChunkContext, [x, z]: Vec2, hub: number, angle: number): void => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const at = (reach: number, y: number): Vec3 => [x + c * reach, y, z + s * reach];
    const joints: [Vec3, number][] = [
        [at(0.3, hub), 0.13],
        [at(1.25, hub - 0.35), 0.15],
        [at(1.05, hub - 1.55), 0.12],
        [at(0.42, hub - 2.15), 0.004],
    ];
    for (let part = 0; part + 1 < joints.length; part++) {
        const [[from, thick], [to, thin]] = [joints[part], joints[part + 1]];
        mesh.taperedTube('chrome', from, to, [thick, thin], 4);
    }
    for (const [joint] of joints.slice(0, 3)) mesh.sphere('metalDark', joint, 0.17, 10);
    // The ram that shuts it.
    mesh.tube('metalDark', at(0.16, hub + 0.75), at(0.85, hub - 0.16), 0.05, 6);
};

/** The gantry across the roof and the claw hung from it, going to and fro over everything below without ever stopping. */
const claw = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, size, random } = context;
    const middle = size / 2;
    const { roof, run } = machine;
    for (const side of [-0.7, 0.7]) {
        const { x0, z0, x1, z1 } = frame.rect([0.2, size - 0.2], [middle + side - 0.09, middle + side + 0.09]);
        mesh.box('metalDark', [x0, roof - 0.4, z0], [x1, roof - 0.12, z1]);
    }
    const [from, to] = [frame.point(0, 0), frame.point(run, 0)];
    const travel: Vec3 = [to[0] - from[0], 0, to[1] - from[1]];
    const at = frame.point(middle, middle);
    const hub = 4.85;
    mesh.driven({ kind: 'slide', travel, rate: 0.035, phase: random.next() }, () => {
        mesh.box('plasticRed', [at[0] - 0.95, roof - 0.75, at[1] - 0.95], [at[0] + 0.95, roof - 0.4, at[1] + 0.95]);
        mesh.cylinder('metalDark', at, 0.3, [roof - 1, roof - 0.75], { segments: 16 });
        mesh.cylinder('chrome', at, 0.09, [hub + 0.7, roof - 1], { segments: 10 });
        mesh.lathe(
            'chrome',
            [at[0], hub, at[1]],
            [
                [0, -0.45],
                [0.2, -0.3],
                [0.46, -0.05],
                [0.46, 0.35],
                [0.3, 0.6],
                [0.12, 0.85],
            ],
            20,
        );
        mesh.torus('plasticRed', [at[0], hub + 0.15, at[1]], 0.47, 0.06);
        for (let each = 0; each < 3; each++) finger(context, at, hub, (each / 3) * Math.PI * 2 + 0.4);
    });
};

/** The mouth the prizes go down, in a corner: a plastic box round a hole, and an arrow of light over it. */
const chute = (context: ChunkContext, at: Vec2, look: MaterialKey): void => {
    const [half, thick, height] = [1.05, 0.12, 1];
    if (
        !context.placement.claim(rectAround(at, half + 0.1), {
            borderMargin: 0.2,
            ignoreCorners: true,
        })
    )
        return;

    const { mesh } = context;
    const [x, z] = at;
    for (const side of [-1, 1]) {
        const [a, b] = [side * half, side * (half - thick)];
        mesh.box('plasticWhite', [x + Math.min(a, b), 0, z - half], [x + Math.max(a, b), height, z + half]);
        mesh.box(
            'plasticWhite',
            [x - half + thick, 0, z + Math.min(a, b)],
            [x + half - thick, height, z + Math.max(a, b)],
        );
    }
    mesh.level('inkBlack', rectAround(at, half - thick), 0.15);
    context.addBoxCollider(rectAround(at, half), { top: height });
    addGlow(context, look, { behavior: { kind: 'blink', periodSeconds: 1.4, duty: 0.6, phase: 0 } }, (slot) => {
        for (const [dy, half] of [
            [0, 0.05],
            [0.28, 0.3],
            [0.5, 0.52],
        ])
            for (const side of [-1, 1])
                mesh.tube(slot, [x, 1.6 + dy, z], [x + side * half, 1.6 + dy + half * 0.8, z], 0.03, 5);
    });
};

/** Capsules that rolled out with a trinket each, half colour and half clear. */
const capsule = ({ mesh, random }: ChunkContext, [x, z]: Vec2, cloth: MaterialKey): void => {
    const radius = 0.3;
    const lean: Vec3 = [random.range(-1, 1), random.range(-0.3, 1), random.range(-1, 1)];
    mesh.sphere('plasticWhite', [x, radius, z], radius, 14);
    mesh.ellipsoid(cloth, [x + lean[0] * 0.02, radius + 0.01, z + lean[2] * 0.02], [0.305, 0.15, 0.305], lean, 0, 14);
};

/**
 * The inside of a grabbing machine, from the floor of it. The prizes sit about you as big as you are, every one of them
 * looking up at the same thing: a steel claw with three points, going to and fro overhead, that has not picked yet.
 */
const clawPit: Archetype = {
    zone: 'arcade',
    label: 'Inside the machine',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        context.raiseCeiling(machine.roof);
        const frame = axisFrame(preferredAxis(context));
        const middle: Vec2 = [size / 2, size / 2];
        layTrails(context, middle, 0.9);
        const looks = random.shuffle([...neonColors]);
        mesh.withoutRefinement(() => {
            claw(context, frame);
            const corner = (): number => (random.chance(0.5) ? 2 : size - 2);
            chute(context, [corner(), corner()], looks[0]);
            const toys = random.integer(12, 15);
            for (let attempt = 0, sat = 0; attempt < 160 && sat < toys; attempt++) {
                const at: Vec2 = [random.range(1.1, size - 1.1), random.range(1.1, size - 1.1)];
                const scale = random.range(1.35, 2.1);
                if (!placement.claim(rectAround(at, scale * 0.42), { borderMargin: 0.15 })) continue;

                const [cloth, pale] = random.pick(cloths);
                const yaw = Math.atan2(middle[0] - at[0], middle[1] - at[1]) + random.range(-0.35, 0.35);
                addPlushToy(
                    context,
                    { position: at, turns: 0, pose: { ...askew(random, 0, 0.06), yaw, scale }, decay: 'whole' },
                    { kind: random.pick(plushKinds), cloth, pale, looksUp: sat !== 7 },
                );
                sat++;
            }
            for (let attempt = 0, rolled = 0; attempt < 40 && rolled < 8; attempt++) {
                const at: Vec2 = [random.range(0.8, size - 0.8), random.range(0.8, size - 0.8)];
                if (!placement.claim(rectAround(at, 0.32), { borderMargin: 0.1 })) continue;

                capsule(context, at, random.pick(cloths)[0]);
                context.addCircleCollider(at, 0.3, { top: 0.6 });
                rolled++;
            }
        });
        for (const [index, across] of [0.35, size - 0.35].entries()) {
            const [a, b] = [frame.point(1.2, across), frame.point(size - 1.2, across)];
            addNeonTube(
                context,
                [
                    [a[0], machine.roof - 0.5, a[1]],
                    [b[0], machine.roof - 0.5, b[1]],
                ],
                { material: looks[index + 1], behavior: { kind: 'steady' }, candela: 7, radius: 0.045 },
                [0, -0.6, 0],
            );
        }
        // The machine's own lamp, so that the prizes show their colours.
        context.addLight([middle[0], machine.roof - 0.9, middle[1]], {
            color: 0xfff0dc,
            candela: 14,
            behavior: { kind: 'steady' },
        });
        context.addSight(middle, 3, 'dreadful');
    },
};

export const clawPitArchetypes = { clawPit } satisfies Record<string, Archetype>;
