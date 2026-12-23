import { type TurnedFigure, turnedConfig, turnedFigures } from '../../design/turnedAway';
import { hash, SeededRandom } from '../../shared/random';
import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { scanBounds } from '../sculpt/scans';

/** The figures that stand on their feet, fit for the square plinth of a statue. */
const standing: readonly TurnedFigure[] = [
    turnedFigures.zenobia,
    turnedFigures.shepherd,
    turnedFigures.youth,
    turnedFigures.mars,
];

/** Which figure stands in place of the statue set down at `placement`, seeded by where that is. */
export const turnedStatueAt = (context: ChunkContext, { position: [x, z] }: PropPlacement): TurnedFigure => {
    const { coordinates, worldSeed } = context.info;
    const seed = hash(worldSeed, coordinates.x, coordinates.z, Math.round(x * 10), Math.round(z * 10), 'turned statue');
    return new SeededRandom(seed).pick(standing);
};

/**
 * A figure of a turned hall at the current frame's origin, its back or its face to the way in: `askew`
 * radians off it where it shows its back, exactly on it where it looks. Drawn from its coarse surface, since
 * so many stand together.
 */
export const drawTurnedFigure = (context: ChunkContext, figure: TurnedFigure, askew = 0): void => {
    const towards = context.info.record.turned === 'towards';
    const yaw = towards ? figure.face : figure.front;
    context.turnToWayIn(
        () =>
            context.mesh.withFrame({ position: [0, 0], turns: 0, pose: { yaw, scale: figure.scale } }, () =>
                context.mesh.scan(turnedConfig.material, figure.scan, true),
            ),
        towards ? 0 : askew,
    );
};

/** How far a figure reaches from where it stands, whichever way it is turned. */
export const turnedReach = ({ scan, scale }: TurnedFigure): number => {
    const [min, max] = scanBounds(scan);
    return Math.max(-min[0], max[0], -min[2], max[2]) * scale;
};

/** One figure of a turned hall, standing on the floor or, `plinth` above 0, on a low block. */
export const addTurnedFigure = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { figure: TurnedFigure; plinth: number; askew: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { figure, plinth } = options;
        const reach = turnedReach(figure);
        const half = reach * 0.85;
        if (plinth > 0) context.mesh.roundedBox('limestone', [-half, 0, -half], [half, plinth, half], 0.02, 1);
        context.mesh.withFrame(
            { position: [0, 0], turns: 0 },
            () => drawTurnedFigure(context, figure, options.askew),
            plinth,
        );
        context.addCircleCollider([0, 0], half);
    });
