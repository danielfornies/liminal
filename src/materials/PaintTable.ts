import { type Color, DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import { attribute, int, ivec2, textureLoad, varying } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { nodeOf } from './nodes/nodeOf';

/** The attribute that names each corner's row in the table. */
export const paintAttribute = 'paint';

/** Rows side by side in the texture, and in all: several times what every chunk in reach has at once. */
const across = 64;
const rows = 4096;
/** Each row is two texels: a colour with a number beside it, then two more numbers. */
const texels = 2;

/** What a row says. `extra` is a surface's metalness, or how far glowing air fades with the day; `grime` is a surface's. */
export type Paint = { color: Color; extra: number; roughness: number; grime: number };

/**
 * The colours of everything drawn with a shared paint (see `paintKindOf`), a row each, in a small texture that the
 * vertices read. A lamp blinks by a change to its row, so any number of lamps blink in one draw.
 */
export class PaintTable {
    private readonly data = new Float32Array(rows * texels * 4);
    private readonly texture = new DataTexture(this.data, across * texels, rows / across, RGBAFormat, FloatType);
    private readonly free: number[] = [];
    private used = 0;

    constructor() {
        this.texture.minFilter = NearestFilter;
        this.texture.magFilter = NearestFilter;
        this.texture.needsUpdate = true;
    }

    /** Takes a row for `paint`. */
    take(paint: Paint): number {
        const row = this.free.pop() ?? this.used++;
        if (row >= rows) throw new Error(`Only ${rows} paints can be drawn at once`);
        this.data[row * texels * 4 + 3] = paint.extra;
        this.data[row * texels * 4 + 4] = paint.roughness;
        this.data[row * texels * 4 + 5] = paint.grime;
        this.recolor(row, paint.color);
        this.texture.needsUpdate = true;
        return row;
    }

    /** Changes a row's colour. */
    recolor(row: number, color: Color): void {
        const at = row * texels * 4;
        const { data } = this;
        const [r, g, b] = [Math.fround(color.r), Math.fround(color.g), Math.fround(color.b)];
        if (data[at] === r && data[at + 1] === g && data[at + 2] === b) return;

        data[at] = r;
        data[at + 1] = g;
        data[at + 2] = b;
        this.texture.needsUpdate = true;
    }

    /** Gives a row back, for another to take. */
    release(row: number): void {
        this.free.push(row);
    }

    dispose(): void {
        this.texture.dispose();
    }

    /** The row of the corner being drawn, read once a vertex. */
    read(): { color: Node<'vec3'> } & Record<'extra' | 'roughness' | 'grime', Node<'float'>> {
        const row = int(nodeOf<'float'>(attribute(paintAttribute, 'float'), 'The paint').add(0.5));
        const texel = (offset: number) =>
            varying(textureLoad(this.texture, ivec2(row.mod(across).mul(texels).add(offset), row.div(across))));
        const first = nodeOf<'vec4'>(texel(0), 'The colour of a paint');
        const second = nodeOf<'vec4'>(texel(1), 'The gloss and the grime of a paint');
        return { color: first.rgb, extra: first.a, roughness: second.r, grime: second.g };
    }
}
