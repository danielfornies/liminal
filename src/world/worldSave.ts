import { dreamerPoses } from '../construction/props/dreamer/poses';
import { isArchetypeId } from '../design/archetypes';
import { curatedWorld } from '../design/curated';
import { homecomings } from '../design/dreamerStatue';
import { parseSteps, readStep } from '../design/dreamSteps';
import { drownedMost } from '../design/drowned';
import { floodConfig } from '../design/floods';
import { hallwayConfig } from '../design/hallways';
import { type DreamtStretch, hallwaysFrom, isJourneyEdition, type JourneyEdition } from '../design/journey';
import { type OnceOnlyRoom, onceOnlyRooms } from '../design/onceOnly';
import {
    curatedDream,
    type Dream,
    type DreamStep,
    defaultDream,
    defaultPreset,
    dreamKey,
    isPresetId,
    type PresetId,
    presetDream,
} from '../design/presets';
import { type LearntReactions, reactions } from '../design/reactions';
import { isMotif } from '../design/returning';
import { type UneaseKind, uneaseKinds } from '../design/unease';
import type { WaveAnswer } from '../design/waveAnswer';
import { type FamilyId, regionConfig } from '../design/worldConfig';
import { isRecord, typedKeys } from '../shared/objects';
import { hash } from '../shared/random';
import type { SkySlide } from '../types/chunk';
import {
    type DreamEcho,
    type Dreamer,
    type Knock,
    knockAnswers,
    paces,
    type Slept,
    seaKeepsakes,
    type Tone,
    tones,
    type Way,
    wayAnswers,
} from '../types/dreamer';
import type { Vec3 } from '../types/geometry';
import { highWaters } from '../types/highWater';
import { isMood, type Mood, type MoodTint } from '../types/moods';
import { type StatueMemory, statueAnswers } from '../types/statue';
import {
    type ChunkCoordinates,
    type ChunkRecord,
    type Dip,
    type EdgeShape,
    edgeKinds,
    type Seep,
    type Side,
    sides,
    turnings,
    type WorldPlan,
    type ZoneId,
    zoneIds,
} from '../types/world';

/** A step in the height of the band's built floors, from a point along it on (see `WorldSave.rises`). */
export type Rise = {
    along: number;
    by: number;
    /** Where the stretch over the clouds it lifts begins, if it lifts one: the whole of it moves at once. */
    aloft?: number;
    /** Set where it eases a step of the lanes over the clouds: it lifts them only from that step on, not the whole stretch. */
    step?: true;
};

/**
 * The room a lock on the bed of the sea lets out into, or a lift goes down to: a chunk outside the band, and the side of it that `opens` onto a
 * room of the walk.
 */
export type LockRoom = { room: ChunkCoordinates; opens: Side };

/** The room a way up out of the metro goes down to: by a lift, or by an emergency stair where it says so. */
export type WayUp = LockRoom & { by?: 'stair' };

/** The way out of a cove along the bed: the chunks of the sea it leads from and to. */
export type WayOut = { shore: ChunkCoordinates; bed: ChunkCoordinates };

