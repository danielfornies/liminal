import type { ChunkContext } from '../../construction/ChunkContext';
import { addJetFan } from '../../construction/elements/ceilingPlant';
import { addBulb } from '../../construction/elements/lighting';
import { buildTunnel, type Tunnel } from '../../construction/elements/tunnel';
import {
    addHoop,
    type Hoop,
    type LiningRun,
    type RunPlace,
    runAlong,
    spotsOnLining,
} from '../../construction/elements/tunnelFittings';
import { type SectionShape, tunnelSection } from '../../construction/elements/tunnelSections';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { fixtureState } from './recipes';
import {
    keepWayClear,
    lightWay,
    mostLamps,
    type Plan,
    planWay,
    spotsAlong,
    type WallDressing,
    type WayForm,
    type WayLighting,
    wayDressings,
} from './sweeps';

/**
 * Tunnels: ways bored through the chunk's mass as the sweeps are, but lined to a cross-section of their own, in the
 * places that would really have one. Fully round bores as wide as a metro's in the concrete halls, the
 * megastructure and under the megablocks; brick eggs in the sewers, a road tunnel in the car park, a pointed vault
 * behind the cathedral. Pipes and cables run along the lining and bend where it bends.
 */

type TunnelStyle = {
    /** The cross-sections it may take, for a tunnel `half` metres either side of its middle. */
    shapes: readonly ((half: number) => SectionShape)[];
    forms: Partial<Record<WayForm, number>>;
    width: Vec2;
    /** What it is lined in: its zone's walls, both finishes or one all round, or a material of its own. */
    lining: 'walls' | 'lower' | 'upper' | { material: MaterialKey };
    /** Lamps over the way's middle, or bulbs fixed on its walls at `wall` metres. */
    light: WayLighting & { wall?: number };
    hoops?: { spacing: number; ring: (index: number, random: SeededRandom) => Hoop };
    runs?: (random: SeededRandom, half: number) => readonly LiningRun[];
    /** Something laid flat along the middle of its floor, `half` metres either side. */
    strip?: { material: MaterialKey; half: number };
    dressing?: WallDressing;
    fit?: (context: ChunkContext, tunnel: Tunnel, plan: Plan) => void;
};

const metro = (floor: number) => (): SectionShape => ({ kind: 'metro', floor });
const bored = (waist: number) => (): SectionShape => ({ kind: 'bored', waist });
const vaulted =
    (spring: number, flatness = 1) =>
    (half: number): SectionShape => ({ kind: 'vaulted', spring, rise: half * flatness });
const pointed =
    (spring: number, steepness = 1.5) =>
    (half: number): SectionShape => ({ kind: 'pointed', spring, rise: half * steepness });

const pipe = (material: MaterialKey, radius: number, at: RunPlace, sides: LiningRun['sides'] = 'one'): LiningRun => ({
    kind: 'pipe',
    material,
    radius,
    at,
    sides,
});
const cables = (count: number, at: RunPlace, sides: LiningRun['sides'] = 'one'): LiningRun => ({
    kind: 'cables',
    count,
    at,
    sides,
});
const rail = (material: MaterialKey): LiningRun => ({ kind: 'rail', material, at: { height: 0.94 } });
const rib = (material: MaterialKey, width: number, drop: number) => (): Hoop => ({
    kind: 'rib',
    material,
    width,
    drop,
});

const steady = { flickering: 0, dead: 0 };
const failing = { flickering: 0.12, dead: 0.15 };
const neglected = { flickering: 0.25, dead: 0.35 };

const finishOf = ({ info }: ChunkContext, lining: TunnelStyle['lining']) => {
    const { wallLower, wallUpper } = info.zone.materials;
    if (lining === 'walls') return { lower: wallLower, upper: wallUpper, wainscot: info.zone.wainscotHeight };

    const material = typeof lining === 'object' ? lining.material : lining === 'lower' ? wallLower : wallUpper;
    return { lower: material, upper: material, wainscot: 0 };
};

/** Bulbs fixed along both walls of the tunnel, staggered by the spacing of each wall's own length. */
const bulbsAlong = (context: ChunkContext, { spacing, odds, bulb }: WayLighting, tunnel: Tunnel, height: number) => {
    for (const position of spotsOnLining(tunnel, { height }, spacing, 0.14).slice(0, mostLamps)) {
        const at: Vec2 = [position[0], position[2]];
        addBulb(context, position, {
            state: fixtureState(context.random, odds, context.blackoutAt(at)),
            material: bulb,
        });
    }
};

