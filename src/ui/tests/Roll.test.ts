import { Roll, rolling } from '../Roll';

/** A view 500 px high over 1,100 px of words, and the frames it is drawn in, 50 a second. */
const rolled = (isHeld = () => false) => {
    const view = { scrollTop: 0, scrollHeight: 1100, clientHeight: 500 };
    const ended = vi.fn();
    let frames: FrameRequestCallback[] = [];
    let now = 0;
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
    vi.stubGlobal('cancelAnimationFrame', () => {
        frames = [];
    });
    const roll = new Roll(view, isHeld, ended);
    roll.start();
    const play = (seconds: number) => {
        for (let frame = 0; frame < seconds * 50; frame++) {
            const due = frames;
            frames = [];
            now += 20;
            for (const draw of due) draw(now);
        }
    };
    return { view, ended, roll, play };
};

describe('the rolling credits', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    test('rest at first, then roll to their end, and say so once it has been read', () => {
        const { view, ended, play } = rolled();
        play(rolling.before - 0.1);
        expect(view.scrollTop).toBe(0);
        play(1.1);
        expect(view.scrollTop).toBeGreaterThan(rolling.speed * 0.9);
        play(600 / rolling.speed);
        expect(view.scrollTop).toBeCloseTo(600);
        expect(ended).not.toHaveBeenCalled();
        play(rolling.atEnd + 1);
        expect(ended).toHaveBeenCalledTimes(1);
    });

    test('wait for whoever scrolls them, and roll on from there', () => {
        const { view, play } = rolled();
        play(rolling.before + 1);
        view.scrollTop = 300;
        play(rolling.afterTouch - 0.1);
        expect(view.scrollTop).toBe(300);
        play(1);
        expect(view.scrollTop).toBeGreaterThan(300);
    });

    test('stay where they are while held, and once stopped', () => {
        let isHeld = true;
        const { view, roll, play } = rolled(() => isHeld);
        play(10);
        expect(view.scrollTop).toBe(0);
        isHeld = false;
        play(5);
        const reached = view.scrollTop;
        expect(reached).toBeGreaterThan(0);
        roll.stop();
        play(5);
        expect(view.scrollTop).toBe(reached);
    });
});
