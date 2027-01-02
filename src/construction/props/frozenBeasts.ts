import { wolfBreedIn, wolfBreeds } from '../../design/wolfBreeds';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { WolfBreed } from '../../types/chunk';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addSnowdrift } from '../elements/snowpack';
import type { MeshBatcher } from '../MeshBatcher';
import {
    type CutWolf,
    type CutWolfPose,
    type CutWolfSlip,
    drawCutStag,
    drawCutWolf,
    type UnderPaws,
    wolfFrameOf,
} from './cubistBeasts';
import { bar } from './dreamer/frames';
import { meshStones, type Stone, stoneOf } from './dreamer/stone';

/**
 * Beasts stopped in the open country in the middle of what they were doing, as a memory stops: wolves round what they
 * brought down, one wolf in every moment of a single leap, a stag that has heard something. They stand on the ground
 * they were on, sunk in it a little, and never on anything.
 */

/**
 * Some wolves weigh `triangles` more on their room than they are drawn with (`MeshBatcher.weighing`), as often as
 * `chance` says where the room does not. What else a room holds goes by its weight, so this keeps the rooms of worlds already
 * walked as they are.
 */
const heavier = { chance: 0.45, triangles: 130 } as const;

/** Draws a cut wolf, one of the `heavier` ones or not. */
const drawWeighed = (mesh: MeshBatcher, wolf: CutWolf, isHeavier: boolean): void => {
    drawCutWolf(mesh, wolf);
    if (isHeavier) mesh.weighing(heavier.triangles, () => {});
};

/** The stones they are cut from: dark in the snow, and in the woods green with moss as well. */
const beastStone = ({ info }: ChunkContext, random: SeededRandom): MaterialKey =>
    info.record.zone === 'winter'
        ? random.pick(['honedSlate', 'basalt', 'basalt'] as const)
        : random.pick(['honedSlate', 'basalt', 'mossStone'] as const);

/** Which wolf stands in the room (`design/wolfBreeds.ts`). */
const breedIn = ({ info }: ChunkContext): WolfBreed => wolfBreedIn(info.record.mood);

/** What is not said of a wolf is drawn from the room, whether it is one of the `heavier` ones as well. */
export type WolfWanted = { pose?: CutWolfPose; slip?: CutWolfSlip; material?: MaterialKey; isHeavier?: true };

/** The furthest the ground under a paw may lie from what the wolf stands on for its leg still to follow it. */
const pawReach = 0.45;

/** The ground under each paw of a wolf in `pose` that stands at `at` in the current frame, from what lies there. */
const underPaws = (context: ChunkContext, pose: CutWolfPose, breed: WolfBreed, at: Vec2 = [0, 0]): UnderPaws => {
    const { size } = wolfBreeds[breed];
    const lies = at[0] || at[1] ? context.drawnGroundInFrame(at) : 0;
    return wolfFrameOf(pose, breed).feet.map(([x, , z]) =>
        clamp(context.drawnGroundInFrame([at[0] + x * size, at[1] + z * size]) - lies, -pawReach, pawReach),
    ) as unknown as UnderPaws;
};

/** A wolf cut in stone, its feet in the ground and in the snow the wind has laid against it. */
export const addCutWolf = (context: ChunkContext, placement: PropPlacement, wanted: WolfWanted = {}): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const pose =
            wanted.pose ??
            random.weighted<CutWolfPose>({ stalking: 3, snarling: 3, watching: 2, howling: 1.2, lunging: 1 });
        const breed = breedIn(context);
        const lies = (point: Vec2) => context.drawnGroundInFrame(point);
        const wolf: CutWolf & { material: MaterialKey } = {
            pose,
            breed,
            ground: underPaws(context, pose, breed),
            slip: wanted.slip ?? random.pick([0, 0, 0, 1, 1, 2] as const),
            material: wanted.material ?? beastStone(context, random),
        };
        const isHeavier = wanted.isHeavier ?? random.chance(heavier.chance);
        if (context.info.record.zone === 'winter')
            addSnowdrift(context, [0, -0.1], { width: 0.5, reach: 0.9, height: 0.16, yaw: random.range(0, 6), lies });
        // The same round every wolf, so that what grows about one stays where it was.
        context.addSegmentCollider([0, -0.62], [0, 0.62], 0.24);
        context.standBeast(wolf.material, () =>
            mesh.withFrame({ position: [0, 0], turns: 0 }, () => drawWeighed(mesh, wolf, isHeavier), -0.03),
        );
        context.addLesserSight([0, 0], 1.1, 'dreadful');
    });