const boreRoom =
    (style: TunnelStyle) =>
    (context: ChunkContext): void => {
        const { random } = context;
        const half = random.range(...style.width) / 2;
        const section = tunnelSection(random.pick(style.shapes)(half), half);
        context.raiseCeiling(section.crown + 0.5);
        context.fitsItsCeiling = true;
        const plan = planWay(context, style.forms, { half, bored: true });
        const tunnel = buildTunnel(context, {
            field: plan.field,
            section,
            finish: finishOf(context, style.lining),
            face: context.info.zone.materials.wallUpper,
        });
        keepWayClear(context, plan);
        if (style.strip && !context.info.record.flood)
            tunnel.layStrip(style.strip.material, Math.max(0.3, half - style.strip.half), 0.008);

        const { light, hoops } = style;
        if (light.wall === undefined) lightWay(context, light, plan, tunnel, tunnel.roofOver);
        else bulbsAlong(context, light, tunnel, light.wall);
        if (hoops)
            spotsAlong(plan.spines, hoops.spacing, () => true).forEach(({ at, heading }, index) =>
                addHoop(context, tunnel, { at, heading, half }, hoops.ring(index, random)),
            );
        for (const run of style.runs?.(random, half) ?? []) runAlong(context, tunnel, run);
        if (style.dressing) wayDressings[style.dressing](context, tunnel);
        style.fit?.(context, tunnel, plan);
    };

const tunnel = (zone: Archetype['zone'], label: string, style: TunnelStyle, weight = 1.2): Archetype => ({
    zone,
    label,
    weight,
    takesStairs: false,
    winds: true,
    build: boreRoom(style),
});

/** A tunnel too narrow, or too full of what lines it, to leave floor for anything strange. */
const tightTunnel = (...parameters: Parameters<typeof tunnel>): Archetype => ({
    ...tunnel(...parameters),
    holdsOddities: false,
});

/** Jet fans hung from the crown of a road tunnel, blowing along it. */
const hangJetFans = (context: ChunkContext, { roofOver }: Tunnel, { spines }: Plan): void => {
    const lit = (at: Vec2) =>
        context.lights.some(({ position }) => Math.hypot(position[0] - at[0], position[2] - at[1]) < 1.7);
    const spots = spotsAlong(
        spines,
        3.1,
        (at) => at.every((value) => value > 2.2 && value < context.size - 2.2) && !lit(at),
    );
    for (const { at, heading } of spots.slice(0, 2))
        context.underSoffit(roofOver(at) + 0.02, () =>
            context.mesh.withFrame({ position: at, turns: 0, pose: { yaw: Math.atan2(heading[0], heading[1]) } }, () =>
                addJetFan(context, { axis: 'z', across: 0, span: [-1, 1] }, 0, 0.28),
            ),
        );
};

