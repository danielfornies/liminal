import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import {
    alongNosings,
    type FormFrame,
    formReach,
    lipOf,
    onBothSides,
    onRiser,
    onTread,
    type StairFormSpec,
} from './stairFormKit';

/** Both ends of a step, as the sign of the side each is on. */
const ends = [-1, 1] as const;

/** A box at one end of a step, from `x[0]` to `x[1]` off the flight's middle on the side `sign`. */
const atEnd = (context: ChunkContext, material: MaterialKey, sign: number, x: Vec2, y: Vec2, z: Vec2): void =>
    context.mesh.box(
        material,
        [Math.min(sign * x[0], sign * x[1]), y[0], Math.min(z[0], z[1])],
        [Math.max(sign * x[0], sign * x[1]), y[1], Math.max(z[0], z[1])],
    );

/** Lattice girders under a flight: a chord under the treads, one `deep` below it, and diagonals between. */
const addTruss = (context: ChunkContext, frame: FormFrame, deep: number): void => {
    const { half, throat, length, tread, low, trim } = frame;
    const bay = tread * 3;
    for (const sign of ends) {
        const x = sign * (half - 0.05);
        const upper = (along: number): Vec3 => [x, throat(along) - 0.08, along];
        const lower = (along: number): Vec3 => [x, Math.max(low - 0.02, throat(along) - deep), along];
        context.mesh.tube(trim, upper(0), upper(length), 0.04, 6);
        context.mesh.tube(trim, lower(0), lower(length), 0.04, 6);
        for (let along = 0; along + bay / 2 <= length; along += bay) {
            const [middle, end] = [along + bay / 2, Math.min(length, along + bay)];
            context.mesh.tube(trim, upper(along), lower(middle), 0.022, 5);
            context.mesh.tube(trim, lower(middle), upper(end), 0.022, 5);
        }
    }
};

/** Colours painted across a flight of a school or an arcade, one after another. */
const riserPaints = ['paintRed', 'paintYellow', 'paintGreen', 'paintBlue', 'paintTeal'] as const;
const pixelLights = ['neonPink', 'neonCyan', 'neonAmber', 'neonViolet', 'neonGreen'] as const;

/** The megastructure's own stairs, each a way of making a flight look too heavy or too light to be one. */
const megastructureForms = {
    /** Slabs stacked like strata, each running out past the flight as far as it pleases, a few lit along the end. */
    strata: {
        body: 'solid',
        step: (context, { half, side, trim, tread, rise }, { top, near, index, roll }) => {
            for (const sign of ends) {
                const jut = 0.06 + roll(`jut${sign}`) * (formReach - 0.08);
                const deep = Math.abs(rise) + 0.12 + roll(`deep${sign}`) * 0.2;
                atEnd(context, side, sign, [half - 0.04, half + jut], [top - deep, top - 0.01], [near, near + tread]);
                if ((index + (sign > 0 ? 2 : 0)) % 4 === 0)
                    atEnd(
                        context,
                        trim,
                        sign,
                        [half + jut, half + jut + 0.012],
                        [top - 0.09, top - 0.05],
                        [near + 0.03, near + tread - 0.03],
                    );
            }
        },
    },
    /** Slabs that seem to hang one over another: a deep dark slot under each, a thread of light at the back of it. */
    hovering: {
        body: 'solid',
        step: (context, { half, material, trim, rise }, place) => {
            if (!place.marked) return;

            const gap = Math.abs(rise) - 0.075;
            onRiser(context, 'darkPaint', place, [-half + 0.01, half - 0.01], [0.004, gap], 0.006);
            onRiser(context, trim, place, [-half + 0.06, half - 0.06], [gap - 0.03, gap - 0.012], 0.014);
            lipOf(context, material, place, half, { reach: 0.07, deep: 0.075 });
        },
    },
    /** A flight held in a cage of ribs: a fin standing up each side of every other step, lit down its inner edge. */
    ribbed: {
        body: 'solid',
        step: (context, { half, side, trim, tread, under }, { top, near, index }) => {
            if (index % 2) return;

            const z: Vec2 = [near + tread * 0.3, near + tread * 0.75];
            for (const sign of ends) {
                atEnd(context, side, sign, [half - 0.02, half + 0.26], [under(z[0]) - 0.35, top + 0.3], z);
                const lit: Vec2 = [z[0] + 0.05, z[1] - 0.05];
                atEnd(context, trim, sign, [half - 0.032, half - 0.02], [top + 0.05, top + 0.27], lit);
            }
        },
    },
    /** Slabs threaded on a spine of cast blocks, each block with a spur hanging under it, like a thing's backbone. */
    vertebrae: {
        body: 'skeletal',
        step: (context, { half, side, trim, tread, rise }, { top, near }) => {
            const under = top - 0.05;
            const middle = near + tread / 2;
            context.mesh.box(side, [-0.24, under - 0.24, near + 0.02], [0.24, under, near + tread - 0.02]);
            context.mesh.taperedTube(
                side,
                [0, under - 0.2, middle],
                [0, under - 0.3 - Math.abs(rise), middle],
                [0.09, 0.03],
                6,
            );
            for (const sign of ends)
                atEnd(context, trim, sign, [0.24, half - 0.1], [under - 0.028, under - 0.012], [middle, middle + 0.03]);
        },
    },
} satisfies Record<string, StairFormSpec>;

