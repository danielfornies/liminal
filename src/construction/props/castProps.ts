import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** The concretes a hall's furniture is cast in. */
const castMaterials = ['boardConcrete', 'boardConcrete', 'polishedConcrete', 'concrete'] as const;

/** A stub of reinforcing bar left standing out of a cast corner, rusted. */
const rebar = (context: ChunkContext, x: number, y: number, z: number): void =>
    context.mesh.tube('metalRust', [x, y, z], [x + context.random.range(-0.03, 0.03), y + 0.14, z], 0.008, 4);

/** How a cast bench is built: one block, a slab on legs, two steps, planks on cast ends, a block with a hollow. */
type CastBenchStyle = 'block' | 'slab' | 'stepped' | 'timber' | 'hollow';

/**
 * A bench cast in the hall's own concrete, facing +z: a solid block, a slab on two legs, two steps, planks
 * laid between cast ends, or a block with a hollow under it. Rebar shows at the corner of some.
 */
export const addCastBench = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const style = random.weighted<CastBenchStyle>({ block: 3, slab: 3, stepped: 1.5, timber: 2, hollow: 1.2 });
        const material: MaterialKey = random.pick(castMaterials);
        const depth = random.range(0.22, 0.28);
        const seat = style === 'block' ? random.range(0.4, 0.46) : 0.43;
        if (style === 'block') mesh.roundedBox(material, [-half, 0, -depth], [half, seat, depth], 0.02, 1);
        else if (style === 'slab') {
            mesh.box(material, [-half, seat - 0.1, -depth], [half, seat, depth]);
            for (const x of [-half + 0.2, half - 0.2])
                mesh.box(material, [x - 0.1, 0, -depth + 0.03], [x + 0.1, seat - 0.1, depth - 0.03]);
        } else if (style === 'stepped') {
            mesh.box(material, [-half, 0, -depth], [half, 0.2, depth + 0.2]);
            mesh.box(material, [-half, 0.2, -depth], [half, seat, depth]);
        } else if (style === 'timber') {
            for (const x of [-half + 0.12, half - 0.12])
                mesh.roundedBox(material, [x - 0.1, 0, -depth], [x + 0.1, seat - 0.05, depth], 0.015, 1);
            for (let plank = 0; plank < 3; plank++) {
                const z = -depth + (plank * (depth * 2)) / 3;
                mesh.box(
                    random.pick(['teak', 'woodPanel', 'saunaWood'] as const),
                    [-half, seat - 0.05, z + 0.005],
                    [half, seat, z + (depth * 2) / 3 - 0.005],
                );
            }
        } else {
            mesh.box(material, [-half, seat - 0.16, -depth], [half, seat, depth]);
            for (const x of [-half, half - 0.25]) mesh.box(material, [x, 0, -depth], [x + 0.25, seat - 0.16, depth]);
            mesh.box(material, [-half + 0.25, 0, -depth], [half - 0.25, 0.05, -depth + 0.06]);
        }
        const bar = random.chance(0.25) ? random.pick([-1, 1] as const) : 0;
        if (bar) rebar(context, bar * (half - 0.04), seat, depth - 0.04);
        context.addBoxCollider({ x0: -half, z0: -depth, x1: half, z1: depth + (style === 'stepped' ? 0.2 : 0) });
        const reach = bar ? half - 0.15 : half - 0.05;
        context.addSurface({ x0: -reach, z0: -depth + 0.03, x1: reach, z1: depth - 0.03 }, seat, 'seat');
        context.addSeat([0, seat, 0], { span: Math.max(0, half - 0.3), backless: true });
    });

/** How a stool or low block is cast: a cube, a drum, a stepped pair, a tilted piece fallen from a larger one. */
type CastBlockStyle = 'cube' | 'drum' | 'step';

/** A seat cast in one piece for one person: a cube, a drum, or two steps, as the hall's pours left them. */
export const addCastBlock = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const material: MaterialKey = random.pick(castMaterials);
        const style = random.weighted<CastBlockStyle>({ cube: 3, drum: 2.5, step: 1.2 });
        const seat = random.range(0.38, 0.47);
        if (style === 'cube') {
            const half = random.range(0.2, 0.26);
            mesh.roundedBox(material, [-half, 0, -half], [half, seat, half], 0.02, 1);
            context.addBoxCollider({ x0: -half, z0: -half, x1: half, z1: half });
            context.addSurface({ x0: -half + 0.03, z0: -half + 0.03, x1: half - 0.03, z1: half - 0.03 }, seat, 'seat');
        } else if (style === 'drum') {
            const radius = random.range(0.2, 0.26);
            mesh.cylinder(material, [0, 0], radius, [0, seat], { segments: 12 });
            context.addCircleCollider([0, 0], radius);
            context.addSurface(
                { x0: -radius * 0.7, z0: -radius * 0.7, x1: radius * 0.7, z1: radius * 0.7 },
                seat,
                'seat',
            );
        } else {
            mesh.box(material, [-0.3, 0, -0.2], [0.3, 0.2, 0.2]);
            mesh.box(material, [-0.3, 0.2, -0.2], [0.05, seat, 0.2]);
            context.addBoxCollider({ x0: -0.3, z0: -0.2, x1: 0.3, z1: 0.2 });
            context.addSurface({ x0: -0.27, z0: -0.17, x1: 0.03, z1: 0.17 }, seat, 'seat');
        }
        context.addSeat([0, seat, 0], { backless: true });
    });

/** How a table is cast: a slab on a single stem, on two slab ends, on four stubby blocks, on a steel trestle. */
type CastTableStyle = 'stem' | 'ends' | 'blocks' | 'trestle';

/** A low table cast in concrete, or a slab laid on steel: somewhere to put papers down, 0.5 to 0.75 high. */
export const addCastTable = (context: ChunkContext, placement: PropPlacement, [width, depth] = [1.6, 0.8]): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [hw, hd] = [width / 2, depth / 2];
        const material: MaterialKey = random.pick(castMaterials);
        const style = random.weighted<CastTableStyle>({ stem: 1.5, ends: 3, blocks: 1.5, trestle: 1.5 });
        const top = style === 'blocks' ? random.range(0.45, 0.55) : random.range(0.7, 0.76);
        mesh.roundedBox(material, [-hw, top - 0.07, -hd], [hw, top, hd], 0.01, 1);
        if (style === 'stem') {
            mesh.box(material, [-0.2, 0, -hd + 0.1], [0.2, top - 0.07, hd - 0.1]);
        } else if (style === 'ends') {
            for (const x of [-hw + 0.12, hw - 0.12])
                mesh.box(material, [x - 0.07, 0, -hd + 0.05], [x + 0.07, top - 0.07, hd - 0.05]);
        } else if (style === 'blocks') {
            for (const x of [-hw + 0.2, hw - 0.2])
                for (const z of [-hd + 0.15, hd - 0.15])
                    mesh.box(material, [x - 0.12, 0, z - 0.12], [x + 0.12, top - 0.07, z + 0.12]);
        } else {
            for (const x of [-hw + 0.1, hw - 0.1])
                for (const z of [-hd + 0.1, hd - 0.1]) mesh.tube('metalDark', [x, 0, z], [x, top - 0.07, z], 0.025, 6);
            mesh.tube('metalDark', [-hw + 0.1, 0.25, 0], [hw - 0.1, 0.25, 0], 0.015, 6);
        }
        if (random.chance(0.2)) rebar(context, hw - 0.05, top, -hd + 0.05);
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
        context.addSurface({ x0: -hw + 0.04, z0: -hd + 0.04, x1: hw - 0.12, z1: hd - 0.04 }, top, 'table');
    });
