import type { Vec2 } from '../../types/geometry';
import { alongNosings, lipOf, onBothSides, onRiser, onTread, type StairFormSpec } from './stairFormKit';

/** Both ends of a step, as the sign of the side each is on. */
const ends = [-1, 1] as const;

/** Of the woods, the fields and what stands in them. */
const landForms = {
    /** A log held by two pegs at the front of every step, and trodden earth behind it. */
    logged: {
        body: 'solid',
        step: (context, { half, trim, rise }, place) => {
            if (!place.marked) return;

            const { foot, edge, out, roll } = place;
            const radius = Math.min(0.085, Math.abs(rise) / 2);
            const z = edge + out * (0.035 - radius);
            const skew = (roll('skew') - 0.5) * 0.03;
            const y = foot + Math.abs(rise) - radius + 0.004;
            context.mesh.tube(trim, [-half - 0.06, y, z - skew], [half + 0.06, y, z + skew], radius, 9, true);
            for (const sign of ends)
                context.mesh.tube(
                    trim,
                    [sign * (half - 0.12), foot - 0.02, z + out * (radius + 0.015)],
                    [sign * (half - 0.12), y + radius + 0.04, z + out * (radius + 0.015)],
                    0.022,
                    5,
                    true,
                );
        },
    },
    /** Snow lying on every step but where feet have gone, thick at the ends and hanging a little over the edge. */
    snowed: {
        body: 'solid',
        step: (context, { half, trim, tread }, place) => {
            const { top, near, edge, out, roll, marked } = place;
            for (const sign of ends) {
                const wide = half * (0.34 + roll(`drift${sign}`) * 0.22);
                context.mesh.ellipsoid(
                    trim,
                    [sign * (half - wide * 0.35), top, near + tread / 2],
                    [wide * 0.7, 0.045 + roll(`deep${sign}`) * 0.04, tread * 0.56],
                    [0, 1, 0],
                    0,
                    8,
                );
                if (marked)
                    context.mesh.box(
                        trim,
                        [Math.min(sign * (half - wide), sign * half), top - 0.02, Math.min(edge, edge + out * 0.03)],
                        [Math.max(sign * (half - wide), sign * half), top + 0.015, Math.max(edge, edge + out * 0.03)],
                    );
            }
        },
    },
    /** Old railway sleepers, one to a step, their ends cracked and a bolt through each. */
    sleepers: {
        body: 'solid',
        step: (context, { half, trim, rise }, place) => {
            if (!place.marked) return;

            const { foot, edge, out, top } = place;
            const wander = (place.roll('end') - 0.5) * 0.1;
            const [z0, z1] = [edge + out * 0.02, edge - out * 0.19];
            context.mesh.box(
                trim,
                [-half - 0.05 + wander, foot, Math.min(z0, z1)],
                [half + 0.05 + wander, foot + Math.abs(rise) + 0.006, Math.max(z0, z1)],
            );
            for (const sign of ends)
                context.mesh.cylinder(
                    'metalRust',
                    [sign * (half - 0.16), edge - out * 0.09],
                    0.024,
                    [top, top + 0.016],
                    {
                        segments: 6,
                    },
                );
        },
    },
    /** Turf growing on every tread behind a pale kerb. */
    turfed: {
        body: 'solid',
        step: (context, { half, trim, tread }, place) => {
            if (place.marked) onTread(context, trim, place, [-half + 0.07, half - 0.07], [0.075, tread - 0.005], 0.014);
        },
    },
} satisfies Record<string, StairFormSpec>;

