import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { raiseHall } from './clubRigging';

const ball = { radius: 3.3, sunk: 0.35 };
/** Turns a second, for the ball and every dot of light it throws. */
const rate = 0.012;

/** The ball itself, in flat mirrors row on row, each catching the room at an angle of its own. */
const mirrors = (context: ChunkContext, centre: Vec3): void => {
    const { mesh, random } = context;
    const rows = 26;
    const at = (row: number, column: number, columns: number, grout: Vec2): Vec3 => {
        const [up, round] = [((row + grout[0]) / rows) * Math.PI, ((column + grout[1]) / columns) * Math.PI * 2];
        const { radius } = ball;
        return [
            centre[0] + Math.sin(up) * Math.cos(round) * radius,
            centre[1] + Math.cos(up) * radius,
            centre[2] + Math.sin(up) * Math.sin(round) * radius,
        ];
    };
    mesh.sphere('inkBlack', centre, ball.radius - 0.05, 28);
    for (let row = 0; row < rows; row++) {
        const columns = Math.max(5, Math.round(Math.sin(((row + 0.5) / rows) * Math.PI) * 52));
        for (let column = 0; column < columns; column++) {
            // Some came off when it landed.
            if (random.chance(0.05)) continue;

            const [low, high] = [0.05, 0.95];
            const corners: [Vec3, Vec3, Vec3, Vec3] = [
                at(row, column, columns, [low, low]),
                at(row, column, columns, [low, high]),
                at(row, column, columns, [high, high]),
                at(row, column, columns, [high, low]),
            ];
            const [mx, my, mz] = at(row, column, columns, [0.5, 0.5]);
            const tilt = () => random.range(-0.1, 0.1);
            const normal: Vec3 = [
                (mx - centre[0]) / ball.radius + tilt(),
                (my - centre[1]) / ball.radius + tilt(),
                (mz - centre[2]) / ball.radius + tilt(),
            ];
            mesh.quad(
                random.chance(0.025)
                    ? random.pick(['laserVioletSpot', 'laserCyanSpot', 'ledDot'] as const)
                    : 'mirrorSilver',
                corners,
                normal,
            );
        }
    }
};

/** The dots it throws, sliding over the floor and the ceiling in rings, long where the light lands aslant. */
const dots = (context: ChunkContext, centre: Vec2, ceiling: number): void => {
    const { mesh, random } = context;
    const colours: readonly MaterialKey[] = ['laserVioletSpot', 'laserCyanSpot', 'ledDot'];
    for (const [height, normal] of [
        [0.014, 1],
        [ceiling - 0.02, -1],
    ])
        for (let ring = 0; ring < 7; ring++) {
            const count = 16 + ring * 3;
            for (let dot = 0; dot < count; dot++) {
                if (random.chance(0.2)) continue;

                const reach = 3.6 + ring * 0.62 + random.range(-0.28, 0.28);
                const angle = ((dot + (ring % 2) / 2 + random.range(-0.15, 0.15)) / count) * Math.PI * 2;
                const [long, wide] = [0.045 + ring * 0.014, 0.04];
                const corner = (along: number, across: number): Vec3 => {
                    const [x, z] = polar(
                        polar(centre, angle, reach + along * long),
                        angle + Math.PI / 2,
                        across * wide,
                    );
                    return [x, height, z];
                };
                mesh.quad(
                    colours[(ring + dot) % 3],
                    [corner(-1, -1), corner(-1, 1), corner(1, 1), corner(1, -1)],
                    [0, normal, 0],
                );
            }
        }
};

/** The dance floor where it landed: slabs of lacquer tipped up round the ball, and what is left of its chain. */
const landing = (context: ChunkContext, centre: Vec2, ceiling: number): void => {
    const { mesh, random } = context;
    const slabs = 15;
    for (let slab = 0; slab < slabs; slab++) {
        const angle = ((slab + random.range(-0.2, 0.2)) / slabs) * Math.PI * 2;
        const [x, z] = polar(centre, angle, random.range(1.95, 2.3));
        const half = random.range(0.3, 0.5);
        mesh.withFrame({ position: [x, z], turns: 0, pose: { yaw: -angle, roll: random.range(0.25, 0.5) } }, () =>
            mesh.box('clubFloor', [-half, -0.12, -half], [half, 0.03, half]),
        );
    }
    const [x, z] = centre;
    mesh.cylinder('chrome', centre, 0.42, [ball.radius * 2 - ball.sunk - 0.08, ball.radius * 2 - ball.sunk + 0.22]);
    mesh.torus('chrome', [x, ball.radius * 2 - ball.sunk + 0.4, z], 0.24, 0.06, { axis: 'x' });
    const link = (index: number) =>
        mesh.torus('chrome', [x, ceiling - 0.2 - index * 0.32, z], 0.17, 0.045, {
            axis: index % 2 ? 'x' : 'z',
        });
    for (let index = 0; index < 4; index++) link(index);
};

/**
 * A dance floor with its mirror ball come down on it, wider across than most rooms. Nobody has moved it and nobody
 * has switched it off: it goes round where it lies, and its dots go round the hall with it.
 */
const fallenMirrorBall: Archetype = {
    zone: 'club',
    label: 'The ball that came down',
    weight: 2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh, placement } = context;
        const ceiling = raiseHall(context, [9, 10]);
        const middle: Vec2 = [size / 2, size / 2];
        const centre: Vec3 = [middle[0], ball.radius - ball.sunk, middle[1]];
        placement.reserve(rectAround(middle, ball.radius));
        landing(context, middle, ceiling);
        mesh.withoutRefinement(() =>
            mesh.driven({ kind: 'turn', pivot: centre, axis: [0, 1, 0], rate, phase: 0 }, () => {
                mirrors(context, centre);
                dots(context, middle, ceiling);
            }),
        );
        // As wide as the ball is at a head's height.
        context.addCircleCollider(middle, ball.radius - 0.35);
        for (const [corner, color] of [0xff3fa8, 0x49c8ff].entries()) {
            const [x, z] = polar(middle, Math.PI / 4 + corner * Math.PI, 6.6);
            context.addLight([x, 5.6, z], {
                color,
                candela: 70,
                behavior: { kind: 'pulse', periodSeconds: 7 + corner * 2.6, minimum: 0.45 },
            });
        }
        context.addSight(middle, ball.radius, 'nostalgic');
    },
};

export const fallenMirrorBallArchetypes = { fallenMirrorBall } satisfies Record<string, Archetype>;
