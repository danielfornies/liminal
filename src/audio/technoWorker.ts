import { servePool } from '../shared/WorkerPool';
import { type RenderedTrack, renderTrack } from './technoSynth';
import type { TechnoTrack } from './technoTrack';

/** Plays the clubs' tracks into loops off the page, since a track takes far longer to draw than a frame. */

export type TrackRequest = { track: TechnoTrack; rate: number };

servePool<TrackRequest, RenderedTrack>(
    ({ track, rate }) => renderTrack(track, rate),
    ({ loops }) => loops.map(({ samples }) => samples.buffer),
);
