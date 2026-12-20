import type { ChunkContext } from '../../construction/ChunkContext';
import { rectAround } from '../../shared/rect';

/** The jewels a cathedral's window may be made of. */
export const windowGlasses = ['stainedBlue', 'stainedRuby', 'stainedAmber'] as const;

/** The colour of the light each jewel throws down. */
export const beamOf = { stainedBlue: 'shaftBlue', stainedRuby: 'shaftRuby', stainedAmber: 'shaftAmber' } as const;

/** `count` shafts of coloured light slanting down from high windows onto the floor, each of one jewel's colour. */
export const lightFromWindows = (context: ChunkContext, count: number, height: number): void => {
    const { random, size } = context;
    for (let shaft = 0; shaft < count; shaft++)
        context.addBeam(
            rectAround([random.range(3, size - 3), random.range(3, size - 3)], 0.7),
            height,
            beamOf[random.pick(windowGlasses)],
        );
};
