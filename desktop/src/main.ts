import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, Menu, protocol, shell } from 'electron';
import { channels } from './channels.ts';
import { DreamFiles } from './DreamFiles.ts';
import { serveGame } from './gameFiles.ts';

/**
 * Where the page believes it is served from. What the game keeps on this computer hangs on it, and on the name of the
 * folder it is kept in: change either, and every player loses their settings and their dreams.
 */
const origin = 'app://wake-up';
const homeFolder = 'wake-up';

app.setPath('userData', process.env.WAKE_UP_HOME ?? join(app.getPath('appData'), homeFolder));
// A laptop with two graphics cards would otherwise draw the game with the weaker.
app.commandLine.appendSwitch('force_high_performance_gpu');

protocol.registerSchemesAsPrivileged([
    {
        scheme: 'app',
        // `codeCache` keeps the game's code compiled from one start to the next, as a browser does.
        privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true },
    },
]);

/** The built game: beside the program once packaged, and where `pnpm build` leaves it before that. */
const gameFolder = app.isPackaged ? join(process.resourcesPath, 'game') : join(import.meta.dirname, '../../dist');
const windowFile = join(app.getPath('userData'), 'window.json');
const dreams = new DreamFiles(join(app.getPath('userData'), 'dreams'));

/** Whether the window had the whole screen when the game was last closed: a game played for the first time has it. */
const wasFullScreen = (): boolean => {
    try {
        return JSON.parse(readFileSync(windowFile, 'utf8')).isFullScreen !== false;
    } catch {
        return true;
    }
};

const openWindow = (): BrowserWindow => {
    const window = new BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 640,
        minHeight: 400,
        title: 'Wake Up',
        backgroundColor: '#0b0605',
        fullscreen: wasFullScreen(),
        webPreferences: {
            preload: join(import.meta.dirname, 'preload.cjs'),
            autoplayPolicy: 'no-user-gesture-required',
        },
    });
    const tellFullScreen = () => window.webContents.send(channels.fullScreenChanged, window.isFullScreen());
    window.on('enter-full-screen', tellFullScreen);
    window.on('leave-full-screen', tellFullScreen);
    window.on('close', () => writeFileSync(windowFile, JSON.stringify({ isFullScreen: window.isFullScreen() })));
    window.webContents.on('before-input-event', (event, { type, key, alt }) => {
        if (type !== 'keyDown' || !(key === 'F11' || (key === 'Enter' && alt))) return;

        event.preventDefault();
        window.setFullScreen(!window.isFullScreen());
    });
    // The window shows the game and nothing else. What the game links to opens in the player's browser.
    window.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('https://')) void shell.openExternal(url);
        return { action: 'deny' };
    });
    window.webContents.on('will-navigate', (event) => {
        if (!event.url.startsWith(`${origin}/`)) event.preventDefault();
    });
    void window.loadURL(`${origin}/`);
    return window;
};

/** A Mac keeps a menu for what every program does. Elsewhere there is none, so that no key of it is pressed by mistake. */
const menu =
    process.platform === 'darwin'
        ? Menu.buildFromTemplate([
              { role: 'appMenu' },
              { role: 'editMenu' },
              { role: 'windowMenu', submenu: [{ role: 'minimize' }, { role: 'togglefullscreen' }] },
          ])
        : null;

const answerPage = (window: BrowserWindow): void => {
    ipcMain.handle(channels.cards, () => dreams.cards());
    ipcMain.handle(channels.save, (_, key: string) => dreams.save(key));
    ipcMain.handle(channels.put, (_, key: string, card: unknown, save: string) => dreams.put(key, card, save));
    ipcMain.handle(channels.delete, (_, key: string) => dreams.delete(key));
    ipcMain.on(channels.isFullScreen, (event) => {
        event.returnValue = window.isFullScreen();
    });
    ipcMain.on(channels.toggleFullScreen, () => window.setFullScreen(!window.isFullScreen()));
    // Closing the window has the page save its world first, as closing a tab does.
    ipcMain.on(channels.quit, () => window.close());
};

const start = async (): Promise<void> => {
    await app.whenReady();
    Menu.setApplicationMenu(menu);
    protocol.handle('app', serveGame(gameFolder));
    const window = openWindow();
    answerPage(window);
    app.on('second-instance', () => {
        if (window.isMinimized()) window.restore();
        window.focus();
    });
    // The last dream may still be on its way to its file.
    app.on('window-all-closed', () => void dreams.settled().then(() => app.quit()));
};

// Two games at once would write over each other's dreams.
if (app.requestSingleInstanceLock()) void start();
else app.quit();
