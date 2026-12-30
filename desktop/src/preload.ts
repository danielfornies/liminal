import { contextBridge, ipcRenderer } from 'electron';
import type { Desktop } from '../../src/types/desktop.ts';
import { channels } from './channels.ts';

let isFullScreen: boolean = ipcRenderer.sendSync(channels.isFullScreen);
let changed: (() => void) | undefined;
ipcRenderer.on(channels.fullScreenChanged, (_, isOn: boolean) => {
    isFullScreen = isOn;
    changed?.();
});

const desktop: Desktop = {
    dreams: {
        cards: () => ipcRenderer.invoke(channels.cards),
        save: (key) => ipcRenderer.invoke(channels.save, key),
        put: (key, card, save) => ipcRenderer.invoke(channels.put, key, card, save),
        delete: (key) => ipcRenderer.invoke(channels.delete, key),
    },
    fullScreen: {
        isOn: () => isFullScreen,
        toggle: () => ipcRenderer.send(channels.toggleFullScreen),
        watch: (heard) => {
            changed = heard;
        },
    },
    quit: () => ipcRenderer.send(channels.quit),
};

contextBridge.exposeInMainWorld('desktop', desktop);
