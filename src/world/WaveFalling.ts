import { greatWaveConfig } from '../design/greatWave';
import { type Quake, quakeAt } from '../design/quake';
import type { MetTheWave } from '../design/washedUp';
import {
    advanceWaveFall,
    crestThrown,
    heartbeatsUnder,
    spentWaterAt,
    type UnderTheWave,
    type WaveFall,
    type WhiteWater,
    waveFallConfig,
    waveHanging,
    waveRun,
    whiteWaterAt,
} from '../design/waveFall';
import { clamp, dampFactor, lerp, smoothstep } from '../shared/math';

export type WaveFallingHooks = {
    /** It goes over whoever is out of its reach, for so many seconds. */
    pass: (seconds: number) => void;
    /** Its crest comes down over whoever is not, strikes them, and once they have been under it long enough it has them, however they met it. */
    breaks: () => void;
    strikes: () => void;
    take: (met: MetTheWave) => void;
    /** It is gone, and never hangs over a shore of this dream again. */
    gone: () => void;
};

/** The great wave, as it comes in over the last shore of a creepy dream (`design/waveFall.ts`). */
export class WaveFalling {
    private fall: WaveFall;
    /** How far off it hung before it set out, in metres. */
    hungAway: number = greatWaveConfig.stances[2].away;
    /** Whether its crest will come down on them, from 0 where they are out of its reach to 1: it lands short of whoever gets away. */
    private within = 1;
    /** How long they have watched it come and how long they sat, in seconds, and how far inland they stood as it set out and stand now, in metres. */
    private met: MetTheWave = { watched: 0, seated: 0, from: 0, to: 0 };

    constructor(
        isOver: boolean,
        private readonly hooks: WaveFallingHooks,
    ) {
        this.fall = isOver ? { ...waveHanging(), state: 'over', come: 1 } : waveHanging();
    }

    /** How far it has come since it set out, from 0 to 1. */
    get come(): number {
        return this.fall.come;
    }

    /** How far off it stands now, in metres. */
    get away(): number {
        const { over } = waveFallConfig;
        return lerp(this.hungAway, over.away, waveRun(this.fall.come));
    }

    /** How far it has come in over the shore, from 0 as near as it ever hangs to 1, as that is seen from the beach. */
    get overShore(): number {
        const { over } = waveFallConfig;
        const nearest = greatWaveConfig.stances[greatWaveConfig.stances.length - 1].away;
        return this.fall.come === 0 ? 0 : clamp(Math.log(nearest / this.away) / Math.log(nearest / over.away), 0, 1);
    }

    /** How long ago it set out, in seconds; 0 while it hangs there. */
    get since(): number {
        const { comes, breaks } = waveFallConfig;
        const { state, come, seconds } = this.fall;
        if (state === 'hangs') return 0;
        if (state === 'comes') return come * comes;

        return comes + seconds + (state === 'under' || state === 'over' ? breaks : 0);
    }

    get isOver(): boolean {
        return this.fall.state === 'over';
    }

    /** Whether it lands before someone who is out of its reach. */
    get isPassing(): boolean {
        return this.fall.state === 'passes';
    }

    /** Whether it is on its way in, or over them already. */
    get isComing(): boolean {
        return this.fall.state !== 'hangs' && this.fall.state !== 'over';
    }

    /** How far its crest has come down over them, from 0 where it hangs out over the beach to 1, shut. */
    get closes(): number {
        const { state } = this.fall;
        const { from, closed } = waveFallConfig.begins;
        if (state === 'under') return 1;
        if (state === 'comes') return closed * smoothstep(from, 1, this.overShore);

        // Before someone out of its reach it comes apart where it stands, behind the splash of its landing.
        if (state === 'passes') return closed;

        return state === 'breaks' ? lerp(closed, 1, this.broken) : 0;
    }

    /** How far through its breaking it is, from 0 to 1. */
    get broken(): number {
        const { breaks, throws } = waveFallConfig;
        const { state, seconds } = this.fall;
        if (state === 'under') return 1;

        return state === 'breaks' || state === 'passes'
            ? Math.min(1, seconds / (state === 'breaks' ? breaks : throws.spent))
            : 0;
    }

    /** How far its crest has been thrown over, from 0 to 1 where it lands. */
    get thrown(): number {
        const { closed } = waveFallConfig.begins;
        return this.broken > 0 ? lerp(closed, 1, crestThrown(this.broken)) : this.closes;
    }

    /** Where its crest comes down, in metres inland of them, or out to sea of them below 0. */
    get lands(): number {
        const { over, shut, throws } = waveFallConfig;
        const face = this.isPassing ? this.away : lerp(this.away, shut.away, this.broken);
        return lerp(-over.away * throws.short, throws.ahead - face, smoothstep(0, 1, this.within));
    }

    /** The fronts of white water there are, and how far off, those from where they stood as it landed if they are out of its reach. */
    get whiteWater(): { [front in 'foot' | 'burst' | 'splash']?: WhiteWater } {
        const { state, seconds, come } = this.fall;
        if (state === 'breaks') return whiteWaterAt(this.broken);
        if (state === 'passes') return spentWaterAt(seconds);
        if (state !== 'comes') return {};

        const { foot } = waveFallConfig.white;
        return { foot: { away: this.away * foot.off, high: foot.from * smoothstep(0.86, 1, come) } };
    }

    /** How deep the sea it drew out stands round them once it is back, in metres. */
    get deep(): number {
        const { deep, spent } = waveFallConfig.floods;
        return this.isPassing ? spent : deep;
    }

    /** Whether it is about to strike: all of it is quiet then. */
    get isQuiet(): boolean {
        const { breaks, quiet } = waveFallConfig;
        return this.fall.state === 'breaks' && this.fall.seconds > breaks - quiet;
    }

