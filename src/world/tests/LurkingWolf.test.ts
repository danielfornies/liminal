import { looksIn, lurkingConfig, lurkingEyes } from '../../design/lurkingWolf';
import type { Lair } from '../../types/chunk';
import type { Vec3 } from '../../types/geometry';
import { type LurkingLook, LurkingWolf } from '../LurkingWolf';

const frame = 1 / 30;

/** A tunnel in a level bank, its mouth at the origin and looking out along +z. */
const lair: Lair = {
    lies: [0, 0, -4.7],
    mouth: [0, 0, 0],
    outward: [0, 1],
    half: 0.9,
    roof: 1.5,
    dead: { feet: [-0.75, 0, 2.1], turn: 1.9 },
    wakes: [0.95, 0, 2.7],
    dark: { middle: [0, -4], outward: [0, 1], across: 3, along: 4, top: 2, rise: 0 },
};

/** Someone standing `out` metres before the mouth, looking at the wolf's eyes or away from them. */
const someone = (out: number, { aside = 0, eyeHeight = 1.62, looks = true } = {}) => {
    const eye: Vec3 = [aside, eyeHeight, out];
    const eyes = lurkingEyes(lair);
    const to: Vec3 = [eyes[0] - eye[0], eyes[1] - eye[1], eyes[2] - eye[2]];
    const far = Math.hypot(...to) * (looks ? 1 : -1);
    const along: Vec3 = [to[0] / far, to[1] / far, to[2] / far];
    return { feet: [aside, 0, out] as Vec3, eyeHeight, look: { eye, along } };
};

const setUp = (memory: { wolfSlain?: true } = {}) => {
    const log = { shown: 0, slain: 0, mauled: 0, growling: false, looks: [] as LurkingLook[] };
    let isSeen = true;
    const wolf = new LurkingWolf(
        {
            physics: {
                floorAt: () => ({ height: 0, water: false }) as never,
                resolveCircle: (position) => position,
            },
            figure: {
                prepare: () => true,
                show: () => log.shown++,
                hide: () => undefined,
                pose: (look) => log.looks.push(look),
            },
            couldBeSeen: () => isSeen,
            growl: (from) => {
                log.growling = from !== undefined;
            },
            maul: () => log.mauled++,
            slain: () => log.slain++,
        },
        memory,
    );
    const play = (seconds: number, player: ReturnType<typeof someone>) => {
        for (let step = 0; step < seconds / frame; step++)
            wolf.update({ key: 'a', lair }, { deltaSeconds: frame, ...player });
        return log.looks[log.looks.length - 1];
    };
    return { wolf, log, memory, play, unseen: () => (isSeen = false) };
};

describe('looking into the tunnel', () => {
    it('takes standing before the mouth and looking in', () => {
        expect(looksIn(lair, someone(4).look)).toBe(true);
        expect(looksIn(lair, someone(4, { looks: false }).look)).toBe(false);
    });

    it('takes seeing in under the bank: not from afar, from the side, or upright right before it', () => {
        expect(looksIn(lair, someone(lurkingConfig.looksIn.within + 1).look)).toBe(false);
        expect(looksIn(lair, someone(4, { aside: 5 }).look)).toBe(false);
        expect(looksIn(lair, someone(0.5).look)).toBe(false);
        expect(looksIn(lair, someone(0.5, { eyeHeight: 0.98 }).look)).toBe(true);
    });
});

describe('the wolf in the tunnel', () => {
    const { opens, looks } = lurkingConfig.wakes;

    it('lies in the dark, its eyes shut, until someone looks in', () => {
        const { wolf, log, play } = setUp();
        expect(play(20, someone(4, { looks: false })).lids).toBe(0);
        expect(log.growling).toBe(false);
        expect(wolf.now).toBeUndefined();
    });

    it('opens its eyes and looks back before it comes', () => {
        const { wolf, play } = setUp();
        const looking = play(opens + 0.2, someone(4));
        expect(looking.lids).toBeCloseTo(1);
        expect(looking.standing.feet).toEqual(lair.lies);
        expect(wolf.now).toBeUndefined();
        play(looks + 0.3, someone(4));
        expect(wolf.now?.hunt.state).toBe('hunting');
    });

    it('crawls out on its belly and stands up outside', () => {
        const { log, play } = setUp();
        play(12, someone(9.5, { looks: false }));
        play(0.1, someone(6));
        play(7.5, someone(14));
        const under = log.looks.filter(({ standing, lids }) => lids === 1 && standing.feet[2] < 0);
        expect(under.every(({ pose }) => pose.low === 1)).toBe(true);
        expect(log.looks.some(({ standing, pose }) => standing.feet[2] > 1 && pose.low === 0)).toBe(true);
    });

    it('has whoever looked in, whatever they do, and lies dead beside them when they come round', () => {
        const { wolf, log, memory, play } = setUp();
        play(0.1, someone(5));
        for (let out = 5; out < 40 && !log.slain; out += 2.05 * frame) play(frame, someone(out, { looks: false }));
        expect(log.mauled).toBe(1);
        expect(log.slain).toBe(1);
        expect(memory.wolfSlain).toBe(true);
        const dead = play(1, someone(3));
        expect(dead).toMatchObject({ burning: 0, standing: { feet: lair.dead.feet, roll: 1 } });
        expect(wolf.now).toBeUndefined();
        expect(wolf.colliders().length).toBeGreaterThan(0);
        expect(log.slain).toBe(1);
    });

    it('is still dead in a world come back to', () => {
        const { log, play } = setUp({ wolfSlain: true });
        expect(play(10, someone(4)).standing.feet).toEqual(lair.dead.feet);
        expect(log.mauled).toBe(0);
    });

    it('goes back into its hole where it cannot get at them, once nobody sees', () => {
        const { wolf, play, unseen } = setUp();
        play(opens + looks + 1, someone(5));
        unseen();
        // Set down out of its reach.
        expect(play(frame, someone(60, { looks: false })).standing.feet).toEqual(lair.lies);
        expect(wolf.now).toBeUndefined();
    });
});