/** Everything decided about a world so far. Together with the seed, it rebuilds the world exactly. */
export type WorldSave = {
    chunks: Record<string, ChunkRecord>;
    edges: Record<string, EdgeShape>;
    player?: { position: Vec3; yaw: number };
    /** The chunk holding the way out, chosen the first time the world is played. */
    exit?: ChunkCoordinates;
    /**
     * The last room of the dream, where the hallway to the exit opens (`design/hallways.ts`): the hallway runs
     * straight from it to the exit. Worlds whose exit stands in a room of its own have none.
     */
    exitFrom?: ChunkCoordinates;
    /**
     * The edition of the journey rules the exit was chosen by (see `journeyEditions`): the world is a band
     * of places walled off from what lies beyond, as long as that edition lays it. Worlds whose exit was
     * chosen before there were journeys have none, and no bounds.
     */
    journey?: JourneyEdition;
    /**
     * Where planning the journey met a cliff no room could climb, every built floor of the band from `along`
     * on (in chunks from the bedroom) was moved `by` metres, so the place ahead starts at the height of the
     * room before it.
     */
    rises?: Rise[];
    /** The level of the sea in each bay of the coast, by its place along the walk, once any of it was built. */
    seas?: Record<string, number>;
    /** How far along the walk the one way down to each cove of the coast is, by its bay's place there, settled with its sea. */
    waysDown?: Record<string, number>;
    /** The mood of each bay of the coast, by its place along the walk, once anyone has been near it (`bayMood`). */
    bayMoods?: Record<string, Mood>;
    /** How the last shore answered the way the dream was walked, settled with its mood; none where it did not. */
    waveAnswer?: WaveAnswer;
    /** How far along the walk, in chunks, the line the sea has left on the walls begins (`design/highWater.ts`), once a room has it. */
    highWaterFrom?: number;
    /** How near the great wave has come, from 0 to 1 (`design/greatWave.ts`): it never draws back. */
    wave?: number;
    /** Set once it has come in and gone over (`design/waveFall.ts`): there is only the sea after that. */
    waveOver?: true;
    /** Set as it comes down on the last shore: that beach is strewn with what it had with it. */
    struck?: true;
    /** Where on the bed of the sea it left them, facing `yaw`, until they have climbed ashore: whatever takes them down there brings them back to it. */
    washedUp?: { position: Vec3; yaw: number };
    /** Set where it took them, rather than going over them out of its reach: it stands deeper in the rooms past the shore (`design/washedUp.ts`). */
    waveTook?: true;
    /** The lamps that lead up the slope from where it left them, from the chunk nearest the `shore` to that of the `bed`. */
    lampsHome?: WayOut;
    /** Set in a dream begun after the wave broke over the last, in saves that were: the sea stands in all of it (`design/sunkenDream.ts`). */
    sunken?: true;
    /** How far the sea standing in its rooms has been let out by the doors answered, in metres (`design/draining.ts`). */
    drained?: number;
    /** Where each lock on the bed of the sea lets out, by the chunk of the sea it stands in, settled as that is built. */
    locks?: Record<string, LockRoom>;
    /**
     * Where each way up out of the metro goes down to, by the chunk of open country its hut stands in: an emergency stair
     * (`design/escapeStair.ts`), or a lift in the worlds that settled one (`design/deepLift.ts`).
     */
    lifts?: Record<string, WayUp>;
    /**
     * The other way out of each cove, by its bay's place along the walk: from the chunk of its `shore` below the way down to
     * the lock on its `bed`; null where none leads on ahead.
     */
    waysOut?: Record<string, WayOut | null>;
    /** Where each room a world holds but once stands (`design/onceOnly.ts`), settled as the walk first nears its place. */
    once?: Partial<Record<OnceOnlyRoom, ChunkCoordinates>>;
    /** The slide out of the sky to each room at its foot, by that room's key; null where the way down is by the stair alone. */
    slides?: Record<string, SkySlide | null>;
    /**
     * The stretches of the band after the first, in order, as the dreamer chose each on nearing it (see
     * `dreamtJourney.ts`): only in a world whose journey is chosen as walked, and only so far as it has been.
     */
    stretches?: DreamtStretch[];
    /** The kind of dream the world is (see `presets.ts`), chosen when it was made; worlds without one drift. */
    preset?: PresetId;
    /** The places of a custom dream, in order, which the world is laid by in place of any preset. */
    steps?: DreamStep[];
    /** The edition of the curated world's plan the world was laid by (`planVersion`): only in the curated world. */
    curated?: number;
    /** Time spent walking this world, in seconds. */
    playSeconds?: number;
    /** When the exit was first reached: after how long, and how many places had been walked through. */
    escaped?: { seconds: number; places: number };
    /**
     * Whether, home through the exit, the player has slept and woken. Until they have, it is night in the house, and its
     * front door is locked.
     */
    awake?: boolean;
    /** Set once the player, awake, has gone out into the morning: the game is over for good. */
    wentOut?: true;
    /**
     * The chunks and edges reshaped in architect mode, by key, apart from those the rules decided as the
     * world was walked: what a plan patch of the curated world carries (`planPatch` in `curatedPlan.ts`).
     * They are forgotten when the plan changes, since the plan then lays the world again.
     */
    edits?: { chunks: string[]; edges: string[] };
    /** Doors someone moved, by key: how open each was left, from 0 (shut) to 1 (open). */
    doors?: Record<string, number>;
    /**
     * Which of the two rooms each door between rooms opens into, by the key of its edge, in the edge's order
     * (see `chunksOfEdge`): settled as the first of the two is built. A door hung before this was kept has none,
     * and hangs as it always did.
     */
    opensInto?: Record<string, 0 | 1>;
    /** The rooms of the tunnels that dip under water (`design/dips.ts`), by key: a whole run settled as the first of it is built. */
    dips?: Record<string, Dip>;
    /** Doors the dream shut behind someone fleeing and will not let open, by key, until a knocking door is opened. */
    locked?: string[];
    /** The chunks the player has stood in, by key: all the map shows. */
    discovered?: string[];
    /** How many times each kind of uneasy moment has played in this world, for those that may only play so often. */
    unease?: Partial<Record<UneaseKind, number>>;
    /** How the player met each kind of uneasy moment lately (see `design/reactions.ts`). */
    reactions?: LearntReactions;
    /** The stone wolves that caught the player and are gone from where they stood, by key (`world/StandingBeasts.ts`). */
    wolvesGone?: string[];
    /** Set once the wolf in the tunnel out of the swamp is dead (`design/lurkingWolf.ts`): it lies where it fell. */
    wolfSlain?: true;
    /** What the statue of the dreamer remembers of how it was met (see `design/dreamerStatue.ts`). */
    statue?: StatueMemory;
    /** What the dream remembers of how it has been walked: doors that knocked, pace, and what held the eye. */
    dreamer?: Dreamer;
    /** What the dream left in the house, made once the player came home through the exit. */
    echo?: DreamEcho;
    /** When the player last left off, in milliseconds since 1970, and the view before them, as a JPEG data URL. */
    left?: { at: number; picture?: string };
};

