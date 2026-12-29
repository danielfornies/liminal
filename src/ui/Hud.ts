import type { DreamerState } from '../construction/props/dreamer/slips';
import { archetypes } from '../design/archetypes';
import { dreamerConfig, fleeingOf, leaningOf, strangeningOf, tintOf } from '../design/dreamer';
import { moodOf } from '../design/moods';
import { type Dream, dreamName } from '../design/presets';
import { type LearntReactions, learntOdds } from '../design/reactions';
import { typedEntries } from '../shared/objects';
import type { Dreamer, Motif } from '../types/dreamer';
import type { MoodTint } from '../types/moods';
import type { StatueMemory } from '../types/statue';
import type { WeatherState } from '../types/weather';
import type { ChunkCoordinates, ChunkRecord } from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import { element } from './dom';

export type HudState = {
    zone: ZoneDefinition;
    coordinates: ChunkCoordinates;
    record: ChunkRecord;
    seed: number;
    dream: Dream;
    weather: WeatherState;
    architect: boolean;
    dreamer: Dreamer;
    reactions: LearntReactions;
    statue: StatueMemory & { standing: boolean; found: DreamerState };
};

/** How many of `items` have `answer`, as `"<count> <answer>"`. */
const tally = (items: { answer: string }[], answer: string): string =>
    `${items.filter((item) => item.answer === answer).length} ${answer}`;

/** The largest of `amounts`, at most `count` of them, as `"<key> <amount>"` with `digits` places. */
const largest = (amounts: Partial<Record<string, number>>, count: number, digits: number, unit = ''): string =>
    Object.entries(amounts)
        .filter(([, amount = 0]) => amount > 0)
        .sort(([, a = 0], [, b = 0]) => b - a)
        .slice(0, count)
        .map(([key, amount = 0]) => `${key} ${amount.toFixed(digits)}${unit}`)
        .join(', ') || 'nothing';

/** How a place is turned: its tint, its odds of an oddity and the tone whose oddities come up more. */
const turning = ({ tint, stranger, held, returns, fear }: Turning): string =>
    [
        tint ? `tint ${tint.mood} ${tint.share.toFixed(2)}` : 'no tint',
        `oddities ×${(stranger ?? 1).toFixed(2)}`,
        ...(held ? [`more ${held}`] : []),
        ...(returns ? [`back: ${motifName(returns)}`] : []),
        ...(fear ? [`fear returned from ${fear}`] : []),
    ].join(' · ');

/** How the dream turns a place, as its record keeps it. */
type Turning = { tint?: MoodTint; stranger?: number; held?: string; returns?: Motif; fear?: string };

/** A motif in a word or two. */
const motifName = (motif: Motif): string => {
    switch (motif.kind) {
        case 'painting':
            return `painting of ${motif.subject}`;
        case 'animal':
            return motif.species;
        default:
            return motif.id;
    }
};

/**
 * What the dream makes of how it is walked, for architect mode: where it leans and how hard, how it turns
 * the places ahead and the one underfoot, and what it remembers.
 */
const dreamerLines = (dreamer: Dreamer, record: ChunkRecord): string[] => {
    const leaning = leaningOf(dreamer);
    const { odds, held } = strangeningOf(dreamer);
    const total = Object.values(leaning.moods).reduce((sum: number, weight = 0) => sum + weight, 0) || 1;
    const shares = Object.fromEntries(
        Object.entries(leaning.moods).map(([mood, weight = 0]) => [mood, (100 * weight) / total]),
    );
    const strength = (100 * leaning.strength) / dreamerConfig.most;
    return [
        `dream leans ${largest(shares, 3, 0, '%')} · as hard as ${strength.toFixed(0)}% of the most`,
        `ahead: ${turning({ tint: tintOf(leaning), stranger: odds, held })}`,
        `here: ${turning(record)}`,
        `knocks ${tally(dreamer.knocks, 'opened')}, ${tally(dreamer.knocks, 'passed')} · ways ${tally(dreamer.ways, 'strayed')}, ${tally(dreamer.ways, 'kept')} · fleeing ${fleeingOf(dreamer)}`,
        `looked ${largest(dreamer.looked, 3, 0, 's')} · ran ${dreamer.rushing.toFixed(0)}s · still ${dreamer.lingering.toFixed(0)}s`,
        `stared at ${
            dreamer.stared
                .slice(0, 3)
                .map(({ motif, seconds }) => `${motifName(motif)} ${seconds.toFixed(0)}s`)
                .join(', ') || 'nothing'
        }`,
    ];
};

/** What the dream has learnt of each kind of uneasy moment: its odds, and how it was met. */
const reactionsLine = (reactions: LearntReactions): string =>
    `uneasy moments: ${
        typedEntries(reactions)
            .map(([kind, met = {}]) => `${kind} ×${learntOdds(met).toFixed(2)} (${largest(met, 4, 1)})`)
            .join(', ') || 'nothing learnt'
    }`;

/** What the statue makes of the dreamer: how often it was found, how near it has come, and how they last took it. */
const statueLine = ({
    behind,
    ahead,
    warned,
    taken,
    retraced,
    wentFirst,
    offered,
    unburdened,
    answers,
    nearness,
    last,
    found: { wear = 0, split = 0, gone = 0, mended },
    standing,
}: HudState['statue']): string =>
    `statue ${standing ? 'stands' : 'away'} · found ${behind} behind, ${ahead} ahead${warned ? ', once before the dark' : ''}${taken ? ', taken by the dark' : ''}${answers?.joined ? ', joined on its bench' : ''}${retraced ? ', where they stood' : ''}${wentFirst ? ', at a door' : ''}${offered ? `, its hand out${answers?.held ? ' and taken' : ''}` : ''}${unburdened ? ', a last time' : ''} · nearness ${nearness} · worn ${Math.round(wear * 3)}/3, split ${split}/2, gone ${gone}/2${mended ? ', mended' : ''} · ${last ?? 'not met'}`;

/**
 * Silent while playing; in architect mode, the zone in the dreamer's voice, and beneath it in type where you
 * stand, what the generator put there, and what the dream makes of how it is walked.
 */
export class Hud {
    private readonly root = element('div', { className: 'hud' });
    private lastText = '';

    constructor(parent: HTMLElement) {
        parent.append(this.root);
    }

    update({ zone, coordinates, record, seed, dream, weather, architect, dreamer, reactions, statue }: HudState): void {
        const lines = architect
            ? [
                  zone.label,
                  `chunk ${coordinates.x}, ${coordinates.z} · ${archetypes[record.archetype].label} · variant ${record.variant}`,
                  `${moodOf(record)}${record.hold ? `, hold ${record.hold.toFixed(2)}` : ''} · ${weather}`,
                  `${dreamName(dream)} · seed ${seed}`,
                  ...dreamerLines(dreamer, record),
                  reactionsLine(reactions),
                  statueLine(statue),
              ]
            : [];
        const text = lines.join('\n');
        if (text === this.lastText) return;

        this.lastText = text;
        const [place, ...details] = lines;
        this.root.replaceChildren(
            ...(place ? [element('div', { className: 'place', text: place })] : []),
            ...details.map((line) => element('div', { text: line })),
        );
    }
}
