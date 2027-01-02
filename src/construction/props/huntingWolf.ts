import type { MaterialKey } from '../../materials/materialCatalog';
import { plus, times } from '../../shared/vectors';
import type { WolfBreed, WolfStone } from '../../types/chunk';
import type { Vec3 } from '../../types/geometry';
import { type BeastDraw, type BeastEye, drawPiece } from './beastPieces';
import {
    cutApart,
    type Frame,
    jawHinge,
    legJoints,
    wolfBody,
    wolfEyesIn,
    wolfFrameOf,
    wolfHaunches,
    wolfHead,
    wolfLegStones,
} from './cubistBeasts';
import { type Stone, stoneOf } from './dreamer/stone';
import { wolfBuilds } from './wolfBuilds';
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

/** How far apart its slabs are drawn, as `CutWolfSlip` has it. Its face is whole, for it is alive. */
const slip = 1;

/** A joint of each leg and where the leg hangs from, in the order of its `feet`, each from the body down. */
type RestingLeg = { root: Vec3; upper: Vec3; lower: Vec3; lift: Vec3 };

/** A wolf of one breed as it is cut, before it moves. */
type WolfAnatomy = {
    /** Creeping up, its legs under it, and its mouth a little open. */
    frame: Frame;
    legs: readonly RestingLeg[];
    /** The joint each piece turns about. The jaw's is told from the head's, which carries it. */
    joints: { head: Vec3; jaw: Vec3 };
    /** Where its eyes are, from the joint of its head. */
    eyes: readonly BeastEye[];
};

const anatomyOf = (breed: WolfBreed): WolfAnatomy => {
    const stalking = wolfFrameOf('stalking', breed);
    // Standing, its paws are in pairs: its gait takes them from there.
    const pair = (leg: 0 | 2, ahead: number): [Vec3, Vec3] => {
        const { stature } = wolfBuilds[breed];
        const [x] = stalking.feet[leg];
        const z = ahead + (leg ? stature.hind : stature.fore)[1];
        return [
            [x, 0, z],
            [-x, 0, z],
        ];
    };
    const frame: Frame = { ...stalking, feet: [...pair(0, 0.35), ...pair(2, -0.56)] };
    const { head } = frame;
    // The head is cut pitched, so the hinge lies a little off its middle.
    const [cosine, sine] = [Math.cos(head.pitch), Math.sin(head.pitch)];
    const [x, y, z] = times(jawHinge, wolfBuilds[breed].headSize);
    return {
        frame,
        legs: wolfHaunches(frame).map((root, leg) => ({ root, ...legJoints(root, frame.feet[leg], leg > 1) })),
        joints: { head: head.at, jaw: [x, y * cosine - z * sine, y * sine + z * cosine] },
        eyes: wolfEyesIn(head, breed).map((eye) => eyeFrom(eye, head.at)),
    };
};

/** Every breed of wolf as it is cut. */
export const huntingWolves: Record<WolfBreed, WolfAnatomy> = {
    watchful: anatomyOf('watchful'),
    old: anatomyOf('old'),
    starved: anatomyOf('starved'),
};

/**
 * The broken bough one of them leapt onto (`design/lurkingWolf.ts`), from its `withers`: in at the breast under the neck, out
 * between the forelegs, and splintered where it snapped off.
 */
const stake = (withers: Vec3): Stone[] =>
    [
        [
            [-0.02, -0.14, -0.06],
            [-0.045, -0.36, 0.2],
            [0.045, -0.37, 0.2],
            [0.006, -0.31, 0.24],
            [-0.05, -0.74, 0.5],
            [0.04, -0.7, 0.53],
            [0.006, -0.66, 0.6],
        ],
        [
            [0.01, -0.5, 0.36],
            [0.04, -0.54, 0.4],
            [0.014, -0.56, 0.36],
            [0.075, -0.84, 0.58],
        ],
    ].map((points) =>
        stoneOf(
            'trunk',
            points.map(([x, y, z]) => plus(withers, [x, y, z])),
        ),
    );

/** A wolf of `breed` in pieces, cut from `stone`, as plain data, so a worker can make it and hand it over. */
export const drawHuntingWolf = (stone: WolfStone, breed: WolfBreed): BeastDraw[] => {
    const { frame, legs, joints } = huntingWolves[breed];
    const { head, gape } = frame;
    const hinge = plus(joints.head, joints.jaw);
    const draw = (piece: WolfPiece, joint: Vec3, all: readonly Stone[], material: MaterialKey): BeastDraw =>
        drawPiece(piece, cutApart(all, frame, slip, 'whole'), material, joint);
    const { stones, blades } = wolfBody(frame, breed);
    const skull = wolfHead(head, gape, breed);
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
        drawPiece('stake', stake(frame.withers), 'deadwood'),
        draw('head', head.at, ofHead(skull.stones), stone),
        draw('head', head.at, ofHead(skull.teeth), 'bone'),
        draw('jaw', hinge, ofJaw(skull.stones), stone),
        draw('jaw', hinge, ofJaw(skull.teeth), 'bone'),
        ...wolfLegs.flatMap((leg) => {
            const { root, upper, lower } = legs[leg];
            const [high, middle, ...low] = wolfLegStones(frame, leg, breed);
            return [
                draw(`upper:${leg}`, root, [high], stone),
                draw(`lower:${leg}`, upper, [middle], stone),
                draw(`shank:${leg}`, lower, low, stone),
            ];
        }),
    ];
};
