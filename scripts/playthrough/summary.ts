import { findingsOf } from './findings.ts';
import type { Frame, WalkRecord } from './record.ts';

const minutesAt = ({ seconds }: Frame): string => `${(seconds / 60).toFixed(1)} min`;

/** Where a moment was, as the game's address takes it (`?view=`), to go and look. */
const placeOf = ({ zone, archetype, feet: [x, y, z], yaw }: Frame): string => {
    const degrees = Math.round((yaw * 180) / Math.PI) % 360;
    return `${zone} ${archetype} (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}, facing ${degrees}°)`;
};

/** A walk in a page of Markdown: how far it came, what happened and what the rules make of it, for a log or a phone. */
export const summaryOf = (record: WalkRecord): string => {
    const { world, commit, outcome, frames } = record;
    const last = frames.at(-1);
    const rooms = frames.filter(({ kind }) => kind === 'room').length;
    const events = frames.filter(({ kind }) => !['room', 'stuck', 'carried'].includes(kind));
    const eventLine = (frame: Frame) =>
        `- ${minutesAt(frame)}: ${frame.kind}${frame.kind === 'uneasy' ? ` (${frame.what})` : ''}, ${placeOf(frame)}`;
    const findingLine = ({ moment, kind, text }: ReturnType<typeof findingsOf>[number]) => {
        const frame = moment === undefined ? undefined : frames[moment];
        return `- ${kind}: ${text}${frame ? ` ${minutesAt(frame)}, ${placeOf(frame)}` : ''}`;
    };
    const listed = (lines: string[]) => (lines.length ? lines : ['- nothing']);
    return [
        `## ${world}, at ${commit}`,
        '',
        `${outcome}, ${last ? minutesAt(last) : '0 min'} and ${rooms} rooms in.`,
        '',
        '### What happened',
        '',
        ...listed(events.map(eventLine)),
        '',
        '### What the rules found',
        '',
        ...listed(findingsOf(record).map(findingLine)),
        '',
    ].join('\n');
};