    /** How long they have been under it, in seconds; none before. */
    get underFor(): number | undefined {
        return this.fall.state === 'under' ? this.fall.seconds : undefined;
    }

    /** How hard their heart beats this moment while they are under it, from 0 to 1. */
    get pulse(): number {
        const now = this.underFor ?? 0;
        const since = now - (heartbeatsUnder.findLast((beat) => beat <= now) ?? Number.NEGATIVE_INFINITY);
        return Math.exp(-since * 5);
    }

    /** What is left to see by, from 1 down to nearly nothing. */
    get light(): number {
        const [over, shut] = waveFallConfig.gloom;
        const { state } = this.fall;
        if (state === 'passes') return lerp(over, 1, smoothstep(0.25, 0.85, this.fall.seconds / waveFallConfig.passes));
        if (state !== 'comes' && state !== 'breaks') return 1;

        return state === 'comes'
            ? lerp(1, over, smoothstep(0.25, 0.95, this.fall.come))
            : lerp(over, shut, this.broken ** 5);
    }

    /** How well the lamps round them burn, from 0 to 1: they fail as it goes over, and come back by fits. */
    get power(): number {
        if (this.fall.state === 'breaks') return Math.sin(this.fall.seconds * 23) > this.broken * 2.4 - 1 ? 1 : 0;
        if (this.fall.state !== 'passes') return 1;

        const through = this.fall.seconds / waveFallConfig.passes;
        const flicker = Math.sin(this.fall.seconds * 31) * Math.sin(this.fall.seconds * 7.3) > 0.2 ? 0.5 : 0;
        return through < 0.72
            ? 0.06 + flicker * 0.3 * through
            : Math.min(1, lerp(0.2, 1, (through - 0.72) / 0.28) + flicker);
    }

    /** How far the dark closes in from the edges of the view, from 0 to 1. */
    get dread(): number {
        const { state, come } = this.fall;
        if (state === 'comes') return 0.26 * come;
        if (state === 'breaks') return lerp(0.26, 1, this.broken ** 3);

        return state === 'passes' ? 0.45 * this.weight : 0;
    }

    /** How near it is heard to be, from 0 to 1. */
    get roar(): number {
        const { state, come } = this.fall;
        if (state === 'comes' || state === 'breaks') return come;

        return state === 'passes' ? this.weight : 0;
    }

    /** How hard it lies on whatever they are in, as it goes over: it comes on at once and is long in going. */
    private get weight(): number {
        const through = this.fall.seconds / waveFallConfig.passes;
        return smoothstep(0, 0.12, through) * (1 - smoothstep(0.45, 1, through));
    }

    /** How much of the sea it drew out has come back up the beach, from 0 to 1. */
    get floods(): number {
        const { floods, comes, breaks } = waveFallConfig;
        const { state, come, seconds } = this.fall;
        const before = (1 - floods.from) * comes;
        const since = state === 'comes' ? (come - floods.from) * comes : before + seconds;
        if (state === 'comes' || state === 'breaks')
            return clamp(since / (before + floods.until * breaks), 0, 1) ** 0.8;

        const { within, stands } = waveFallConfig.white.reaches;
        if (state === 'passes')
            return (
                lerp(before / (before + floods.until * breaks), 1, smoothstep(0, within, seconds)) ** 0.8 *
                (1 - smoothstep(within + stands, waveFallConfig.passes, seconds))
            );

        return state === 'under' ? 1 : 0;
    }

    /** How much of the water off its crest falls on them, from 0 to 1. */
    get pours(): number {
        return this.fall.state === 'breaks' ? smoothstep(...waveFallConfig.pours, this.broken) : 0;
    }

    /** How hard the ground shakes, from 0 to 1. */
    get shaking(): number {
        const { throws, breaks, quakes } = waveFallConfig;
        const { from, over, lands } = quakes;
        const { state, come } = this.fall;
        if (state === 'breaks') {
            const since = (this.broken - throws.at) * breaks;
            const landing = since < 0 ? 0 : Math.exp(-since * 1.1);
            return lerp(lerp(over, lands, this.broken ** 2), lands, landing);
        }

        const passing = state === 'passes' ? this.weight * lands : 0;
        return state === 'comes' ? over * smoothstep(from, 1, come) ** 1.5 : passing;
    }

    /** What it does to the ground, `seconds` into the dream. */
    shakes(seconds: number): Quake {
        return quakeAt(seconds, this.shaking);
    }

    update(under: UnderTheWave): void {
        const { state } = this.fall;
        this.fall = advanceWaveFall(this.fall, under);
        if (state === 'comes')
            this.within += ((under.isExposed ? 1 : 0) - this.within) * dampFactor(1.6, under.deltaSeconds);
        const now = this.fall.state;
        if (state === 'comes') {
            this.met.watched += under.isFaced ? under.deltaSeconds : 0;
            this.met.seated += under.isSeated ? under.deltaSeconds : 0;
        }
        if (state === 'comes' || state === 'breaks') this.met.to = under.inland;
        if (now === state) return;

        if (now === 'comes') this.met = { watched: 0, seated: 0, from: under.inland, to: under.inland };

        if (now === 'breaks') this.hooks.breaks();
        if (now === 'passes') this.hooks.pass(waveFallConfig.passes);
        if (now === 'under') this.hooks.strikes();
        if (now === 'over' && state === 'under')
            this.hooks.take({
                ...this.met,
                watched: this.met.watched / waveFallConfig.comes,
                seated: this.met.seated / waveFallConfig.comes,
            });
        else if (now === 'over') this.hooks.gone();
    }
}