/**
 * Which edition of a hand-made world's plan a save was laid by. Any change to the plan makes a new one, and a
 * save of an older edition takes the plan's answers again (see `WorldLayout`).
 */
export const planVersion = (plan: WorldPlan): number => hash(JSON.stringify(plan));

/** The moments of the ending a world can be opened at: coming in at night, or waking as someone who took the statue so. */
export const homeMoments = ['night', ...typedKeys(homecomings)] as const;

export type HomeMoment = (typeof homeMoments)[number];

/** A world to look at its ending in, the exit reached and the great wave seen, answering as the statue was taken. */
export const homeSave = (moment: HomeMoment): WorldSave => ({
    ...emptySave(),
    escaped: { seconds: 0, places: 0 },
    wave: 1,
    ...(moment === 'night'
        ? { awake: false }
        : {
              awake: true,
              statue: { ...homecomings[moment] },
              waveAnswer: moment === 'estranged' ? 'fled' : 'faced',
          }),
});

/** A world as exported to a file: its seed and its save. */
export type WorldExport = WorldSave & { seed: number };

export const emptySave = (): WorldSave => ({ chunks: {}, edges: {} });

const worldKeyPrefix = 'liminal.world.';

/** The key a world is kept under. Worlds that drift keep the key they had before there were presets. */
export const worldKey = (seed: number, dream: Dream = defaultDream) =>
    dream.kind === 'preset' && dream.preset === defaultPreset
        ? `${worldKeyPrefix}${seed}`
        : `${worldKeyPrefix}${seed}.${dreamKey(dream)}`;
const lastSeedKey = 'liminal.lastSeed';
/** The dream of the world played last, as its key: a preset's id, `custom:` and its steps, or `curated`. */
const lastPresetKey = 'liminal.lastPreset';

/** The dream a world is laid by, as its save names it: the curated world, its steps, or else its preset. */
export const savedDream = ({ preset, steps, curated }: WorldSave): Dream => {
    if (curated !== undefined) return curatedDream;
    return steps ? { kind: 'custom', steps } : presetDream(preset ?? defaultPreset);
};

/** The dream a key names, or the default where it names none this game knows. */
const dreamOfKey = (key: string | null): Dream => {
    if (key === dreamKey(curatedDream)) return curatedDream;
    if (isPresetId(key)) return presetDream(key);
    const { steps } = parseSteps(key?.startsWith('custom:') ? key.slice('custom:'.length) : '');
    return steps.length ? { kind: 'custom', steps } : defaultDream;
};

const isZoneId = (value: unknown): value is ZoneId => zoneIds.some((zone) => zone === value);

const isFamilyId = (value: unknown): value is FamilyId =>
    typeof value === 'string' && Object.hasOwn(regionConfig.families, value);

const isChunkRecord = (value: unknown): value is ChunkRecord =>
    isRecord(value) &&
    isZoneId(value.zone) &&
    typeof value.archetype === 'string' &&
    isArchetypeId(value.archetype) &&
    typeof value.variant === 'number';

