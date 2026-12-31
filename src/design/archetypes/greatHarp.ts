import type { ChunkContext } from '../../construction/ChunkContext';
import type { MaterialKey } from '../../materials/materialCatalog';
import { polarOffset } from '../../shared/geometry';
import { lerp, smoothstep } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, preferredAxis } from './recipes';

/** The harp, across the hall: where its pillar stands and its strings begin and end, how high it is, and how many strings. */
const harp = { pillar: 2.6, strung: [3.5, 12.6], height: 16.5, strings: 33 } as const;

/** A string's place from the long ones by the pillar, 0, to the short ones under the shoulder, 1, as metres across the hall. */
const acrossAt = (share: number): number => lerp(harp.strung[0], harp.strung[1], share);

/** How high the sounding body lies under a string: sloping up from the pillar's foot to the shoulder. */
const bodyAt = (share: number): number => 0.75 + share * 8.6;

/** How high the neck runs over it: dipping from the pillar's crown, then swelling up into the shoulder. */
const neckAt = (share: number): number =>
    harp.height - 0.9 - 4.7 * smoothstep(0, 0.62, share) + 1.5 * smoothstep(0.62, 0.92, share) - 0.8 * share;

/** The frame of it, all gold: a fluted pillar with a crown, the sounding body, and the neck in its long double curve. */
const body = ({ mesh }: ChunkContext, at: (across: number, y: number, along?: number) => Vec3): void => {
    const foot = at(harp.pillar, 0);
    mesh.lathe(
        'spireGoldDeep',
        foot,
        [
            [1.05, 0],
            [1.05, 0.22],
            [0.8, 0.34],
            [0.86, 0.6],
            [0.5, 0.9],
            [0.4, 1.5],
        ],
        28,
    );
    mesh.cylinder('spireGold', [foot[0], foot[2]], 0.34, [1.4, harp.height - 1.2], { segments: 20 });
    for (let flute = 0; flute < 10; flute++) {
        const angle = (flute / 10) * Math.PI * 2;
        const [dx, dz] = polarOffset(angle, 0.34);
        mesh.tube(
            'spireGold',
            [foot[0] + dx, 1.6, foot[2] + dz],
            [foot[0] + dx, harp.height - 1.4, foot[2] + dz],
            0.055,
            5,
        );
    }
    mesh.lathe(
        'spireGoldDeep',
        at(harp.pillar, harp.height - 1.5),
        [
            [0.36, 0],
            [0.5, 0.2],
            [0.42, 0.4],
            [0.62, 1],
            [0.78, 1.25],
            [0.2, 1.4],
        ],
        28,
    );
    for (let leaf = 0; leaf < 8; leaf++) {
        const angle = (leaf / 8) * Math.PI * 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const low: Vec3 = [foot[0] + c * 0.7, harp.height - 0.3, foot[2] + s * 0.7];
        mesh.taperedTube(
            'spireGold',
            low,
            [foot[0] + c * 0.92, harp.height + 0.75, foot[2] + s * 0.92],
            [0.1, 0.01],
            5,
        );
    }
    const steps = 18;
    for (let step = 0; step < steps; step++) {
        const [a, b] = [step / steps, (step + 1) / steps];
        const stretch = (share: number) => (share < 0 ? harp.pillar : acrossAt(share));
        const [fatA, fatB] = [0.3 + 0.12 * a, 0.3 + 0.12 * b];
        mesh.taperedTube('spireGold', at(stretch(a), neckAt(a)), at(stretch(b), neckAt(b)), [fatA, fatB], 12);
        mesh.sphere('spireGold', at(stretch(b), neckAt(b)), fatB, 12);
        // The body swells as it rises, flat on top where the strings come through.
        const [wideA, wideB] = [0.3 + a * 0.55, 0.3 + b * 0.55];
        mesh.taperedTube(
            'spireGold',
            at(stretch(a), bodyAt(a) - wideA),
            at(stretch(b), bodyAt(b) - wideB),
            [wideA, wideB],
            14,
        );
    }
    const [shoulder, heel] = [acrossAt(1), acrossAt(0)];
    mesh.sphere('spireGold', at(shoulder, bodyAt(1) - 0.85), 0.85, 20);
    mesh.taperedTube('spireGold', at(shoulder, bodyAt(1) - 0.7), at(shoulder + 0.25, neckAt(1)), [0.55, 0.42], 14);
    mesh.tube('spireGold', at(harp.pillar, 0.5), at(heel, bodyAt(0) - 0.3), 0.32, 12);
    mesh.tube('spireGold', at(harp.pillar, harp.height - 1), at(heel, neckAt(0)), 0.3, 12);
};

