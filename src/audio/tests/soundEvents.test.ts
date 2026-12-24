import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { PassingSounds } from '../soundEvents';

/** A panner that is at once where it is told to go. */
class StillPanner {
    readonly positionX;
    readonly positionY;
    readonly positionZ;
    constructor(
        readonly context: BaseAudioContext,
        at: { positionX: number; positionY: number; positionZ: number },
    ) {
        const parameter = (value: number) => ({
            value,
            setTargetAtTime(target: number) {
                this.value = target;
            },
        });
        this.positionX = parameter(at.positionX);
        this.positionY = parameter(at.positionY);
        this.positionZ = parameter(at.positionZ);
    }
}

describe('sounds that come once from somewhere', () => {
    beforeEach(() => vi.stubGlobal('PannerNode', StillPanner));
    afterEach(() => vi.unstubAllGlobals());

    test('keep their place in the world as the head turns, until they are over', () => {
        const context = { currentTime: 0 };
        const sounds = new PassingSounds(context as BaseAudioContext);
        sounds.face(0.4);
        const phone = sounds.place(Math.PI / 2, 0, 5);
        expect(phone.positionX.value).toBeCloseTo(1);

        // A quarter turn to the right, and it rings straight ahead.
        sounds.face(0.4 - Math.PI / 2);
        expect(phone.positionX.value).toBeCloseTo(0);
        expect(phone.positionZ.value).toBeCloseTo(-1);

        // Half a turn from there, and it is behind.
        sounds.face(0.4 + Math.PI / 2);
        expect(phone.positionZ.value).toBeCloseTo(1);

        context.currentTime = 6;
        sounds.face(0);
        expect(phone.positionZ.value).toBeCloseTo(1);
    });
});
