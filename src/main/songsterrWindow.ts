import { BrowserWindow } from 'electron';

/**
 * Songsterr's song pages are for browsers: a song is opened in a window of MIDI Jar (shown,
 * like any browser), read from the page once it is there, and its parts loaded by the page, the
 * way its own player loads them, one at a time. The window closes once the song is read.
 */

/** The parts' files are there (Songsterr's player loads them from there too) */
const PARTS_ORIGIN = 'https://dqsljvtekg760.cloudfront.net/';
/** How long the song is waited for (Songsterr may ask the person something first) */
const WAIT_MS = 90000;

const windows = new Map<string, BrowserWindow>();
let opened = 0;

/** Songsterr's own data in the page: the song, or null (run in the page) */
const READ_SONG = `(() => {
  const json = document.getElementById('state')?.textContent;
  if (!json) return null;
  try {
    const current = JSON.parse(json.replace(/[\\u0000-\\u001f]+/g, ' '))?.meta?.current;
    return current?.songId && current?.revisionId && current?.image ? current : null;
  } catch (e) {
    return null;
  }
})()`;

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export function closeSongsterrWindow(key: string) {
  const window = windows.get(key);
  windows.delete(key);
  if (window && !window.isDestroyed()) window.close();
}

/** Opens a Songsterr song, and reads it once its page is there */
export async function openSongsterrWindow(url: string, parent?: BrowserWindow) {
  const { protocol, hostname } = new URL(url);
  if (protocol !== 'https:' || !/(^|\.)songsterr\.com$/i.test(hostname)) {
    throw new Error('Not a Songsterr page');
  }
  opened += 1;
  const key = `window:${opened}`;
  const window = new BrowserWindow({
    width: 1000,
    height: 720,
    parent,
    title: 'Songsterr',
    autoHideMenuBar: true,
    webPreferences: {
      // its own cookies, kept (Songsterr remembers the browser)
      partition: 'persist:songsterr',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  windows.set(key, window);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.on('closed', () => windows.delete(key));

  window.loadURL(url).catch(() => {});
  const until = Date.now() + WAIT_MS;
  while (Date.now() < until) {
    if (window.isDestroyed()) throw new Error('the Songsterr window was closed');
    // eslint-disable-next-line no-await-in-loop
    const song = await window.webContents.executeJavaScript(READ_SONG).catch(() => null);
    if (song) return { key, url: window.webContents.getURL() || url, song };
    // eslint-disable-next-line no-await-in-loop
    await wait(1000);
  }
  closeSongsterrWindow(key);
  throw new Error('the Songsterr page did not load');
}

export const isSongsterrWindow = (key: string) => windows.has(key);

/** A song's parts, loaded by its page one at a time: each part's text, or its error */
export async function fetchSongsterrWindowParts(key: string, urls: string[]) {
  const window = windows.get(key);
  if (!window || window.isDestroyed()) throw new Error('the Songsterr window was closed');
  const files: { text?: string; error?: string }[] = [];
  try {
    // eslint-disable-next-line no-restricted-syntax
    for (const url of urls) {
      if (typeof url !== 'string' || !url.startsWith(PARTS_ORIGIN)) {
        files.push({ error: 'not a part of the song' });
      } else {
        // eslint-disable-next-line no-await-in-loop
        const file = await window.webContents
          .executeJavaScript(
            `fetch(${JSON.stringify(url)}).then(
              (r) => (r.ok ? r.text().then((text) => ({ text })) : { error: 'error ' + r.status }),
              (e) => ({ error: String(e) })
            )`
          )
          .catch((e: Error) => ({ error: e.message }));
        files.push(file);
      }
    }
  } finally {
    closeSongsterrWindow(key);
  }
  return files;
}