const isSeep = (value: unknown): value is Seep =>
    isRecord(value) &&
    sides.some((side) => side === value.side) &&
    isZoneId(value.from) &&
    (value.finish === undefined || typeof value.finish === 'number') &&
    typeof value.steps === 'number' &&
    value.steps > 0;

const isTint = (value: unknown): value is MoodTint =>
    isRecord(value) && isMood(value.mood) && typeof value.share === 'number' && value.share > 0 && value.share <= 1;

/**
 * A chunk record as saved, less a mood, a strangening, a tone held, a tint, a thing come back, a fear
 * returned, a turning of its statues or a line of the sea this build cannot read, which read as none.
 */
const knownRecord = ({
    mood,
    stranger,
    held,
    tint,
    returns,
    fear,
    onward,
    turned,
    wayIn,
    mingles,
    highWater,
    flood,
    drowned,
    steeped,
    hold,
    ripens,
    shaped,
    seeps,
    ...record
}: ChunkRecord): ChunkRecord => ({
    ...record,
    ...(isMood(mood) ? { mood } : {}),
    ...(typeof stranger === 'number' && Number.isFinite(stranger) && stranger > 0 ? { stranger } : {}),
    ...(tones.some((tone) => tone === held) ? { held } : {}),
    ...(isTint(tint) ? { tint } : {}),
    ...(isMotif(returns) ? { returns } : {}),
    ...(typeof fear === 'string' ? { fear } : {}),
    ...(sides.some((side) => side === onward) ? { onward } : {}),
    ...(turnings.some((turning) => turning === turned) ? { turned } : {}),
    ...(sides.some((side) => side === wayIn) ? { wayIn } : {}),
    ...(mingles === true ? { mingles } : {}),
    ...(highWaters.some((known) => known === highWater) ? { highWater } : {}),
    ...(typeof flood === 'number' && flood > 0 && flood <= floodConfig.depth[1] ? { flood } : {}),
    ...(typeof drowned === 'number' && drowned > 0 && drowned <= drownedMost ? { drowned } : {}),
    ...(steeped === true ? { steeped } : {}),
    ...(typeof hold === 'number' && hold > 0 && hold <= 1 ? { hold } : {}),
    ...(ripens === true ? { ripens } : {}),
    ...(shaped === true ? { shaped } : {}),
    ...(Array.isArray(seeps) ? { seeps: seeps.filter(isSeep) } : {}),
});

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

const isLevel = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** How often each kind of uneasy moment has played, less kinds this build does not know. */
const parseUneaseCounts = (value: unknown): WorldSave['unease'] => {
    const counts = validEntries(value, isCount);
    return Object.fromEntries(uneaseKinds.filter((kind) => kind in counts).map((kind) => [kind, counts[kind]]));
};

const isAmount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** How each kind of uneasy moment was met, less kinds and reactions this build does not know. */
const parseReactions = (value: unknown): WorldSave['reactions'] => {
    if (!isRecord(value)) return undefined;

    return Object.fromEntries(
        uneaseKinds.flatMap((kind) => {
            const met = validEntries(value[kind], isAmount);
            const known = reactions.filter((reaction) => reaction in met);
            return known.length ? [[kind, Object.fromEntries(known.map((reaction) => [reaction, met[reaction]]))]] : [];
        }),
    );
};

const parseAnswers = (value: unknown): StatueMemory['answers'] => {
    const counts = validEntries(value, isCount);
    return Object.fromEntries(
        statueAnswers.filter((answer) => answer in counts).map((answer) => [answer, counts[answer]]),
    );
};

/** What the statue keeps of what was stared at, less a thing this build does not know. */
const parseLooked = ({ at, found }: Record<string, unknown>): StatueMemory['looked'] => ({
    at: Array.isArray(at) ? at.filter(isMotif) : [],
    ...(found === true ? { found } : {}),
});

