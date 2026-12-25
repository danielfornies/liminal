import type { ChunkContext } from '../../construction/ChunkContext';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addBulb } from '../../construction/elements/lighting';
import { addEdgeGuard } from '../../construction/elements/organic';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type StairLook, solidForms, stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { raisedCeiling } from './levels';
import { buildFlight, type FlightGround, headDepth, layOnlyFlight } from './straightFlight';

/** How many pipes the throat is made of, how high it is over the steps, and how far it stands clear of the doorway. */
const throat = { pipes: 23, height: 2.75, clear: 0.25 } as const;

/** What the pipes are, over and over. */
const pipeKinds = [
    { material: 'copper', radius: 0.09 },
    { material: 'paintGreen', radius: 0.17 },
    { material: 'paintGreen', radius: 0.17 },
    { material: 'copper', radius: 0.07 },
    { material: 'metalPaint', radius: 0.14 },
] as const satisfies readonly { material: MaterialKey; radius: number }[];

/** Where the throat stands along its wall: wide enough for the flight, and for the doorway at the head of it. */
const throatSpan = ({ span }: RaisedOpening, { middle, width }: FlightGround): Vec2 => [
    Math.min(span[0] - throat.clear, middle - width / 2),
    Math.max(span[1] + throat.clear, middle + width / 2),
];

/**
 * Where each pipe goes round an arch `half` to either side, as far apart as each other: how far out, and how high over the
 * steps. It is squarer than a round arch, so that nobody stoops at its sides.
 */
const roundArch = (half: number): Vec2[] => {
    const curve = Array.from({ length: 121 }, (_, step): Vec2 => {
        const angle = (step / 120) * Math.PI;
        return [
            -Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** 0.6 * half,
            Math.sin(angle) ** 0.6 * throat.height,
        ];
    });
    const lengths = curve.map(([x, y], index) =>
        index ? Math.hypot(x - curve[index - 1][0], y - curve[index - 1][1]) : 0,
    );
    const whole = lengths.reduce((sum, length) => sum + length, 0);
    let walked = 0;
    return curve.filter((_, index) => {
        const before = Math.floor(((walked - 1e-6) / whole) * (throat.pipes - 1));
        walked += lengths[index];
        return Math.floor(((walked + 1e-6) / whole) * (throat.pipes - 1)) > before;
    });
};

/**
 * Pipes side by side in an arch right round the flight, following it up from the floor and on over the platform into the wall.
 * At the foot the low ones go down through the floor and the high ones up through the ceiling.
 */
const layThroat = (context: ChunkContext, opening: RaisedOpening, ground: FlightGround): void => {
    const { mesh, ceilingHeight } = context;
    const { frame, run } = ground;
    const { level } = opening;
    const [left, right] = throatSpan(opening, ground);
    const [center, half] = [(left + right) / 2, (right - left) / 2];
    for (const [pipe, [out, up]] of roundArch(half).entries()) {
        const { material, radius } = pipeKinds[pipe % pipeKinds.length];
        const [x, over] = [center + out * (1 + radius / half), up + radius];
        const at = (depth: number, y: number): Vec3 => {
            const [px, pz] = frame.point(x, depth);
            return [px, y, pz];
        };
        const foot = headDepth + run + 0.25;
        const path = [
            at(foot, over > 1.9 ? ceilingHeight : 0),
            at(foot, over),
            at(headDepth, level + over),
            at(0, level + over),
        ];
        for (let bend = 0; bend + 1 < path.length; bend++) {
            mesh.tube(material, path[bend], path[bend + 1], radius, 8);
            if (bend) mesh.sphere(material, path[bend], radius, 8);
        }
    }
    for (const x of [left, right]) {
        addEdgeGuard(context, frame.point(x, 0), frame.point(x, headDepth), level, { style: 'none' });
        addEdgeGuard(context, frame.point(x, headDepth), frame.point(x, headDepth + run), [level, 0], {
            style: 'none',
        });
    }
};

/**
 * A stair up the inside of everything the building runs on: pipes packed side by side round the flight, over it and down its
 * other side, all going the same way as whoever is on it. They are warm.
 */
const pipeThroat: Archetype = {
    zone: 'service',
    label: 'Pipe throat',
    weight: 0,
    connector: 2.6,
    takesStairs: false,
    build: (context) => {
        const flight = layOnlyFlight(context, [3.6, 3, 2.6]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, run } = ground;
        context.raiseCeiling(raisedCeiling(context, throat.height + 0.6));
        const { finish } = stairLookFor(context, { allowed: solidForms });
        const stone = context.info.zone.materials.floor;
        const look: StairLook = { material: stone, finish, guard: { style: 'none' } };
        buildFlight(context, opening, ground, { stone, look });
        layThroat(context, opening, ground);
        for (const share of [0.2, 0.9]) {
            const [x, z] = frame.point(middle, headDepth + run * (1 - share));
            addBulb(context, [x, opening.level * share + throat.height - 0.35, z], { candela: 10 });
        }
        const halfway = frame.point(middle, headDepth + run / 2);
        context.addEmitter('boiler', [halfway[0], opening.level / 2, halfway[1]]);
        context.addSight(halfway, 2, 'sombre');
    },
};

export const serviceStepArchetypes = { pipeThroat } satisfies Record<string, Archetype>;