/** How a stone crow is caught: at rest, pecking at what it stands on, or with its wings half open. */
export type CrowPose = 'perched' | 'pecking' | 'landing';

const crowStones = (pose: CrowPose): Stone[] => {
    const pecks = pose === 'pecking';
    /** A point of the bird, tipped about its hips by the way it stands. */
    const [sine, cosine] = pecks ? [0.6, 0.8] : pose === 'landing' ? [-0.3, 0.954] : [-0.5, 0.866];
    const at = (x: number, y: number, z: number): Vec3 => [x, 0.17 + y * cosine - z * sine, y * sine + z * cosine];
    const neck = at(0, 0.03, 0.12);
    const [headY, headZ] = pecks ? [neck[1] - 0.03, neck[2] + 0.06] : [neck[1] + 0.07, neck[2] + 0.035];
    const beak: Vec3 = pecks ? [0.004, headY - 0.1, headZ + 0.06] : [0.004, headY - 0.02, headZ + 0.125];
    return [
        stoneOf('trunk', [
            at(0, 0.062, 0.05),
            at(0.06, 0.02, 0.06),
            at(-0.06, 0.02, 0.06),
            at(0, -0.07, 0.03),
            at(0, 0.02, 0.15),
            at(0, 0.03, -0.17),
            at(0.034, 0, -0.13),
            at(-0.034, 0, -0.13),
        ]),
        stoneOf('trunk', [
            at(0.02, 0.01, -0.12),
            at(-0.02, 0.01, -0.12),
            at(0.045, -0.02, -0.3),
            at(-0.045, -0.02, -0.3),
            at(0, 0.004, -0.31),
        ]),
        stoneOf('head', [
            [0.036, headY + 0.018, headZ - 0.01],
            [-0.036, headY + 0.018, headZ - 0.01],
            [0, headY + 0.045, headZ],
            [0.03, headY - 0.028, headZ + 0.012],
            [-0.03, headY - 0.028, headZ + 0.012],
            [0, headY + 0.012, headZ + 0.05],
            at(0.03, 0.045, 0.06),
            at(-0.03, 0.045, 0.06),
        ]),
        stoneOf('head', [
            [0.015, headY + 0.008, headZ + 0.03],
            [-0.015, headY + 0.008, headZ + 0.03],
            [0, headY - 0.02, headZ + 0.028],
            beak,
        ]),
        ...[-1, 1].flatMap((side) => [
            pose === 'landing'
                ? stoneOf('arms', [
                      at(side * 0.045, 0.045, 0.09),
                      at(side * 0.05, 0.03, -0.09),
                      at(side * 0.27, 0.17, 0.08),
                      at(side * 0.25, 0.14, -0.13),
                      at(side * 0.46, 0.2, -0.12),
                      at(side * 0.3, 0.16, 0),
                  ])
                : stoneOf('arms', [
                      at(side * 0.05, 0.05, 0.07),
                      at(side * 0.074, -0.012, 0.05),
                      at(side * 0.05, -0.03, -0.05),
                      at(side * 0.03, 0.03, -0.14),
                      at(side * 0.022, 0.006, -0.26),
                  ]),
            bar(
                'legs',
                { at: at(side * 0.03, -0.04, -0.01), wide: 0.012, deep: 0.014 },
                { at: [side * 0.036, 0, 0], wide: 0.005, deep: 0.005 },
                3,
            ),
            stoneOf('legs', [
                [side * 0.036, 0.008, -0.03],
                [side * 0.036 - 0.022, 0, 0.038],
                [side * 0.036 + 0.022, 0, 0.038],
                [side * 0.036, 0, -0.034],
            ]),
        ]),
    ];
};

/** A crow in the current frame, its feet at the origin and its beak to +z. */
export const drawCrow = (mesh: MeshBatcher, pose: CrowPose): void =>
    mesh.faceted('crowBlack', `cutCrow:${pose}`, () => meshStones(crowStones(pose)));

/** A crow of black stone, as big as life, its feet at the origin and its beak to +z. */
export const addCrow = (context: ChunkContext, placement: PropPlacement, pose: CrowPose = 'perched'): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => drawCrow(context.mesh, pose));

/** What a wolf does at a kill, nearest it first: one stands over it, one comes at whoever has walked in, more wait. */
const atTheKill: readonly CutWolfPose[] = ['snarling', 'stalking', 'watching', 'lunging', 'howling'];

/** Half the floor a kill takes, each way. */
export const killHalf = 2.7;

