import { abyssConfig } from '../../design/abyss';
import { Abyss, type AbyssPlace } from '../Abyss';

const lip = 271;
const step = 1 / 10;

const watching = () => {
    const heard: string[] = [];
    const calls: number[] = [];
    const abyss = new Abyss({
        call: (far) => {
            heard.push('call');
            calls.push(far);
        },
        click: () => heard.push('click'),
        strike: () => heard.push('strike'),
        take: () => heard.push('take'),
    });
    const play = (seconds: number, place: Partial<AbyssPlace>) => {
        for (let left = seconds; left > 0; left -= step)
            abyss.update(step, { lip, out: undefined, under: 0, pushes: false, follows: false, ...place });
    };
    return { abyss, heard, calls, play };
};

describe('what waits in the abyss', () => {
    test('is never heard on dry land, and only from far off up the slope', () => {
        const { heard, calls, play } = watching();
        play(300, {});
        play(300, { out: abyssConfig.heard.from - 5 });
        expect(heard).toEqual([]);
        play(300, { out: 120 });
        expect(new Set(heard)).toEqual(new Set(['call']));
        expect(Math.min(...calls)).toBeGreaterThan(0.5);
    });

    test('falls silent before it comes for someone at the lip', () => {
        const { abyss, heard, calls, play } = watching();
        play(abyssConfig.comes[1] + abyssConfig.strikes + 1, { out: lip - 5 });
        expect(heard.slice(-3)).toEqual(['click', 'strike', 'take']);
        expect(Math.max(...calls)).toBeCloseTo(0);
        expect(abyss.hasLetGo).toBe(false);
        expect(abyss.power).toBe(0);
    });

    test('lets the player go once it has left them on the shore', () => {
        const { abyss, play } = watching();
        play(abyssConfig.insists + 1, { out: lip - 5, pushes: true });
        expect(abyss.hasLetGo).toBe(true);
        expect(abyss.mayTake).toBe(true);
        play(abyssConfig.falls[1] + abyssConfig.strikes + 1, { out: lip + 20, under: 60 });
        expect(abyss.now.state).toBe('taken');
        abyss.letGo();
        expect(abyss.now.state).toBe('away');
        expect(abyss.hasLetGo).toBe(false);
        expect(abyss.power).toBe(1);
        expect(abyss.dread).toBe(0);
    });
});
