import { smoothstep } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import { valueNoise } from '../sculpt/sdf';

/**
 * How the rock of a cave is shaped at every scale, as metres its surface stands out into the air (positive) or is cut
 * back (negative) at a point in the world.
 *
 * Below head height it only cuts back, but for the slow bulges every cave has, so the ways through stay as wide as they
 * were laid.
 */

/**
 * What shaped the rock: `broken`, split along its joints into blocks and gullied by water, or `molten`, sagged and run
 * while it was soft, blown full of gas, and set.
 */
export type RockGrain = 'broken' | 'molten';

/** Past this many metres from the surface no relief reaches it, so none is worked out. */
const reliefReach = 2.8;

/** How thick the beds the rock was laid down in are, in metres, before they warp. */
const bedMeters = 1.1;

/** A value from 0 to 1 for a corner of a lattice, its three whole numbers and its `draw` of several folded into one. */
const cornerValue = (folded: number): number => {
    const mixed = Math.imul(folded ^ (folded >>> 13), 1274126177);
    return ((mixed ^ (mixed >>> 16)) & 0xffff) / 0x10000;
};

/** What each draw of a corner adds to what its three whole numbers fold into. */
const drawStep = 974634777;

/** The cell a point lies in, of cells a unit across set irregularly: a value from 0 to 1 of its own, how far its middle is, and how far its nearest edge. */
type Cell = { value: number; middle: number; edge: number };

/**
 * Looks at the eight nearest cells only, which now and then cuts a cell off short: rock breaks as untidily, and it takes
 * a third of the time.
 */
const cellAt = (x: number, y: number, z: number): Cell => {
    const i0 = Math.floor(x - 0.5);
    const j0 = Math.floor(y - 0.5);
    const k0 = Math.floor(z - 0.5);
    let nearest = 9;
    let second = 9;
    let own = 0;
    for (let corner = 0; corner < 8; corner++) {
        const i = i0 + (corner & 1);
        const j = j0 + ((corner >> 1) & 1);
        const k = k0 + (corner >> 2);
        const folded = i * 374761393 + j * 668265263 + k * 1274126177;
        const dx = i + 0.2 + 0.6 * cornerValue((folded + drawStep) | 0) - x;
        const dy = j + 0.2 + 0.6 * cornerValue((folded + 2 * drawStep) | 0) - y;
        const dz = k + 0.2 + 0.6 * cornerValue((folded + 3 * drawStep) | 0) - z;
        const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (distance < nearest) {
            second = nearest;
            nearest = distance;
            own = (folded + 4 * drawStep) | 0;
        } else if (distance < second) second = distance;
    }
    return { value: cornerValue(own), middle: nearest, edge: second - nearest };
};

/** The cell of a flat lattice that a point of the floor lies in. */
const floorCell = (x: number, z: number): Cell => cellAt(x, 0.5, z);

/** How high the beds of a cave's floor stand over one another where they break off, in metres. */
const stepMeters = 0.2;

/** Broken rock underfoot: beds breaking off in low steps, slabs tipped against one another, and a runnel water wore. */
const brokenFloor = (wx: number, wz: number, rolling: number, middle: number): number => {
    const bed = (rolling + 0.03 * middle) / stepMeters;
    const stepped = (Math.floor(bed) + smoothstep(0.55, 1, bed - Math.floor(bed))) * stepMeters;
    const slab = floorCell(wx * 0.72 + 0.3 * middle, wz * 0.72 - 0.3 * middle);
    const face = smoothstep(0.03, 0.26, slab.edge);
    const runnel = smoothstep(0.2, 0.02, Math.abs(valueNoise(wx * 0.24 + 5.7, 3.1, wz * 0.24)));
    return rolling * 0.35 + stepped * 0.65 + (slab.value - 0.45) * 0.44 * face - (1 - face) * 0.1 - runnel * 0.2;
};

/** Lava that ran and set: sheet over sheet, each ending in a blunt toe, swollen into pillows and split where it cooled. */
const moltenFloor = (wx: number, wz: number, rolling: number, middle: number): number => {
    const flow = wx * 0.19 + wz * 0.13 + 5.2 * rolling + 0.45 * middle;
    const run = flow - Math.floor(flow);
    const sheet = smoothstep(0, 0.22, run) * (1 - 0.95 * run);
    const pillow = floorCell(wx * 0.82 + 7.3 + 0.35 * middle, wz * 0.82 - 0.35 * middle);
    const swollen = Math.max(0, 1 - (pillow.middle / 0.8) ** 2) * (0.35 + 0.65 * pillow.value);
    const crease = smoothstep(0.16, 0, pillow.edge);
    const split = smoothstep(0.1, 0, Math.abs(valueNoise(wx * 0.5 + 1.9, 7.7, wz * 0.5)));
    return rolling * 0.7 + sheet * 0.4 + swollen * 0.46 - crease * 0.12 - split * 0.2 - 0.25;
};

/** The slow rise and fall of a cave's floor at a point of the world, in metres, the same whatever its rock. */
export const floorRolling = (wx: number, wz: number): number => 0.34 * valueNoise(wx * 0.27, 1.7, wz * 0.27);

