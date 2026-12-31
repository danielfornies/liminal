import type { MaterialKey } from '../materials/materialCatalog';
import { clamp, smoothstep } from '../shared/math';
import { hashUnit, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { type BedPoint, crests, noise, silted } from './bedNoise';
import type { ShoreStyle } from './shores';

/**
 * The great shapes of the bed, laid over what each shore's own floor is (`seaFloors.ts`), so that one stretch of it is
 * told from the next: tables of rock, holes, stacks, waves of sand, canyons that wind down into the dark, and marks
 * that something made. Everything here is a function of the place in the world, as the floor itself is.
 */

/**
 * What stands or lies in one plot of the bed.
 *
 * - `table`: a bank of rock with a level top, sheer but for one long side.
 * - `hole`: a round pit with a lip to it, gone down to by one side.
 * - `stacks`: a few towers of rock close together.
 * - `waves`: great waves of sand, one behind another.
 * - `wheel`: rings and spokes drawn in the sand, as neat as if by hand.
 * - `theatre`: rows of steps going down all the way round to a small level floor, where nobody is.
 * - `mounds`: low round heaps, close together and all alike, each the size of someone curled up.
 */
const bedForms = ['table', 'hole', 'stacks', 'waves', 'wheel', 'theatre', 'mounds'] as const;
export type BedForm = (typeof bedForms)[number];

/** Whose floor a form is laid over: a shore's, or that of the deep, alike off all of them. */
export type FloorStyle = ShoreStyle | 'deep';

/** The plots the bed is dealt out in, in metres, the least and most a form measures from its middle, and how near the edge it comes. */
const plots = { every: 48, radius: [10, 19], margin: 3 } as const;

/** The odds of each form in a plot off each shore, against `bare` for none at all. */
const bare = 2.2;
const formOdds: Record<FloorStyle, Partial<Record<BedForm, number>>> = {
    strand: { waves: 3, wheel: 1.6, table: 1.6, hole: 1 },
    dunes: { waves: 3.4, table: 2.4, stacks: 1, theatre: 1.2 },
    wood: { hole: 2.2, mounds: 1.8, table: 1.4, wheel: 0.8 },
    ice: { stacks: 2.4, hole: 2.2, table: 1.4, mounds: 0.8 },
    // Streets and terraces are laid level: only the ground going from under them breaks them.
    city: { hole: 2.6, theatre: 1 },
    seawall: { hole: 2, theatre: 1.8, stacks: 1 },
    resort: { theatre: 1.8, hole: 1, wheel: 0.8 },
    pier: { waves: 2.4, wheel: 2, hole: 1 },
    graves: { mounds: 2, hole: 1.6, theatre: 1.4, wheel: 1.2 },
    black: { stacks: 3.2, hole: 2.4, table: 2 },
    mudflat: { mounds: 2.8, hole: 2, wheel: 1 },
    riviera: { stacks: 3.2, table: 2.6, hole: 2 },
    deep: { stacks: 2.6, hole: 2.2, table: 2, mounds: 1.4, theatre: 1, wheel: 0.9 },
};

/** The rock that breaks through each floor. */
const rocks: Partial<Record<FloorStyle, MaterialKey>> = {
    dunes: 'sandstone',
    ice: 'frostRockBlack',
    wood: 'cragDark',
    black: 'hellBasalt',
    seawall: 'seaConcrete',
    city: 'seaConcrete',
    riviera: 'cragPale',
    deep: 'abyssRock',
};

/** The rock a floor of the sea breaks up into. */
export const rockUnder = (style: FloorStyle): MaterialKey => rocks[style] ?? 'seaRock';

/** One form as it lies: its middle in the world, how far it reaches, and which way it is turned. */
type LaidForm = { form: BedForm; middle: Vec2; radius: number; turned: number; seed: number };

/** What the plot in `column` and `row` holds over the floor `style`; none in many of them. */
const formIn = (style: FloorStyle, column: number, row: number): LaidForm | undefined => {
    const odds = formOdds[style];
    const all = bedForms.reduce((sum, form) => sum + (odds[form] ?? 0), 0);
    let drawn = hashUnit(4201, column, row) * (all + bare);
    const form = bedForms.find((each) => {
        drawn -= odds[each] ?? 0;
        return drawn < 0;
    });
    if (!form) return undefined;

    const { every, radius: reach, margin } = plots;
    const radius = reach[0] + (reach[1] - reach[0]) * hashUnit(4202, column, row);
    const stray = every / 2 - radius - margin;
    const middle = [column, row].map(
        (cell, axis) => (cell + 0.5) * every + (hashUnit(4203 + axis, column, row) * 2 - 1) * stray,
    ) as Vec2;
    return {
        form,
        middle,
        radius,
        turned: hashUnit(4205, column, row) * Math.PI * 2,
        seed: hashUnit(4206, column, row),
    };
};

const formBy = (style: FloorStyle, { x, z }: Pick<BedPoint, 'x' | 'z'>): LaidForm | undefined =>
    formIn(style, Math.floor(x / plots.every), Math.floor(z / plots.every));

/** What a form does to the floor at a point: how far it lifts it, how much of the floor's own shape is `lost` to it, and its ground. */
type Shaped = { lift: number; lost: number; soil?: MaterialKey };

const unshaped: Shaped = { lift: 0, lost: 0 };

/** The way round from the side a form is entered by, from 0 there to 1 on the far side of it. */
const fromWayIn = ({ middle, turned }: LaidForm, { x, z }: BedPoint): number => {
    const turn = Math.atan2(z - middle[1], x - middle[0]) - turned;
    return (1 - Math.cos(turn)) / 2;
};

/** The towers of a plot of stacks: where each stands, how wide it is at its foot and how high. */
const stacksOf = ({ middle, radius, turned, seed }: LaidForm): { middle: Vec2; wide: number; high: number }[] => {
    const count = 4 + Math.floor(seed * 4);
    return Array.from({ length: count }, (_, stack) => {
        const own = hashUnit(4211, Math.floor(seed * 1e6), stack);
        const turn = turned + stack * 2.4;
        const out = radius * 0.72 * Math.sqrt((stack + 0.35) / count);
        return {
            middle: [middle[0] + Math.cos(turn) * out, middle[1] + Math.sin(turn) * out],
            wide: 1.8 + own * 2,
            high: 2.2 + own * 5.5,
        };
    });
};

const shapes: Record<BedForm, (laid: LaidForm, at: BedPoint, away: number, style: FloorStyle) => Shaped> = {
    table: (laid, at, away, style) => {
        const { radius, seed } = laid;
        const edge = radius * (0.8 + 0.2 * noise(at, 9, 200));
        if (away > radius) return unshaped;

        // One side of it is a long slope, and the rest a face with a ledge half way up.
        const sheer = 1.5 + 6 * smoothstep(0.32, 0, fromWayIn(laid, at));
        const over = smoothstep(edge, edge - sheer, away);
        const ledge = over < 0.5 ? smoothstep(0, 0.42, over) * 0.45 : 0.45 + smoothstep(0.55, 1, over) * 0.55;
        const high = 1.9 + seed * 2;
        const cracked = smoothstep(0.86, 0.96, crests(at, 6, 201)) * 0.7;
        const lift = ledge * high - cracked * over * smoothstep(0.7, 1, over);
        const isBare = over > 0.06 && (over < 0.94 || cracked > 0.2 || noise(at, 5, 202) > -0.1);
        return { lift, lost: over, ...(isBare ? { soil: rockUnder(style) } : {}) };
    },
    hole: (laid, at, away, style) => {
        const { radius, seed } = laid;
        const rim = radius * (0.66 + 0.07 * noise(at, 7, 203));
        if (away > radius) return unshaped;

        const slope = 2.6 + 5 * smoothstep(0.4, 0, fromWayIn(laid, at));
        const down = smoothstep(rim, rim - Math.min(slope, rim * 0.8), away);
        const deep = 2.8 + seed * 3;
        const lip = smoothstep(radius, rim + 0.6, away) * (1 - down) * 0.45;
        // What stands in the bottom of one in black rock has not gone out.
        const bottom =
            style === 'black' && away < rim * 0.34 + noise(at, 3, 204)
                ? 'hellBasaltHot'
                : style !== 'deep'
                  ? 'seaSilt'
                  : silted(at, 205, 0.3)
                    ? 'abyssSilt'
                    : 'blackSand';
        return {
            lift: lip - down * deep,
            lost: Math.max(down, lip * 0.8),
            ...(down > 0.9 ? { soil: bottom } : down > 0.1 ? { soil: rockUnder(style) } : {}),
        };
    },
    stacks: (laid, at, away, style) => {
        if (away > laid.radius) return unshaped;

        let [lift, nearest] = [0, 0];
        for (const { middle, wide, high } of stacksOf(laid)) {
            const off = Math.hypot(at.x - middle[0], at.z - middle[1]);
            if (off > wide + 1.4) continue;

            const rough = 1 + 0.34 * noise(at, 2.3, 206) + 0.2 * noise(at, 1.1, 215);
            const over = smoothstep(wide * rough, wide * 0.38, off);
            // It has weathered in ledges, each a stride or two high.
            const ledges = 1 + Math.round(high / 1.7);
            const ledge = Math.floor(over * ledges);
            const stood = (ledge + smoothstep(0.1, 0.55, over * ledges - ledge)) / ledges;
            lift = Math.max(lift, high * stood * (0.88 + 0.12 * noise(at, 1.7, 207)));
            nearest = Math.max(nearest, over);
        }
        return { lift, lost: nearest, ...(nearest > 0.05 ? { soil: rockUnder(style) } : {}) };
    },
    waves: ({ middle, radius, turned, seed }, at, away) => {
        const share = smoothstep(radius, radius * 0.45, away);
        if (share <= 0) return unshaped;

        const [dx, dz] = [at.x - middle[0], at.z - middle[1]];
        const phase = (dx * Math.cos(turned) + dz * Math.sin(turned) + noise(at, 13, 208) * 2.6) / (6 + seed * 4);
        const t = phase - Math.floor(phase);
        const crest = t < 0.7 ? smoothstep(0, 0.7, t) : 1 - smoothstep(0.7, 1, t);
        return {
            lift: crest * share * (1 + seed * 0.9),
            lost: share * 0.8,
            ...(share > 0.35 ? { soil: crest < 0.12 && noise(at, 4, 209) > 0 ? 'seaShingle' : 'seaRipples' } : {}),
        };
    },
    wheel: ({ middle, radius, turned }, at, away, style) => {
        const share = smoothstep(radius * 0.94, radius * 0.8, away);
        if (share <= 0) return unshaped;

        const reach = away / radius;
        const turn = Math.atan2(at.z - middle[1], at.x - middle[0]) - turned;
        const spokes = Math.max(8, Math.round((radius * 0.8 * Math.PI * 2) / 3.4));
        const ring = 0.5 + 0.5 * Math.cos((away * Math.PI * 2) / 2.6);
        const spoke = 0.5 + 0.5 * Math.cos(turn * spokes);
        const drawn = reach > 0.52 ? spoke : reach < 0.1 ? 0 : ring;
        const dark = style === 'black' || style === 'ice' || style === 'seawall';
        const [ridge, trough]: [MaterialKey, MaterialKey] =
            style === 'deep' ? ['abyssSilt', 'blackSand'] : dark ? ['seaSilt', 'blackSand'] : ['seaRipples', 'seaSilt'];
        return {
            lift: (drawn - 0.5) * 0.52 * share,
            lost: share,
            ...(share > 0.5 ? { soil: drawn > 0.5 ? ridge : trough } : {}),
        };
    },
    theatre: (laid, at, away, style) => {
        const { radius, seed } = laid;
        const [floor, outer] = [2.6, radius * 0.92];
        if (away > radius) return unshaped;

        const [rise, tread] = [0.42, 1.5];
        const rows = Math.min(6 + Math.floor(seed * 4), Math.floor((outer - floor) / tread));
        const row = clamp((outer - away) / tread, 0, rows);
        const step = Math.floor(row);
        // Here and there a row has slumped, or the mud has filled it.
        const down = (step + smoothstep(0.7, 1, row - step)) * rise * (0.94 + 0.06 * noise(at, 4, 213));
        const inside = smoothstep(radius, outer - 0.4, away);
        const hewn: MaterialKey = style === 'city' || style === 'resort' ? 'drownedPaving' : rockUnder(style);
        const isMuddied = silted(at, 214, style === 'deep' ? -0.15 : 0.05);
        return {
            lift: -down,
            lost: inside,
            ...(inside > 0.6 ? { soil: isMuddied ? (style === 'deep' ? 'abyssSilt' : 'seaSilt') : hewn } : {}),
        };
    },
    mounds: ({ radius, turned }, at, away, style) => {
        const share = smoothstep(radius, radius * 0.86, away);
        if (share <= 0) return unshaped;

        // Laid in rows, each row half a place on from the last.
        const [apart, between] = [3.1, 2.7];
        const [cos, sin] = [Math.cos(turned), Math.sin(turned)];
        const [u, v] = [at.x * cos + at.z * sin, at.z * cos - at.x * sin];
        const row = Math.round(v / between);
        const shifted = u - (Math.abs(row) % 2) * (apart / 2);
        const place = Math.round(shifted / apart);
        const off = Math.hypot((shifted - place * apart) / 1.25, v - row * between);
        const own = hashUnit(4241, place, row);
        const heap = own < 0.08 ? -0.4 : 0.42 + own * 0.25;
        const over = smoothstep(1.05, 0.15, off) * share;
        // All of one ground: a border round every heap would be drawn over again for each.
        const ground = style === 'deep' ? 'abyssSilt' : style === 'mudflat' ? 'swampMud' : 'seaSilt';
        return { lift: over * heap, lost: share, ...(share > 0.5 ? { soil: ground } : {}) };
    },
};

/** The way something great and heavy went, down into the deep: how far apart along the shore, and the odds of one. */
const drag = { every: 210, odds: 0.62, half: 1.9, from: 16, until: 246 } as const;

/** The canyons that wind down the bed: how far apart, how far each wanders, from how far out, and how deep it is cut. */
const canyons = { every: 156, wanders: 26, from: 20, full: 52, half: [3.4, 7.5], cut: [2.2, 5] } as const;

/** How deep a canyon is cut off each shore: not at all where the floor was laid by someone. */
const canyonShare: Record<FloorStyle, number> = {
    strand: 1,
    dunes: 1,
    wood: 1,
    ice: 1,
    black: 1,
    riviera: 1,
    mudflat: 0.7,
    graves: 0.6,
    seawall: 0.5,
    pier: 0.4,
    city: 0,
    resort: 0,
    deep: 1,
};

/** How far a point lies from the middle of the nearest canyon, in metres along the shore. */
const offCanyon = ({ out, along }: BedPoint): number => {
    const { every, wanders } = canyons;
    const nearest = Math.round(along / every);
    const turns = valueNoise(out / 46, nearest * 7.3, 4221) + 0.35 * valueNoise(out / 15, nearest * 7.3, 4222);
    return along - (nearest + (hashUnit(4223, nearest) - 0.5) * 0.3) * every - turns * wanders;
};

const inCanyon = (style: FloorStyle, at: BedPoint): Shaped => {
    const share = canyonShare[style] * smoothstep(canyons.from, canyons.full, at.out);
    if (share <= 0) return unshaped;

    const off = Math.abs(offCanyon(at));
    const down = smoothstep(20, 180, at.out);
    const half = canyons.half[0] + (canyons.half[1] - canyons.half[0]) * down;
    const wall = 3.2;
    if (off > half + wall + 1.5) return unshaped;

    const into = smoothstep(half + wall + noise(at, 5, 210) * 1.2, half * 0.7, off);
    // Its walls come down in two steps, with a shelf between them.
    const cut = into < 0.5 ? smoothstep(0.05, 0.4, into) * 0.5 : 0.5 + smoothstep(0.6, 1, into) * 0.5;
    const deep = canyons.cut[0] + (canyons.cut[1] - canyons.cut[0]) * down;
    const isWall = into > 0.08 && into < 0.93;
    // Of ground that lies about there already: each kind more in a room is drawn by itself, and its borders again.
    const floor: MaterialKey = style !== 'deep' ? 'seaSilt' : noise(at, 6, 211) > 0.05 ? 'blackSand' : 'abyssSilt';
    return {
        lift: -cut * deep * share,
        lost: into * share,
        ...(share > 0.35 && into > 0.08 ? { soil: isWall ? rockUnder(style) : floor } : {}),
    };
};

/** How far a point lies from the middle of the nearest drag mark, in metres along the shore; none where nothing went by. */
const offDrag = ({ out, along }: BedPoint): number | undefined => {
    const nearest = Math.floor(along / drag.every);
    if (hashUnit(4231, nearest) > drag.odds || out < drag.from || out > drag.until) return undefined;

    const wavers = valueNoise(out / 70, nearest * 5.1, 4232) * 9;
    return along - (nearest + 0.3 + hashUnit(4233, nearest) * 0.4) * drag.every - wavers;
};

/** A groove as wide as a road with the bed heaped up along both sides of it, straight on out. */
const inDrag = (style: FloorStyle, at: BedPoint): Shaped => {
    const off = offDrag(at);
    if (off === undefined || Math.abs(off) > drag.half + 2.2) return unshaped;

    const ends = smoothstep(drag.from, drag.from + 6, at.out) * smoothstep(drag.until, drag.until - 14, at.out);
    const inside = smoothstep(drag.half + 0.2, drag.half - 0.7, Math.abs(off)) * ends;
    const heaped = smoothstep(1.5, 0, Math.abs(Math.abs(off) - drag.half - 0.7)) * ends;
    return {
        lift: heaped * 0.5 * (0.75 + 0.25 * noise(at, 3, 212)) - inside * 0.62,
        lost: inside,
        ...(inside > 0.5 ? { soil: style === 'deep' ? 'blackSand' : 'seaSilt' } : {}),
    };
};

/** What all the great shapes there are make of the floor `style` at a point. */
export const shapedBy = (style: FloorStyle, at: BedPoint): Shaped => {
    const laid = formBy(style, at);
    const canyon = inCanyon(style, at);
    const mark = inDrag(style, at);
    const away = laid ? Math.hypot(at.x - laid.middle[0], at.z - laid.middle[1]) : 0;
    const form = laid ? shapes[laid.form](laid, at, away, style) : unshaped;
    // A canyon goes through whatever else is there, and what was dragged came after both.
    const left = 1 - canyon.lost;
    const soil = mark.soil ?? canyon.soil ?? form.soil;
    return {
        lift: form.lift * left + canyon.lift + mark.lift,
        lost: clamp(Math.max(form.lost, canyon.lost, mark.lost), 0, 1),
        ...(soil ? { soil } : {}),
    };
};

const isWithin = ([x, z]: Vec2, [cornerX, cornerZ]: Vec2, size: number): boolean =>
    x >= cornerX && x < cornerX + size && z >= cornerZ && z < cornerZ + size;

/** The forms whose plots reach into a square of the bed whose least corner is a world point, over the floor `style`. */
const formsIn = (style: FloorStyle, [x, z]: Vec2, size: number): LaidForm[] => {
    const cells = (at: number) => [...new Set([at, at + size].map((edge) => Math.floor(edge / plots.every)))];
    return cells(x).flatMap((column) => cells(z).flatMap((row) => formIn(style, column, row) ?? []));
};

/** The world points in a square of the bed at the heart of a wheel drawn on it, off the shore `style`. */
export const wheelHeartsIn = (style: FloorStyle, corner: Vec2, size: number): Vec2[] =>
    formsIn(style, corner, size)
        .filter(({ form }) => form === 'wheel')
        .map(({ middle }) => middle)
        .filter((middle) => isWithin(middle, corner, size));

/** Where rock has come away from the forms in a square of the bed: up against the towers, and along the edges of the rest. */
export const rockFallsIn = (style: FloorStyle, corner: Vec2, size: number): Vec2[] =>
    formsIn(style, corner, size)
        .flatMap((laid): Vec2[] => {
            const { form, middle, radius, turned, seed } = laid;
            const round = ([x, z]: Vec2, reach: number, count: number): Vec2[] =>
                Array.from({ length: count }, (_, rock) => {
                    const own = hashUnit(4251, Math.floor(seed * 1e6 + x * 7), rock);
                    const turn = turned + (rock + own * 0.8) * ((Math.PI * 2) / count);
                    const out = reach * (0.86 + 0.3 * hashUnit(4252, Math.floor(own * 1e6)));
                    return [x + Math.cos(turn) * out, z + Math.sin(turn) * out];
                });
            if (form === 'stacks') return stacksOf(laid).flatMap((stack) => round(stack.middle, stack.wide * 0.8, 4));
            if (form === 'table') return round(middle, radius * 0.78, 13);
            return form === 'hole' ? round(middle, radius * 0.6, 9) : [];
        })
        .filter((at) => isWithin(at, corner, size));
