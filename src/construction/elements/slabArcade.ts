import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import type { SlotInput } from '../MeshBatcher';
import { addGlow } from './lighting';
import { addPaintedDoor, doorwayOnFace } from './paintedDoors';
import type { SlabSurface } from './slabFacades';

/**
 * The foot of the megacity's fronts, which is all of them that anyone passes: pilotis under a canopy, and between them
 * shops with their goods still in the light, roller shutters, stair doors with their bells, and machines that sell to nobody.
 */

const neons = ['neonPink', 'neonCyan', 'neonAmber', 'neonGreen', 'neonViolet', 'neonRed'] as const;
const interiors = { shopAmber: 3, shopTeal: 1.6, shopRose: 1.6, shopIce: 1.4, shopViolet: 1.2 } as const;
/** The most lamps a chunk may have before its shops only glow. */
const mostShopLamps = 9;

/** One bay between two pilotis: its span, its foot and its head, and the wall it lies on. */
type ShopBay = { span: Vec2; bottom: number; head: number; front: number };

/** A box flat on the front, its back, which nothing sees, left out. */
const flush = ({ mesh }: SlabSurface, slot: SlotInput, x: Vec2, y: Vec2, z: Vec2): void =>
    mesh.box(slot, [x[0], y[0], z[0]], [x[1], y[1], z[1]], ['n']);

/** A row of characters in no alphabet over `span`, bars laid on a lattice three wide and five high. */
const drawScript = (surface: SlabSurface, slot: SlotInput, [x0, x1]: Vec2, [y0, y1]: Vec2, z: number): void => {
    const { random } = surface;
    const tall = y1 - y0;
    const count = Math.max(1, Math.floor((x1 - x0) / (tall * 0.95)));
    const [cell, thick] = [(x1 - x0) / count, tall * 0.13];
    const wide = Math.min(cell * 0.72, tall * 0.8);
    for (let character = 0; character < count; character++) {
        const x = x0 + (character + 0.5) * cell - wide / 2;
        for (const level of [0, 0.5, 1]) {
            if (!random.chance(0.72)) continue;

            const y = y0 + level * (tall - thick);
            flush(surface, slot, [x, x + wide], [y, y + thick], [z, z + 0.015]);
        }
        for (const side of [0, 1])
            for (const half of [0, 0.5]) {
                if (!random.chance(0.45)) continue;

                const left = x + side * (wide - thick);
                flush(
                    surface,
                    slot,
                    [left, left + thick],
                    [y0 + half * tall, y0 + (half + 0.5) * tall],
                    [z, z + 0.015],
                );
            }
    }
};

/** The sign over a bay: a light box with dark characters on it, or a dark board with characters in neon, some of them out. */
const drawFascia = (surface: SlabSurface, { span: [a, b], head, front }: ShopBay, from: number): void => {
    const { random, context } = surface;
    const [low, high]: Vec2 = [from, head - 0.45];
    flush(surface, 'metalDark', [a + 0.2, b - 0.2], [low, high], [front, front + 0.16]);
    const board: Vec2 = [a + 0.27, b - 0.27];
    const inner: Vec2 = [low + 0.06, high - 0.06];
    const letters: Vec2 = [inner[0] + 0.05, inner[1] - 0.05];
    const kind = random.weighted({ lightBox: 2.4, neon: 3, dead: 1.2 });
    if (kind === 'lightBox') {
        flush(surface, random.weighted(interiors), board, inner, [front + 0.16, front + 0.166]);
        drawScript(surface, 'darkPaint', [board[0] + 0.1, board[1] - 0.1], letters, front + 0.168);
        return;
    }
    flush(surface, 'darkPaint', board, inner, [front + 0.16, front + 0.166]);
    const words: Vec2 = [board[0] + 0.1, board[1] - 0.1];
    if (kind === 'dead') drawScript(surface, 'plasticBeige', words, letters, front + 0.168);
    else
        addGlow(
            context,
            random.pick(neons),
            { behavior: { kind: random.chance(0.25) ? 'flicker' : 'steady' } },
            (slot) => drawScript(surface, slot, words, letters, front + 0.168),
        );
};

/** The shutter over a bay, drawn `down` of the way, which rolls up as a door does. */
const drawShutter = (surface: SlabSurface, [a, b]: Vec2, [bottom, top]: Vec2, front: number, down: number): void => {
    const heights: Vec2 = [top - (top - bottom) * down, top];
    const doorway = doorwayOnFace([a, b], heights, front + 0.04);
    addPaintedDoor(surface.context, doorway, { style: 'metal', manner: 'shutter', motion: 'sink' }, () => {
        surface.mesh.box('shutterSteel', [a, heights[0], front + 0.04], [b, heights[1], front + 0.1], ['n', 'bottom']);
    });
};

