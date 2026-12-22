import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addPathWall, arcPath } from './organic';
import { addSpiralStair, type StairFinish } from './stairs';

/**
 * How large a round tower is built, the largest first: how far from its middle its steps begin and end. The
 * larger has an open eye with a thread of light down it; the smaller winds round a slim post.
 */
export const towerSizes = [
    { inner: 1.15, outer: 2.6 },
    { inner: 0.3, outer: 1.8 },
] as const;

export type TowerSize = (typeof towerSizes)[number];

const towerBuild = {
    /** The wall round the steps: how thick, and how far it stands off them. */
    wall: 0.16,
    gap: 0.04,
    /** How high the wall stands over the head of the stair, as a parapet round it. */
    parapet: 1.1,
    /** The doorway at the foot: how far along the wall it is open, and how high. */
    door: { width: 1.8, height: 2.3 },
    /** How far along the wall each window and each stretch between two runs, at the most. */
    bay: 0.55,
    /** The least the stair climbs in each turn, so the turn above clears a head. */
    risePerTurn: 2.95,
    /** How far apart the lights down its eye are. */
    lampSpacing: 6,
} as const;

/** The radius the steps of a tower are walked round, along their middle. */
export const towerWalkingLine = ({ inner, outer }: TowerSize): number => (inner + outer) / 2;

/** How far from its middle a tower's wall reaches. */
export const towerReach = ({ outer }: TowerSize): number => outer + towerBuild.gap + towerBuild.wall;

export type RoundTowerOptions = {
    center: Vec2;
    size: TowerSize;
    level: number;
    /** How far below the floor its wall goes on down, to stand on the ground there. */
    footing?: number;
    /**
     * Where round the middle the stair both begins and ends, and which way it climbs from there: 1 the way
     * the angle grows. The doorway at its foot lies just behind that point, and a bridge runs on from it at the top.
     */
    angle: number;
    turning: 1 | -1;
    /** The steps and their finish, the wall, its windows, and the light down its eye. */
    material: MaterialKey;
    finish: StairFinish;
    wall: MaterialKey;
    window: MaterialKey;
    glow: { material: MaterialKey; color: number };
};

/**
 * A round tower with a stair winding up against the inside of its wall, from a doorway at the floor to a gap at
 * the top where a bridge leaves it, tall windows of glass between its piers.
 */
export const addRoundTower = (context: ChunkContext, options: RoundTowerOptions): void => {
    const { center, size, level, angle, turning } = options;
    const { wall, gap, parapet, door, bay, risePerTurn, lampSpacing } = towerBuild;
    const { inner, outer } = size;
    const hasEye = inner > 1;
    const sweep = turning * Math.PI * 2 * Math.max(1, Math.floor(level / risePerTurn));
    addSpiralStair(context, {
        center,
        inner,
        outer,
        startAngle: angle - sweep,
        sweep,
        from: 0,
        to: level,
        material: options.material,
        finish: options.finish,
        wall: { radius: outer + gap },
        guard: hasEye ? { style: 'railing', material: 'spireGold' } : { style: 'none' },
        ...(hasEye ? {} : { post: 'spireGold' as const }),
    });

    const middle = outer + gap + wall / 2;
    /** A stretch of wall from `from` to `to`, measured from the head of the stair the way it climbs. */
    const stretch = ([from, to]: Vec2, [bottom, height]: Vec2, material = options.wall) => {
        const ends = [angle + turning * from, angle + turning * to];
        const pieces = Math.max(2, Math.ceil((to - from) / 0.2));
        const path = arcPath(center, middle, Math.min(...ends), Math.max(...ends), pieces);
        addPathWall(context, path, { bottom, height, thickness: wall, material, smooth: true });
    };
    const head = level + parapet;
    // The bridge leaves straight on from the last step, across the wall as far round as its inner edge meets it.
    const bridge = Math.acos(inner / middle) + 0.05;
    const doorway = Math.PI * 2 - door.width / middle;
    stretch([0, bridge], [0, level - 0.31]);
    stretch([doorway, Math.PI * 2], [door.height, head]);
    const bays = Math.max(3, Math.round((doorway - bridge) / bay)) | 1;
    const width = (doorway - bridge) / bays;
    for (let index = 0; index < bays; index++) {
        const span: Vec2 = [bridge + index * width, bridge + (index + 1) * width];
        if (index % 2 === 0) {
            stretch(span, [0, head]);
            continue;
        }
        stretch(span, [0, 0.9]);
        stretch(span, [0.9, level], options.window);
        stretch(span, [level, head]);
    }
    if (options.footing)
        context.mesh.cylinder(options.wall, center, middle + wall / 2, [-options.footing, 0], { segments: 32 });
    if (!hasEye) return;

    context.mesh.cylinder(options.glow.material, center, 0.035, [0, head + 1.6], { segments: 8 });
    context.addCircleCollider(center, 0.1, { bottom: 0, top: head + 1.6 });
    for (let y = 2.4; y < level + 2; y += lampSpacing)
        context.addLight([center[0], y, center[1]], { color: options.glow.color, candela: 4, behavior: steadyLight });
};
