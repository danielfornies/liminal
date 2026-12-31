import { build } from '../../construction/tests/archetypeChecks';
import { buildWalkGraph, flood, isEntered, openingCells } from '../../construction/walkGraph';
import { fromMouth, looksIn, lurkingConfig, lurkingEyes, lyingAt } from '../../design/lurkingWolf';
import { worldConfig } from '../../design/worldConfig';
import type { Lair } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type LurkingLook, LurkingWolf } from '../LurkingWolf';
import { WorldLayout } from '../WorldLayout';
import { longestStep, WorldPhysics } from '../WorldPhysics';
import { emptySave } from '../worldSave';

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

const setUp = (memory: { wolfSlain?: true } = {}, within = lair) => {
    const log = {
        shown: 0,
        readied: 0,
        slain: 0,
        mauled: 0,
        growls: [] as (number | undefined)[],
        looks: [] as LurkingLook[],
    };
    let isSeen = true;
    const wolf = new LurkingWolf(
        {
            physics: {
                floorAt: () => ({ height: 0, water: false }) as never,
                drawnFloorAt: () => 0,
                resolveCircle: (position) => position,
            },
            figure: {
                prepare: () => true,
                show: () => log.shown++,
                hide: () => undefined,
                pose: (look) => log.looks.push(look),
            },
            couldBeSeen: () => isSeen,
            readyVoice: () => log.readied++,
            growl: (from) => log.growls.push(from?.effort),
            maul: () => log.mauled++,
            slain: () => log.slain++,
        },
        memory,
    );
    const play = (seconds: number, player: ReturnType<typeof someone>) => {
        for (let step = 0; step < seconds / frame; step++)
            wolf.update({ key: 'a', lair: within }, { deltaSeconds: frame, ...player });
        return log.looks[log.looks.length - 1];
    };
    return { wolf, log, memory, play, unseen: () => (isSeen = false) };
};

describe('looking into the tunnel', () => {
    it('takes standing right before the mouth and facing it', () => {
        expect(looksIn(lair, someone(1.8).look)).toBe(true);
        expect(looksIn(lair, someone(1.8, { looks: false }).look)).toBe(false);
    });

    it('takes seeing in under the bank: not from a few steps off, from the side, or upright right against it', () => {
        expect(looksIn(lair, someone(lurkingConfig.looksIn.within + 0.5).look)).toBe(false);
        expect(looksIn(lair, someone(1.8, { aside: 2.5 }).look)).toBe(false);
        expect(looksIn(lair, someone(0.5).look)).toBe(false);
        expect(looksIn(lair, someone(0.5, { eyeHeight: 0.98 }).look)).toBe(true);
        expect(looksIn(lair, someone(-0.8, { eyeHeight: 0.98 }).look)).toBe(true);
    });
});

describe('walking up to the tunnel', () => {
    /** How far out of the mouth someone is first seen who walks straight at it from five metres off, looking level. */
    const seenAt = (seed: number, { bodyHeight, eyeHeight }: { bodyHeight: number; eyeHeight: number }) => {
        const layout = new WorldLayout(seed, emptySave(), { zone: 'swamp', archetype: 'wolfTunnel' });
        const room = build(layout.commitInfo({ x: 0, z: 0 })).contents();
        const physics = new WorldPhysics({ around: () => [room], chunkAt: () => room });
        if (!room.lair) throw new Error(`seed ${seed} has no tunnel`);

        const { mouth, outward } = room.lair;
        const start: Vec2 = [mouth[0] + outward[0] * 5, mouth[2] + outward[1] * 5];
        let feet: Vec3 = [start[0], physics.floorAt(start).height, start[1]];
        for (let step = 0; step < 8 / longestStep; step++) {
            const eye: Vec3 = [feet[0], feet[1] + eyeHeight, feet[2]];
            if (looksIn(room.lair, { eye, along: [-outward[0], 0, -outward[1]] }))
                return fromMouth(room.lair, feet).out;

            const to: Vec2 = [feet[0] - outward[0] * longestStep, feet[2] - outward[1] * longestStep];
            const [x, z] = physics.walkCircle(feet, to, 0.3, bodyHeight);
            feet = [x, physics.floorAt([x, z], feet[1]).height, z];
        }
        return undefined;
    };

    it('wakes the wolf right before the hole, upright or crouched', () => {
        for (const seed of [7, 3, 12, 5])
            for (const body of [{ bodyHeight: worldConfig.bodyHeight, eyeHeight: 1.62 }, worldConfig.crouch]) {
                const out = seenAt(seed, body);
                expect(out, `seed ${seed}`).toBeGreaterThan(1.5);
                expect(out, `seed ${seed}`).toBeLessThanOrEqual(lurkingConfig.looksIn.within);
            }
    });
});

