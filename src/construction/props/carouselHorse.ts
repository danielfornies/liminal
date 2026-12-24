import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { stud, thinRing } from '../elements/fixings';
import { drawLeapingHorse } from './leapingHorse';

/** The size of a horse on a ride beside the one it was cast from. */
const size = 0.78;

export type HorsePaint = {
    coat: MaterialKey;
    saddle: MaterialKey;
    /** Whether its saddle and gilding are gone. */
    bare?: boolean;
    /** Which way it throws its head, from -1 to 1: its mane blows to one side or the other. */
    toss?: number;
    /** Whether it is seen alone and close, and so drawn finely. */
    fine?: boolean;
};

const darkCoats: readonly MaterialKey[] = ['darkPaint', 'fairPlum', 'fairSoot'];

/**
 * A carousel horse with its pole through its saddle at height `y`, leaping towards +x: a carved and painted
 * coat, a blown mane, gilt hooves, and a saddle, cloth and bridle that follow its body.
 */
export const drawCarouselHorse = (
    context: ChunkContext,
    y: number,
    { coat, saddle, bare = false, toss = 0, fine = false }: HorsePaint,
): void => {
    const { mesh } = context;
    const flipped = toss > 0;
    const hair: MaterialKey = darkCoats.includes(coat) ? 'fairCream' : Math.abs(toss) > 0.6 ? 'gold' : 'darkPaint';
    const colours = { coat, mane: hair, tail: hair, hooves: bare ? 'metalDark' : 'gold' } as const;
    const tack = { cloth: saddle, edging: 'gold', seat: 'grandLeather', girth: 'gold', bridle: 'gold' } as const;
    mesh.weighing(bare ? 473.388 : flipped ? 529.388 : 517.388, () =>
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale: size } },
            () => drawLeapingHorse(mesh, bare ? colours : { ...colours, ...tack }, { fine, flipped }),
            y,
        ),
    );
    if (!bare) context.withDetail('horse', () => drawTack(context, y, flipped ? 1 : -1), true);
};

/** The raised ends of a horse's saddle, its stirrups, and its reins to a head turned to the side `turned`. */
const drawTack = (context: ChunkContext, y: number, turned: -1 | 1): void => {
    const { mesh } = context;
    mesh.ellipsoid('grandLeather', [-0.11, y + 0.06, 0], [0.02, 0.05, 0.085], [0, 1, 0], 0, 5);
    mesh.ellipsoid('grandLeather', [0.09, y + 0.05, 0], [0.018, 0.045, 0.045], [0, 1, 0], 0, 5);
    for (const side of [-1, 1]) {
        const bit: Vec3 = [0.59, y - 0.005, turned * 0.07 + side * 0.045];
        const neck: Vec3 = [0.34, y + 0.06, side * 0.1];
        mesh.tube('gold', bit, neck, 0.004, 3);
        mesh.tube('gold', neck, [0.1, y + 0.07, side * 0.02], 0.004, 3);
        stud(mesh, 'gold', bit, 0.022);
        mesh.tube('gold', [0, y - 0.05, side * 0.16], [0.01, y - 0.3, side * 0.18], 0.004, 3);
        thinRing(mesh, 'gold', [0.01, y - 0.33, side * 0.18], 0.03, 'z');
    }
};
