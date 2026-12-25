import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { addChairTower } from '../../construction/props/classroomProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { claimNearMiddle, randomTurns } from './recipes';
import { type SchoolEra, schoolEraOf } from './schoolRooms';

const pendulum = { reach: 1.15, tip: 0.14, ring: 1.75, pegs: 32 };

/** A brass bob on a wire from the roof, swinging over a ring of pegs behind a rail. It knocks one down now and then. */
const hangPendulum = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random } = context;
    const pivot = context.ceilingHeight - 0.4;
    const line = random.range(0, Math.PI);
    const { reach, tip, ring, pegs } = pendulum;
    mesh.disc('deskOak', [x, z], [ring - 0.28, ring - 0.2], 0.008);
    for (let peg = 0; peg < pegs; peg++) {
        const angle = line + ((peg + 0.5) / pegs) * Math.PI * 2;
        const foot = polar([x, z], angle, reach - 0.04);
        const isDown = peg % (pegs / 2) < 5;
        const end = isDown ? polar(foot, angle + 0.4, 0.13) : foot;
        mesh.tube(
            'brass',
            [foot[0], isDown ? 0.02 : 0, foot[1]],
            [end[0], isDown ? 0.02 : 0.13, end[1]],
            0.012,
            6,
            true,
        );
    }
    mesh.torus('brass', [x, 0.92, z], ring, 0.028);
    for (let post = 0; post < 8; post++)
        mesh.cylinder('metalDark', polar([x, z], (post / 8) * Math.PI * 2, ring), 0.02, [0, 0.92], { segments: 8 });
    context.addCircleCollider([x, z], ring + 0.03, { top: 0.95 });
    mesh.driven(
        {
            kind: 'rock',
            pivot: [x, pivot, z],
            axis: [-Math.sin(line), 0, Math.cos(line)],
            angle: Math.asin(reach / (pivot - tip)),
            rate: 1 / (2 * Math.PI * Math.sqrt((pivot - tip) / 9.81)),
            phase: random.next(),
        },
        () => {
            mesh.sphere('brass', [x, tip + 0.36, z], 0.26, 18);
            mesh.cylinder('brass', [x, z], 0.01, [tip, tip + 0.13], { topRadius: 0.06, segments: 10 });
            mesh.tube('metalDark', [x, tip + 0.6, z], [x, pivot, z], 0.008, 4);
        },
    );
    mesh.cylinder('metalDark', [x, z], 0.16, [pivot, context.ceilingHeight], { segments: 12 });
};

/** A dart folded from a page, `length` long, its nose towards `heading` and `climb` radians up. */
const paperPlane = ({ mesh }: ChunkContext, at: Vec3, heading: number, climb: number, length: number): void => {
    const forward: Vec3 = [Math.cos(heading) * Math.cos(climb), Math.sin(climb), Math.sin(heading) * Math.cos(climb)];
    const across: Vec3 = [-Math.sin(heading), 0, Math.cos(heading)];
    const point = (along: number, side: number, up: number): Vec3 => [
        at[0] + (forward[0] * along + across[0] * side) * length,
        at[1] + (forward[1] * along + up) * length,
        at[2] + (forward[2] * along + across[2] * side) * length,
    ];
    const nose = point(0.5, 0, 0);
    const keel = point(-0.5, 0, -0.16);
    for (const side of [-1, 1]) {
        const root = point(-0.5, side * 0.04, 0.02);
        const wing = point(-0.5, side * 0.36, 0.08);
        for (const [corners, normal] of [
            [
                [nose, root, wing],
                [0, 1, 0],
            ],
            [
                [nose, root, keel],
                [across[0] * side, 0, across[2] * side],
            ],
        ] as const satisfies readonly (readonly [[Vec3, Vec3, Vec3], Vec3])[]) {
            mesh.triangle('plasticWhite', [...corners], normal);
            mesh.triangle('plasticWhite', [...corners], [-normal[0], -normal[1], -normal[2]]);
        }
    }
};

/** Paper planes thrown from the bottom of the well, going round and up it in one flight, all stopped where they are. */
const stopPlanes = (context: ChunkContext, [x, z]: Vec2): void => {
    const { random } = context;
    const top = context.ceilingHeight - 0.9;
    const start = random.range(0, Math.PI * 2);
    for (let height = 1.9, step = 0; height < top; height += 0.16, step++) {
        const angle = start + step * 0.34;
        const at = polar([x, z], angle, 1.5 + Math.sin(step * 0.21) * 0.7 + random.range(-0.25, 0.25));
        if (context.isSolidWithin(rectAround(at, 0.35), [height - 0.4, height + 0.4])) continue;

        paperPlane(
            context,
            [at[0], height, at[1]],
            angle + Math.PI / 2,
            random.range(0.12, 0.4),
            random.range(0.38, 0.5),
        );
    }
};

const stackChairs = (context: ChunkContext, position: Vec2): void =>
    addChairTower(context, { position, turns: randomTurns(context.random) }, context.ceilingHeight - 0.1);

/** What goes the whole way up the well of a stair, by the kind of school, and the floor it takes each way. */
const wells = {
    secondary: { half: 0.5, mood: 'dreadful', draw: stackChairs },
    infants: { half: 1, mood: 'wondrous', draw: stopPlanes },
    grammar: { half: 1.85, mood: 'wondrous', draw: hangPendulum },
    university: { half: 1.85, mood: 'wondrous', draw: hangPendulum },
    modern: { half: 1, mood: 'wondrous', draw: stopPlanes },
} satisfies Record<SchoolEra, { half: number; mood: 'dreadful' | 'wondrous'; draw: typeof stopPlanes }>;

/** Puts one thing in the open middle of a stairwell, where its stairs leave room. */
export const fillWell = (context: ChunkContext): void => {
    const { half, mood, draw } = wells[schoolEraOf(context)];
    const middle = claimNearMiddle(context, half, 0.8);
    if (!middle) return;

    draw(context, middle);
    context.addSight(middle, 2, mood);
};