/** Its strings, the thickest as thick as a wrist: every C red and every F blue, as a harpist finds them, and gut between. */
const strings = ({ mesh }: ChunkContext, at: (across: number, y: number, along?: number) => Vec3): void => {
    for (let string = 0; string < harp.strings; string++) {
        const share = (string + 0.5) / harp.strings;
        const [across, low, high] = [acrossAt(share), bodyAt(share) - 0.06, neckAt(share)];
        const material: MaterialKey = string % 7 === 0 ? 'clownRed' : string % 7 === 4 ? 'paintBlue' : 'heavenWhite';
        mesh.tube(material, at(across, low), at(across, high), 0.034 - share * 0.02, 5);
        mesh.sphere('spireGoldDeep', at(across, low + 0.06), 0.06, 8);
        mesh.tube('spireGoldDeep', at(across, high, -0.5), at(across, high, 0.5), 0.045, 6);
    }
    // One has gone. It hangs from its pin in a loose curl.
    const share = 0.62;
    let previous = at(acrossAt(share), neckAt(share), 0.45);
    for (let turn = 1; turn <= 16; turn++) {
        const loop = 0.12 + turn * 0.028;
        const next = at(
            acrossAt(share) + Math.cos(turn * 0.9) * loop - 0.12,
            neckAt(share) - turn * 0.23,
            0.45 + Math.sin(turn * 0.9) * loop,
        );
        mesh.tube('heavenWhite', previous, next, 0.016, 4);
        previous = next;
    }
};

/** The harpist's stool, as high as a doorway, and beside it a chair of the ordinary size drawn up to listen. */
const seats = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, size, placement } = context;
    const stool = frame.point(size / 2 + 4.6, 12.2);
    if (placement.claim(rectAround(stool, 1.05), { borderMargin: 0.2 })) {
        const [x, z] = stool;
        for (const [dx, dz] of [
            [-0.62, -0.62],
            [0.62, -0.62],
            [-0.62, 0.62],
            [0.62, 0.62],
        ]) {
            mesh.taperedTube('spireGold', [x + dx * 1.25, 0, z + dz * 1.25], [x + dx, 2.5, z + dz], [0.09, 0.14], 10);
            context.addCircleCollider([x + dx * 1.2, z + dz * 1.2], 0.14);
        }
        mesh.cylinder('spireGoldDeep', stool, 1, [2.42, 2.62], { segments: 28 });
        mesh.ellipsoid('velvet', [x, 2.66, z], [0.96, 0.24, 0.96], [0, 1, 0], 0, 24);
    }
    const listener = frame.point(size / 2 + 4.2, 8.6);
    if (!placement.claim(rectAround(listener, 0.4), { borderMargin: 0.2 })) return;

    context.withFrame({ position: listener, turns: frame.facingAlong(-1), pose: { yaw: 0.2 } }, () => {
        for (const x of [-0.19, 0.19])
            for (const z of [-0.18, 0.2]) mesh.tube('spireGold', [x, 0, z], [x, z < 0 ? 0.98 : 0.45, z], 0.016, 6);
        mesh.roundedBox('velvet', [-0.22, 0.42, -0.2], [0.22, 0.49, 0.23], 0.03, 1);
        mesh.roundedBox('velvet', [-0.18, 0.62, -0.2], [0.18, 0.96, -0.16], 0.02, 1);
        context.addSeat([0, 0.49, 0.02], { posture: 'upright' });
        context.addBoxCollider({ x0: -0.22, z0: -0.2, x1: 0.22, z1: 0.23 }, { top: 0.95 });
    });
};

/** The shadow of each string laid in the floor in gold, all of them drawing together toward the listener. */
const staves = ({ mesh, size }: ChunkContext, frame: AxisFrame): void => {
    const end: Vec2 = [size / 2 + 3.3, 8.6];
    for (let string = 0; string < harp.strings; string++) {
        const across = acrossAt((string + 0.5) / harp.strings);
        const corner = (share: number, side: number): Vec3 => {
            const [x, z] = frame.point(
                size / 2 + 0.6 + (end[0] - size / 2 - 0.6) * share,
                lerp(across, end[1], share) + side * (0.02 - share * 0.013),
            );
            return [x, 0.012, z];
        };
        mesh.quad('spireGold', [corner(0, -1), corner(0, 1), corner(1, 1), corner(1, -1)], [0, 1, 0]);
    }
};

/**
 * A harp for somebody five times your size, all of gold, strung from the floor to the height of a steeple. The way on goes
 * through it, under the slope of its body, and one of its strings has broken.
 */
const greatHarp: Archetype = {
    zone: 'celestial',
    label: 'The great harp',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const at = (across: number, y: number, along = 0): Vec3 => {
            const [x, z] = frame.point(size / 2 + along, across);
            return [x, y, z];
        };
        const pillar = frame.point(size / 2, harp.pillar);
        placement.reserve(rectAround(pillar, 1.2));
        placement.reserve(frame.rect([size / 2 - 0.9, size / 2 + 0.9], [harp.pillar, 8]));
        mesh.withoutRefinement(() => {
            body(context, at);
            strings(context, at);
            seats(context, frame);
            staves(context, frame);
        });
        context.addCircleCollider(pillar, 1.05);
        // The body stops whoever walks into it until it clears a head.
        for (let step = 0; step < 8; step++) {
            const [a, b] = [step / 24, (step + 1) / 24];
            context.addSegmentCollider(
                frame.point(size / 2, acrossAt(a) - (step ? 0 : 0.9)),
                frame.point(size / 2, acrossAt(b)),
                0.42 + b * 0.5,
                { bottom: 0, top: bodyAt(b) },
            );
        }
        context.addSight(frame.point(size / 2, 7.5), 3, 'wondrous');
    },
};

export const greatHarpArchetypes = { greatHarp } satisfies Record<string, Archetype>;
