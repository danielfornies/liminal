import type { MaterialKey } from '../../materials/materialCatalog';
import type { WolfStone } from '../../types/chunk';
import type { Vec3 } from '../../types/geometry';
import { MeshBatcher } from '../MeshBatcher';
import type { DrawnMesh } from '../merge';
import { welded } from '../weld';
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
import { meshStones, type Stone } from './dreamer/stone';
import { plus } from './figures';

/**
 * The cut wolf that comes after the player: the same stones as those that stand in the forest and the snow
 * (`cubistBeasts.ts`), but in pieces that turn about their joints. `rendering/WolfFigure.ts` stands it in the world,
 * and `rendering/wolfGait.ts` says how each piece moves.
 */

/** The legs, in the order of a wolf's `feet`: left and right in front, left and right behind. */
export const wolfLegs = [0, 1, 2, 3] as const;
type WolfLeg = (typeof wolfLegs)[number];
/** The bones of a leg from the body down, the last with its paw. */
type LegBone = 'upper' | 'lower' | 'shank';

/** A piece that moves as one. */
export type WolfPiece = 'body' | 'head' | 'jaw' | `blade:${0 | 1}` | `${LegBone}:${WolfLeg}`;

/** One draw of the wolf, its corners told from the `piece`'s own joint. */
export type WolfDraw = { piece: WolfPiece; mesh: DrawnMesh };

/** What its teeth are cut from, whatever its stone. */
export const wolfTeeth = 'bone' satisfies MaterialKey;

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
export const huntingWolfEyes: readonly Vec3[] = cutWolfEyes(huntingFrame, slip).map((eye) =>
    plus(eye, [-head.at[0], -head.at[1], -head.at[2]]),
);

/** The wolf in pieces, cut from `stone`, as plain data, so a worker can make it and hand it over. */
export const drawHuntingWolf = (stone: WolfStone): WolfDraw[] => {
    const draw = (piece: WolfPiece, joint: Vec3, stones: readonly Stone[], material: MaterialKey): WolfDraw => {
        const mesh = new MeshBatcher([0, 0], 1);
        mesh.withFrame(
            { position: [-joint[0], -joint[2]], turns: 0 },
            () =>
                mesh.faceted(material, `huntingWolf:${piece}:${material}`, () =>
                    meshStones(cutApart(stones, huntingFrame, slip)),
                ),
            -joint[1],
        );
        const [{ slot, indices, corners }] = mesh.entries().map(welded);
        return { piece, mesh: { indices, corners, parts: [{ slot, from: 0, to: corners.positions.length / 3 }] } };
    };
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
        draw('head', head.at, ofHead(skull.stones), stone),
        draw('head', head.at, ofHead(skull.teeth), wolfTeeth),
        draw('jaw', hinge, ofJaw(skull.stones), stone),
        draw('jaw', hinge, ofJaw(skull.teeth), wolfTeeth),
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