export const tunnelArchetypes = {
    brutalistTunnel: tightTunnel(
        'brutalist',
        'Metro bore',
        {
            shapes: [metro(0.55), metro(0.42)],
            forms: { curve: 3, angled: 1 },
            width: [4.8, 6],
            lining: 'upper',
            light: { lamp: 'tube', spacing: 4.2, odds: neglected },
            hoops: { spacing: 1.5, ring: rib('concrete', 0.14, 0.06) },
            runs: () => [
                cables(4, { height: 2.5 }, 'both'),
                cables(3, { height: 2.25 }),
                pipe('metalPaint', 0.06, { height: 0.7 }),
            ],
        },
        1.8,
    ),
    megastructureTunnel: tunnel(
        'megastructure',
        'Ringed bore',
        {
            shapes: [metro(0.5), metro(0.62)],
            forms: { curve: 3, angled: 1, round: 1 },
            width: [5.2, 7],
            lining: 'upper',
            light: { lamp: 'tube', spacing: 6, odds: failing },
            hoops: {
                spacing: 1.75,
                ring: (index) =>
                    index % 3 === 1
                        ? { kind: 'light', material: 'coldLight', candela: 22 }
                        : { kind: 'rib', material: 'megaConcrete', width: 0.4, drop: 0.16 },
            },
            runs: () => [
                pipe('metalDark', 0.13, { height: 1.1 }, 'both'),
                pipe('metalRust', 0.08, { height: 2.7 }),
                cables(5, { height: 3.1 }, 'both'),
            ],
        },
        2,
    ),
    megablockTunnel: tunnel(
        'megablock',
        'Bore under the blocks',
        {
            shapes: [metro(0.55), metro(0.45)],
            forms: { curve: 3, angled: 1 },
            width: [4.8, 6],
            lining: 'lower',
            light: { lamp: 'tube', spacing: 6, odds: neglected },
            hoops: {
                spacing: 1.6,
                ring: (index) =>
                    index % 3 === 1
                        ? { kind: 'light', material: index % 2 ? 'neonPink' : 'neonCyan', candela: 24 }
                        : { kind: 'rib', material: 'metalDark', width: 0.16, drop: 0.08 },
            },
            runs: () => [
                pipe('metalRust', 0.1, { height: 0.8 }),
                cables(6, { height: 2.6 }, 'both'),
                cables(4, { height: 2.3 }),
            ],
        },
        1.8,
    ),
    serviceTunnel: tightTunnel(
        'service',
        'Round service tunnel',
        {
            shapes: [vaulted(1.35), vaulted(1.5)],
            forms: { curve: 2, angled: 2 },
            width: [2.5, 3.1],
            lining: 'walls',
            light: { lamp: 'tube', spacing: 3.6, odds: failing },
            runs: (random, half) => [
                pipe(random.pick(['copper', 'metalPaint', 'paintGreen']), 0.07, { height: 1.95 }, 'both'),
                pipe(random.pick(['metalPaint', 'paintRed', 'paintYellow']), 0.035, { height: 1.74 }),
                { kind: 'tray', at: { inset: half * 0.62 }, sides: 'one' },
                cables(4, { height: 1.52 }),
            ],
        },
        1.6,
    ),
    parkingTunnel: tunnel('parking', 'Road tunnel', {
        shapes: [vaulted(1.4, 0.85), vaulted(1.6, 0.75)],
        forms: { curve: 3, angled: 1 },
        width: [5.2, 6.4],
        lining: 'walls',
        light: { lamp: 'tube', spacing: 3.8, odds: neglected },
        runs: (_, half) => [
            { kind: 'tray', at: { inset: half * 0.5 }, sides: 'both' },
            pipe('paintRed', 0.05, { inset: half * 0.72 }),
        ],
        fit: hangJetFans,
    }),
    sewerTube: tightTunnel(
        'sewer',
        'Egg-shaped sewer',
        {
            shapes: [bored(1.2), vaulted(1.3)],
            forms: { curve: 3, angled: 1 },
            width: [2.8, 3.6],
            lining: 'upper',
            light: { lamp: 'wallBulb', wall: 1.9, spacing: 6, odds: neglected, bulb: 'sewerLamp' },
            hoops: { spacing: 3, ring: rib('sewerConcrete', 0.35, 0.07) },
            runs: () => [pipe('metalRust', 0.09, { height: 1.55 }), cables(3, { height: 2.1 })],
            strip: { material: 'sewerWater', half: 0.45 },
        },
        3.4,
    ),
    sewerTrunk: tunnel(
        'sewer',
        'Trunk sewer',
        {
            shapes: [bored(1.6), vaulted(1.1), bored(2.1)],
            forms: { curve: 3, angled: 1 },
            width: [5.8, 7.2],
            lining: 'upper',
            light: { lamp: 'wallBulb', wall: 2.3, spacing: 9, odds: neglected, bulb: 'sewerLamp' },
            hoops: { spacing: 2.6, ring: rib('sewerConcrete', 0.4, 0.12) },
            strip: { material: 'sewerWater', half: 1.5 },
        },
        3.4,
    ),
    poolroomTunnel: tightTunnel('poolrooms', 'Round white tunnel', {
        shapes: [bored(1.2), bored(0.9), vaulted(1.5)],
        forms: { curve: 3, round: 1.5 },
        width: [3, 4.2],
        lining: 'lower',
        light: { lamp: 'flush', spacing: 4, odds: steady },
        runs: (random) => (random.chance(0.5) ? [rail('chrome')] : []),
    }),
    alleyTunnel: tunnel('alley', 'Railway arch', {
        shapes: [vaulted(1.8), vaulted(1.5, 0.8), bored(1)],
        forms: { curve: 2, angled: 2 },
        width: [3.2, 4.4],
        lining: 'upper',
        light: { lamp: 'wallBulb', wall: 2.2, spacing: 5, odds: neglected },
        runs: () => [cables(5, { height: 2.5 }, 'both'), pipe('metalRust', 0.06, { height: 2.05 })],
    }),
    streetTunnel: tunnel(
        'street',
        'Tiled subway',
        {
            shapes: [bored(1), vaulted(1.7, 0.8)],
            forms: { curve: 2, angled: 2 },
            width: [3.6, 4.6],
            lining: { material: 'whiteSubway' },
            light: { lamp: 'tube', spacing: 3.6, odds: failing },
            runs: (_, half) => [cables(3, { inset: half * 0.6 }), rail('chrome')],
        },
        1,
    ),
    metroPassage: tightTunnel(
        'metro',
        'Tiled passage',
        {
            shapes: [vaulted(1.6), bored(1.1)],
            forms: { curve: 3, angled: 2 },
            width: [3.2, 4.2],
            lining: 'walls',
            light: { lamp: 'tube', spacing: 3.6, odds: failing },
            runs: (_, half) => [rail('chrome'), cables(2, { inset: half * 0.55 })],
        },
        2,
    ),
    cathedralTunnel: tightTunnel('cathedral', 'Pointed passage', {
        shapes: [pointed(2.2, 1.7), pointed(2.6, 1.4)],
        forms: { curve: 1, angled: 2, round: 2 },
        width: [3, 4],
        lining: 'upper',
        light: { lamp: 'pendant', spacing: 5.5, odds: neglected },
        hoops: { spacing: 2.2, ring: rib('gothicStone', 0.2, 0.13) },
    }),
    catacombTunnel: tightTunnel(
        'catacombs',
        'Vaulted burial passage',
        {
            shapes: [vaulted(1.5), vaulted(1.7, 0.7)],
            forms: { curve: 3, angled: 2 },
            width: [1.7, 2.4],
            lining: 'upper',
            light: { lamp: 'none', spacing: 4, odds: neglected },
            dressing: 'bones',
        },
        1.8,
    ),
} satisfies Record<string, Archetype>;
