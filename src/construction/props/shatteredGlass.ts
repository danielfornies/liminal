import { Matrix4 } from 'three';
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { Skin } from '../Skin';

/**
 * Glass that has been broken: what is left of a pane in its frame, and what of it is on the floor. Both are laid on a {@link Skin}, so
 * that whatever had the pane in it can be made once with its glass gone.
 */

/** What has become of a pane. */
export type PaneState = 'whole' | 'cracked' | 'broken';

/** Where in its frame a place on a pane lies: how far along and how far up, each from 0 to 1. */
type PaneAt = (along: number, up: number) => Vec3;

/** The place on a pane's frame that lies `turn` round from its foot's left corner, from 0 to 1. */
const onRim = (turn: number): Vec2 => {
    const at = (((turn % 1) + 1) % 1) * 4;
    const share = at % 1;
    const sides: readonly Vec2[] = [
        [share, 0],
        [1, share],
        [1 - share, 1],
        [0, 1 - share],
    ];
    return sides[Math.floor(at)];
};

const between = (a: Vec2, b: Vec2, share: number): Vec2 => [lerp(a[0], b[0], share), lerp(a[1], b[1], share)];

/**
 * What is left in the frame round a hole: a ragged rim of glass, thin where it came away clean and reaching far in where a long splinter
 * still holds, deepest in the corners.
 */
export const layTeeth = (skin: Skin, at: PaneAt, towards: Vec3, random: SeededRandom): void => {
    const struck: Vec2 = [random.range(0.3, 0.7), random.range(0.35, 0.72)];
    // The corners among them, so that the glass fills those.
    const turns = [0, 0.25, 0.5, 0.75];
    for (let turn = random.range(0.01, 0.04); turn < 1; turn += random.range(0.018, 0.075)) turns.push(turn);
    turns.sort((a, b) => a - b);
    const edge = turns.map((turn): Vec2 => {
        const isCorner = turn % 0.25 === 0;
        const clean = random.range(0.01, 0.13);
        const reach = random.chance(0.2) ? random.range(0.25, 0.62) : clean;
        return between(onRim(turn), struck, isCorner ? random.range(0.14, 0.4) : reach);
    });
    for (const [index, turn] of turns.entries()) {
        const next = (index + 1) % turns.length;
        const [a, b] = [onRim(turn), onRim(turns[next])];
        skin.face('trainGlass', [at(...a), at(...b), at(...edge[next]), at(...edge[index])], towards);
        // The broken edge catches the light.
        skin.rod('glassEdge', at(...edge[index]), at(...edge[next]), [0.002, 0.002], 3);
    }
};

/** Cracks running out over a pane from where something struck it, forking as they go, and a few that join two of them. */
export const layCracks = (skin: Skin, at: PaneAt, random: SeededRandom): void => {
    const struck: Vec2 = [random.range(0.2, 0.8), random.range(0.25, 0.8)];
    const line = (from: Vec2, to: Vec2, thick: number): void =>
        skin.rod('glassEdge', at(...from), at(...to), [thick, thick * 0.6], 3);
    const arms = random.integer(7, 10);
    let last: Vec2 | undefined;
    for (let arm = 0; arm < arms; arm++) {
        const end = onRim((arm + random.range(0.15, 0.85)) / arms);
        const bend = random.range(0.25, 0.6);
        const knee = between(struck, end, bend).map((part) => part + random.range(-0.03, 0.03)) as Vec2;
        line(struck, knee, 0.0026);
        line(knee, between(knee, end, random.chance(0.6) ? 1 : random.range(0.3, 0.8)), 0.0019);
        if (random.chance(0.4)) line(knee, between(knee, onRim((arm + 1.1) / arms), random.range(0.4, 1)), 0.0015);
        const near = between(struck, knee, random.range(0.2, 0.9));
        if (last && random.chance(0.45)) line(last, near, 0.0015);
        last = near;
    }
};

/** Splinters of glass on a floor at `high`, thickest at `middle` and thinning out `reach` metres from it. */
export const strewGlass = (
    skin: Skin,
    { middle: [x, z], high, reach, count }: { middle: Vec2; high: number; reach: Vec2; count: number },
    random: SeededRandom,
): void => {
    for (let splinter = 0; splinter < count; splinter++) {
        const turn = random.range(0, Math.PI * 2);
        const out = random.next() ** 1.6;
        const at: Vec2 = [x + Math.cos(turn) * out * reach[0], z + Math.sin(turn) * out * reach[1]];
        const size = random.range(0.008, 0.035) * (random.chance(0.12) ? 2.4 : 1);
        const heading = random.range(0, Math.PI * 2);
        const tilt = random.range(0, 0.012);
        const corners = [0, random.range(1.6, 2.4), random.range(3.4, 4.6)].map(
            (angle, index): Vec3 => [
                at[0] + Math.cos(heading + angle) * size,
                high + 0.004 + (index === 1 ? tilt : 0),
                at[1] + Math.sin(heading + angle) * size,
            ],
        );
        skin.face('shatteredGlass', corners, [0, 1, 0]);
    }
};

const heaps = new Map<number, Skin>();

/** A heap of splinters round the middle of the frame, one of a few, made once. */
const heapOf = (look: number): Skin => {
    const known = heaps.get(look);
    if (known) return known;

    const skin = new Skin();
    strewGlass(skin, { middle: [0, 0], high: 0, reach: [0.9, 0.9], count: 60 }, new SeededRandom(hash('glass', look)));
    heaps.set(look, skin);
    return skin;
};

/** Broken glass on the floor at `at`, `elevation` metres up. It crunches for nobody, and is stepped over. */
export const addShatteredGlass = (context: ChunkContext, at: Vec2, random: SeededRandom, elevation = 0): void => {
    const look = random.integer(0, 3);
    context.mesh.withFrame(
        { position: at, turns: 0, pose: { yaw: random.range(0, Math.PI * 2), scale: random.range(0.7, 1.15) } },
        () => context.mesh.withoutRefinement(() => heapOf(look).drawIn(context.mesh, `glass:${look}`)),
        elevation,
    );
};

const panes = new Map<string, Skin>();

/** A pane `wide` and `tall` that something has struck, round the middle of its foot and facing +z: cracked across, or mostly gone. */
const struckPane = (wide: number, tall: number, state: Exclude<PaneState, 'whole'>, look: number): [string, Skin] => {
    const name = `pane:${wide}:${tall}:${state}:${look}`;
    const known = panes.get(name);
    if (known) return [name, known];

    const skin = new Skin();
    const random = new SeededRandom(hash(name));
    const at = (along: number, up: number): Vec3 => [(along - 0.5) * wide, up * tall, 0];
    if (state === 'broken') layTeeth(skin, at, [0, 0, 1], random);
    else layCracks(skin, at, random);
    panes.set(name, skin);
    return [name, skin];
};

/**
 * What is left of a pane in the current frame, from `across[0]` to `across[1]` along it and from `up[0]` to `up[1]`, `out` metres from it:
 * the teeth of glass round a hole, or only the cracks, for the pane itself is still there.
 */
export const addStruckPane = (
    { mesh }: ChunkContext,
    { across, up, out, state }: { across: Vec2; up: Vec2; out: number; state: Exclude<PaneState, 'whole'> },
    random: SeededRandom,
): void => {
    const [wide, tall] = [across, up].map(([from, to]) => Math.round((to - from) * 20) / 20);
    const [name, skin] = struckPane(wide, tall, state, random.integer(0, 2));
    skin.drawIn(mesh, name, new Matrix4().makeTranslation((across[0] + across[1]) / 2, up[0], out));
};