/** What the statue remembers, less an answer or a pose this build does not know. */
const parseStatue = (value: unknown): StatueMemory | undefined => {
    if (!isRecord(value)) return undefined;

    const countOf = (count: unknown) => (isCount(count) ? count : 0);
    const last = statueAnswers.find((answer) => answer === value.last);
    const pose = dreamerPoses.find((each) => each === value.pose);
    return {
        behind: countOf(value.behind),
        ahead: countOf(value.ahead),
        nearness: countOf(value.nearness),
        ...(last ? { last } : {}),
        ...(pose ? { pose } : {}),
        ...(isRecord(value.answers) ? { answers: parseAnswers(value.answers) } : {}),
        ...(value.warned === true ? { warned: true } : {}),
        ...(value.taken === true ? { taken: true } : {}),
        ...(value.unburdened === true ? { unburdened: true } : {}),
        ...(value.mirrored === true ? { mirrored: true } : {}),
        ...(value.retraced === true ? { retraced: true } : {}),
        ...(value.wentFirst === true ? { wentFirst: true } : {}),
        ...(value.offered === true ? { offered: true } : {}),
        ...(isRecord(value.looked) ? { looked: parseLooked(value.looked) } : {}),
    };
};

const isWay = (value: unknown): value is Way =>
    isRecord(value) && typeof value.entrance === 'string' && wayAnswers.some((answer) => answer === value.answer);

const isKnock = (value: unknown): value is Knock =>
    isRecord(value) && typeof value.door === 'string' && knockAnswers.some((answer) => answer === value.answer);

/** What the dream remembers of how it was walked, less what this build cannot read. */
/** Seconds by tone, keeping only the tones there are. */
const toneSeconds = (value: unknown): Partial<Record<Tone, number>> => {
    const seconds = validEntries(value, isAmount);
    return Object.fromEntries(tones.filter((tone) => tone in seconds).map((tone) => [tone, seconds[tone]]));
};

const parseEcho = (value: unknown): DreamEcho | undefined => {
    if (!isRecord(value) || !Array.isArray(value.tones)) return undefined;

    const knocks = knockAnswers.find((answer) => answer === value.knocks);
    const ways = wayAnswers.find((answer) => answer === value.ways);
    const pace = paces.find((kind) => kind === value.pace);
    const sea = seaKeepsakes.find((keepsake) => keepsake === value.sea);
    const saved: unknown[] = value.tones;
    return {
        tones: saved.flatMap((tone) => tones.find((known) => known === tone) ?? []),
        ...(knocks ? { knocks } : {}),
        ...(ways ? { ways } : {}),
        ...(pace ? { pace } : {}),
        ...(isMotif(value.kept) ? { kept: value.kept } : {}),
        ...(sea ? { sea } : {}),
        ...(value.estranged === true ? { estranged: true } : {}),
        ...(value.estranged === true && isAmount(value.worn) ? { worn: Math.min(value.worn, 1) } : {}),
        ...(value.estranged === true && isAmount(value.split) ? { split: value.split } : {}),
        ...(value.estranged === true && isAmount(value.gone) ? { gone: value.gone } : {}),
    };
};

const parseSlept = (value: unknown): Slept | undefined => {
    if (!isRecord(value) || !Array.isArray(value.beds)) return undefined;

    const called = knockAnswers.find((answer) => answer === value.called);
    return {
        beds: value.beds.filter((bed: unknown): bed is string => typeof bed === 'string'),
        carried: isAmount(value.carried) ? value.carried : 0,
        ...(called ? { called } : {}),
    };
};

const parseDreamer = (value: unknown): Dreamer | undefined => {
    if (!isRecord(value)) return undefined;

    const slept = parseSlept(value.slept);
    return {
        ...(slept ? { slept } : {}),
        ...(value.dreads === true ? { dreads: true } : {}),
        knocks: Array.isArray(value.knocks)
            ? value.knocks.filter(isKnock).map(({ door, answer }) => ({ door, answer }))
            : [],
        ways: Array.isArray(value.ways)
            ? value.ways.filter(isWay).map(({ entrance, answer }) => ({ entrance, answer }))
            : [],
        stared: Array.isArray(value.stared)
            ? value.stared.flatMap((stare: unknown) =>
                  isRecord(stare) && isMotif(stare.motif) && isAmount(stare.seconds)
                      ? [{ motif: stare.motif, seconds: stare.seconds }]
                      : [],
              )
            : [],
        looked: toneSeconds(value.looked),
        beheld: toneSeconds(value.beheld),
        rushing: isAmount(value.rushing) ? value.rushing : 0,
        lingering: isAmount(value.lingering) ? value.lingering : 0,
    };
};

const isEdgeShape = (value: unknown): value is EdgeShape => {
    if (!isRecord(value) || !edgeKinds.some((kind) => kind === value.kind)) return false;
    if (value.kind === 'wall' || value.kind === 'open') return true;
    return typeof value.start === 'number' && typeof value.end === 'number' && value.start < value.end;
};

