import { isRecord } from '../shared/objects';
import { paceConfig, sharpnessFrom } from './FramePace';

const sharpnessKey = 'liminal.sharpness';

/** Milliseconds a picture that came late once is not tried again for. */
const cautiousFor = 7 * 24 * 60 * 60 * 1000;

type Kept = { sharpness: number; most?: number; until?: number };

const isKept = (value: unknown): value is Kept =>
    isRecord(value) && paceConfig.sharpness.some((sharpness) => sharpness === value.sharpness);

/**
 * How sharp a picture this machine keeps up with, from one dream to the next (see `FramePace`). One that came late is made
 * smaller for good. One that never did is made a step sharper for the next dream, up to `most`, unless that came late lately.
 */
export class KeptSharpness {
    private kept: Kept;

    constructor(
        private readonly storage: Pick<Storage, 'getItem' | 'setItem'>,
        private readonly most: number,
        private readonly now: () => number = Date.now,
    ) {
        this.kept = this.read();
    }

    /** The share of the preset's resolution to draw the next dream at. */
    get value(): number {
        return Math.min(this.kept.sharpness, this.most);
    }

    /** Hears that the machine keeps up with `sharpness`: only just, or with time to spare. */
    keepsUp(sharpness: number, hasTimeToSpare: boolean): void {
        if (!hasTimeToSpare) {
            this.keep({ sharpness, most: sharpness, until: this.now() + cautiousFor });
            return;
        }

        const { most, until = 0 } = this.kept;
        const isCautious = most !== undefined && this.now() < until;
        const sharper = Math.min(sharpnessFrom(sharpness, 1), this.most);
        if (sharper > sharpness && !(isCautious && sharper > most)) this.keep({ sharpness: sharper });
    }

    /**
     * Gives up every step up, since the machine let go of a dream: a larger picture takes more memory. Where no
     * lighter way to draw is left, the picture is as small as it goes.
     */
    fallBack(hasLighter: boolean): void {
        const sharpness = hasLighter ? Math.min(this.value, 1) : Math.min(...paceConfig.sharpness);
        this.keep({ sharpness, most: sharpness, until: this.now() + cautiousFor });
    }

    private keep(kept: Kept): void {
        this.kept = kept;
        try {
            this.storage.setItem(sharpnessKey, JSON.stringify(kept));
        } catch {
            // A browser that keeps nothing finds its pace again each visit.
        }
    }

    private read(): Kept {
        try {
            const kept: unknown = JSON.parse(this.storage.getItem(sharpnessKey) ?? 'null');
            return isKept(kept) ? kept : { sharpness: 1 };
        } catch {
            return { sharpness: 1 };
        }
    }
}
