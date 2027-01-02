import { waveWonders } from './design/greatWave';
import { hourNames } from './design/hours';
import { clamp } from './shared/math';
import './ui/styles.css';
import type { DebugView } from './App';
import { isArchetypeId } from './design/archetypes';
import { curatedWorld } from './design/curated';
import { drainedMost } from './design/draining';
import { dreamerPresets } from './design/dreamer';
import { parseSteps } from './design/dreamSteps';
import { drownedMost } from './design/drowned';
import { hotelStars } from './design/hotelStars';
import { oddityIds } from './design/oddities';
import { curatedDream, type Dream, defaultDream, isPresetId, presetDream } from './design/presets';
import { signKinds } from './design/sensing';
import { shoreStyles } from './design/shores';
import { sleepTrials } from './design/sleeping';
import { uneaseKinds } from './design/unease';
import { washedUpPlaces } from './design/washedUp';
import { Game } from './Game';
import { isHandheld, watchTouch } from './player/touch';
import { paceConfig } from './rendering/FramePace';
import { KeptSharpness } from './rendering/KeptSharpness';
import { firstDrawingFor, isDrawing, OpeningWatch } from './rendering/OpeningWatch';
import { engineOf, engines, storedPicture } from './rendering/picture';
import { isEdgeLevel, isLampShadowLevel, isQualityLevel, isResolutionLevel } from './rendering/quality';
import { typedKeys } from './shared/objects';
import { randomSeed, seedFromText } from './shared/random';
import { highWaters } from './types/highWater';
import { moods } from './types/moods';
import { weatherStates } from './types/weather';
import { turnings, type ZoneId, zoneIds } from './types/world';
import { watchInstall } from './ui/install';
import { statueTrialOf } from './world/DreamerStatue';
import { homeMoments, lastPlayedWorld } from './world/worldSave';

/**
 * `?view=x,z,yawDegrees,pitchDegrees[,height]` pins the camera, for screenshots, standing on the ground
 * there; `height` stands it on a floor that many metres above or below it, such as a bridge or the bottom
 * of a shaft. `?zone=desert` or
 * `?archetype=grandPool` previews one zone or room everywhere, without touching the save. `?light=flat`
 * leaves out the light the fixtures spread and `?textures=plain` packs no texture, for comparison. `?preset=greyHours` names the kind of dream a
 * world is, and `?dream=spa,hotel,grandPool,desert` a custom dream of those places in that order; a seed
 * without either drifts. `?world=curated` opens the curated world, made by hand. A URL naming any of these
 * opens its world at once; without one, the card offers the world played last or a new one.
 */
const parseView = (text: string | null): DebugView | undefined => {
    const values = text?.split(',').map(Number) ?? [];
    if (values.length < 4 || values.length > 5 || !values.every(Number.isFinite)) return undefined;

    const [x, z, yawDegrees, pitchDegrees, height = 0] = values;
    return { position: [x, z], height, yaw: (yawDegrees * Math.PI) / 180, pitch: (pitchDegrees * Math.PI) / 180 };
};

const showFatal = (root: HTMLElement, error: unknown) => {
    console.error(error);
    root.textContent = 'Wake Up needs WebGL 2. Try a recent browser.';
    root.classList.add('fatal');
};

const isZoneId = (value: string | null): value is ZoneId => zoneIds.some((zone) => zone === value);

const parameters = new URLSearchParams(location.search);
const zoneParameter = parameters.get('zone');
const archetypeParameter = parameters.get('archetype') ?? '';
const seedParameter = parameters.get('seed');
const oddityParameter = parameters.get('oddity');
const presetParameter = parameters.get('preset');
const customSteps = parseSteps(parameters.get('dream') ?? '').steps;
/** Gigabytes, up to 8, where the browser says. */
const { deviceMemory } = navigator as Navigator & { deviceMemory?: number };
const usualDrawing = isHandheld ? firstDrawingFor(deviceMemory) : 'webgpu';
const picture = storedPicture(isHandheld ? 'low' : 'high', isHandheld, engineOf(usualDrawing));
const qualityParameter = parameters.get('quality');
const resolutionParameter = parameters.get('resolution');
const edgesParameter = parameters.get('edges');
const lampShadowsParameter = parameters.get('lampShadows');
const curated = parameters.get('world') === 'curated';
/** How far nature has turned everywhere, from 0 to 1, to look at it. */
const overgrowthParameter = parameters.has('overgrowth')
    ? clamp(Number(parameters.get('overgrowth')) || 0, 0, 1)
    : undefined;
/** How firmly every room's mood has hold of it, from 0 to 1, to look at it. */
const holdParameter = parameters.has('hold') ? clamp(Number(parameters.get('hold')) || 0, 0, 1) : undefined;
/** How high the sea stands in every room that would hold it, in metres, to look at it. */
const drownedParameter = parameters.has('drowned')
    ? Math.min(drownedMost, Math.max(0, Number(parameters.get('drowned')) || drownedMost))
    : undefined;
/** How far that sea has been let out already, in metres, to look at it. */
const drainedParameter = parameters.has('drained')
    ? Math.min(drainedMost, Math.max(0, Number(parameters.get('drained')) || 0))
    : undefined;
