import {
    cos,
    dot,
    float,
    floor,
    fract,
    If,
    max,
    min,
    mix,
    modelWorldMatrix,
    sin,
    smoothstep,
    sqrt,
    step,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { surgeAt } from '../../rendering/sea/swell';
import type { GivesWay } from '../../types/machinery';
import type { SharedUniforms } from '../sharedUniforms';
import { chartAt } from './seaChart';
import { turnedRound } from './turnedRound';

/** A variable of a shader: what is assigned to it is what it is from then on. */
type Variable = ReturnType<Node<'vec3'>['toVar']>;

/** A corner of something that gives way: where its middle or foot is as built, when it goes, its luck, and what it comes to. */
type Corner = {
    is: (kind: GivesWay['kind']) => Node<'bool'>;
    pivot: Node<'vec3'>;
    holds: Node<'float'>;
    luck: Node<'float'>;
    offset: Variable;
    moved: Variable;
    facing: Variable;
};

const up = vec3(0, 1, 0);

/** How what gives way goes: metres, seconds and radians. */
const goes = {
    /** A board works loose for so long first. Then it is thrown up, falls this fast, and lies on the bed or the water. */
    loose: 2.2,
    falls: 6.5,
    /** Nobody sees what became of it after so long, nor of any of it so long after the wave set out. */
    lost: 24,
    long: 200,
    /** How far over a post comes to lie. */
    felled: 1.3,
    /** How deep a boat sits in the water. */
    keel: 0.2,
} as const;

/** A number from 0 to 1 that goes by `luck`, another for each `draw`. */
const drawnBy = (luck: Node<'float'>, draw: number): Node<'float'> =>
    fract(luck.mul(37.3 + draw * 11.7).add(draw * 0.37));

/**
 * TSL: where a corner of something on the shore goes as the great wave draws it out and has it (`design/shoreGives.ts`), turning its
 * normal with it. At rest it stays as built, but for a boat, which lies on the water, or on the bed once the tide has bared that.
 */
export const giveWay = (shared: SharedUniforms, { is, pivot, holds, luck, offset, moved, facing }: Corner): void => {
    const { u_shoreGives, u_shoreDrawn, u_sea, u_time } = shared;
    const seaward = vec3(u_shoreGives.x, 0, u_shoreGives.y);
    const beside = vec3(u_shoreGives.y.negate(), 0, u_shoreGives.x);
    const since = u_shoreGives.z.sub(holds).toVar();
    const gone = max(since, 0).toVar();
    const shakes = u_shoreGives.w;
    const at = modelWorldMatrix.mul(vec4(pivot, 1)).xyz.toVar();
    const [drift, frontOut, frontHigh] = [u_shoreDrawn.x, u_shoreDrawn.y, u_shoreDrawn.z];
    const own = (draw: number) => drawnBy(luck, draw);
    const shudder = sin(u_time.mul(own(1).mul(14).add(61)).add(luck.mul(40)))
        .mul(shakes)
        .toVar();
    /** What something whose keel is `deep` under it lies on at a place: the water, whose swell it is on, or the bed where that is bare. */
    const liesAt = (place: Node<'vec3'>, deep: number) => {
        const chart = chartAt(shared, place.xz);
        const lack = max(float(deep).sub(chart.depth), 0).toVar();
        const { height } = surgeAt(place.xz, chart, u_time, u_sea.w);
        return { lack, level: u_sea.x.add(lack), swell: height.mul(smoothstep(0.25, 0, lack)) };
    };
    /** Whether the white water has gone over a place, which hides what was there. */
    const isOver = (place: Node<'vec3'>) => frontHigh.greaterThan(1).and(dot(place, seaward).greaterThan(frontOut));
    const vanish = () => {
        moved.assign(pivot);
    };

    If(is('torn'), () => {
        const pace = gone.mul(own(1).mul(1.6).add(0.6)).add(gone.mul(gone).mul(own(2).mul(0.25).add(0.28)));
        const place = at
            .add(seaward.mul(pace))
            .add(beside.mul(own(3).sub(0.5).mul(gone).mul(1.4)))
            .toVar();
        const thrown = own(4).mul(2.6).add(1).toVar();
        const under = liesAt(place, 0);
        const high = max(at.y.sub(under.level).sub(0.04), 0).toVar();
        const lands = thrown.add(sqrt(thrown.mul(thrown).add(high.mul(2 * goes.falls)))).div(goes.falls);
        const flies = min(gone, lands).toVar();
        const climbs = thrown.mul(flies).sub(flies.mul(flies).mul(goes.falls / 2));
        const lies = smoothstep(0, 1, gone.sub(lands)).toVar();
        const way = own(6)
            .mul(Math.PI * 2)
            .toVar();
        const axis = vec3(cos(way), 0, sin(way)).toVar();
        // It works loose, one end and then the other, and turns over so many times before it lies flat.
        const loose = smoothstep(-goes.loose, 0, since).mul(smoothstep(0, 0.3, gone).oneMinus());
        const rattles = sin(u_time.mul(own(1).mul(9).add(23)).add(luck.mul(40)))
            .mul(0.05)
            .add(own(3).mul(0.06));
        const over = floor(own(5).mul(3)).add(1).mul(Math.PI).mul(flies.div(lands));
        const turned = loose.mul(rattles).add(over).add(shudder.mul(0.012)).toVar();
        const yaw = own(2).sub(0.5).mul(gone).mul(0.5).toVar();
        const bobs = sin(u_time.mul(1.7).add(luck.mul(20)))
            .mul(0.05)
            .add(under.swell)
            .mul(lies);
        const ride = place.sub(at).add(vec3(0, climbs.add(bobs).add(shudder.mul(0.006)), 0));
        moved.assign(pivot.add(ride).add(turnedRound(turnedRound(offset, axis, turned), up, yaw)));
        facing.assign(turnedRound(turnedRound(facing, axis, turned), up, yaw));
        If(
            gone
                .greaterThan(goes.lost)
                .or(gone.greaterThan(0).and(isOver(place)))
                .or(u_shoreGives.z.greaterThan(goes.long)),
            vanish,
        );
    })
        .ElseIf(is('felled'), () => {
            // It leans for a while, and then goes all at once.
            const leans = smoothstep(-7, 0, since).mul(own(1).mul(0.06).add(0.05));
            const falls = gone.div(own(2).mul(0.8).add(1.2)).clamp().toVar();
            const angle = leans
                .add(falls.mul(falls).mul(own(3).mul(-0.12).add(goes.felled)))
                .add(shudder.mul(0.006))
                .toVar();
            const aside = own(4).sub(0.5).mul(1.1);
            const way = seaward
                .add(beside.mul(aside))
                .div(sqrt(aside.mul(aside).add(1)))
                .toVar();
            const axis = vec3(way.z, 0, way.x.negate()).toVar();
            // What is in the bed of it comes out with no more than a stump of itself.
            const standing = vec3(offset.x, mix(offset.y, max(offset.y, -0.3), smoothstep(0, 0.05, falls)), offset.z);
            moved.assign(pivot.add(turnedRound(standing, axis, angle)));
            facing.assign(turnedRound(facing, axis, angle));
        })
        .ElseIf(is('adrift'), () => {
            /** Which way along the shore it is carried: the better its luck, the further round it goes. */
            const side = luck.greaterThan(0.5).select(1, -1);
            const place = at
                .add(seaward.mul(drift))
                .add(beside.mul(side).mul(own(1).mul(0.2).add(0.28)).mul(drift))
                .toVar();
            // Past the edge of the chart nobody can say how the bed lies, and with no sea near nothing is known of it at all.
            const isKnown = step(0.01, u_sea.y);
            const under = liesAt(place, goes.keel);
            const lies = mix(at.y, min(under.level, max(u_sea.x, at.y).add(goes.keel)), isKnown);
            const afloat = mix(1, smoothstep(0.23, 0, under.lack), isKnown).toVar();
            const roughly = smoothstep(0, 25, drift).mul(2).add(1).toVar();
            const scrapes = smoothstep(0, 1.5, drift).mul(afloat.oneMinus());
            const roll = mix(
                own(2).greaterThan(0.5).select(0.3, -0.3),
                sin(u_time.mul(0.9).add(luck.mul(9)))
                    .mul(0.05)
                    .mul(roughly),
                afloat,
            )
                .add(sin(u_time.mul(11)).mul(scrapes).mul(0.02))
                .toVar();
            const pitch = sin(u_time.mul(1.3).add(luck.mul(5)))
                .mul(0.03)
                .mul(roughly)
                .mul(afloat)
                .toVar();
            const yaw = side
                .mul(own(3).mul(0.5).add(0.9))
                .mul(smoothstep(0, 18, drift))
                .toVar();
            const across = vec3(seaward.z.negate(), 0, seaward.x).toVar();
            const turn = (way: Node<'vec3'>) =>
                turnedRound(turnedRound(turnedRound(way, seaward, roll), across, pitch), up, yaw);
            const bobs = sin(u_time.mul(1.6).add(luck.mul(7)))
                .mul(0.03)
                .mul(roughly)
                .mul(afloat)
                .add(under.swell.mul(isKnown));
            const rides = lies.sub(at.y).add(bobs);
            moved.assign(
                pivot
                    .add(place.sub(at))
                    .add(vec3(0, rides, 0))
                    .add(turn(offset)),
            );
            facing.assign(turn(facing));
            If(isOver(place).or(u_shoreGives.z.greaterThan(goes.long)), vanish);
        });
};
