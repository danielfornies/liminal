import type { BuiltChunk } from '../construction/buildChunk';
import { dampFactor } from '../shared/math';
import { rectContains } from '../shared/rect';
import type { Refuge } from '../types/chunk';
import type { Vec2 } from '../types/geometry';

/** How a cabin keeps the weather out: how fast it is felt, a second, and how much a door standing wide lets back in. */
const shelterConfig = { settles: 1.6, throughDoor: 0.45 } as const;

/** How far off, in metres, what stands inside a refuge is still drawn: with its door shut, and with it open. */
const indoorsConfig = { shut: 14, open: 48, ajar: 0.3 } as const;

type Sheltering = Pick<BuiltChunk, 'refuges' | 'indoors'>;

/**
 * Shows what stands in the refuges of `chunks` only where it can be seen from `position`. `openness` is how far open
 * the door with a key stands. Returns whether anything came or went.
 */
export const showIndoors = (
    chunks: Iterable<Sheltering>,
    [x, z]: Vec2,
    openness: (door: string) => number,
): boolean => {
    let changed = false;
    for (const { refuges, indoors } of chunks) {
        if (!indoors.length) continue;

        const isSeen = refuges.some(({ rect, door }) => {
            const away = Math.hypot(Math.max(rect.x0 - x, 0, x - rect.x1), Math.max(rect.z0 - z, 0, z - rect.z1));
            const isOpen = !door || openness(door) > indoorsConfig.ajar;
            return away < (isOpen ? indoorsConfig.open : indoorsConfig.shut);
        });
        for (const mesh of indoors) {
            changed ||= mesh.visible !== isSeen;
            mesh.visible = isSeen;
        }
    }
    return changed;
};

/** The refuge someone stands in, with their feet at height `feet`, if any. */
export const refugeAround = (refuges: Iterable<Refuge>, position: Vec2, feet: number): Refuge | undefined => {
    for (const refuge of refuges)
        if (feet >= refuge.heights[0] && feet < refuge.heights[1] && rectContains(refuge.rect, position)) return refuge;
    return undefined;
};

/** How far the player is out of the weather in a cabin or a hut, from 0 to 1, felt a moment after they step in. */
export class Shelter {
    amount = 0;
    /** Whether they stand in one now, where nothing uneasy may begin. */
    within = false;

    /** `openness` is how far open the door with a key stands, from 0 to 1. */
    update(
        deltaSeconds: number,
        { position, feet }: { position: Vec2; feet: number },
        refuges: Iterable<Refuge>,
        openness: (door: string) => number,
    ): void {
        const refuge = refugeAround(refuges, position, feet);
        this.within = refuge !== undefined;
        const open = refuge?.door ? openness(refuge.door) : 0;
        const target = refuge ? 1 - open * shelterConfig.throughDoor : 0;
        this.amount += (target - this.amount) * dampFactor(shelterConfig.settles, deltaSeconds);
        if (this.amount < 1e-3 && !refuge) this.amount = 0;
    }
}