/** Of the mainframe. */
const mainframeForms = {
    /** Every riser the face of a machine: a dark panel with a row of small lamps along it, no two rows alike. */
    ported: {
        body: 'solid',
        nosed: true,
        step: (context, { half, side, trim, rise }, place) => {
            if (!place.marked) return;

            const high = Math.abs(rise);
            onRiser(context, 'serverBlack', place, [-half + 0.05, half - 0.05], [0.025, high - 0.03], 0.006);
            const lamps = Math.floor((half * 2 - 0.3) / 0.12);
            for (let lamp = 0; lamp < lamps; lamp++) {
                if (place.roll(`lamp${lamp}`) < 0.45) continue;

                const x = -half + 0.17 + lamp * 0.12;
                const color = place.roll(`color${lamp}`) < 0.8 ? 'rackGreen' : 'rackAmber';
                onRiser(context, color, place, [x, x + 0.03], [high / 2 - 0.008, high / 2 + 0.008], 0.012);
            }
            onRiser(context, trim, place, [half - 0.13, half - 0.07], [high / 2 - 0.012, high / 2 + 0.012], 0.012);
            lipOf(context, side, place, half, { reach: 0.03, deep: 0.025 });
        },
    },
} satisfies Record<string, StairFormSpec>;

/** Of baths and pools. */
const bathForms = {
    /** A course of mosaic along each edge and another across the riser, as pool steps are marked for swimmers. */
    banded: {
        body: 'solid',
        nosed: true,
        step: (context, { half, trim, rise }, place) => {
            if (!place.marked) return;

            onTread(context, trim, place, [-half + 0.01, half - 0.01], [0, 0.075]);
            const middle = Math.abs(rise) / 2;
            onRiser(context, trim, place, [-half + 0.01, half - 0.01], [middle - 0.03, middle + 0.03], 0.006);
        },
    },
    /** Risers of glowing glass behind a dark lip, so the flight is a ladder of light in a dark room. */
    lanterned: {
        body: 'solid',
        nosed: true,
        step: (context, { half, side, trim, rise }, place) => {
            if (!place.marked) return;

            onRiser(context, trim, place, [-half + 0.08, half - 0.08], [0.03, Math.abs(rise) - 0.05], 0.008);
            lipOf(context, side, place, half, { reach: 0.035, deep: 0.035 });
        },
    },
} satisfies Record<string, StairFormSpec>;

/** What a patched stair is mended with. */
const scrapPlates = ['rustBright', 'worksPlateGreen', 'rustDeep', 'worksPlate', 'hazardYellow', 'sootyIron'] as const;

