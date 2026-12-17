import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** A laminate desk, its user's side at +z. */
export const addDesk = (context: ChunkContext, placement: PropPlacement, width = 1.5, depth = 0.75): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [hw, hd] = [width / 2, depth / 2];
        mesh.box('laminate', [-hw, 0.72, -hd], [hw, 0.755, hd]);
        mesh.box('metalDark', [-hw, 0, -hd + 0.03], [-hw + 0.03, 0.72, hd - 0.03], ['bottom', 'top']);
        mesh.box('metalDark', [hw - 0.03, 0, -hd + 0.03], [hw, 0.72, hd - 0.03], ['bottom', 'top']);
        mesh.box('laminate', [-hw + 0.03, 0.3, -hd + 0.02], [hw - 0.03, 0.72, -hd + 0.045], ['top']);
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
    });

/** A fabric task chair on a five-star base, facing +z. */
export const addOfficeChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('fabricDark', [-0.24, 0.44, -0.24], [0.24, 0.52, 0.24]);
        mesh.box('fabricDark', [-0.22, 0.56, -0.3], [0.22, 0.98, -0.25]);
        mesh.box('metalDark', [-0.03, 0.46, -0.28], [0.03, 0.62, -0.24]);
        mesh.cylinder('metalDark', [0, 0], 0.03, [0.08, 0.44], { segments: 8 });
        mesh.box('metalDark', [-0.3, 0.04, -0.03], [0.3, 0.08, 0.03]);
        mesh.box('metalDark', [-0.03, 0.04, -0.3], [0.03, 0.08, 0.3]);
        context.addCircleCollider([0, 0], 0.3);
    });

/** A beige CRT and keyboard on a desk top, screen facing +z. */
export const addCrtMonitor = (context: ChunkContext, placement: PropPlacement, isOn: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const deskTop = 0.755;
        mesh.box('plasticBeige', [-0.2, deskTop, -0.28], [0.2, deskTop + 0.36, 0.1], ['bottom']);
        mesh.box(isOn ? 'screenGlow' : 'screen', [-0.16, deskTop + 0.05, 0.1], [0.16, deskTop + 0.31, 0.115], ['n']);
        mesh.box('plasticBeige', [-0.22, deskTop, 0.2], [0.22, deskTop + 0.025, 0.36], ['bottom']);
    });

/** A cubicle: partitions behind and to the left, a desk, a chair and a computer. Opens towards +z. */
export const addWorkstation = (context: ChunkContext, placement: PropPlacement, cellSize = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = cellSize / 2;
        const height = 1.45;
        mesh.box('fabric', [-half, 0, -half], [half, height, -half + 0.06], ['bottom']);
        mesh.box('fabric', [-half, 0, -half + 0.06], [-half + 0.06, height, half - 0.4], ['bottom']);
        mesh.box('metalDark', [-half, height, -half - 0.005], [half, height + 0.03, -half + 0.065]);
        mesh.box('metalDark', [-half - 0.005, height, -half + 0.06], [-half + 0.065, height + 0.03, half - 0.4]);
        context.addBoxCollider({ x0: -half, z0: -half, x1: half, z1: -half + 0.06 });
        context.addBoxCollider({ x0: -half, z0: -half, x1: -half + 0.06, z1: half - 0.4 });
        addDesk(context, { position: [0.05, -half + 0.45], turns: 0 }, cellSize - 0.5);
        addCrtMonitor(context, { position: [0.15, -half + 0.4], turns: 0 }, random.chance(0.06));
        if (random.chance(0.85))
            addOfficeChair(context, { position: [random.range(-0.2, 0.4), random.range(-0.1, 0.3)], turns: 2 });
    });

/** A four-drawer steel filing cabinet, drawers facing +z. */
export const addFilingCabinet = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        context.mesh.box('metalPaint', [-0.23, 0, -0.3], [0.23, 1.32, 0.3], ['bottom']);
        for (let drawer = 0; drawer < 4; drawer++) {
            const y = 0.2 + drawer * 0.31;
            context.mesh.box('chrome', [-0.07, y, 0.3], [0.07, y + 0.025, 0.33]);
        }
        context.addBoxCollider({ x0: -0.23, z0: -0.3, x1: 0.23, z1: 0.33 });
    });

export const addWaterCooler = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        context.mesh.box('plasticBeige', [-0.16, 0, -0.16], [0.16, 1, 0.16], ['bottom']);
        context.mesh.cylinder('bottle', [0, 0], 0.14, [1, 1.38], { topRadius: 0.12, segments: 16 });
        context.addBoxCollider({ x0: -0.18, z0: -0.18, x1: 0.18, z1: 0.18 });
    });

/** A long boardroom table with chairs down both sides, its length along x. */
export const addConferenceTable = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const half = length / 2;
        context.mesh.box('laminate', [-half, 0.72, -0.7], [half, 0.76, 0.7]);
        for (const x of [-half + 0.6, half - 0.6])
            context.mesh.box('metalDark', [x - 0.25, 0, -0.3], [x + 0.25, 0.72, 0.3], ['bottom', 'top']);
        context.addBoxCollider({ x0: -half, z0: -0.7, x1: half, z1: 0.7 });
        const seats = Math.floor(length / 0.9);
        for (let seat = 0; seat < seats; seat++) {
            const x = -half + 0.45 + seat * ((length - 0.9) / Math.max(1, seats - 1));
            if (context.random.chance(0.85)) addOfficeChair(context, { position: [x, -1.05], turns: 0 });
            if (context.random.chance(0.85)) addOfficeChair(context, { position: [x, 1.05], turns: 2 });
        }
    });

/** A small stack of archive boxes. */
export const addBoxStack = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const levels = context.random.integer(1, 3);
        for (let level = 0; level < levels; level++) {
            const shift = context.random.range(-0.05, 0.05);
            context.mesh.box('cardboard', [-0.25 + shift, level * 0.3, -0.2], [0.25 + shift, level * 0.3 + 0.3, 0.2]);
        }
        context.addBoxCollider({ x0: -0.3, z0: -0.22, x1: 0.3, z1: 0.22 });
    });