/**
 * A stag brought down, `wolves` of them round it, some looking up from it at the player, and a crow or two on it. Real
 * crows wheel over it, a long way up.
 */
export const addKill = (context: ChunkContext, center: Vec2, wolves: number): void => {
    const { random } = context;
    const material = beastStone(context, random);
    const yaw = random.range(0, Math.PI * 2);
    const place = (angle: number, out: number): Vec2 => [
        center[0] + Math.sin(angle) * out,
        center[1] + Math.cos(angle) * out,
    ];
    context.withFrame({ position: center, turns: 0, pose: { yaw }, decay: 'whole' }, () => {
        drawCutStag(context.mesh, 'fallen', random.pick([material, 'honedSlate'] as const));
        context.addSegmentCollider([0, -0.7], [0, 1], 0.42, { top: 0.6 });
        context.addLesserSight([0, 0], 1.3, 'dreadful');
        drawPerched(context, [0.05, 0.46, -0.1], random.range(-1, 1), 'pecking');
        if (random.chance(0.6)) drawPerched(context, [-0.1, 0.42, 0.55], random.range(1, 4), 'perched');
        if (context.isOutdoor) context.callCrows([0, 0, 0]);
    });
    const start = random.range(0, Math.PI * 2);
    const middle = context.size / 2;
    for (let wolf = 0; wolf < wolves; wolf++) {
        const at = place(start + ((wolf + random.range(-0.18, 0.18)) / wolves) * Math.PI * 2, random.range(1.75, 2.05));
        const looksUp = wolf % 2 === 1;
        const toward: Vec2 = looksUp ? [middle - at[0], middle - at[1]] : [center[0] - at[0], center[1] - at[1]];
        addCutWolf(
            context,
            { position: at, turns: 0, pose: { yaw: Math.atan2(...toward) + random.range(-0.25, 0.25) } },
            { pose: atTheKill[wolf % atTheKill.length], material, ...(looksUp ? { isHeavier: true } : {}) },
        );
    }
};

const drawPerched = ({ mesh }: ChunkContext, [x, y, z]: Vec3, yaw: number, pose: CrowPose): void =>
    mesh.withFrame({ position: [x, z], turns: 0, pose: { yaw } }, () => drawCrow(mesh, pose), y);

/** The moments of one leap, from the first step to the last. */
const leap: readonly { pose: CutWolfPose; slip: CutWolfSlip; ahead: number; lift: number; side: number }[] = [
    { pose: 'watching', slip: 0, ahead: -2.3, lift: -0.03, side: -0.32 },
    { pose: 'stalking', slip: 0, ahead: -0.95, lift: -0.03, side: 0.18 },
    { pose: 'snarling', slip: 1, ahead: 0.5, lift: -0.02, side: -0.1 },
    { pose: 'lunging', slip: 2, ahead: 2, lift: 0.12, side: 0 },
];

/** Half the floor a leap takes, across it and along it. */
export const leapHalf: Vec2 = [0.75, 3.3];

/** One wolf in four moments of the same leap, each further out of true. */
export const addWolfLeap = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const material = beastStone(context, context.random);
        const breed = breedIn(context);
        for (const { pose, slip, ahead, lift, side } of leap) {
            const lies = context.drawnGroundInFrame([side, ahead]);
            // The last of them is in the air.
            const ground = pose === 'lunging' ? undefined : underPaws(context, pose, breed, [side, ahead]);
            mesh.withFrame(
                { position: [side, ahead], turns: 0 },
                () => drawWeighed(mesh, { pose, breed, slip, material, ground }, pose === 'lunging'),
                lies + lift,
            );
            context.addSegmentCollider([side, ahead - 0.6], [side, ahead + 0.6], 0.24);
        }
    });

/**
 * A stag cut in stone that has lifted its head to something, `scale` times life size and `sunk` that share of its
 * height into the ground, as if it had waded into it.
 */
export const addListeningStag = (
    context: ChunkContext,
    placement: PropPlacement,
    { scale = 1, sunk = 0.02 }: { scale?: number; sunk?: number } = {},
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const material = beastStone(context, random);
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale } },
            () => drawCutStag(mesh, 'listening', material),
            -sunk * stagHeight * scale,
        );
        context.addSegmentCollider([0, -0.6 * scale], [0, 0.5 * scale], 0.26 * scale);
        if (random.chance(0.5))
            drawPerched(context, [0, (1.21 - sunk * stagHeight) * scale, -0.1 * scale], 0.4, 'perched');
    });

/** How high a stag's antlers stand, at life size. */
export const stagHeight = 2.5;