/** Of the places people work and are taught in. */
const workingForms = {
    /** Pans of pressed steel, an upstand along both ends and an angle bolted over the edge. */
    panned: {
        body: 'solid',
        nosed: true,
        step: (context, { half, trim, tread }, place) => {
            const { top, near, edge, out } = place;
            for (const sign of ends)
                atEnd(context, trim, sign, [half - 0.025, half], [top - 0.1, top + 0.07], [near, near + tread]);
            if (!place.marked) return;

            onTread(context, trim, place, [-half + 0.03, half - 0.03], [0, 0.06], 0.007);
            onRiser(context, trim, place, [-half + 0.03, half - 0.03], [0.09, 0.15], 0.01);
            for (const x of [-half * 0.6, half * 0.6])
                context.mesh.cylinder('metalDark', [x, edge - out * 0.03], 0.012, [top, top + 0.013], { segments: 6 });
        },
    },
    /** Steps between two toothed racks, as if a great pinion climbed beside whoever walks up them. */
    racked: {
        body: 'solid',
        nosed: true,
        step: (context, { half, side, trim, tread, under }, place) => {
            const { top, near } = place;
            const teeth = 2;
            for (const sign of ends) {
                atEnd(
                    context,
                    side,
                    sign,
                    [half - 0.02, half + 0.07],
                    [under(near) - 0.05, top - 0.09],
                    [near, near + tread],
                );
                for (let tooth = 0; tooth < teeth; tooth++) {
                    const z = near + ((tooth + 0.25) / teeth) * tread;
                    atEnd(
                        context,
                        trim,
                        sign,
                        [half + 0.005, half + 0.07],
                        [top - 0.1, top + 0.045],
                        [z, z + tread / teeth / 2],
                    );
                }
            }
            if (place.marked) onTread(context, trim, place, [-half + 0.02, half - 0.02], [0, 0.05], 0.006);
        },
    },
    /** Steps mended over and over: offcuts of plate of every size and colour welded over the holes. */
    patched: {
        body: 'solid',
        step: (context, { half, trim, tread, rise }, place) => {
            if (!place.marked) return;

            const scrap = (salt: string) => scrapPlates[Math.floor(place.roll(salt) * scrapPlates.length)];
            const width = half * (0.5 + place.roll('width') * 0.7);
            const left = -half + 0.02 + place.roll('left') * (2 * half - 0.04 - width);
            onTread(
                context,
                scrap('tread'),
                place,
                [left, left + width],
                [0.01, tread * (0.55 + place.roll('deep') * 0.4)],
                0.008,
            );
            const plate = half * (0.4 + place.roll('plate') * 0.6);
            const from = -half + 0.02 + place.roll('from') * (2 * half - 0.04 - plate);
            onRiser(context, scrap('riser'), place, [from, from + plate], [0.01, Math.abs(rise) * 0.8], 0.01);
            if (place.roll('angle') < 0.6)
                onTread(context, trim, place, [-half + 0.02, half - 0.02], [0, 0.035], 0.011);
        },
    },
    /** Treads let into a frame of metal, like a tile of carpet in its tray. */
    inlaid: {
        body: 'solid',
        nosed: true,
        step: (context, { half, trim, tread }, place) => {
            if (!place.marked) return;

            onTread(context, trim, place, [-half + 0.05, half - 0.05], [0, 0.03]);
            onTread(context, trim, place, [-half + 0.05, half - 0.05], [tread - 0.045, tread - 0.02]);
            for (const sign of ends) {
                const x: Vec2 = sign > 0 ? [half - 0.08, half - 0.05] : [-half + 0.05, -half + 0.08];
                onTread(context, trim, place, x, [0.03, tread - 0.045]);
            }
        },
    },
    /** Every riser painted a colour of its own, up through them all and round again. */
    coloured: {
        body: 'solid',
        nosed: true,
        step: (context, { half, trim, rise }, place) => {
            if (!place.marked) return;

            const paint = riserPaints[place.index % riserPaints.length];
            onRiser(context, paint, place, [-half + 0.01, half - 0.01], [0.004, Math.abs(rise) - 0.03], 0.006);
            onTread(context, trim, place, [-half + 0.02, half - 0.02], [0, 0.05]);
        },
    },
    /** Hazard blocks along the edge and a kerb up each side, as in a garage. */
    hatched: {
        body: 'solid',
        step: (context, frame, place) => {
            const { half, trim } = frame;
            if (!place.marked) return;

            const block = 0.17;
            for (let x = -half + 0.03, count = 0; x + block <= half; x += block, count++)
                onTread(context, (count + place.index) % 2 ? 'darkPaint' : trim, place, [x, x + block], [0, 0.07]);
        },
        flight: (context, frame) =>
            onBothSides(context, frame.side, alongNosings(frame, -0.1, 0.09), [frame.half - 0.04, frame.half + 0.08]),
    },
    /** A gutter let into the steps down one side, a grate on each tread and slime on every riser under it. */
    gullied: {
        body: 'solid',
        step: (context, { half, trim, tread, rise }, place) => {
            if (!place.marked) return;

            const x: Vec2 = [-half + 0.07, -half + 0.27];
            onTread(context, 'darkPaint', place, x, [0, tread]);
            for (let bar = 0; bar < 4; bar++)
                onTread(context, trim, place, [x[0] + bar * 0.055, x[0] + bar * 0.055 + 0.018], [0, tread], 0.012);
            onRiser(context, 'seepMoss', place, [x[0] - 0.03, x[1] + 0.03], [0, Math.abs(rise) - 0.02], 0.006);
        },
    },
    /** An escalator's steps, cleats running up every tread and a yellow line along its edge, whether or not they ever moved. */
    combed: {
        body: 'solid',
        step: (context, { half, trim, tread, rise }, place) => {
            if (!place.marked) return;

            onRiser(context, 'metalDark', place, [-half + 0.01, half - 0.01], [0.002, Math.abs(rise)], 0.008);
            const wide = half * 2 - 0.12;
            const cleats = Math.min(12, Math.round(wide / 0.13));
            for (let cleat = 0; cleat < cleats; cleat++) {
                const x = -half + 0.06 + ((cleat + 0.5) / cleats) * wide;
                onTread(context, trim, place, [x - 0.028, x + 0.028], [0.06, tread - 0.01], 0.009);
            }
            onTread(context, 'paintYellow', place, [-half + 0.05, half - 0.05], [0.005, 0.045], 0.01);
        },
    },
    /** A chest of drawers under every step, each front with a finger's slot to pull it by. */
    drawers: {
        body: 'solid',
        step: (context, { half, trim, rise }, place) => {
            if (!place.marked) return;

            const fronts = Math.max(1, Math.round((half * 2) / 0.8));
            const wide = (half * 2 - 0.04) / fronts;
            for (let front = 0; front < fronts; front++) {
                const x = -half + 0.02 + front * wide;
                onRiser(context, trim, place, [x + 0.012, x + wide - 0.012], [0.015, Math.abs(rise) - 0.025], 0.016);
                const pull = x + wide / 2;
                onRiser(context, 'darkPaint', place, [pull - 0.06, pull + 0.06], [0.1, 0.122], 0.018);
            }
        },
    },
} satisfies Record<string, StairFormSpec>;

