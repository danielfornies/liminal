import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal } from '../edgeFrame';
import { addGlow } from '../elements/lighting';
import { addRoundel, addShopBoard } from './neonSigns';
import { type Face, faceBox, facePoint, faceQuad } from './sprawlProps';

/** What a shop front takes up its face, from its floor to the top of its board. */
export const shopRowHeight = 3.7;

const lintel: Vec2 = [2.55, 2.7];

type Bay = { face: Face; along: Vec2; floor: number };

const goods = ['darkPaint', 'darkPaint', 'plasticRed', 'plasticYellow', 'shopAmber', 'shopIce', 'shopRose'] as const;

/** Shelves of small goods against a shop's light, some dark, a few glowing in colours of their own. */
const stock = (context: ChunkContext, { face, along: [from, to], floor }: Bay, high: number): void => {
    const { random } = context;
    const pitch = random.range(0.36, 0.5);
    for (let y = floor; y < high - pitch; y += pitch) {
        faceQuad(context, 'darkPaint', face, [from, to], [y, y + 0.035], 0.03);
        for (let x = from + random.range(0.05, 0.2); x < to - 0.25; x += random.range(0.18, 0.42)) {
            const [width, tall] = [random.range(0.08, 0.2), random.range(0.12, pitch - 0.08)];
            faceQuad(context, random.pick(goods), face, [x, x + width], [y, y + tall], 0.032);
        }
    }
};

/** A counter with things hung over it and a slow round lamp behind, where someone ought to be serving. */
const keeper = (context: ChunkContext, { face, along: [from, to], floor }: Bay): void => {
    const { random } = context;
    faceQuad(context, 'darkPaint', face, [from, to], [floor, floor + 0.3], 0.03);
    const middle = random.range(from + 0.5, to - 0.5);
    const lamp = random.pick(['neonRed', 'neonAmber', 'neonCyan'] as const);
    const at = (index: number) => {
        const angle = (index / 12) * Math.PI * 2;
        return facePoint(face, middle + Math.cos(angle) * 0.36, floor + 1.05 + Math.sin(angle) * 0.36, 0.05);
    };
    addGlow(context, lamp, { behavior: steadyLight }, (slot) => {
        for (let index = 0; index < 12; index++) context.mesh.tube(slot, at(index), at(index + 1), 0.025, 4);
    });
    for (let x = from + 0.15; x < to - 0.1; x += random.range(0.2, 0.45))
        faceQuad(
            context,
            'darkPaint',
            face,
            [x, x + 0.07],
            [floor + 1.5 - random.range(0.05, 0.4), floor + 1.62],
            0.034,
        );
};

/** The tube along the ceiling of a shop lit in each colour. It burns in that colour: a white one glares over the whole street. */
const tubeOf = {
    shopAmber: 'neonAmber',
    shopRose: 'neonPink',
    shopTeal: 'neonCyan',
    shopViolet: 'neonViolet',
    shopIce: 'paleWindow',
} as const satisfies Partial<Record<MaterialKey, MaterialKey>>;

/** A lit window on a shop's stall riser, its goods and shelves dark against the light. */
const litFront = (context: ChunkContext, { face, along: [from, to], floor }: Bay): void => {
    const { random } = context;
    const glow = random.weighted({ shopAmber: 3, shopRose: 2, shopTeal: 2, shopViolet: 2, shopIce: 1.5 });
    const [low, high] = [floor + random.pick([0.15, 0.6, 0.8]), floor + lintel[0]];
    faceBox(context, 'darkPaint', face, [from, to], [floor, low], [0, 0.1], [face.side]);
    const middle = facePoint(face, (from + to) / 2, floor + 1.6, 0.9);
    const candela = context.lights.length < 9 ? 4.5 : 0;
    addGlow(context, glow, { behavior: steadyLight, lightPosition: middle, candela }, () =>
        faceQuad(context, glow, face, [from, to], [low, high], 0.02),
    );
    // A tube along the shop's ceiling, and the wall under its counter in the dark.
    const lamp = random.pick([tubeOf[glow], tubeOf[glow], 'paleWindow'] as const);
    faceQuad(context, lamp, face, [from + 0.15, to - 0.15], [high - 0.16, high - 0.1], 0.03);
    faceQuad(context, 'darkPaint', face, [from, to], [low, low + 0.28], 0.025);
    if (random.chance(0.35)) keeper(context, { face, along: [from, to], floor: low + 0.28 });
    else stock(context, { face, along: [from, to], floor: low + 0.28 }, high);
    const bars = random.integer(1, 3);
    for (let bar = 1; bar <= bars; bar++) {
        const x = from + ((to - from) * bar) / (bars + 1);
        faceBox(context, 'metalDark', face, [x - 0.025, x + 0.025], [low, high], [0.02, 0.07], [face.side]);
    }
};

/** A roll-up shutter, down or left a hand's breadth short of it with the light still on behind. */
const shutter = (context: ChunkContext, { face, along, floor }: Bay): void => {
    const { random } = context;
    const steel = random.pick(['metalPaint', 'metalRust', 'darkPaint'] as const);
    const bottom = floor + (random.chance(0.3) ? 0.3 : 0.02);
    faceQuad(context, 'shopAmber', face, along, [floor + 0.02, bottom + 0.02], 0.02);
    faceQuad(context, steel, face, along, [bottom, floor + lintel[0]], 0.05);
    for (let y = bottom + 0.1; y < floor + lintel[0] - 0.05; y += 0.24)
        faceQuad(context, 'metalDark', face, along, [y, y + 0.035], 0.06);
};

