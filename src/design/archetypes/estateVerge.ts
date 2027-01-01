import type { ChunkContext } from '../../construction/ChunkContext';
import { addBladeTuft, addGrassTuft } from '../../construction/props/groundCover';
import { addWireFence } from '../../construction/props/railwayProps';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { streetSections } from '../hillEstate';
import type { AxisFrame } from './recipes';

/** What grows between a street of the estate on the hill and the railway beside it (`estateRailway.ts`), and the fence behind it. */

const { pavements } = streetSections.street;

/** How far in from the edge of the room the fence of the railway stands. */
export const fenceInset = 0.25;

/** The grass and the weeds of a strip nobody mows, most of it straw by June: `thick` tufts to the square metre. */
export const growWeeds = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2, thick: number): void => {
    const { random } = context;
    const area = (along[1] - along[0]) * Math.max(0, across[1] - across[0]);
    for (let tuft = Math.round(area * thick); tuft > 0; tuft--) {
        const spot = frame.point(random.range(...along), random.range(...across));
        if (!context.isClear(rectAround(spot, 0.1))) continue;

        const kind = random.weighted({ straw: 3.4, blades: 1.2, oats: 6.5, weeds: 2.4 });
        if (kind === 'oats') addGrassTuft(context, random, spot, random.range(0.45, 0.95), 'dryTuft');
        else if (kind === 'weeds') addGrassTuft(context, random, spot, random.range(0.4, 0.85), 'grassTuft');
        else addBladeTuft(context, random, spot, random.range(0.35, 0.95), kind === 'straw');
    }
};

/**
 * What has come up in the cracks of a street nobody walks down: along the foot of a garden wall, at `walls`, and where the
 * gutter meets the kerb, at `kerbs`, a tuft here and there and a few close together. All of it is blades of the gardens' own long
 * grass, so that it is drawn along with that.
 */
export const growInCracks = (
    context: ChunkContext,
    frame: AxisFrame,
    { walls, kerbs, raised }: { walls: readonly number[]; kerbs: readonly number[]; raised: number },
): void => {
    const { worldSeed, coordinates } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'cracks'));
    for (const [lines, height, patches] of [
        [walls, raised, 5],
        [kerbs, 0.016, 3],
    ] as const)
        for (const across of lines)
            for (let patch = random.integer(2, patches); patch > 0; patch--) {
                const from = random.range(0.3, context.size - 1.3);
                for (let tuft = random.integer(1, 5); tuft > 0; tuft--) {
                    const spot = frame.point(from + random.next() ** 2, across + random.range(-0.03, 0.03));
                    const tall = random.range(0.07, 0.2);
                    addBladeTuft(context, random, spot, tall, random.chance(0.6), height);
                }
            }
};

/** The strip between a street and the railway beside it, where a garden would be: weeds, and a fence of wire at the back of them. */
export const layVerge = (context: ChunkContext, frame: AxisFrame, towards: 1 | -1): void => {
    const { size } = context;
    const back = towards === 1 ? fenceInset : size - fenceInset;
    addWireFence(context, frame.point(0, back), frame.point(size, back));
    const strip: Vec2 = towards === 1 ? [back + 0.05, pavements[0][0] - 0.1] : [pavements[1][1] + 0.1, back - 0.05];
    growWeeds(context, frame, [0, size], strip, 3.2);
};
