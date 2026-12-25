import type { ChunkContext } from '../../construction/ChunkContext';
import { addTroffer } from '../../construction/elements/lighting';
import { addPlainChair } from '../../construction/elements/surreal';
import { addCastBlock } from '../../construction/props/castProps';
import { addEmptyPlinth, addFallenMonolith, addMattress } from '../../construction/props/sculptureProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Axis, PropPlacement, Vec2 } from '../../types/geometry';
import { wingRandom } from '../moods';
import { worldConfig } from '../worldConfig';
import { rankOf } from './grandKit';
import { gridCenters } from './recipes';

/** A few troffers over the hall, dead as often as not, left off where the day already lights it. */
export const dimLights = (context: ChunkContext, spacing: number, deadOdds: number): void => {
    for (const x of gridCenters(context.size, spacing))
        for (const z of gridCenters(context.size, spacing)) {
            const dead = context.lampsOffAt([x, z]) || context.random.chance(deadOdds);
            addTroffer(context, [x, z], 'x', dead ? 'dead' : 'lit');
        }
};

export type RibOptions = {
    /** The way each rib runs. */
    axis: Axis;
    /** Where the first rib's axis stands across the room, then every `pitch` after it. */
    offset: number;
    pitch: number;
    width: number;
    depth: number;
    material: MaterialKey;
};

/**
 * Ribs of cast concrete hanging `depth` below a soffit at `top`, wall to wall, as the downstands of a beam
 * grid or the ribs of a waffle slab do: the soffit shows between them.
 */
export const addRibs = (context: ChunkContext, top: number, options: RibOptions): void => {
    const { axis, offset, pitch, width, depth, material } = options;
    const [from, to] = [worldConfig.wallHalfThickness, context.size - worldConfig.wallHalfThickness];
    for (let line = offset; line < context.size; line += pitch)
        context.mesh.box(
            material,
            axis === 'x' ? [from, top - depth, line - width / 2] : [line - width / 2, top - depth, from],
            axis === 'x' ? [to, top, line + width / 2] : [line + width / 2, top, to],
            ['top'],
        );
};

type Leaving = {
    count: number;
    half: Vec2;
    add: (context: ChunkContext, placement: PropPlacement) => void;
};

/** What the people who used the halls of a stretch have left standing in them. */
const leavings = {
    chairs: { count: 7, half: [0.3, 0.3], add: addPlainChair },
    blocks: { count: 5, half: [0.3, 0.3], add: addCastBlock },
    plinths: {
        count: 4,
        half: [0.5, 0.5],
        add: (context, placement) => addEmptyPlinth(context, placement, { material: 'boardConcrete' }),
    },
    mattresses: { count: 4, half: [0.55, 1.05], add: addMattress },
    monolith: { count: 1, half: [0.6, 1.2], add: (context, placement) => addFallenMonolith(context, placement, 2.1) },
} as const satisfies Record<string, Leaving>;

/**
 * The one thing left standing in a hall, in a line, the same in every hall of the stretch: chairs, blocks, empty
 * plinths, mattresses, or a single slab of black stone laid on its face. In as many stretches there is nothing at all.
 */
export const leftBehind = (context: ChunkContext): void => {
    const idea = wingRandom(context.info, 'leftInHalls').weighted({
        nothing: 5,
        chairs: 1.6,
        blocks: 0.8,
        plinths: 1,
        mattresses: 0.8,
        monolith: 0.8,
    });
    if (idea === 'nothing' || context.isSpokenFor) return;

    const { count, half, add } = leavings[idea];
    if (rankOf(context, count, half, (placement) => add(context, placement), 0.6))
        context.addSight([context.size / 2, context.size / 2], 2);
};