/** Shelves of goods against the light at the back of a shop, a counter before them and a tube along its ceiling. */
const drawInterior = (surface: SlabSurface, [a, b]: Vec2, [bottom, top]: Vec2, front: number): void => {
    const { random, context } = surface;
    const glow = random.weighted(interiors);
    const lamp = context.lights.length < mostShopLamps;
    addGlow(
        context,
        glow,
        { ...(lamp ? { lightPosition: [(a + b) / 2, bottom + 1.7, front + 1], candela: 5 } : {}) },
        (slot) => flush(surface, slot, [a, b], [bottom, top], [front, front + 0.006]),
    );
    flush(surface, 'neonWhite', [a + 0.2, b - 0.2], [top - 0.16, top - 0.11], [front + 0.006, front + 0.02]);
    const isCounter = random.chance(0.4);
    const shelfFrom = bottom + (isCounter ? 1.35 : 0.5);
    for (let y = shelfFrom; y < top - 0.5; y += 0.46) {
        flush(surface, 'darkPaint', [a, b], [y, y + 0.04], [front + 0.006, front + 0.012]);
        for (let x = a + random.range(0.05, 0.2); x < b - 0.25; x += random.range(0.16, 0.36)) {
            const [wide, tall] = [random.range(0.07, 0.17), random.range(0.12, 0.36)];
            const good = random.pick([
                'darkPaint',
                'darkPaint',
                'plasticRed',
                'plasticYellow',
                'plasticBeige',
            ] as const);
            flush(surface, good, [x, x + wide], [y + 0.04, y + 0.04 + tall], [front + 0.006, front + 0.014]);
        }
    }
    flush(surface, 'metalDark', [a, b], [bottom, bottom + (isCounter ? 0.98 : 0.42)], [front + 0.006, front + 0.12]);
    if (isCounter) flush(surface, 'chrome', [a, b], [bottom + 0.98, bottom + 1.03], [front + 0.006, front + 0.24]);
};

/** The door to the stairs up to the flats: a steel leaf under a lit number, and a plate of bells, a few of them glowing. */
const drawStairDoor = (surface: SlabSurface, [a, b]: Vec2, [bottom, top]: Vec2, front: number): void => {
    const { random, context, mesh } = surface;
    const middle = (a + b) / 2;
    const leaf: Vec2 = [middle - 0.5, middle + 0.5];
    flush(
        surface,
        random.pick(['blockPanel', 'sewerWhiteTile', 'sewerGreenTile'] as const),
        [a, b],
        [bottom, top],
        [front, front + 0.03],
    );
    const face = front + 0.03;
    const handle = {
        at: [leaf[1] - 0.12, bottom + 1.05, face + 0.05] as [number, number, number],
        turn: 0.6,
        draw: () =>
            mesh.tube(
                'chrome',
                [leaf[1] - 0.12, bottom + 0.9, face + 0.09],
                [leaf[1] - 0.12, bottom + 1.2, face + 0.09],
                0.015,
                6,
            ),
    };
    addPaintedDoor(context, doorwayOnFace(leaf, [bottom, bottom + 2.15], face), { style: 'metal', handle }, () => {
        flush(
            surface,
            random.pick(['metalRust', 'metalPaint', 'paintTeal'] as const),
            leaf,
            [bottom, bottom + 2.15],
            [face, face + 0.05],
        );
        flush(
            surface,
            'shopIce',
            [middle - 0.14, middle + 0.14],
            [bottom + 1.45, bottom + 1.85],
            [face + 0.05, face + 0.056],
        );
    });
    addGlow(context, random.pick(['paleWindow', 'shopAmber'] as const), {}, (slot) =>
        flush(surface, slot, [middle - 0.42, middle + 0.42], [bottom + 2.27, bottom + 2.45], [face, face + 0.09]),
    );
    const plate = leaf[1] + 0.12;
    if (plate + 0.3 > b) return;

    flush(surface, 'chrome', [plate, plate + 0.26], [bottom + 1.1, bottom + 1.75], [face, face + 0.025]);
    for (let bell = 0; bell < 12; bell++) {
        const [x, y] = [plate + 0.05 + (bell % 3) * 0.065, bottom + 1.16 + Math.floor(bell / 3) * 0.14];
        const button = random.chance(0.25) ? 'shopAmber' : 'darkPaint';
        flush(surface, button, [x, x + 0.035], [y, y + 0.07], [face + 0.025, face + 0.032]);
    }
};

/** Machines side by side in a tiled niche, each a lit front of small goods over a slot. */
const drawMachines = (surface: SlabSurface, [a, b]: Vec2, [bottom, top]: Vec2, front: number): void => {
    const { random, mesh } = surface;
    flush(surface, 'sewerWhiteTile', [a, b], [bottom, top], [front, front + 0.02]);
    const count = Math.max(1, Math.floor((b - a) / 0.95));
    const pitch = (b - a) / count;
    for (let machine = 0; machine < count; machine++) {
        const [x0, x1] = [a + machine * pitch + 0.05, a + (machine + 1) * pitch - 0.05];
        const shell = random.pick(['plasticRed', 'metalPaint', 'machineBlue', 'machineWhite'] as const);
        const out = front + 0.42;
        mesh.box(shell, [x0, bottom, front], [x1, bottom + 1.9, out], ['n', 'bottom']);
        const pane = random.pick(['shopIce', 'shopTeal', 'shopRose', 'paleWindow'] as const);
        flush(surface, pane, [x0 + 0.07, x1 - 0.07], [bottom + 0.8, bottom + 1.78], [out, out + 0.006]);
        for (let shelf = 0; shelf < 3; shelf++)
            for (let x = x0 + 0.12; x < x1 - 0.16; x += 0.12) {
                const can = random.pick(['plasticRed', 'darkPaint', 'plasticYellow', 'machineBlue'] as const);
                const y = bottom + 0.88 + shelf * 0.3;
                flush(surface, can, [x, x + 0.07], [y, y + 0.17], [out + 0.006, out + 0.02]);
            }
        flush(surface, 'darkPaint', [x0 + 0.1, x1 - 0.1], [bottom + 0.25, bottom + 0.45], [out, out + 0.012]);
    }
};

