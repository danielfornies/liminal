import type { Vector4 } from 'three';
import { seaCarries } from '../../materials/nodes/seaRooms';
import { noSea, type SharedUniforms } from '../../materials/sharedUniforms';
import { clamp } from '../../shared/math';
import type { ChunkContents, SeaSill } from '../../types/chunk';
import type { ChunkCoordinates } from '../../types/world';
import type { SeaDraining } from '../../world/SeaDraining';
import { slotOf } from '../lightField/LightField';

type Room = Pick<ChunkContents, 'mirrorLevel' | 'holdsSea' | 'current' | 'seaSills'> & {
    coordinates: ChunkCoordinates;
};

type SeaUniforms = Pick<
    SharedUniforms,
    'u_time' | 'u_seaRooms' | 'u_seaIndoors' | 'u_seaDraw' | 'u_seaDrawRooms' | 'u_seaDrawn'
>;

/** The pace at which water going out or coming in is as stirred as it gets, in metres a second. */
const stirredAt = 0.3;

/**
 * Tells every shader of the dark water standing in the rooms round the player: how high in each, which way it runs, and what it is
 * doing now (`materials/nodes/seaRooms.ts`).
 */
export class SeaRooms {
    private readonly rooms: Vector4[];
    private version = -1;
    private isAny = false;
    /** The time it was last told, in seconds. */
    private time = 0;
    /** Where it falls out of any of them. */
    sills: readonly SeaSill[] = [];

    constructor(private readonly shared: SeaUniforms) {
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
        const { u_seaIndoors, u_seaDraw, u_seaDrawRooms } = this.shared;
        const pace = draws?.pace ?? 0;
        u_seaIndoors.value.set(this.isAny ? 1 : 0, wet, clamp(Math.abs(pace) / stirredAt, 0, 1), front);
        if (draws) {
            const { to, felt, within } = draws;
            u_seaDraw.value.set(to[0], to[1], pace, felt);
            u_seaDrawRooms.value.set(...within[0], ...within[1]);
        } else u_seaDraw.value.z = 0;
        this.carry(pace);
    }

    /** Adds up how far the sea has drawn along what lies on it, afresh for each round of that (`carriedPattern`). */
    private carry(pace: number): void {
        const { u_time, u_seaDrawn } = this.shared;
        const { value: time } = u_time;
        const { broad, fine } = seaCarries;
        const drawn = [broad, broad, fine, fine].map((carried, index) => {
            const round = (at: number) => Math.floor(at / carried + (index % 2) / 2);
            const isAfresh = round(time) !== round(this.time);
            return isAfresh ? 0 : u_seaDrawn.value.getComponent(index) + pace * (time - this.time);
        });
        this.time = time;
        u_seaDrawn.value.fromArray(drawn);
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
