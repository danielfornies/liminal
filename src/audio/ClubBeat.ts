import { hash } from '../shared/random';
import { WorkerPool } from '../shared/WorkerPool';
import { filter, gain } from './soundBeds';
import type { RenderedTrack } from './technoSynth';
import { composeTrack, type TechnoTrack, type TrackPart, technoStyleOf } from './technoTrack';
import type { TrackRequest } from './technoWorker';

/** Where each part stands between the ears, -1 to 1, and whether the track's sweeps open and close it. */
const placing: Record<TrackPart, { pan: number; swept: boolean }> = {
    kick: { pan: 0, swept: false },
    low: { pan: 0, swept: false },
    hat: { pan: 0.18, swept: false },
    backbeat: { pan: -0.08, swept: false },
    percussion: { pan: -0.35, swept: false },
    lead: { pan: 0.22, swept: true },
    chord: { pan: -0.2, swept: true },
    atmosphere: { pan: 0.1, swept: true },
};

/** How the clubs' tracks are played. */
const deckConfig = {
    /** How loud a deck plays into the bed. */
    level: 0.4,
    /** Seconds one track takes to give way to the next, while only its bass is heard. */
    crossfade: 6,
    /** Seconds a part takes to come in or drop out at the turn of a section. */
    cut: 0.02,
    /** A swept part's filter in hertz, shut and open. */
    sweep: [350, 9000] as const,
};

/** A track on its way out or in: its fader, and the loops it stops when it has gone. */
type Deck = { fader: GainNode; sources: AudioBufferSourceNode[] };

/** Lets the page draw a frame between two pieces of work. */
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve));

/**
 * The clubs' DJ: a new track every time the beat comes round (`beatConfig` in `design/nightlifeBeat.ts`), each
 * composed for this session and played by a worker into a loop for each of its parts, which are then brought
 * in and out as the track goes on. Nothing is made until a club is near enough to hear.
 */
export class ClubBeat {
    readonly output: GainNode;
    private readonly worker = new WorkerPool<TrackRequest, RenderedTrack>(
        () => new Worker(new URL('./technoWorker.ts', import.meta.url), { type: 'module' }),
        1,
    );
    private playing?: Deck;
    /** The spell whose track is playing, or being made. */
    private spell?: number;

    constructor(
        private readonly context: BaseAudioContext,
        private readonly seed: number,
    ) {
        this.output = gain(context, deckConfig.level);
    }

    /** Stops the worker for good, for a world left behind. */
    dispose(): void {
        this.worker.terminate();
    }

    /** Sees that the track of `spell` is on, asking for it if it is not. Called every frame a club can be heard. */
    play(spell: number): void {
        if (spell === this.spell) return;

        this.spell = spell;
        void this.change(spell);
    }

    private async change(spell: number): Promise<void> {
        const track = composeTrack(hash(this.seed, 'track', spell), technoStyleOf(this.seed, spell));
        const { barSamples, loops } = await this.worker.run({ track, rate: this.context.sampleRate });
        const buffers: { part: TrackPart; buffer: AudioBuffer }[] = [];
        for (const { part, samples } of loops) {
            await nextTask();
            const buffer = this.context.createBuffer(1, samples.length, this.context.sampleRate);
            buffer.copyToChannel(samples, 0);
            buffers.push({ part, buffer });
        }
        // The beat may have moved on again while this one was being made.
        if (spell !== this.spell) return;

        this.fadeOut();
        this.fadeIn(track, barSamples / this.context.sampleRate, buffers);
    }

    private fadeOut(): void {
        if (!this.playing) return;

        const { fader, sources } = this.playing;
        const now = this.context.currentTime;
        fader.gain.setTargetAtTime(0, now, deckConfig.crossfade / 4);
        for (const source of sources) source.stop(now + deckConfig.crossfade * 1.5);
        sources[0].onended = () => fader.disconnect();
    }

    private fadeIn(
        track: TechnoTrack,
        barSeconds: number,
        buffers: readonly { part: TrackPart; buffer: AudioBuffer }[],
    ): void {
        const { context } = this;
        const start = context.currentTime + 0.1;
        const fader = gain(context, 0);
        fader.gain.setTargetAtTime(1, start, deckConfig.crossfade / 4);
        fader.connect(this.output);
        const sources = buffers.map(({ part, buffer }) => {
            const source = context.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            const panner = context.createStereoPanner();
            panner.pan.value = placing[part].pan;
            const level = gain(context, 0);
            const sweep = filter(context, 'lowpass', 20000, 0.9);
            source.connect(level).connect(sweep).connect(panner).connect(fader);
            this.follow(track, part, { start, barSeconds, level: level.gain, sweep: sweep.frequency });
            source.start(start);
            return source;
        });
        this.playing = { fader, sources };
    }

    /** Writes down the whole of `part`'s comings and goings over the track, to be played out by the audio clock. */
    private follow(
        track: TechnoTrack,
        part: TrackPart,
        {
            start,
            barSeconds,
            level,
            sweep,
        }: { start: number; barSeconds: number; level: AudioParam; sweep: AudioParam },
    ): void {
        const [shut, open] = deckConfig.sweep;
        const hertz = (amount: number) => shut * (open / shut) ** amount;
        let at = start;
        let before = 0;
        for (const { bars, levels, open: opening } of track.sections) {
            const heard = levels[part] ?? 0;
            if (heard !== before) {
                level.setValueAtTime(before, at);
                level.linearRampToValueAtTime(heard, at + deckConfig.cut);
            }
            before = heard;
            if (placing[part].swept) {
                sweep.setValueAtTime(hertz(opening[0]), at);
                sweep.exponentialRampToValueAtTime(hertz(opening[1]), at + bars * barSeconds - 0.01);
            }
            at += bars * barSeconds;
        }
    }
}