describe('the way past the dead wolf', () => {
    it('is as open as it was, from every way in to the way out', () => {
        for (const seed of [7, 3, 12, 5, 1, 2]) {
            const layout = new WorldLayout(seed, emptySave(), { zone: 'swamp', archetype: 'wolfTunnel' });
            const context = build(layout.commitInfo({ x: 0, z: 0 }));
            const { lair } = context.contents();
            if (!lair) throw new Error(`seed ${seed} has no tunnel`);

            const { wolf, play } = setUp({ wolfSlain: true }, lair);
            play(1, someone(3));
            const [body] = wolf.colliders();
            if (body?.shape !== 'segment') throw new Error("it lies in nobody's way");

            // Nobody going straight in comes within a step of it.
            const { mouth, outward } = lair;
            const asideOf = ([x, z]: Vec2) =>
                Math.abs(fromMouth({ mouth, outward }, [x, 0, z]).aside) - body.radius - lair.half;
            expect(Math.min(asideOf(body.from), asideOf(body.to)), `seed ${seed}`).toBeGreaterThan(0.4);
            context.addSegmentCollider(body.from, body.to, body.radius);
            const graph = buildWalkGraph(context);
            const [first, ...others] = openingCells(context, graph);
            const reached = flood(graph, first.cells);
            for (const { side, cells } of others)
                expect(isEntered(graph, reached, cells), `seed ${seed}, ${side}`).toBe(true);
        }
    });
});

describe('the wolf in the tunnel', () => {
    const { opens, stares, stalks, flares, burns, growls } = lurkingConfig.wakes;

    it('lies in the dark, its eyes shut and its voice ready, until someone comes close and looks in', () => {
        const { wolf, log, play } = setUp();
        expect(play(20, someone(1.8, { looks: false })).lids).toBe(0);
        expect(play(20, someone(4)).lids).toBe(0);
        expect(log.growls).toEqual([]);
        expect(log.readied).toBeGreaterThan(0);
        expect(wolf.isAwake).toBe(false);
        expect(wolf.now).toBeUndefined();
    });

    it('kindles its eyes, growls louder and louder, and stares a good while before it creeps on and comes', () => {
        const { wolf, log, play } = setUp();
        const kindled = play(opens + 0.1, someone(1.8));
        expect(kindled.lids).toBeCloseTo(1);
        expect(kindled.burning).toBeGreaterThan(flares * 0.7);
        expect(kindled.looming).toBe(1);
        expect(wolf.isAwake).toBe(true);
        expect(log.growls.length).toBeGreaterThan(opens / frame - 2);
        const staring = play(stares - 0.2, someone(1.8));
        expect(staring.burning).toBeLessThan(burns * 1.1);
        expect(staring.standing.feet).toEqual(lyingAt(lair));
        const looking = play(stalks - 0.1, someone(1.8));
        expect(looking.standing.feet[2]).toBeGreaterThan(lyingAt(lair)[2] + 0.5);
        expect(looking.standing.feet[2]).toBeLessThan(-2);
        expect(wolf.now).toBeUndefined();
        const efforts = log.growls.map((effort) => effort ?? 0);
        expect(efforts[0]).toBeCloseTo(growls[0], 1);
        for (let index = 1; index < efforts.length; index++)
            expect(efforts[index]).toBeGreaterThanOrEqual(efforts[index - 1]);
        play(0.6, someone(1.8));
        expect(wolf.now?.hunt.state).toBe('hunting');
    });

    it('lets whoever is startled step back, and comes at once for whoever makes off', () => {
        const { wolf, play } = setUp();
        play(opens + 0.1, someone(1.8));
        play(1, someone(4));
        expect(wolf.now).toBeUndefined();
        play(0.1, someone(lurkingConfig.wakes.flees + 0.2));
        expect(wolf.now?.hunt.state).toBe('hunting');
    });

    it('shows its eyes even to whoever is upon it before it wakes', () => {
        const { wolf, play } = setUp();
        const seen = play(opens - 0.1, someone(-0.8, { eyeHeight: 0.98, looks: false }));
        expect(seen.lids).toBeGreaterThan(0.5);
        expect(wolf.now).toBeUndefined();
    });

    it('crawls out on its belly and stands up outside', () => {
        const { log, play } = setUp();
        play(12, someone(9.5, { looks: false }));
        play(0.1, someone(1.8));
        play(9, someone(14));
        const under = log.looks.filter(({ standing, lids }) => lids === 1 && standing.feet[2] < 0);
        expect(under.every(({ pose }) => pose.low === 1)).toBe(true);
        expect(log.looks.some(({ standing, pose }) => standing.feet[2] > 1 && pose.low === 0)).toBe(true);
    });

    it('has whoever looked in, whatever they do, and lies dead beside them when they come round', () => {
        const { wolf, log, memory, play } = setUp();
        play(0.1, someone(2));
        for (let out = 2; out < 40 && !log.slain; out += 2.05 * frame) play(frame, someone(out, { looks: false }));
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
        play(opens + stares + stalks + 1, someone(2));
        unseen();
        // Set down out of its reach.
        expect(play(frame, someone(60, { looks: false })).standing.feet).toEqual(lyingAt(lair));
        expect(wolf.now).toBeUndefined();
    });
});
