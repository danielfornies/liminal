import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { FacadePatch } from './facadeSite';
import { addGlow } from './lighting';
import type { SlabSurface } from './slabFacades';

/**
 * The other ways a front of the megacity is built over its shops, beside the flats of `slabFacades.ts`: sleeping pods
 * plugged in ranks into a core, blocks of storeys stepped out over one another with light under their lips, and a front
 * worn inside out, its lift, its ducts and its braces on the outside. Each front keeps to one from foot to top.
 */

/** Nothing on a front stands further out of it than this, in metres, so that signs hung further out clear it. */
export const slabReach = 0.95;

/** What shows in a window with someone behind it, and how often each. */
export const litPanes = {
    litWindow: 6,
    shopAmber: 4,
    paleWindow: 1.6,
    shopTeal: 0.8,
    shopViolet: 0.8,
    shopRose: 0.8,
} as const satisfies Partial<Record<MaterialKey, number>>;

const lipColors = ['neonCyan', 'neonPink', 'neonAmber', 'neonViolet'] as const satisfies readonly MaterialKey[];

/** Where on a front's storeys an order is drawn, and the share of its windows lit. */
type Storeys = { span: Vec2; heights: Vec2; front: number; lit: number };

const patchOf = (span: Vec2, heights: Vec2): FacadePatch => ({ span, heights });

/** A ribbon of glass over `span` between two heights, `out` from the wall, mullions along it and some of its panes lit. */
const glassRibbon = (
    { mesh, random }: SlabSurface,
    [x0, x1]: Vec2,
    [low, high]: Vec2,
    { out, lit }: { out: number; lit: number },
): void => {
    mesh.box('darkWindow', [x0, low, out], [x1, high, out + 0.006], ['n', 'top', 'bottom', 'e', 'w']);
    const panes = Math.max(1, Math.round((x1 - x0) / 1.25));
    const pitch = (x1 - x0) / panes;
    for (let pane = 0; pane < panes; pane++) {
        const x = x0 + pane * pitch;
        if (random.chance(lit)) {
            const blind = random.chance(0.4) ? random.range(0.2, 0.7) * (high - low) : 0;
            const flat = ['n', 'top', 'bottom', 'e', 'w'] as const;
            mesh.box(random.weighted(litPanes), [x, low, out + 0.006], [x + pitch, high - blind, out + 0.012], flat);
        }
        if (pane > 0) mesh.box('metalDark', [x - 0.025, low, out], [x + 0.025, high, out + 0.06], ['n']);
    }
};

const podShells = ['streakedConcrete', 'metalPaint', 'streakedDark', 'blockConcrete'] as const;

/** One pod plugged into the front, standing `out` of it, with a round window in its face. */
const drawPod = (
    { mesh, random }: SlabSurface,
    [x, y]: Vec2,
    { front, out, lit, shell }: { front: number; out: number; lit: number; shell: MaterialKey },
): void => {
    const [half, high] = [1.08, 2.4];
    mesh.box(shell, [x - half, y, front], [x + half, y + high, out], ['n']);
    const middle = y + high * 0.54;
    mesh.tube('metalDark', [x, middle, out - 0.02], [x, middle, out + 0.05], 0.66, 14, true);
    const pane = random.chance(lit) ? random.weighted(litPanes) : 'darkWindow';
    mesh.tube(pane, [x, middle, out], [x, middle, out + 0.06], 0.54, 14, true);
    if (random.chance(0.3))
        mesh.box('metalDark', [x - half + 0.1, y + 0.1, out], [x + half - 0.1, y + 0.3, out + 0.04]);
};

