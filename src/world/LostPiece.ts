import type { DreamerPiece } from '../construction/props/dreamer/pieces';
import type { DreamerState } from '../construction/props/dreamer/slips';
import { pieceLost, rememberAnswer, stateFound, statueConfig, timesAnswered } from '../design/dreamerStatue';
import { distanceBetween } from '../shared/geometry';
import type { Vec3 } from '../types/geometry';
import type { Standing, StatueMemory } from '../types/statue';

/** What a lost piece acts through and asks of the world. */
export type LostPieceHooks = {
    /** Has `piece` carved, ready to be laid down without a hitch, or lets go of any where there is none. */
    prepare: (piece: DreamerPiece | undefined) => void;
    isReady: (piece: DreamerPiece) => boolean;
    /** Somewhere in the light on the way on, if a look round finds one. */
    find: () => Standing | undefined;
    /** Whether any of it, lying there, might be seen now, or by turning a little. */
    couldBeSeen: (standing: Standing) => boolean;
    isSeen: (standing: Standing) => boolean;
    arrive: (piece: DreamerPiece, standing: Standing) => void;
    leave: () => void;
};

/** What a lost piece needs to know each frame. */
export type LostPieceState = {
    deltaSeconds: number;
    /** Whether the player is out in the dream and free to move: nothing changes otherwise. */
    active: boolean;
    /** Whether the statue stands somewhere, or something else is going on, so that nothing is laid down now. */
    busy: boolean;
    feet: Vec3;
    moving: boolean;
};

/** A piece on the floor, and what the player has made of it. */
type Find = { standing: Standing; seen: boolean; stayedFor: number; gathered: boolean; hiddenFor: number };

const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low);

/**
 * A piece the statue lost as it broke, come upon on the way on (`statueConfig.pieces`). Stay by it a while, and once
 * nobody looks it is gone, and the statue is found with a step of its breaking mended. Nothing says so.
 */
export class LostPiece {
    private untilNext = between(statueConfig.pieces.after);
    private untilSearch = 0;
    private find?: Find;
    /** How many times the statue had been answered when the last piece was seen: there is one for each time. */
    private seenAfter?: number;

    /** @param trial For trying it out: a piece of a statue so broken, soon and again and again. */
    constructor(
        private readonly memory: StatueMemory,
        private readonly hooks: LostPieceHooks,
        private readonly trial?: DreamerState,
    ) {
        if (trial) this.untilNext = statueConfig.trial.settle;
    }

    /** Where it lies, while it does. */
    get lies(): Standing | undefined {
        return this.find?.standing;
    }

    update(state: LostPieceState): void {
        if (!state.active) return;

        if (this.find) this.watch(this.find, state);
        else this.wait(state);
    }

    /** The piece they may come upon next, if any. */
    private get due(): DreamerPiece | undefined {
        if (this.trial) return pieceLost(this.trial);
        if (this.memory.unburdened || this.seenAfter === timesAnswered(this.memory)) return undefined;

        return pieceLost(stateFound(this.memory));
    }

    private wait({ deltaSeconds, busy }: LostPieceState): void {
        const piece = this.due;
        this.hooks.prepare(piece);
        if (!piece || busy) return;

        this.untilNext -= deltaSeconds;
        this.untilSearch -= deltaSeconds;
        if (this.untilNext > 0 || this.untilSearch > 0 || !this.hooks.isReady(piece)) return;

        this.untilSearch = statueConfig.searchSeconds;
        const standing = this.hooks.find();
        if (!standing || this.hooks.couldBeSeen(standing)) return;

        this.hooks.arrive(piece, standing);
        this.find = { standing, seen: false, stayedFor: 0, gathered: false, hiddenFor: 0 };
    }

    private watch(find: Find, { deltaSeconds, feet: [x, y, z], moving }: LostPieceState): void {
        const { near, still, leaves, lost, after } = statueConfig.pieces;
        const [px, py, pz] = find.standing.feet;
        const distance = distanceBetween([x, z], [px, pz]);
        find.seen ||= this.hooks.isSeen(find.standing);
        const stays = find.seen && !moving && distance < near && Math.abs(y - py) < 0.5;
        find.stayedFor = stays ? find.stayedFor + deltaSeconds : 0;
        if (!find.gathered && find.stayedFor >= still) {
            find.gathered = true;
            rememberAnswer(this.memory, 'gathered', this.memory.pose ?? 'waiting');
        }
        find.hiddenFor = this.hooks.couldBeSeen(find.standing) ? 0 : find.hiddenFor + deltaSeconds;
        if (find.hiddenFor < leaves || !(find.gathered || distance > lost)) return;

        this.hooks.leave();
        this.find = undefined;
        if (find.seen) this.seenAfter = timesAnswered(this.memory);
        this.untilNext = this.trial ? statueConfig.trial.settle : find.seen ? between(after) : 0;
    }
}