/** The lie of rock underfoot, shaped by its `grain`, at a point of the world: metres over or under a level floor. */
export const floorRelief = (grain: RockGrain, wx: number, wz: number): number => {
    const middle = valueNoise(wx * 0.8 + 13.3, 0.4, wz * 0.8);
    const fine = 0.03 * valueNoise(wx * 2.2, 9.2, wz * 2.2);
    return (grain === 'broken' ? brokenFloor : moltenFloor)(wx, wz, floorRolling(wx, wz), middle) + fine;
};

/** Teats of rock hanging from a roof, the roots of the dripstone that grows there, up to 1 at their tips. */
const teats = (wx: number, wz: number): number => {
    const { value, middle, edge } = cellAt(wx * 1.05, 0.5, wz * 1.05);
    const inside = Math.max(0, 1 - middle / (0.34 + 0.2 * value));
    return inside * inside * (0.35 + 0.65 * value) * smoothstep(0, 0.15, edge);
};

/** Noise at the scales every relief is built from. */
type Swells = { coarse: number; middle: number; fine: number };

const brokenRock = ([wx, wy, wz]: Vec3, y: number, { coarse, middle }: Swells): number => {
    const over = smoothstep(2.2, 3.4, y);
    const bed = (wy + coarse * 0.8) / bedMeters;
    const ledge = (0.09 + 0.07 * middle) * smoothstep(0.5, 0.95, bed - Math.floor(bed)) * smoothstep(0.7, 1.6, y);
    const block = cellAt(wx * 0.78 + 0.35 * middle, wy * 0.95 + 0.3 * coarse, wz * 0.78 - 0.35 * middle);
    // Every block comes back to one level at its joints, so that the surface folds there and never tears.
    const face = smoothstep(0.02, 0.24, block.edge);
    const gully = smoothstep(0.2, 0, Math.abs(valueNoise(wx * 0.62 + 7.1, wy * 0.2, wz * 0.62)));
    return (
        ledge +
        ((block.value - 0.3) * 0.6 * over - block.value * 0.3 * (1 - over)) * face -
        (1 - face) * 0.16 -
        gully * (0.26 + 0.2 * over) +
        (over > 0 ? teats(wx, wz) * 0.75 * over : 0)
    );
};

const moltenRock = ([wx, wy, wz]: Vec3, y: number, { coarse, middle, fine }: Swells): number => {
    const over = smoothstep(2.2, 3.4, y);
    // Skin after skin that slid down the wall and rucked up on the one before, each fold thickest at its lower lip.
    const fold = wy * 1.15 + 1.5 * coarse + 0.7 * middle;
    const slumped = 1 - (fold - Math.floor(fold));
    const lip = slumped * slumped * smoothstep(1, 0.86, slumped);
    // Runnels where it dripped and set, long down the wall and narrow across it.
    const run = smoothstep(-0.05, 0.65, valueNoise(wx * 1.35, wy * 0.17 + 3.3, wz * 1.35));
    const blister = cellAt(wx * 0.9 + 11.3, wy * 0.9, wz * 0.9);
    // Splits where the skin shrank as it cooled, deep and dark.
    const split = smoothstep(0.16, 0, Math.abs(valueNoise(wx * 0.7 + 3.9, wy * 0.35, wz * 0.7)));
    const burst = blister.value > 0.62 ? smoothstep(0.5, 0.18, blister.middle) * smoothstep(0, 0.12, blister.edge) : 0;
    return (
        lip * (0.12 + 0.36 * over) -
        (1 - run) * 0.32 +
        run * 0.46 * over -
        split * 0.26 +
        fine * 0.12 * over -
        burst * 0.4 +
        (over > 0 ? teats(wx, wz) * 0.8 * over : 0)
    );
};

/**
 * Roughens `open`, how far a point lies in the rock, at a point `y` above the floor and at `world` in the world. In from
 * the seams (`blend` 1) the rock is shaped by its `grain`, `rugged` as hard as a cave's. Along the seams (`blend` 0) it
 * only ever closes in, the same whatever its grain, so a mouth stays inside the opening it fills.
 */
export const roughen = (
    open: number,
    world: Vec3,
    y: number,
    blend: number,
    { rugged, grain }: { rugged: number; grain: RockGrain },
): number => {
    if (open > reliefReach || open < -reliefReach) return open;

    const [wx, wy, wz] = world;
    const middle = valueNoise(wx * 0.95 + 31.7, wy * 1.1, wz * 0.95);
    const fine = valueNoise(wx * 2.3, wy * 2.3 + 11.1, wz * 2.3);
    const shrink = 0.035 * (2 + middle + fine);
    if (blend <= 0) return open + shrink;

    const coarse = valueNoise(wx * 0.42, wy * 0.5, wz * 0.42);
    const swell = (0.2 + 0.5 * smoothstep(1.8, 4.5, y)) * coarse + 0.16 * middle + 0.06 * fine;
    const shaped = smoothstep(0.1, 0.5, y);
    const relief =
        shaped > 0 ? (grain === 'broken' ? brokenRock : moltenRock)(world, y, { coarse, middle, fine }) * shaped : 0;
    // Rock more rugged than a cave's folds into crags overhead, above the heads of those walking under it:
    // bulges hanging out over the floor and creases cut back between them.
    const folded = (rugged - 1) * smoothstep(2.2, 4, y);
    const crease = folded ? 0.5 - Math.abs(valueNoise(wx * 0.8, wy * 0.6, wz * 0.8)) : 0;
    const crags = folded * (0.35 * coarse + 0.5 * crease);
    return open + (swell + relief + crags) * blend + shrink * (1 - blend);
};