/** How near the great wave stands, from 0 to 1, to look at it. */
const waveParameter = parameters.has('wave') ? clamp(Number(parameters.get('wave')) || 0, 0, 1) : undefined;
/** How far the great wave has come in over the shore, from 0 to 1, to look at it. */
const fallsParameter = parameters.has('falls') ? clamp(Number(parameters.get('falls')) || 0, 0, 1) : undefined;
/** Has the dream walk itself, photographing one room in so many: every one unless the URL says how many. */
const playthroughParameter = parameters.has('playthrough')
    ? Math.max(1, Math.round(Number(parameters.get('playthrough'))) || 1)
    : undefined;
const lastWorld = seedParameter || curated ? undefined : lastPlayedWorld();
/**
 * The dream the URL names, the curated world before a custom dream before a preset, or else the last
 * world's, or else the default.
 */
const dream: Dream = curated
    ? curatedDream
    : customSteps.length
      ? { kind: 'custom', steps: customSteps }
      : isPresetId(presetParameter)
        ? presetDream(presetParameter)
        : (lastWorld?.dream ?? defaultDream);
/** Whether the game opens on the title card: the URL names no world or way of looking at one, only how the picture is drawn. */
export const opensOnCard = [...parameters.keys()].every((name) =>
    ['quality', 'resolution', 'edges', 'lampShadows', 'blur', 'lens', 'drawing'].includes(name),
);
const drawingParameter = parameters.get('drawing');
const firstDrawing = isHandheld ? engines[picture.engine] : usualDrawing;
/** A desktop's picture is as large as the player chose, never more: a phone's starts small, and has room to grow. */
const sharpest = isHandheld ? Math.max(...paceConfig.sharpness) : 1;
const statue = statueTrialOf(parameters.get('statue'));
/** To try its warning, the dark it warns of must come too. */
const tryingWarning = statue?.where === 'warning';

/**
 * Opens the game on the page: its title card, or at once the world the URL names.
 *
 * @param installOffer The browser's offer to install the game, if it has made one.
 */
export const openGame = (installOffer?: Event): void => {
    const root = document.getElementById('app');
    if (!root) return;

    watchTouch();
    watchInstall(installOffer);
    const game = new Game(
        root,
        {
            picture: {
                ...picture,
                quality: isQualityLevel(qualityParameter) ? qualityParameter : picture.quality,
                resolution: isResolutionLevel(resolutionParameter) ? resolutionParameter : picture.resolution,
                edges: isEdgeLevel(edgesParameter) ? edgesParameter : picture.edges,
                lampShadows: isLampShadowLevel(lampShadowsParameter) ? lampShadowsParameter : picture.lampShadows,
                blur: parameters.has('blur') ? parameters.get('blur') !== 'off' : picture.blur,
                lens: parameters.has('lens') ? parameters.get('lens') !== 'off' : picture.lens,
            },
            debugView: parseView(parameters.get('view')),
            overrides: {
                zone: isZoneId(zoneParameter) ? zoneParameter : undefined,
                archetype: isArchetypeId(archetypeParameter) ? archetypeParameter : undefined,
                mood: moods.find((mood) => mood === parameters.get('mood')),
                overgrowth: overgrowthParameter,
                hold: holdParameter,
                turned: turnings.find((turning) => turning === parameters.get('turned')),
                highWater: highWaters.find((mark) => mark === parameters.get('highWater')),
                drowned: drownedParameter,
                stars: hotelStars.find((stars) => String(stars) === parameters.get('stars')),
            },
            oddity: oddityIds.find((id) => id === oddityParameter),
            flatLight: parameters.get('light') === 'flat',
            plainTextures: parameters.get('textures') === 'plain',
            statue,
            home: homeMoments.find((moment) => moment === parameters.get('home')),
            sleep: sleepTrials.find((trial) => trial === parameters.get('sleep')),
            sign: signKinds.find((kind) => kind === parameters.get('sense')),
            unease:
                uneaseKinds.find((kind) => kind === parameters.get('unease')) ?? (tryingWarning ? 'dark' : undefined),
            weather: weatherStates.find((state) => state === parameters.get('weather')),
            wave: waveParameter,
            falls: fallsParameter,
            drained: drainedParameter,
            abyss: parameters.has('abyss'),
            washed: [...washedUpPlaces, ...shoreStyles, 'beach' as const].find(
                (place) => place === parameters.get('washed'),
            ),
            wonder: waveWonders.find((wonder) => wonder === parameters.get('wonder')),
            hour: typedKeys(hourNames).find((name) => name === parameters.get('hour')),
            playthrough: playthroughParameter,
            dreamer: typedKeys(dreamerPresets).find((id) => id === parameters.get('dreamer')),
        },
        new OpeningWatch(
            // Two tabs of a computer may each have a dream open, and neither is the other's loss.
            isHandheld ? localStorage : sessionStorage,
            firstDrawing,
            isDrawing(drawingParameter) ? drawingParameter : undefined,
            Date.now(),
            !isHandheld,
        ),
        new KeptSharpness(localStorage, sharpest),
        (error) => showFatal(root, error),
    );
    if (!opensOnCard) {
        const seed = curated
            ? curatedWorld.seed
            : seedParameter
              ? seedFromText(seedParameter)
              : (lastWorld?.seed ?? randomSeed());
        void game.open(seed, dream);
    } else game.offer();
};
