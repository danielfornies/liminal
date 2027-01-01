import { type Drawing, firstDrawingFor, OpeningWatch } from '../OpeningWatch';

/** What a browser keeps from one page to the next. */
const browser = () => {
    const kept = new Map<string, string>();
    return {
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => void kept.set(key, value),
        removeItem: (key: string) => void kept.delete(key),
    };
};

const day = 24 * 60 * 60 * 1000;

describe('a dream open on a phone', () => {
    it('is drawn a lighter way after each that was closed in front of the player, and says where it was lost', () => {
        const storage = browser();
        const drawn: Drawing[] = [];
        for (let page = 0; page < 4; page++) {
            const watch = new OpeningWatch(storage, 'webgpu');
            drawn.push(watch.drawing);
            if (page) expect(watch.lost?.stage).toBe('first picture');
            watch.reached('surfaces');
            watch.reached('first picture');
        }
        expect(drawn).toEqual(['webgpu', 'webgl', 'plain', 'plain']);
        expect(new OpeningWatch(storage, 'webgpu').hasLighter).toBe(false);
    });

    it('is not taken for lost when it was left or put out of sight, unless it comes back', () => {
        const storage = browser();
        const watch = new OpeningWatch(storage, 'webgl');
        watch.reached('walking');
        watch.left();
        expect(new OpeningWatch(storage, 'webgl')).toMatchObject({ drawing: 'webgl', lost: undefined });

        watch.returned();
        expect(new OpeningWatch(storage, 'webgl').drawing).toBe('plain');
    });

    it('stays lost through the reload that follows, once the picture went first', () => {
        const storage = browser();
        const watch = new OpeningWatch(storage, 'webgpu');
        watch.reached('card');
        watch.lose('destroyed');
        watch.left();
        expect(new OpeningWatch(storage, 'webgpu').lost).toEqual({ drawing: 'webgpu', stage: 'card, destroyed' });
    });

    it('goes on being drawn the lighter way for a month, and as the URL asks where it asks', () => {
        const storage = browser();
        new OpeningWatch(storage, 'webgl', undefined, 0).reached('card');
        expect(new OpeningWatch(storage, 'webgl', undefined, day).drawing).toBe('plain');
        expect(new OpeningWatch(storage, 'webgl', undefined, 2 * day).drawing).toBe('plain');
        expect(new OpeningWatch(storage, 'webgl', 'webgpu', 2 * day).drawing).toBe('webgpu');
        expect(new OpeningWatch(storage, 'webgl', undefined, 40 * day).drawing).toBe('webgl');
    });

    it('is drawn from the next one on as the player asks, and more lightly again once one drawn so is lost', () => {
        const storage = browser();
        new OpeningWatch(storage, 'webgpu').reached('card');
        const watch = new OpeningWatch(storage, 'webgpu');
        watch.choose('webgpu');
        expect(watch.drawing).toBe('webgl');
        expect(watch.begin()).toBe('webgpu');
        watch.reached('card');
        expect(new OpeningWatch(storage, 'webgpu').drawing).toBe('webgl');
    });

    it('opens whatever the browser has kept', () => {
        const storage = browser();
        storage.setItem('liminal.opening', '{not');
        storage.setItem('liminal.drawing', '{"drawing":"oils","until":9e99}');
        expect(new OpeningWatch(storage, 'webgl')).toMatchObject({ drawing: 'webgl', lost: undefined });
    });
});

describe('a dream open on a computer', () => {
    const steady = (storage: ReturnType<typeof browser>, asked?: Drawing) =>
        new OpeningWatch(storage, 'webgpu', asked, 0, true);

    it('is told of once its picture is lost, and the next drawn the same way', () => {
        const storage = browser();
        const watch = steady(storage);
        expect(watch.hasLighter).toBe(false);
        watch.reached('ready');
        watch.lose('hung');
        watch.left();
        expect(steady(storage)).toMatchObject({
            drawing: 'webgpu',
            lost: { drawing: 'webgpu', stage: 'ready, hung' },
        });
        expect(steady(storage)).toMatchObject({ drawing: 'webgpu', lost: undefined });
    });
});

it('first draws the lightest way where a browser says it has little memory, or will not say', () => {
    expect([undefined, 2, 4, 8].map(firstDrawingFor)).toEqual(['plain', 'plain', 'webgl', 'webgpu']);
});