/** Of rock, worn, grown or hewn. */
const rockForms = {
    /** Steps grown over by dripping stone, each edge a row of soft lips hanging over the one below. */
    dripped: {
        body: 'solid',
        step: (context, { half, trim, rise }, place) => {
            if (!place.marked) return;

            const { top, edge, out, roll } = place;
            const lips = Math.max(3, Math.round(half / 0.22));
            for (let lip = 0; lip < lips; lip++) {
                const x = -half + ((lip + 0.5) / lips) * half * 2;
                const hang = Math.abs(rise) * (0.35 + roll(`hang${lip}`) * 0.5);
                context.mesh.ellipsoid(
                    trim,
                    [x, top - hang * 0.8, edge],
                    [(half / lips) * 1.6, hang * 0.82, 0.03 + roll(`out${lip}`) * 0.03],
                    [0, 1, 0],
                    0,
                    7,
                );
            }
        },
    },
    /** Ledges of split rock, two or three to a step, none quite over another. */
    shelved: {
        body: 'solid',
        step: (context, { half, side, trim, rise }, place) => {
            if (!place.marked) return;

            const layers = 3;
            const deep = Math.abs(rise) / layers;
            for (let layer = 0; layer < layers; layer++) {
                const [left, right] = [place.roll(`left${layer}`), place.roll(`right${layer}`)];
                const x: Vec2 = [-half + left * 0.12, half - right * 0.12];
                const proud = 0.012 + place.roll(`proud${layer}`) * 0.05;
                const y: Vec2 = [layer * deep + 0.004, (layer + 1) * deep - 0.008];
                onRiser(context, layer % 2 ? trim : side, place, x, y, proud);
            }
        },
    },
    /** Sand blown into the back of every step, deeper to one side. */
    sanded: {
        body: 'solid',
        step: (context, { half, trim, tread, rise }, place) => {
            const { foot, edge, out, marked, roll } = place;
            if (!marked) return;

            const deep = Math.abs(rise) * (0.45 + roll('deep') * 0.4);
            const reach = tread * (0.55 + roll('reach') * 0.35);
            const lean = roll('lean') < 0.5 ? 1 : -1;
            const [far, near] = [lean * half, -lean * half * (0.2 + roll('end') * 0.8)];
            // A drift lying in the corner under the riser: a slope from the riser down to the tread below it.
            const [back, front] = [edge + out * 0.003, edge + out * reach];
            context.mesh.quad(
                trim,
                [
                    [far, foot + deep, back],
                    [near, foot + deep * 0.15, back],
                    [near, foot + 0.003, edge + out * reach * 0.4],
                    [far, foot + 0.003, front],
                ],
                [0, reach / Math.hypot(reach, deep), (out * deep) / Math.hypot(reach, deep)],
            );
        },
    },
    /** Splinters of black rock standing up along both ends, and a crack still burning at the foot of each step. */
    fanged: {
        body: 'solid',
        step: (context, { half, side, trim, tread }, place) => {
            const { top, near, roll, index } = place;
            for (const sign of ends)
                for (let shard = 0; shard < 2; shard++) {
                    const tall = 0.1 + roll(`tall${sign}${shard}`) * 0.2;
                    const z = near + tread * (0.25 + shard * 0.5);
                    context.mesh.taperedTube(
                        side,
                        [sign * (half - 0.02), top - 0.16, z],
                        [sign * (half + 0.02 + tall * 0.25), top + tall, z + (roll(`lean${sign}${shard}`) - 0.5) * 0.1],
                        [0.07, 0.006],
                        5,
                    );
                }
            if (!place.marked || index % 2) return;

            const from = -half + roll('from') * half;
            onRiser(context, trim, place, [from, from + half * (0.5 + roll('long') * 0.5)], [0.004, 0.02], 0.006);
        },
    },
    /** Long bones laid end-on along every riser, as the walls of an ossuary are. */
    boned: {
        body: 'solid',
        step: (context, { half, trim, rise }, place) => {
            if (!place.marked) return;

            const { foot, edge, out, roll } = place;
            const bones = Math.round((half * 2 - 0.16) / 0.19);
            const y = foot + Math.abs(rise) * 0.5;
            for (let bone = 0; bone < bones; bone++) {
                const x = -half + 0.12 + bone * 0.19;
                const lift = (roll(`up${bone}`) - 0.5) * 0.05;
                for (const knuckle of [-0.03, 0.03])
                    context.mesh.taperedTube(
                        trim,
                        [x + knuckle, y + lift, edge - out * 0.005],
                        [x + knuckle, y + lift, edge + out * 0.025],
                        [0.04, 0.024],
                        6,
                    );
            }
        },
    },
    /** Old ledger stones laid for steps, each overhanging the next, moss in the joints. */
    ledgered: {
        body: 'solid',
        step: (context, { half, material, trim, tread }, place) => {
            if (!place.marked) return;

            const { roll } = place;
            lipOf(context, material, place, half + 0.045, { reach: 0.045, deep: 0.07 });
            const from = -half + roll('moss') * half;
            onTread(
                context,
                trim,
                place,
                [from, from + half * (0.4 + roll('long') * 0.6)],
                [tread - 0.06, tread],
                0.012,
            );
            onRiser(context, trim, place, [-half * roll('left'), half * roll('right')], [0, 0.03], 0.02);
        },
    },
} satisfies Record<string, StairFormSpec>;

/** Of fairs by day, kept or left to rot. */
const fairForms = {
    /** Boards painted in turn, two to a step. */
    striped: {
        body: 'skeletal',
        ownTreads: true,
        step: (context, { half, material, trim, tread }, { top, near, index }) => {
            for (const board of [0, 1])
                context.mesh.box(
                    (index + board) % 2 ? material : trim,
                    [-half + 0.05, top - 0.045, near + board * (tread / 2) + 0.006],
                    [half - 0.05, top, near + (board + 1) * (tread / 2) - 0.006],
                );
        },
        flight: (context, frame) =>
            onBothSides(context, frame.side, alongNosings(frame, -0.34, -0.03), [frame.half - 0.05, frame.half]),
    },
    /** Boards nobody has nailed down again: some askew, some short, here and there one gone. */
    broken: {
        body: 'skeletal',
        ownTreads: true,
        step: (context, { half, material, tread }, { top, near, roll }) => {
            const boards = 3;
            for (let board = 0; board < boards; board++) {
                if (board !== 1 && roll(`gone${board}`) < 0.12) continue;

                const short = roll(`short${board}`) < 0.2 ? half * 0.5 * roll(`by${board}`) : 0;
                const skew = (roll(`skew${board}`) - 0.5) * 0.05;
                const [z0, z1] = [board, board + 1].map((count) => near + (count / boards) * tread);
                context.mesh.prism(
                    material,
                    [
                        [-half + 0.05 + short, z0 + 0.012 + skew],
                        [half - 0.05, z0 + 0.012 - skew],
                        [half - 0.05, z1 - 0.012 - skew],
                        [-half + 0.05 + short, z1 - 0.012 + skew],
                    ],
                    [top - 0.04 - roll(`sunk${board}`) * 0.01, top - roll(`sunk${board}`) * 0.01],
                );
            }
        },
        flight: (context, frame) =>
            onBothSides(context, frame.trim, alongNosings(frame, -0.3, -0.05), [frame.half - 0.06, frame.half - 0.01]),
    },
} satisfies Record<string, StairFormSpec>;

export const outdoorForms = { ...landForms, ...rockForms, ...fairForms };