/** Pods in ranks, each second one standing further out, and gaps where one was pulled and never put back. */
const drawPods = (surface: SlabSurface, { span: [x0, x1], heights: [bottom, top], front, lit }: Storeys): void => {
    const { mesh, random } = surface;
    const shell = random.pick(podShells);
    const columns = Math.max(1, Math.floor((x1 - x0) / 2.34));
    const pitch = (x1 - x0) / columns;
    for (let row = 0; bottom + 0.2 + (row + 1) * 2.6 < top; row++)
        for (let column = 0; column < columns; column++) {
            const [x, y] = [x0 + (column + 0.5) * pitch, bottom + 0.2 + row * 2.6];
            if (!surface.isClear(patchOf([x - 1.1, x + 1.1], [y, y + 2.5]))) continue;

            if (random.chance(0.08)) {
                mesh.box('darkWindow', [x - 0.9, y + 0.2, front], [x + 0.9, y + 2.2, front + 0.01], ['n']);
                for (const at of [-0.7, 0.7])
                    mesh.box(
                        'metalRust',
                        [x + at - 0.06, y + 0.1, front],
                        [x + at + 0.06, y + 0.25, front + 0.5],
                        ['n'],
                    );
                continue;
            }
            const out = (row + column) % 2 ? slabReach - 0.06 : 0.5;
            drawPod(surface, [x, y], { front, out: Math.max(out, front + 0.25), lit: lit * 2, shell });
        }
};

/** Blocks two or three storeys high, stepped out over one another, a line of light under the lip of each that overhangs. */
const drawSteps = (surface: SlabSurface, { span: [x0, x1], heights: [bottom, top], front, lit }: Storeys): void => {
    const { mesh, random, context } = surface;
    const facing = random.pick(['blockConcrete', 'panelConcrete', 'blockPanel'] as const);
    const color = random.pick(lipColors);
    const storey = 3;
    let previous = front;
    for (let from = bottom; from + storey < top; ) {
        const storeys = Math.min(random.integer(2, 3), Math.floor((top - from) / storey));
        const to = from + storeys * storey;
        const isFar = previous < 0.55;
        const out = Math.max(front + 0.02, isFar ? random.range(0.7, slabReach) : random.range(0.06, 0.4));
        const inset: Vec2 = isFar ? [x0 + 0.02, x1 - 0.02] : [x0 + random.range(0, 0.5), x1 - random.range(0, 0.5)];
        const base = from;
        from = to;
        if (!surface.isClear(patchOf([x0, x1], [base, to]))) continue;

        mesh.box(facing, [inset[0], base, 0], [inset[1], to, out], ['n']);
        for (let floor = 0; floor < storeys; floor++) {
            const sill = base + floor * storey + 0.95;
            glassRibbon(surface, [inset[0] + 0.3, inset[1] - 0.3], [sill, sill + 1.45], { out, lit: lit * 1.6 });
            mesh.box('metalDark', [inset[0], sill - 0.1, out], [inset[1], sill - 0.02, out + 0.05], ['n']);
        }
        if (out > previous + 0.25)
            addGlow(context, color, {}, (slot) =>
                mesh.box(slot, [inset[0] + 0.1, base - 0.05, out - 0.09], [inset[1] - 0.1, base, out - 0.02], ['top']),
            );
        previous = out;
    }
};

/** A lift shaft up the front, a lit slot behind its frame, and its car stopped somewhere up it with the light on. */
const drawLift = ({ mesh, random, context }: SlabSurface, x: number, [bottom, top]: Vec2, front: number): void => {
    const [half, out] = [0.85, slabReach - 0.05];
    mesh.box('blockPanel', [x - half, bottom, 0], [x + half, top, front + 0.12], ['n']);
    const glow = random.pick(['shopIce', 'shopTeal', 'shopViolet'] as const);
    mesh.box(glow, [x - 0.16, bottom + 0.2, front + 0.12], [x + 0.16, top - 0.2, front + 0.13], ['n']);
    for (const side of [-half, half - 0.09])
        mesh.box('metalDark', [x + side, bottom, out - 0.09], [x + side + 0.09, top, out]);
    for (let y = bottom + 0.6; y < top; y += 3)
        mesh.box('metalDark', [x - half, y, out - 0.09], [x + half, y + 0.09, out], ['n']);
    const car = random.range(bottom + 1, Math.max(bottom + 1.1, top - 4));
    mesh.box('metalPaint', [x - half + 0.12, car, front + 0.15], [x + half - 0.12, car + 2.5, out - 0.12]);
    addGlow(context, 'paleWindow', {}, (slot) =>
        mesh.box(slot, [x - 0.55, car + 0.8, out - 0.12], [x + 0.55, car + 2.2, out - 0.1], ['n']),
    );
};