/** Of the grand halls, the churches and the places above the sky. */
const grandForms = {
    /** A carpet down the middle, held at the foot of every riser by a brass rod in two eyes. */
    rodded: {
        body: 'solid',
        carpeted: true,
        step: (context, { half, trim, tread, rise }, place) => {
            const runner = Math.max(0.35, half * 0.72);
            onTread(context, trim, place, [-runner, runner], [0, tread], 0.008);
            if (!place.marked) return;

            onRiser(context, trim, place, [-runner, runner], [0, Math.abs(rise)], 0.01);
            const { foot, edge, out } = place;
            const z = edge + out * 0.02;
            context.mesh.tube(
                'brass',
                [-runner - 0.08, foot + 0.02, z],
                [runner + 0.08, foot + 0.02, z],
                0.009,
                6,
                true,
            );
            for (const sign of ends) context.mesh.sphere('brass', [sign * (runner + 0.08), foot + 0.022, z], 0.018, 6);
        },
    },
    /** A cut string: a carved scroll under the end of every tread, and a moulded lip returning round it. */
    bracketed: {
        body: 'solid',
        nosed: true,
        step: (context, { half, trim, tread, rise }, place) => {
            const { top, near, edge, out } = place;
            if (!place.marked) return;

            lipOf(context, trim, place, half + 0.05, { reach: 0.03, deep: 0.035 });
            for (const sign of ends) {
                const face = (z: number, y: number, radius: number) =>
                    context.mesh.tube(
                        trim,
                        [sign * (half - 0.01), y, z],
                        [sign * (half + 0.035), y, z],
                        radius,
                        10,
                        true,
                    );
                atEnd(context, trim, sign, [half, half + 0.05], [top - 0.035, top + 0.003], [near, near + tread]);
                face(edge - out * 0.07, top - 0.09, 0.05);
                face(edge - out * 0.17, top - 0.07 - Math.abs(rise) * 0.1, 0.032);
            }
        },
    },
    /** Treads worn hollow down the middle by eight hundred years of feet, so only their ends keep their height. */
    worn: {
        body: 'solid',
        step: (context, { half, material, tread }, place) => {
            const reach = tread - 0.02;
            const hollow = 0.6 + place.roll('worn') * 0.25;
            for (const sign of ends)
                for (const [share, proud] of [
                    [hollow, 0.005],
                    [(1 + hollow) / 2, 0.011],
                    [(3 + hollow) / 4, 0.017],
                ]) {
                    const x: Vec2 = sign > 0 ? [half * share, half] : [-half, -half * share];
                    if (place.marked) onTread(context, material, place, x, [0, reach], proud);
                }
        },
    },
    /** Rays of gilt standing up each riser, tallest in the middle, as if a sun rose behind every step. */
    rayed: {
        body: 'solid',
        nosed: true,
        step: (context, { half, trim, rise }, place) => {
            if (!place.marked) return;

            onTread(context, trim, place, [-half + 0.02, half - 0.02], [0, 0.03]);
            const height = Math.abs(rise) - 0.02;
            const rays = Math.max(3, Math.round(half / 0.14));
            for (let ray = -rays; ray <= rays; ray++) {
                const x = (ray / rays) * (half - 0.06);
                const tall = height * (0.25 + 0.7 * Math.cos((ray / rays) * (Math.PI / 2)));
                onRiser(context, trim, place, [x - 0.012, x + 0.012], [0, tall], 0.006);
            }
        },
    },
    /** Two lines of bronze let into each tread along its edge, and one round a sunk panel in the riser. */
    inlined: {
        body: 'solid',
        nosed: true,
        step: (context, { half, trim, rise }, place) => {
            if (!place.marked) return;

            const x: Vec2 = [-half + 0.1, half - 0.1];
            onTread(context, trim, place, x, [0.04, 0.052], 0.003);
            onTread(context, trim, place, x, [0.075, 0.087], 0.003);
            const [low, high] = [0.035, Math.abs(rise) - 0.035];
            for (const y of [low, high - 0.01]) onRiser(context, trim, place, x, [y, y + 0.01], 0.004);
            for (const side of x) onRiser(context, trim, place, [side - 0.005, side + 0.005], [low, high], 0.004);
        },
    },
    /** Glass pinned at its corners to two thin rails, with nothing else between the feet and the air. */
    pinned: {
        body: 'skeletal',
        step: (context, { half, trim, tread }, { top, near }) => {
            for (const sign of ends)
                for (const z of [near + 0.05, near + tread - 0.05])
                    context.mesh.cylinder(trim, [sign * (half - 0.07), z], 0.022, [top - 0.13, top + 0.006], {
                        segments: 8,
                    });
        },
        flight: (context, { half, throat, trim, length }) => {
            for (const sign of ends) {
                const x = sign * (half - 0.07);
                context.mesh.tube(trim, [x, throat(0) - 0.13, 0], [x, throat(length) - 0.13, length], 0.028, 8);
            }
        },
    },
    /** Treads broken across and never mended, their pieces hanging a finger apart. */
    splintered: {
        body: 'skeletal',
        ownTreads: true,
        step: (context, { half, material, trim, tread }, { top, near, roll }) => {
            const breaks = [-half, -half + half * (0.4 + roll('a') * 0.5), half * (0.2 + roll('b') * 0.5), half];
            breaks.slice(1).forEach((to, piece) => {
                const slant = (roll(`slant${piece}`) - 0.5) * 0.12;
                const from = breaks[piece];
                context.mesh.prism(
                    material,
                    [
                        [from + 0.015, near + 0.006],
                        [to - 0.015 + (piece < 2 ? slant : 0), near + 0.006],
                        [to - 0.015, near + tread - 0.006],
                        [from + 0.015 + (piece ? -slant : 0), near + tread - 0.006],
                    ],
                    [top - 0.05, top],
                );
            });
            context.mesh.box(
                trim,
                [-half, top - 0.09, near + tread / 2 - 0.02],
                [half, top - 0.05, near + tread / 2 + 0.02],
            );
        },
    },
} satisfies Record<string, StairFormSpec>;