const validEntries = <T>(value: unknown, isValid: (entry: unknown) => entry is T): Record<string, T> =>
    isRecord(value)
        ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, T] => isValid(entry[1])))
        : {};

const parsePlayer = (value: unknown): WorldSave['player'] => {
    if (!isRecord(value) || !Array.isArray(value.position) || typeof value.yaw !== 'number') return undefined;

    const [x, y, z] = value.position.map(Number);
    return [x, y, z].every(Number.isFinite) ? { position: [x, y, z], yaw: value.yaw } : undefined;
};

const finiteOrUndefined = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const parseRises = (value: unknown): Rise[] | undefined => {
    const rises = Array.isArray(value)
        ? value.flatMap((rise) => {
              if (!isRecord(rise)) return [];

              const along = finiteOrUndefined(rise.along);
              const by = finiteOrUndefined(rise.by);
              const aloft = finiteOrUndefined(rise.aloft);
              if (along === undefined || by === undefined) return [];

              return [
                  {
                      along,
                      by,
                      ...(aloft === undefined ? {} : { aloft }),
                      ...(rise.step === true ? { step: true as const } : {}),
                  },
              ];
          })
        : [];
    return rises.length ? rises : undefined;
};

const parseStretches = (value: unknown): DreamtStretch[] | undefined => {
    if (!Array.isArray(value)) return undefined;

    const stretches: DreamtStretch[] = [];
    for (const stretch of value) {
        if (!isRecord(stretch) || !isFamilyId(stretch.family)) break;

        const themes: Partial<Record<ZoneId, number>> = {};
        for (const [zone, weight] of Object.entries(isRecord(stretch.themes) ? stretch.themes : {}))
            if (isZoneId(zone) && typeof weight === 'number' && weight >= 0) themes[zone] = weight;
        stretches.push(Object.keys(themes).length ? { family: stretch.family, themes } : { family: stretch.family });
    }
    return stretches.length ? stretches : undefined;
};

const parseCoordinates = (value: unknown): ChunkCoordinates | undefined => {
    if (!isRecord(value)) return undefined;

    const { x, z } = value;
    return typeof x === 'number' && typeof z === 'number' && Number.isInteger(x) && Number.isInteger(z)
        ? { x, z }
        : undefined;
};

/** Where the rooms of which there is one stand, out of a save, but for any this game does not know. */
const parseOnce = (value: Record<string, unknown>): WorldSave['once'] =>
    Object.fromEntries(
        onceOnlyRooms.flatMap((room) => {
            const at = parseCoordinates(value[room]);
            return at ? [[room, at] as const] : [];
        }),
    );

const isLockRoom = (value: unknown): value is LockRoom =>
    isRecord(value) && parseCoordinates(value.room) !== undefined && sides.some((side) => side === value.opens);

const isWayOut = (value: unknown): value is WayOut =>
    isRecord(value) && parseCoordinates(value.shore) !== undefined && parseCoordinates(value.bed) !== undefined;

const isWayOutOrNone = (value: unknown): value is WayOut | null => value === null || isWayOut(value);

const isPlace = (value: unknown, axes: number): boolean =>
    Array.isArray(value) && value.length === axes && value.every((at) => Number.isFinite(at));

const isSkySlideOrNone = (value: unknown): value is SkySlide | null =>
    value === null ||
    (isRecord(value) &&
        isPlace(value.from, 2) &&
        isPlace(value.top, 3) &&
        isPlace(value.foot, 3) &&
        (value.zone === 'skyway' || value.zone === 'fallenSky'));

const strings = (value: unknown): string[] | undefined =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : undefined;

const parseEdits = (value: unknown): WorldSave['edits'] =>
    isRecord(value) ? { chunks: strings(value.chunks) ?? [], edges: strings(value.edges) ?? [] } : undefined;

const isOpenness = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;

const isDip = (value: unknown): value is Dip =>
    isRecord(value) &&
    Array.isArray(value.sides) &&
    value.sides.length === 2 &&
    value.sides.every((side) => sides.includes(side)) &&
    isPlace(value.heights, 2) &&
    isPlace(value.slopes, 2) &&
    Number.isFinite(value.waterline);

const isFirstOrSecond = (value: unknown): value is 0 | 1 => value === 0 || value === 1;

