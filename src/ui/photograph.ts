import { element } from './dom';

const [width, height] = [640, 360];

/**
 * The middle of a canvas as a small print, a JPEG in a data URL of some tens of kilobytes. The canvas must have
 * been drawn since the page last showed a frame.
 */
export const photographOf = (canvas: HTMLCanvasElement): string | undefined => {
    const print = element('canvas');
    print.width = width;
    print.height = height;
    const context = print.getContext('2d');
    if (!context) return undefined;

    const scale = Math.max(width / canvas.width, height / canvas.height);
    const [drawnWidth, drawnHeight] = [canvas.width * scale, canvas.height * scale];
    context.imageSmoothingQuality = 'high';
    context.drawImage(canvas, (width - drawnWidth) / 2, (height - drawnHeight) / 2, drawnWidth, drawnHeight);
    return print.toDataURL('image/jpeg', 0.8);
};