/** Of galleries, concrete halls and houses. */
const roomForms = {
    /** One plate of concrete folded into steps, as thin underneath as it is on top. */
    folded: {
        body: 'skeletal',
        ownTreads: true,
        step: (context, { half, material, tread, rise }, { top, near, foot, edge, out, marked }) => {
            const thick = 0.1;
            context.mesh.box(material, [-half, top - thick, near], [half, top, near + tread]);
            if (!marked) return;

            const back = edge - out * thick;
            context.mesh.box(
                material,
                [-half, foot - thick, Math.min(edge, back)],
                [half, foot + Math.abs(rise) - thick, Math.max(edge, back)],
            );
        },
    },
    /** White blocks standing a shadow's width off one another. */
    shadowed: {
        body: 'solid',
        step: (context, { half, material }, place) => {
            if (!place.marked) return;

            onRiser(context, 'darkPaint', place, [-half + 0.03, half - 0.03], [0.002, 0.03], 0.005);
            lipOf(context, material, place, half, { reach: 0.012, deep: 0.02 });
        },
    },
    /** Painted risers between dark treads, a bead under every edge and a skirting stepping up with them. */
    skirted: {
        body: 'solid',
        nosed: true,
        step: (context, { half, trim, tread, rise }, place) => {
            const { top, near, edge, out } = place;
            for (const sign of ends)
                atEnd(context, trim, sign, [half - 0.022, half], [top - 0.02, top + 0.16], [near, near + tread]);
            if (!place.marked) return;

            onRiser(context, trim, place, [-half + 0.022, half - 0.022], [0.004, Math.abs(rise) - 0.03], 0.006);
            const z = edge + out * 0.012;
            context.mesh.tube(trim, [-half + 0.02, top - 0.045, z], [half - 0.02, top - 0.045, z], 0.01, 6);
        },
    },
} satisfies Record<string, StairFormSpec>;