const parseEscape = (value: unknown): WorldSave['escaped'] => {
    if (!isRecord(value)) return undefined;

    const [seconds, places] = [finiteOrUndefined(value.seconds), finiteOrUndefined(value.places)];
    return seconds === undefined || places === undefined ? undefined : { seconds, places };
};

const picturePrefix = 'data:image/jpeg;base64,';

const parseLeft = (value: unknown): WorldSave['left'] => {
    if (!isRecord(value) || !isAmount(value.at)) return undefined;

    const { at, picture } = value;
    return { at, ...(typeof picture === 'string' && picture.startsWith(picturePrefix) ? { picture } : {}) };
};

/**
 * Whether a world never opened past the hallway out of the home, its last door walled up and the exit laid in the
 * hallway itself: `hallwayOut` led to rooms over the clouds no way crossed to.
 */
const isShutIn = ({ exit, exitFrom, journey, escaped }: WorldSave): boolean =>
    !!exit &&
    !exitFrom &&
    !escaped &&
    !!journey &&
    !!hallwaysFrom(journey) &&
    Math.abs(exit.x) + Math.abs(exit.z) <= hallwayConfig.rooms + 1;

/** The same dream from its start, keeping what is known of the dreamer: a world shut in held nothing past the hallway. */
const begunAgain = ({ preset, steps, sunken, playSeconds, reactions, dreamer, left }: WorldSave): WorldSave => ({
    ...emptySave(),
    preset,
    steps,
    ...(sunken ? { sunken } : {}),
    playSeconds,
    reactions,
    dreamer,
    left,
});

/**
 * Keeps what is valid in parsed JSON; entries naming archetypes that no longer exist are dropped. A world shut in
 * begins again.
 */
export const parseSave = (value: unknown): WorldSave => {
    const save = readSave(value);
    return isShutIn(save) ? begunAgain(save) : save;
};

const readSave = (value: unknown): WorldSave => {
    if (!isRecord(value)) return emptySave();

    const steps = Array.isArray(value.steps) ? value.steps.flatMap((step) => readStep(step) ?? []) : [];
    return {
        chunks: Object.fromEntries(
            Object.entries(validEntries(value.chunks, isChunkRecord)).map(([key, record]) => [
                key,
                knownRecord(record),
            ]),
        ),
        edges: validEntries(value.edges, isEdgeShape),
        player: parsePlayer(value.player),
        exit: parseCoordinates(value.exit),
        exitFrom: parseCoordinates(value.exitFrom),
        journey: isJourneyEdition(value.journey) ? value.journey : undefined,
        rises: parseRises(value.rises),
        ...(isRecord(value.seas) ? { seas: validEntries(value.seas, isLevel) } : {}),
        ...(isRecord(value.waysDown) ? { waysDown: validEntries(value.waysDown, isLevel) } : {}),
        ...(isRecord(value.bayMoods) ? { bayMoods: validEntries(value.bayMoods, isMood) } : {}),
        ...(isLevel(value.highWaterFrom) ? { highWaterFrom: value.highWaterFrom } : {}),
        ...(value.waveAnswer === 'faced' || value.waveAnswer === 'fled' ? { waveAnswer: value.waveAnswer } : {}),
        ...(isRecord(value.locks) ? { locks: validEntries(value.locks, isLockRoom) } : {}),
        ...(isRecord(value.lifts) ? { lifts: validEntries(value.lifts, isLockRoom) } : {}),
        ...(isRecord(value.waysOut) ? { waysOut: validEntries(value.waysOut, isWayOutOrNone) } : {}),
        ...(isRecord(value.once) ? { once: parseOnce(value.once) } : {}),
        ...(isRecord(value.slides) ? { slides: validEntries(value.slides, isSkySlideOrNone) } : {}),
        stretches: parseStretches(value.stretches),
        preset: isPresetId(value.preset) && value.preset !== defaultPreset && !steps.length ? value.preset : undefined,
        steps: steps.length ? steps : undefined,
        curated: Number.isInteger(value.curated) ? Number(value.curated) : undefined,
        wave: finiteOrUndefined(value.wave),
        ...(value.waveOver === true ? { waveOver: true as const } : {}),
        ...(value.struck === true ? { struck: true as const } : {}),
        ...(parsePlayer(value.washedUp) ? { washedUp: parsePlayer(value.washedUp) } : {}),
        ...(value.waveTook === true ? { waveTook: true as const } : {}),
        ...(isWayOut(value.lampsHome) ? { lampsHome: value.lampsHome } : {}),
        ...(value.sunken === true ? { sunken: true as const } : {}),
        ...(isLevel(value.drained) && value.drained > 0 ? { drained: value.drained } : {}),
        playSeconds: finiteOrUndefined(value.playSeconds),
        escaped: parseEscape(value.escaped),
        awake: value.awake === true ? true : value.awake === false ? false : undefined,
        wentOut: value.wentOut === true ? true : undefined,
        edits: parseEdits(value.edits),
        doors: validEntries(value.doors, isOpenness),
        ...(isRecord(value.opensInto) ? { opensInto: validEntries(value.opensInto, isFirstOrSecond) } : {}),
        ...(isRecord(value.dips) ? { dips: validEntries(value.dips, isDip) } : {}),
        locked: strings(value.locked),
        discovered: strings(value.discovered),
        unease: isRecord(value.unease) ? parseUneaseCounts(value.unease) : undefined,
        reactions: parseReactions(value.reactions),
        wolvesGone: strings(value.wolvesGone),
        ...(value.wolfSlain === true ? { wolfSlain: true as const } : {}),
        statue: parseStatue(value.statue),
        dreamer: parseDreamer(value.dreamer),
        echo: parseEcho(value.echo),
        left: parseLeft(value.left),
    };
};