/** Steel laid over the front in crosses three storeys high, from one end of `span` to the other. */
const drawBraces = ({ mesh }: SlabSurface, [x0, x1]: Vec2, [bottom, top]: Vec2): void => {
    const [out, rise] = [0.62, 9.3];
    for (const x of [x0 + 0.12, x1 - 0.12])
        mesh.box('metalDark', [x - 0.11, bottom, out - 0.1], [x + 0.11, top, out + 0.1]);
    for (let y = bottom; y < top - 3; y += rise) {
        const to = Math.min(top, y + rise);
        mesh.tube('metalDark', [x0 + 0.12, y, out], [x1 - 0.12, to, out], 0.09, 6);
        mesh.tube('metalDark', [x1 - 0.12, y, out], [x0 + 0.12, to, out], 0.09, 6);
        mesh.box('metalDark', [x0, y - 0.1, out - 0.12], [x1, y + 0.1, out + 0.12]);
    }
};

/** Ducts up the front side by side, collared where they are fixed to it, one of them turning in at the top. */
const drawDucts = ({ mesh, random }: SlabSurface, x: number, [bottom, top]: Vec2, front: number): void => {
    const count = random.integer(2, 3);
    for (let duct = 0; duct < count; duct++) {
        const [at, radius] = [x + (duct - (count - 1) / 2) * 0.5, 0.2];
        const [z, head] = [front + 0.3, top - 0.8 - duct * random.range(1.5, 5)];
        const metal = random.pick(['metalPaint', 'metalRust', 'chrome'] as const);
        mesh.tube(metal, [at, bottom - 0.4, z], [at, head, z], radius, 10);
        mesh.tube(metal, [at, head - radius, z], [at, head - radius, 0], radius, 8);
        for (let y = bottom + 1; y < head - 0.4; y += 4.6)
            mesh.box('metalDark', [at - 0.24, y, front], [at + 0.24, y + 0.12, z + 0.23], ['n']);
    }
};

/** A front worn inside out: glass between bare floor slabs, braced in steel, its lift and its ducts up the outside. */
const drawInsideOut = (surface: SlabSurface, { span: [x0, x1], heights: [bottom, top], front, lit }: Storeys): void => {
    const { mesh, random } = surface;
    const storey = 3.1;
    for (let floor = bottom; floor + 2.4 < top; floor += storey) {
        if (!surface.isClear(patchOf([x0, x1], [floor, floor + storey]))) continue;

        mesh.box('concrete', [x0, floor - 0.16, 0], [x1, floor + 0.12, front + 0.3], ['n']);
        glassRibbon(surface, [x0 + 0.1, x1 - 0.1], [floor + 0.12, floor + storey - 0.16], {
            out: front,
            lit: lit * 1.5,
        });
    }
    if (!surface.isClear(patchOf([x0, x1], [bottom, top]))) return;

    const wide = x1 - x0;
    const liftLeft = random.chance(0.5);
    if (wide > 3.6) drawLift(surface, liftLeft ? x0 + 1.1 : x1 - 1.1, [bottom, top], front);
    if (wide > 5) drawDucts(surface, liftLeft ? x1 - 1.1 : x0 + 1.1, [bottom, top], front);
    const left = wide > 3.6 ? 2.1 : 0;
    drawBraces(surface, liftLeft ? [x0 + left, x1] : [x0, x1 - left], [bottom, top]);
};

const orders = { pods: drawPods, steps: drawSteps, insideOut: drawInsideOut } as const;

/** How often a front is built in each order, the rest being flats. */
const orderOdds = { flats: 3.2, pods: 1.4, steps: 2.2, insideOut: 1.6 } as const;

/** Draws a front's storeys in an order of its own, or not at all, when it is one of flats. */
export const drawOrder = (surface: SlabSurface, random: SeededRandom, storeys: Storeys): boolean => {
    const order = random.weighted(orderOdds);
    const [bottom, top] = storeys.heights;
    if (order === 'flats' || top - bottom < 6 || storeys.span[1] - storeys.span[0] < 2.5) return false;

    orders[order](surface, storeys);
    return true;
};