/** A steel door in a panelled bay, a slot of light over it. */
const backDoor = (context: ChunkContext, { face, along: [from, to], floor }: Bay): void => {
    const { random } = context;
    const middle = random.range(from + 0.55, to - 0.55);
    faceQuad(context, 'blockPanel', face, [from, to], [floor, floor + lintel[0]], 0.02);
    faceBox(context, 'metalDark', face, [middle - 0.5, middle + 0.5], [floor, floor + 2.15], [0, 0.08], [face.side]);
    faceQuad(context, 'metalRust', face, [middle - 0.42, middle + 0.42], [floor + 0.03, floor + 2.07], 0.09);
    const slot = random.pick(['shopIce', 'shopRose', 'shopAmber'] as const);
    faceQuad(context, slot, face, [middle - 0.4, middle + 0.4], [floor + 2.22, floor + 2.32], 0.04);
};

/** A doorway with split curtains hung across it and warm light under their hem. */
const curtained = (context: ChunkContext, { face, along: [from, to], floor }: Bay): void => {
    const { random } = context;
    faceQuad(context, 'shopAmber', face, [from, to], [floor + 0.05, floor + lintel[0]], 0.02);
    faceQuad(context, 'darkPaint', face, [from, (from + to) / 2], [floor, floor + 0.85], 0.03);
    const cloth = random.pick(['plasticRed', 'darkPaint', 'plasticYellow'] as const satisfies readonly MaterialKey[]);
    const strips = 4;
    const width = (to - from) / strips;
    for (let strip = 0; strip < strips; strip++) {
        const x = from + strip * width;
        const hem = floor + 1.1 + random.range(-0.05, 0.12);
        faceQuad(
            context,
            cloth,
            face,
            [x + 0.02, x + width - 0.02],
            [hem, floor + lintel[0]],
            0.12 + (strip % 2) * 0.03,
        );
    }
};

/** A shallow awning over a front, its cloth drawn from above and from below. */
const awning = (context: ChunkContext, { face, along: [from, to], floor }: Bay): void => {
    const cloth = context.random.pick(['plasticRed', 'metalPaint', 'darkPaint', 'metalRust'] as const);
    const [high, low, reach] = [floor + 2.86, floor + 2.5, 0.95];
    const corners: [Vec3, Vec3, Vec3, Vec3] = [
        facePoint(face, from, high, 0.1),
        facePoint(face, to, high, 0.1),
        facePoint(face, to, low, reach),
        facePoint(face, from, low, reach),
    ];
    const [nx, , nz] = wallFaceNormal(face.side);
    const slope = Math.hypot(reach - 0.1, high - low);
    const [out, up] = [(high - low) / slope, (reach - 0.1) / slope];
    context.mesh.quad(cloth, corners, [nx * out, up, nz * out]);
    context.mesh.quad(cloth, corners, [-nx * out, -up, -nz * out]);
    faceBox(context, cloth, face, [from, to], [low - 0.14, low], [reach - 0.02, reach]);
};

/**
 * Small shops side by side along `face`, on the floor at `floor`: lit windows with their goods dark in them,
 * shutters, steel doors and curtained doorways between piers, awnings over some and an abstract sign over
 * most. All of it lies on the face, and nothing hangs lower than a head.
 */
export const addShopRow = (context: ChunkContext, face: Face, [from, to]: Vec2, floor = 0): void => {
    const { random } = context;
    const count = Math.max(1, Math.round((to - from) / 2.9));
    const width = (to - from) / count;
    faceBox(context, 'metalDark', face, [from, to], [floor + lintel[0], floor + lintel[1]], [0, 0.14], [face.side]);
    for (let index = 0; index <= count; index++) {
        const x = Math.min(to - 0.09, Math.max(from + 0.09, from + index * width));
        faceBox(context, 'blockPanel', face, [x - 0.09, x + 0.09], [floor, floor + lintel[0]], [0, 0.13], [face.side]);
    }
    for (let index = 0; index < count; index++) {
        const along: Vec2 = [from + index * width + 0.09, from + (index + 1) * width - 0.09];
        const bay: Bay = { face, along, floor };
        const kind = random.weighted({ lit: 5, shutter: 2.5, door: 1.6, curtain: width > 1.8 ? 1.4 : 0 });
        if (kind === 'lit') litFront(context, bay);
        else if (kind === 'shutter') shutter(context, bay);
        else if (kind === 'door') backDoor(context, bay);
        else curtained(context, bay);

        const middle = middleOfSpan(along);
        if (random.chance(0.24)) awning(context, bay);
        else if (random.chance(0.75) && width > 1.4)
            addShopBoard(context, face, [middle, floor + 3.18], [Math.min(3, width * random.range(0.7, 0.94)), 0.78]);
        if (random.chance(0.22)) addRoundel(context, face, [along[1], floor + 3.1], 0.34);
    }
};
