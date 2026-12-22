import { DirectionalLight, type Scene } from 'three';

/**
 * Calls `draw`, which leaves part of `scene` out, without letting it draw the sun's shadows, should they be due:
 * they would miss the walls left out, and the sun would shine through them. The next whole view draws them.
 */
export const withoutSunShadows = (scene: Scene, draw: () => void): void => {
    const due = scene.children.filter(
        (child): child is DirectionalLight => child instanceof DirectionalLight && child.shadow.needsUpdate,
    );
    for (const sun of due) sun.shadow.needsUpdate = false;
    draw();
    for (const sun of due) sun.shadow.needsUpdate = true;
};