const posters = [
    'plasticRed',
    'linen',
    'plasticYellow',
    'shopRose',
    'shopTeal',
    'fabricDark',
] as const satisfies readonly MaterialKey[];

/** What has gathered on a piloti over the years: bills pasted over one another, a meter and its conduit, or a slot of light. */
const dressPier = (surface: SlabSurface, x: number, [bottom, head]: Vec2, out: number): void => {
    const { random, mesh } = surface;
    const kind = random.weighted({ bills: 3, meter: 2, light: 1.4, bare: 1.6 });
    if (kind === 'bills')
        for (let bill = random.integer(2, 4); bill > 0; bill--) {
            const y = bottom + random.range(0.7, 2);
            const [left, lift] = [x + random.range(-0.2, -0.08), out + bill * 0.002];
            flush(surface, random.pick(posters), [left, left + 0.27], [y, y + random.range(0.28, 0.42)], [out, lift]);
        }
    else if (kind === 'meter') {
        mesh.box('metalPaint', [x - 0.15, bottom + 1.3, out], [x + 0.15, bottom + 1.75, out + 0.13], ['n']);
        flush(surface, 'shopIce', [x - 0.07, x + 0.07], [bottom + 1.55, bottom + 1.65], [out + 0.13, out + 0.135]);
        for (const at of [-0.08, 0.04])
            mesh.tube('metalDark', [x + at, bottom + 1.75, out + 0.05], [x + at, head, out + 0.05], 0.018, 5);
    } else if (kind === 'light')
        addGlow(surface.context, random.pick(neons), {}, (slot) =>
            flush(surface, slot, [x - 0.025, x + 0.025], [bottom + 0.4, head - 0.6], [out, out + 0.03]),
        );
};

/** One bay of the arcade between its pilotis. */
const drawBay = (surface: SlabSurface, bay: ShopBay, lit: number): void => {
    const { random } = surface;
    const { span, bottom, head, front } = bay;
    const inner: Vec2 = [span[0] + 0.25, span[1] - 0.25];
    const top = head - 0.95;
    const wide = inner[1] - inner[0];
    const kind = random.weighted({ shut: 2.2, half: 1.4, open: 3.4, stair: wide > 1.7 ? 1.2 : 0, machines: 1 });
    if (kind === 'open') drawInterior(surface, inner, [bottom, top], front);
    else if (kind === 'stair') drawStairDoor(surface, inner, [bottom, top], front);
    else if (kind === 'machines') drawMachines(surface, inner, [bottom, top], front);
    else {
        flush(
            surface,
            random.chance(lit * 3) ? 'litWindow' : 'darkWindow',
            inner,
            [bottom, top],
            [front, front + 0.006],
        );
        drawShutter(surface, inner, [bottom, top], front, kind === 'shut' ? 1 : random.range(0.35, 0.75));
    }
    drawFascia(surface, bay, top);
};

/** The arcade at a front's foot over `span`, from `bottom` to `head`: its pilotis, what is between them, and the canopy. */
export const drawArcade = (
    surface: SlabSurface,
    [x0, x1]: Vec2,
    [bottom, head]: Vec2,
    front: number,
    lit: number,
): void => {
    const { mesh } = surface;
    const columns = Math.max(1, Math.floor((x1 - x0) / 2.6));
    const pitch = (x1 - x0) / columns;
    for (let column = 0; column < columns; column++) {
        const span: Vec2 = [x0 + column * pitch, x0 + (column + 1) * pitch];
        if (surface.isClear({ span, heights: [bottom, head] })) drawBay(surface, { span, bottom, head, front }, lit);
    }
    for (let column = 0; column <= columns; column++) {
        const x = x0 + column * pitch;
        if (!surface.isClear({ span: [x - 0.3, x + 0.3], heights: [bottom, head] })) continue;

        mesh.box('concrete', [x - 0.24, bottom, front], [x + 0.24, head - 0.35, front + 0.45], ['bottom']);
        dressPier(surface, x, [bottom, head - 0.35], front + 0.45);
    }
    mesh.box('concrete', [x0, head - 0.4, 0], [x1, head - 0.25, front + 0.95], ['n']);
    mesh.box('metalDark', [x0, head - 0.47, front + 0.88], [x1, head - 0.2, front + 0.98]);
};
