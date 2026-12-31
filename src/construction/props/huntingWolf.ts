import type { MaterialKey } from '../../materials/materialCatalog';
import { plus } from '../../shared/vectors';
import type { BeastStone } from '../../types/chunk';
import type { Vec3 } from '../../types/geometry';
import { type BeastDraw, type BeastEye, drawPiece } from './beastPieces';
import {
    cutApart,
    cutWolfEyes,
    type Frame,
    jawHinge,
    legJoints,
    legStones,
    wolfBody,
    wolfFrames,
    wolfHaunches,
    wolfHead,
} from './cubistBeasts';
import { type Stone, stoneOf } from './dreamer/stone';
import { eyeFrom } from './wolfEyes';

/**
 * The cut wolf that comes after the player: the same stones as those that stand in the forest and the snow
 * (`cubistBeasts.ts`), but in pieces that turn about their joints. `rendering/BeastFigure.ts` stands it in the world,
 * and `rendering/wolfGait.ts` says how each piece moves.
 */

/** The legs, in the order of a wolf's `feet`: left and right in front, left and right behind. */
export const wolfLegs = [0, 1, 2, 3] as const;
export type WolfLeg = (typeof wolfLegs)[number];
/** The bones of a leg from the body down, the last with its paw. */
type LegBone = 'upper' | 'lower' | 'shank';

/** A piece that moves as one. */
export type WolfPiece = 'body' | 'head' | 'jaw' | 'stake' | `blade:${0 | 1}` | `${LegBone}:${WolfLeg}`;

/** How it is cut: creeping up, its legs under it, and its mouth a little open. */
export const huntingFrame: Frame = {
    ...wolfFrames.stalking,
    feet: [
        [0.12, 0, 0.35],
        [-0.12, 0, 0.35],
        [0.12, 0, -0.56],
        [-0.12, 0, -0.56],
    ],
};
/** How far apart its slabs are drawn, as `CutWolfSlip` has it. */
const slip = 1;

/** The joints of its legs as it is cut, each from the body down. */
export const restingLegs = wolfHaunches(huntingFrame).map((root, leg) => ({
    root,
    ...legJoints(root, huntingFrame.feet[leg], leg > 1),
}));

/** Where the hinge of its jaw is, as it is cut. The head is cut pitched, so the hinge lies a little off its middle. */
const { head, gape } = huntingFrame;
const [cosine, sine] = [Math.cos(head.pitch), Math.sin(head.pitch)];
const hinge = plus(head.at, [
    jawHinge[0],
    jawHinge[1] * cosine - jawHinge[2] * sine,
    jawHinge[1] * sine + jawHinge[2] * cosine,
]);

/** The joint each piece turns about, as the wolf is cut. The jaw's is told from the head's, which carries it. */
export const pieceJoints: { head: Vec3; jaw: Vec3 } = {
    head: head.at,
    jaw: plus(hinge, [-head.at[0], -head.at[1], -head.at[2]]),
};

/** Where its eyes are, from the joint of its head. */
export const huntingWolfEyes: readonly BeastEye[] = cutWolfEyes(huntingFrame, slip).map((eye) => eyeFrom(eye, head.at));

/** The broken bough one of them leapt onto (`design/lurkingWolf.ts`): in at the breast, and splintered where it snapped off. */
const stake = (): Stone[] => [
    stoneOf('trunk', [
        [-0.012, 0.64, 0.12],
        [-0.03, 0.56, 0.5],
        [0.034, 0.55, 0.5],
        [0.004, 0.6, 0.5],
        [-0.036, 0.43, 0.84],
        [0.03, 0.42, 0.8],
        [0.004, 0.5, 0.94],
    ]),
    stoneOf('trunk', [
        [0.01, 0.52, 0.66],
        [0.03, 0.5, 0.72],
        [0.012, 0.48, 0.7],
        [0.05, 0.42, 1.02],
    ]),
];

/** The wolf in pieces, cut from `stone`, as plain data, so a worker can make it and hand it over. */
export const drawHuntingWolf = (stone: BeastStone): BeastDraw[] => {
    const draw = (piece: WolfPiece, joint: Vec3, all: readonly Stone[], material: MaterialKey): BeastDraw =>
        drawPiece(piece, cutApart(all, huntingFrame, slip), material, joint);
    const { stones, blades } = wolfBody(huntingFrame);
    const skull = wolfHead(head, gape);
    const ofHead = (all: readonly Stone[]) => all.filter((each) => !skull.jaw.has(each));
    const ofJaw = (all: readonly Stone[]) => all.filter((each) => skull.jaw.has(each));
    return [
        draw(
            'body',
            [0, 0, 0],
            stones.filter((each) => !blades.includes(each)),
            stone,
        ),
        ...([0, 1] as const).map((side) => draw(`blade:${side}`, [0, 0, 0], [blades[side]], stone)),
        drawPiece('stake', stake(), 'deadwood'),
        draw('head', head.at, ofHead(skull.stones), stone),
        draw('head', head.at, ofHead(skull.teeth), 'bone'),
        draw('jaw', hinge, ofJaw(skull.stones), stone),
        draw('jaw', hinge, ofJaw(skull.teeth), 'bone'),
        ...wolfLegs.flatMap((leg) => {
            const { root, upper, lower } = restingLegs[leg];
            const [high, middle, ...low] = legStones(root, huntingFrame.feet[leg], leg > 1);
            return [
                draw(`upper:${leg}`, root, [high], stone),
                draw(`lower:${leg}`, upper, [middle], stone),
                draw(`shank:${leg}`, lower, low, stone),
            ];
        }),
    ];
};