/** Of the city at night, its clubs, arcades and fairs. */
const nightForms = {
    /** A riser of coloured lamps, no two steps the same, as if a score ran up the stair. */
    pixelled: {
        body: 'solid',
        step: (context, { half, rise }, place) => {
            if (!place.marked) return;

            const cells = Math.max(3, Math.round((half * 2) / 0.22));
            const wide = (half * 2 - 0.08) / cells;
            for (let cell = 0; cell < cells; cell++) {
                const roll = place.roll(`cell${cell}`);
                const x = -half + 0.04 + cell * wide;
                const light = roll < 0.45 ? 'darkPaint' : pixelLights[Math.floor(roll * 97) % pixelLights.length];
                onRiser(context, light, place, [x + 0.02, x + wide - 0.02], [0.035, Math.abs(rise) - 0.035], 0.008);
            }
        },
    },
    /** Arrowheads of light pointing up every riser. */
    chevroned: {
        body: 'solid',
        nosed: true,
        step: (context, { half, trim, rise }, place) => {
            if (!place.marked) return;

            const { foot, edge, out } = place;
            const arrows = Math.max(1, Math.round(half / 0.35));
            const z = edge + out * 0.006;
            const middle = foot + Math.abs(rise) / 2;
            for (let arrow = 0; arrow < arrows; arrow++) {
                const x = ((arrow + 0.5) / arrows) * 2 * half - half;
                for (const sign of ends)
                    context.mesh.orientedBox(
                        trim,
                        [x + sign * 0.075, middle, z],
                        [0.18, 0.018, 0.008],
                        [0, 0, -sign * 0.6],
                    );
            }
        },
    },
    /** Kerb stones laid in courses, the joints of each step breaking with those of the last. */
    coursed: {
        body: 'solid',
        step: (context, { half, tread, rise }, place) => {
            if (!place.marked) return;

            const stone = 0.62;
            const shift = place.index % 2 ? stone / 2 : 0;
            for (let x = -half + shift + stone * 0.6; x < half - 0.08; x += stone) {
                onRiser(context, 'darkPaint', place, [x - 0.005, x + 0.005], [0, Math.abs(rise)], 0.002);
                onTread(context, 'darkPaint', place, [x - 0.005, x + 0.005], [0, tread], 0.002);
            }
            onTread(context, 'darkPaint', place, [-half + 0.02, half - 0.02], [0.14, 0.147], 0.002);
        },
    },
    /** Conduits clipped up both sides of the flight, a strap over them every few steps. */
    piped: {
        body: 'solid',
        nosed: true,
        step: (context, { half, trim }, place) => {
            if (place.marked) onTread(context, trim, place, [-half + 0.02, half - 0.02], [0, 0.045]);
            if (place.index % 4 !== 1) return;

            for (const sign of ends)
                atEnd(
                    context,
                    'metalDark',
                    sign,
                    [half - 0.01, half + 0.17],
                    [place.top - 0.31, place.top - 0.03],
                    [place.near + 0.1, place.near + 0.14],
                );
        },
        flight: (context, { half, nosing, length, side }) => {
            for (const sign of ends)
                for (const [out, drop, radius, material] of [
                    [0.05, 0.1, 0.045, 'metalRust'],
                    [0.06, 0.22, 0.055, 'metalPaint'],
                    [0.14, 0.15, 0.025, side],
                ] as const)
                    context.mesh.tube(
                        material,
                        [sign * (half + out), nosing(0) - drop, 0],
                        [sign * (half + out), nosing(length) - drop, length],
                        radius,
                        8,
                    );
        },
    },
    /** A fire escape: each tread a few round bars between two flat straps. */
    barred: {
        body: 'skeletal',
        ownTreads: true,
        step: (context, { half, trim, material, tread }, { top, near }) => {
            const bars = 6;
            for (let bar = 0; bar < bars; bar++) {
                const z = near + ((bar + 0.5) / bars) * tread;
                context.mesh.tube(material, [-half + 0.02, top - 0.014, z], [half - 0.02, top - 0.014, z], 0.014, 5);
            }
            for (const x of [-half + 0.03, 0, half - 0.03])
                context.mesh.box(trim, [x - 0.008, top - 0.06, near], [x + 0.008, top - 0.012, near + tread]);
        },
        flight: (context, frame) =>
            onBothSides(context, frame.trim, alongNosings(frame, -0.3, -0.02), [frame.half - 0.012, frame.half]),
    },
    /** A tenement's: both ends of every step whitened by hand each week, and the stone bare up the middle, where feet go. */
    whitened: {
        body: 'solid',
        step: (context, { half, trim, tread, rise }, place) => {
            const reach = Math.min(0.2, half * 0.3) + place.roll('brush') * 0.015;
            for (const sign of ends) {
                const x: Vec2 = sign > 0 ? [half - reach, half - 0.005] : [-half + 0.005, -half + reach];
                if (place.marked) onTread(context, trim, place, x, [0, tread]);
                onRiser(context, trim, place, x, [0, Math.abs(rise)], 0.004);
            }
        },
    },
    /** An empty house's: painted steps worn to the wood up the middle, and the brass eyes of carpet rods the carpet is gone from. */
    uncarpeted: {
        body: 'solid',
        step: (context, { half, trim, tread, rise }, place) => {
            const carpet = Math.max(0.3, half * 0.68);
            const reach = carpet * (0.62 + place.roll('wear') * 0.3);
            const aside = (place.roll('aside') - 0.5) * 0.1;
            const x: Vec2 = [aside - reach, aside + reach];
            if (place.marked) onTread(context, trim, place, x, [0, tread]);
            onRiser(context, trim, place, [x[0] * 0.7, x[1] * 0.7], [0, Math.abs(rise) * 0.5], 0.004);
            if (!place.marked) return;

            const { foot, edge, out } = place;
            for (const sign of ends)
                context.mesh.sphere('brass', [sign * (carpet + 0.05), foot + 0.022, edge + out * 0.01], 0.016, 5);
        },
    },
    /** A stage's stair: steel plate on lattice girders. */
    trussed: { body: 'skeletal', flight: (context, frame) => addTruss(context, frame, 0.5) },
    /** A conservatory's cast iron: each tread carried on a scroll at either end, between two slim strings. */
    wrought: {
        body: 'skeletal',
        step: (context, { half, trim, tread }, { top, near }) => {
            const [turns, radius] = [8, 0.085];
            for (const sign of ends) {
                const x = sign * (half - 0.05);
                const point = (turn: number): Vec3 => {
                    const angle = (turn / turns) * Math.PI * 2;
                    const reach = radius * (1 - (turn / turns) * 0.55);
                    return [x, top - 0.14 + Math.sin(angle) * reach, near + tread / 2 + Math.cos(angle) * reach];
                };
                for (let turn = 0; turn < turns; turn++)
                    context.mesh.tube(trim, point(turn), point(turn + 1), 0.011, 4);
            }
        },
        flight: (context, frame) =>
            onBothSides(context, frame.trim, alongNosings(frame, -0.3, -0.24), [
                frame.half - 0.065,
                frame.half - 0.035,
            ]),
    },
    /** Fairground boards with a bulb burning at each end of every step. */
    bulbed: {
        body: 'skeletal',
        step: (context, { half, trim, tread }, { top, near, index, roll }) => {
            for (const sign of ends) {
                const centre: Vec3 = [sign * (half + 0.035), top - 0.05, near + tread / 2];
                context.mesh.sphere(roll(`bulb${sign}`) < 0.82 ? 'bulbWarm' : 'deadBulb', centre, 0.032, 8);
            }
            if (index % 2) context.mesh.box(trim, [-half, top - 0.075, near], [half, top - 0.05, near + 0.03]);
        },
        flight: (context, frame) =>
            onBothSides(context, frame.trim, alongNosings(frame, -0.32, -0.02), [frame.half - 0.03, frame.half]),
    },
} satisfies Record<string, StairFormSpec>;

export const builtForms = {
    ...megastructureForms,
    ...mainframeForms,
    ...bathForms,
    ...workingForms,
    ...grandForms,
    ...roomForms,
    ...nightForms,
};