/** `save` as that of a world of this dream. One of the curated world is laid by the plan as it stands. */
const named = (save: WorldSave, dream: Dream): WorldSave => ({
    ...save,
    preset: dream.kind === 'preset' && dream.preset !== defaultPreset ? dream.preset : undefined,
    steps: dream.kind === 'custom' ? dream.steps : undefined,
    curated: dream.kind === 'curated' ? (save.curated ?? planVersion(curatedWorld)) : undefined,
});

/** The save of a world of this dream nobody has walked. */
export const newSave = (dream: Dream): WorldSave => named(emptySave(), dream);

/** The save of the world of this seed and dream, or a new one, naming its dream, if it was never played. */
export const loadSave = (seed: number, dream: Dream = defaultDream): WorldSave => {
    try {
        const stored = localStorage.getItem(worldKey(seed, dream));
        return stored ? named(parseSave(JSON.parse(stored)), dream) : newSave(dream);
    } catch {
        return newSave(dream);
    }
};

/** A world in `localStorage`: its key, its seed and its save as it was written. */
type StoredWorld = { key: string; seed: number; text: string };

/** The worlds in `localStorage`: the one played last, and any not yet put on the shelf (`WorldShelf.ts`). */
export const storedWorlds = (): StoredWorld[] =>
    Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index) ?? '')
        .filter((key) => key.startsWith(worldKeyPrefix))
        .map((key) => ({
            key,
            seed: Number.parseInt(key.slice(worldKeyPrefix.length), 10) >>> 0,
            text: localStorage.getItem(key) ?? '',
        }));

/**
 * Writes a world where it outlasts a tab closed the next moment. There is room for only a few, so the rest are
 * put on the shelf (`WorldShelf.ts`). Where they could not be and the room runs out, the world being walked
 * takes their place.
 */
export const storeSave = (seed: number, save: WorldSave): void => {
    const dream = savedDream(save);
    const key = worldKey(seed, dream);
    const text = JSON.stringify(save);
    try {
        try {
            localStorage.setItem(key, text);
        } catch {
            for (const other of storedWorlds()) if (other.key !== key) localStorage.removeItem(other.key);
            localStorage.setItem(key, text);
        }
        localStorage.setItem(lastSeedKey, String(seed));
        localStorage.setItem(lastPresetKey, dreamKey(dream));
    } catch (error) {
        console.warn('The world could not be saved', error);
    }
};

/** The world played last, if any: its seed and its dream. */
export const lastPlayedWorld = (): { seed: number; dream: Dream } | undefined => {
    const stored = localStorage.getItem(lastSeedKey);
    if (stored === null) return undefined;

    return { seed: Number(stored) >>> 0, dream: dreamOfKey(localStorage.getItem(lastPresetKey)) };
};

/** A world with its seed, as a file or the shelf holds one, or undefined if it is none. */
export const parseWorld = (value: unknown): WorldExport | undefined =>
    isRecord(value) && typeof value.seed === 'number' ? { seed: value.seed >>> 0, ...parseSave(value) } : undefined;

export const parseExport = (text: string): WorldExport | undefined => {
    try {
        return parseWorld(JSON.parse(text));
    } catch {
        return undefined;
    }
};
