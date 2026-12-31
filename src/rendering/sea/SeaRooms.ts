import type { Vector4 } from 'three';
import { drawReach } from '../../design/seaCurrents';
import { noSea, type SharedUniforms } from '../../materials/sharedUniforms';
import { clamp } from '../../shared/math';
import type { ChunkContents, SeaSill } from '../../types/chunk';
import type { ChunkCoordinates } from '../../types/world';
import type { SeaDraining } from '../../world/SeaDraining';
import { slotOf } from '../lightField/LightField';

type Room = Pick<ChunkContents, 'mirrorLevel' | 'holdsSea' | 'current' | 'seaSills'> & {
    coordinates: ChunkCoordinates;
};

/** The pace at which water going out or coming in is as stirred as it gets, in metres a second. */
const stirredAt = 0.4;

/**
 * Tells every shader of the dark water standing in the rooms round the player: how high in each, which way it runs, and what it is
 * doing now (`materials/nodes/seaRooms.ts`).
 */
export class SeaRooms {
    private readonly rooms: Vector4[];
    private version = -1;
    private isAny = false;
    /** Where it falls out of any of them. */
    sills: readonly SeaSill[] = [];

    constructor(private readonly shared: Pick<SharedUniforms, 'u_seaRooms' | 'u_seaIndoors' | 'u_seaDraw'>) {
        this.rooms = shared.u_seaRooms.array as Vector4[];
    }

    /** Whether any dark water stands in the rooms about. */
    get isNear(): boolean {
        return this.isAny;
    }

    /** `version` changes whenever the loaded `chunks` do. */
    update(
        chunks: Iterable<Room>,
        version: number,
        { draws, wet, front }: Pick<SeaDraining, 'draws' | 'wet' | 'front'>,
    ): void {
        if (version !== this.version) this.lay(chunks);
        this.version = version;
        const { u_seaIndoors, u_seaDraw } = this.shared;
        const pace = draws?.pace ?? 0;
        u_seaIndoors.value.set(this.isAny ? 1 : 0, wet, clamp(Math.abs(pace) / stirredAt, 0, 1), front);
        if (draws) u_seaDraw.value.set(draws.to[0], draws.to[1], pace, drawReach);
        else u_seaDraw.value.z = 0;
    }

    private lay(chunks: Iterable<Room>): void {
        this.isAny = false;
        for (const room of this.rooms) room.set(0, 0, -1, noSea);
        const sills: SeaSill[] = [];
        for (const { coordinates, mirrorLevel, holdsSea, current, seaSills = [] } of chunks) {
            sills.push(...seaSills);
            if (mirrorLevel === undefined) continue;

            this.isAny = true;
            const [x, z] = current?.to ?? [0, 0];
            this.rooms[slotOf(coordinates)].set(x, z, holdsSea ? (current?.pace ?? 0) : -1, mirrorLevel);
        }
        this.sills = sills;
    }
}
