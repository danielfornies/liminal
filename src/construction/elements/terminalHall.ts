import { Matrix4 } from 'three';
import type { AxisFrame } from '../../design/archetypes/recipes';
import type { WearState } from '../../design/wear';
import { worldConfig } from '../../design/worldConfig';
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { Skin } from '../Skin';
import { addGlow, behaviorOf, type FixtureState } from './lighting';

/**
 * What the halls of an airport are built of: a ceiling of pale boards that swells and falls from one end of the terminal to the other, on
 * steel columns that branch under it as trees do, and long lamps let in between the boards. Every room builds its own length of it, and
 * the boards meet those of the next.
 */

const size = worldConfig.chunkSize;

/** How high the boards hang at a side of a room, where the glass is, and in the middle of it. */
const ceiling = { side: 5.12, crest: 6.02, boards: 80, wide: 0.125 } as const;

/** How high the boards hang, so far across a room. */
export const boardsAt = (across: number): number =>
    lerp(ceiling.side, ceiling.crest, (1 - Math.cos((across / size) * Math.PI * 2)) / 2);

/** How many of the boards have come down in a hall so far gone, out of all of them, and how many hang by one end. */
const fallen: Record<WearState, { gone: number; hangs: number }> = {
    kept: { gone: 0, hangs: 0 },
    tired: { gone: 0.01, hangs: 0 },
    left: { gone: 0.09, hangs: 0.03 },
    wrecked: { gone: 0.24, hangs: 0.09 },
};

/** Lays the boards of one room, each in lengths of half a room, `along` a hall and across it from 0 to the size of a room. */
const layBoards = (context: ChunkContext, frame: AxisFrame, state: WearState, random: SeededRandom): void => {
    const { mesh } = context;
    const material = context.info.record.finish ? 'teak' : 'terminalBoard';
    const { boards, wide } = ceiling;
    const { gone, hangs } = fallen[state];
    const isAlongX = frame.axis === 'x';
    mesh.withoutRefinement(() => {
        for (let board = 0; board < boards; board++) {
            const across = ((board + 0.5) * size) / boards;
            const y = boardsAt(across);
            const slope = Math.atan((boardsAt(across + 0.05) - boardsAt(across - 0.05)) / 0.1);
            for (const from of [0, size / 2]) {
                const fate = random.next();
                if (fate < gone) continue;

                const [x, z] = frame.point(from + size / 4, across);
                const long = size / 2 - 0.02;
                // One that hangs is still held at one end, and its other has dropped out of line.
                const drop = fate < gone + hangs ? random.range(0.06, 0.17) * (random.chance(0.5) ? 1 : -1) : 0;
                const low = y - Math.abs(Math.sin(drop)) * (long / 2);
                mesh.orientedBox(
                    material,
                    [x, low, z],
                    isAlongX ? [long, 0.022, wide] : [wide, 0.022, long],
                    isAlongX ? [-slope, 0, drop] : [drop, 0, slope],
                );
            }
        }
    });
};

/** How far from the sides of a hall its columns stand, and how far along a room. */
export const columns = { aside: 3.45, along: size / 2, radius: 0.24 } as const;
/** How high a column branches, and how far out its arms reach along the hall and across it. */
const branching = { at: 3.05, along: 2.5, across: 1.9 } as const;

let treeSkin: Skin | undefined;

/** A column of white steel, the hall along its x: a trunk that tapers, four arms out of a knuckle, and a beam over each pair of them. */
const columnTree = (): Skin => {
    if (treeSkin) return treeSkin;

    const skin = new Skin();
    const { at, along, across } = branching;
    const steel = 'terminalSteel';
    skin.rod('metalDark', [0, 0, 0], [0, 0.05, 0], [0.36, 0.36], 28);
    skin.rod(steel, [0, 0.05, 0], [0, at, 0], [columns.radius, 0.15], 28);
    skin.rod(steel, [0, at - 0.03, 0], [0, at + 0.12, 0], [0.18, 0.13], 24);
    for (const side of [-1, 1]) {
        const high = boardsAt(columns.aside + side * across) - 0.1;
        for (const way of [-1, 1]) {
            const [foot, head]: Vec3[] = [
                [way * 0.07, at + 0.02, side * 0.07],
                [way * along, high, side * across],
            ];
            const knee = foot.map((part, axis) => lerp(part, head[axis], 0.5)) as Vec3;
            skin.rod(steel, foot, knee, [0.058, 0.085], 14);
            skin.rod(steel, knee, head, [0.085, 0.045], 14);
            skin.rod('metalDark', head, [head[0], head[1] + 0.08, head[2]], [0.06, 0.06], 12);
        }
    }
    treeSkin = skin;
    return skin;
};

/** Stands the two columns of a room where nothing stands yet, and lays the beams along the hall that they and their neighbours carry. */
const standColumns = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, placement } = context;
    const { aside, along, radius } = columns;
    for (const hand of [-1, 1]) {
        const at = frame.point(along, hand < 0 ? aside : size - aside);
        if (!placement.claim(rectAround(at, radius + 0.15), { borderMargin: 0 })) continue;

        columnTree().drawIn(
            mesh,
            'terminalColumn',
            new Matrix4()
                .makeRotationY((frame.axis === 'x' ? 0 : Math.PI / 2) + (hand < 0 ? 0 : Math.PI))
                .setPosition(at[0], 0, at[1]),
        );
        context.addCircleCollider(at, radius + 0.04);
    }
    for (const across of [aside - branching.across, aside + branching.across])
        for (const at of [across, size - across]) {
            const y = boardsAt(at) - 0.055;
            const [a, b] = [0, size].map((end) => frame.point(end, at));
            mesh.tube('terminalSteel', [a[0], y, a[1]], [b[0], y, b[1]], 0.045, 10);
        }
};

/** The lamps of a hall: long ones between the boards, two rows of four to a room. */
const lampRows = [5.05, size - 5.05] as const;
const lampLong = 2.6;

const hangLamps = (context: ChunkContext, frame: AxisFrame, next: (at: Vec2) => FixtureState): void => {
    const { mesh } = context;
    for (const across of lampRows)
        for (const along of [2, 6, 10, 14]) {
            const at = frame.point(along, across);
            const state = next(at);
            const y = boardsAt(across) - 0.045;
            const rect = frame.rect([along - lampLong / 2, along + lampLong / 2], [across - 0.045, across + 0.045]);
            const draw = (slot: Parameters<typeof mesh.box>[0]): void =>
                mesh.box(slot, [rect.x0, y, rect.z0], [rect.x1, y + 0.05, rect.z1], ['top']);
            if (state === 'dead') draw('metalPaint');
            else
                addGlow(
                    context,
                    'tube',
                    { behavior: behaviorOf(state), lightPosition: [at[0], y - 0.25, at[1]], candela: 12 },
                    draw,
                );
        }
};

/**
 * Builds a room's length of the terminal over whatever stands in it. What has come down of the ceiling goes by how far gone the room is, by
 * a stream of its own.
 */
export const raiseTerminal = (
    context: ChunkContext,
    frame: AxisFrame,
    { state, next }: { state: WearState; next: (at: Vec2) => FixtureState },
): void => {
    const { worldSeed, coordinates } = context.info;
    context.finishIn({ ceiling: 'charBlack' });
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'terminal boards'));
    layBoards(context, frame, state, random);
    standColumns(context, frame);
    hangLamps(context, frame, next);
};
