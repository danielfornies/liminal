import type { ChunkContext } from '../../construction/ChunkContext';
import { addFall } from '../../construction/elements/fallingWater';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addPuddle } from '../../construction/elements/puddles';
import type { MaterialKey } from '../../materials/materialCatalog';
import { polar } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';

/** The bath: the radius of its waste, how low that hangs, and the reach and height of its sides. */
const bath = { waste: 1.35, bottom: 5.5, reach: 7.2, top: 9.6 };

/** How far out the middle of each paw stands: in under the tub, so that a way to every door is left behind it. */
const pawReach = 7.3;

/** One of the four iron paws the bath stands on, taller than a person, its leg curving up under the enamel. */
const clawFoot = (context: ChunkContext, centre: Vec2, angle: number): void => {
    const { mesh } = context;
    const at = (reach: number, height: number, aside = 0): Vec3 => {
        const [x, z] = polar(centre, angle, pawReach + reach);
        return [x - Math.sin(angle) * aside, height, z + Math.cos(angle) * aside];
    };
    const iron: MaterialKey = 'brass';
    const leg: readonly [Vec3, number][] = [
        [at(0.3, 0.75), 0.5],
        [at(-0.05, 2), 0.36],
        [at(-0.45, 3.6), 0.48],
        [at(-1.6, 6.6), 0.95],
    ];
    for (let part = 0; part + 1 < leg.length; part++) {
        const [[from, thick], [to, thin]] = [leg[part], leg[part + 1]];
        mesh.taperedTube(iron, from, to, [thick, thin], 12);
        mesh.sphere(iron, to, thin * 1.02, 12);
    }
    mesh.ellipsoid(iron, at(0.15, 0.6), [0.78, 0.62, 0.78]);
    for (const toe of [-0.62, -0.21, 0.21, 0.62]) {
        const spread = toe * 0.9;
        mesh.ellipsoid(iron, at(-0.45, 0.3, spread), [0.3, 0.32, 0.3], [0, 1, 0], 0, 10);
        mesh.taperedTube('bone', at(-0.64, 0.3, spread), at(-0.92, 0.03, spread * 1.05), [0.12, 0.02], 6);
    }
    context.addCircleCollider(polar(centre, angle, pawReach), 1.1);
};

/** The rubber plug where it fell, wide as a table, and the bead chain that still ties it to the world above. */
const lostPlug = (context: ChunkContext, centre: Vec2, plug: Vec2): void => {
    const { mesh } = context;
    mesh.lathe(
        'rubber',
        [plug[0], 0, plug[1]],
        [
            [1.02, 0],
            [1.12, 0.3],
            [1.32, 0.36],
            [1.34, 0.5],
            [1.2, 0.56],
            [0, 0.6],
        ],
        32,
    );
    mesh.torus('chrome', [plug[0], 0.72, plug[1]], 0.2, 0.045, { axis: 'x' });
    // The chain hangs in one long slack curve from the hole to the plug.
    const beads = 34;
    let before: Vec3 | undefined;
    for (let bead = 0; bead <= beads; bead++) {
        const t = bead / beads;
        const slack = (1 - t) ** 3;
        const point: Vec3 = [
            centre[0] + 0.5 + (plug[0] - centre[0] - 0.5) * (1 - slack),
            0.9 + (bath.bottom + 0.4) * slack - Math.sin(t * Math.PI) * 0.35 * t,
            lerp(centre[1], plug[1], 1 - slack),
        ];
        mesh.sphere('chrome', point, 0.085, 7);
        if (before) mesh.tube('chrome', before, point, 0.018, 4);
        before = point;
    }
    context.addCircleCollider(plug, 1.36);
};

/**
 * A sewer under somebody's bath: the hall's roof is the underside of a white enamel tub as wide as the room, stood
 * on four iron paws. Light falls through its plughole, with a thread of water that has not stopped, and the plug lies
 * below on its chain.
 */
const underTheBath: Archetype = {
    zone: 'sewer',
    label: 'Under the bath',
    weight: 1.5,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh, random } = context;
        context.raiseCeiling(bath.top);
        context.fitsItsCeiling = true;
        const centre: Vec2 = [size / 2, size / 2];
        const [x, z] = centre;
        const { waste, bottom, reach, top } = bath;
        mesh.lathe(
            'porcelain',
            [x, 0, z],
            [
                [waste, bottom],
                [2.6, bottom + 0.06],
                [4.2, bottom + 0.4],
                [5.6, bottom + 1.15],
                [6.6, bottom + 2.2],
                [reach, bottom + 3.4],
                [reach + 0.05, top],
            ],
            48,
        );
        // The waste: a chrome collar, its cross of bars, and the lit water of the bath over them.
        mesh.ring('chrome', centre, waste, [bottom - 0.25, bottom + 0.3], 'inward');
        mesh.ring('chrome', centre, waste + 0.22, [bottom - 0.25, bottom + 0.02], 'outward');
        mesh.disc('chrome', centre, [waste, waste + 0.22], bottom - 0.25, 'down');
        for (const [dx, dz] of [
            [1, 0],
            [0, 1],
        ])
            mesh.box(
                'chrome',
                [x - dx * waste - dz * 0.08, bottom - 0.1, z - dz * waste - dx * 0.08],
                [x + dx * waste + dz * 0.08, bottom + 0.05, z + dz * waste + dx * 0.08],
            );
        mesh.disc('poolLight', centre, [0, waste], bottom + 0.28, 'down');
        addLightCone(context, [x, bottom - 0.2, z], 3.4, {
            material: 'shaftBlue',
            topRadius: waste * 0.95,
            candela: 30,
        });
        const phase = random.range(-0.08, 0.08);
        for (let quarter = 0; quarter < 4; quarter++)
            clawFoot(context, centre, Math.PI / 4 + phase + (quarter * Math.PI) / 2);
        const drip = polar(centre, random.range(0, Math.PI * 2), 0.6);
        addFall(context, [drip[0], bottom, drip[1]], 0.09, 0);
        addPuddle(context, drip, [2.1, 1.8]);
        context.addEmitter('spout', [drip[0], 0.2, drip[1]]);
        const plug = polar(centre, random.range(0, Math.PI * 2), 3.1);
        context.placement.reserve(rectAround(plug, 1.4));
        lostPlug(context, centre, plug);
        context.addLight([x, 3.2, z], {
            color: 0xcfe8f2,
            candela: 20,
            behavior: { kind: 'pulse', periodSeconds: 9, minimum: 0.7 },
            fill: true,
        });
    },
};

export const plugholeArchetypes = { underTheBath } satisfies Record<string, Archetype>;
