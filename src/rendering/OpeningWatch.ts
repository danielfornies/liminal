import { isRecord } from '../shared/objects';

/**
 * The ways the picture can be drawn, the lightest last: on WebGPU where the browser has it, on WebGL 2, or on WebGL 2 with
 * everything as small as it goes (`plain` in `quality.ts`).
 */
export const drawings = ['webgpu', 'webgl', 'plain'] as const;
export type Drawing = (typeof drawings)[number];

export const isDrawing = (value: unknown): value is Drawing => drawings.some((drawing) => drawing === value);

/**
 * How a phone or a tablet is first drawn to, by the gigabytes of memory its browser says it has. A picture on WebGPU takes
 * the most, and one that will not say may close the page at a few hundred megabytes: it starts where the least is asked, and
 * the player may ask for more (`PictureSettings.engine`).
 */
export const firstDrawingFor = (memory: number | undefined): Drawing => {
    if (memory === undefined || memory < 4) return 'plain';

    return memory < 8 ? 'webgl' : 'webgpu';
};

/** A dream open in front of the player: how it is drawn, and how far it has come. */
type Opening = { drawing: Drawing; stage: string };

const openingKey = 'liminal.opening';
const drawingKey = 'liminal.drawing';

/** Milliseconds a phone goes on being drawn to the lighter way it needed, before the first is tried again. */
const keptFor = 30 * 24 * 60 * 60 * 1000;

const isOpening = (value: unknown): value is Opening =>
    isRecord(value) && isDrawing(value.drawing) && typeof value.stage === 'string';

const lighterThan = (drawing: Drawing): Drawing =>
    drawings[Math.min(drawings.indexOf(drawing) + 1, drawings.length - 1)];

/**
 * Remembers a dream while it is open in front of the player, so that one the browser takes away is noticed: a phone short
 * of memory closes the page, or the process that draws for it, without a word to either. Whatever is still written down
 * when the page next opens ended that way, and the next dream is drawn a lighter way, for a month.
 *
 * A computer has the memory for a dream, and may lose its graphics card for want of time or for reasons of its own. It
 * `isSteady`: the loss is told, and the next dream drawn the same way.
 *
 * A page put out of sight is written off as it goes, since a phone may close it there for reasons of its own.
 */
export class OpeningWatch {
    drawing: Drawing;
    /** How the player has asked for the next dream to be drawn, until it opens. */
    private chosen?: Drawing;
    /** The dream that was taken away before this page opened, if one was. */
    readonly lost?: Opening;
    private stage?: string;
    private isLost = false;

    /**
     * @param first How this kind of machine is drawn to unless it has lost a dream that way.
     * @param asked How the URL asks to be drawn to, whatever was lost.
     */
    constructor(
        private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
        first: Drawing,
        asked?: Drawing,
        now = Date.now(),
        private readonly isSteady = false,
    ) {
        const lost = this.read(openingKey);
        this.lost = isOpening(lost) ? lost : undefined;
        storage.removeItem(openingKey);
        const kept = this.read(drawingKey);
        const isKept = isRecord(kept) && isDrawing(kept.drawing) && now < Number(kept.until);
        const needed = this.lost ? this.after(this.lost.drawing) : isKept ? (kept.drawing as Drawing) : first;
        if (this.lost && !isSteady)
            storage.setItem(drawingKey, JSON.stringify({ drawing: needed, until: now + keptFor }));
        this.drawing = asked ?? needed;
    }

    /** Whether there is a lighter way left to draw. */
    get hasLighter(): boolean {
        return this.drawing !== this.after(this.drawing);
    }

    /** Draws the next dream as the player asks, even where one drawn that way was lost before. */
    choose(drawing: Drawing): void {
        this.storage.removeItem(drawingKey);
        this.chosen = drawing;
    }

    /** How the dream about to open is drawn. */
    begin(): Drawing {
        this.drawing = this.chosen ?? this.drawing;
        this.chosen = undefined;
        return this.drawing;
    }

    /** Notes how far the dream in front of the player has come. */
    reached(stage: string): void {
        this.stage = stage;
        this.write();
    }

    /** Notes that the dream is no longer in front of the player, through no fault of the machine's. */
    left(): void {
        if (!this.isLost) this.storage.removeItem(openingKey);
    }

    /** Notes that it is in front of them again. */
    returned(): void {
        this.write();
    }

    /** Notes that the picture is gone while the page is still here to say so, for `reason`. */
    lose(reason: string): void {
        this.stage = `${this.stage ?? 'opening'}, ${reason}`;
        this.write();
        this.isLost = true;
    }

    /** How the next dream is drawn once one drawn to `drawing` is lost. */
    private after(drawing: Drawing): Drawing {
        return this.isSteady ? drawing : lighterThan(drawing);
    }

    private write(): void {
        if (this.stage === undefined || this.isLost) return;

        const opening: Opening = { drawing: this.drawing, stage: this.stage };
        this.storage.setItem(openingKey, JSON.stringify(opening));
    }

    private read(key: string): unknown {
        try {
            return JSON.parse(this.storage.getItem(key) ?? 'null');
        } catch {
            return null;
        }
    }
}
