/** Bytes a block takes in every format the game packs textures in. */
export const blockBytes = 16;

/** Writes the bits of one block after another into `blocks`, which start out empty, the lowest bit of a number first. */
export class BlockBits {
    private start = 0;
    private bit = 0;

    constructor(private readonly blocks: Uint8Array) {}

    /** Goes to the start of the block that lies at byte `start`. */
    begin(start: number): this {
        this.start = start * 8;
        this.bit = 0;
        return this;
    }

    /** Writes the lowest `count` bits of `value`. */
    put(value: number, count: number): this {
        for (let done = 0; done < count; ) {
            const at = this.start + this.bit + done;
            const taken = Math.min(count - done, 8 - (at & 7));
            this.blocks[at >> 3] |= ((value >> done) & ((1 << taken) - 1)) << (at & 7);
            done += taken;
        }
        this.bit += count;
        return this;
    }

    /** Goes on writing at bit `bit` of the block. */
    at(bit: number): this {
        this.bit = bit;
        return this;
    }

    /** Lays the bits of `value` from the last of the block backwards, `from` of them being there already. */
    putBackwards(value: number, count: number, from: number): void {
        for (let i = 0; i < count; i++) this.set(blockBytes * 8 - 1 - from - i, (value >> i) & 1);
    }

    private set(bit: number, value: number): void {
        const at = this.start + bit;
        if (value) this.blocks[at >> 3] |= 1 << (at & 7);
    }
}
