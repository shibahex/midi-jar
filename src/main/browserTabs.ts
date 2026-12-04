import { WebSocket, WebSocketServer } from 'ws';

/**
 * The YouTube tabs of the browsers, told by MIDI Jar's browser extension (assets/
 * browser-extension): every video playing, not only the one the browser tells the system
 * about, and each one played, paused or moved. Only on this computer, only from extensions.
 */

export const BROWSER_TABS_PORT = 43822;

/** What a tab plays (its video), and where it was (ms) when it told */
export type BrowserTab = {
  /** the extension that told it, and the tab there */
  key: string;
  id: string;
  title: string;
  channel: string;
  playing: boolean;
  positionMs: number;
  durationMs: number;
  /** how fast the video plays (1: the real speed; missing: an extension that does not tell) */
  rate?: number;
  /** when it was there (ms since 1970: the same clock, on this computer) */
  at: number;
};

/** A tab not heard from for this long (ms) is gone (closed, its browser too) */
const GONE_MS = 5000;

const tabs = new Map<string, { tab: BrowserTab; socket: WebSocket; tabId: number }>();

/** A Songsterr song opened in a browser tab (Songsterr's own data, from the page) */
export type SongsterrTab = { key: string; url: string; song: { songId: number } & object };

const songsterrTabs = new Map<string, { tab: SongsterrTab; socket: WebSocket; tabId: number }>();

/** Parts asked to a Songsterr tab, waiting for its answer (by request id) */
type PartFile = { text?: string; error?: string };
const partRequests = new Map<
  number,
  { resolve: (files: PartFile[]) => void; reject: (e: Error) => void; timeout: NodeJS.Timeout }
>();
let lastPartRequest = 0;
const PARTS_TIMEOUT_MS = 60000;
let server: WebSocketServer | null = null;
let lastConnection = 0;

/** Extensions only (a web page cannot follow or control the tabs) */
const isExtension = (origin?: string) =>
  !!origin && /^(chrome|moz|safari-web)-extension:\/\//.test(origin);

export function startBrowserTabs() {
  if (server) return;
  server = new WebSocketServer({
    host: '127.0.0.1',
    port: BROWSER_TABS_PORT,
    verifyClient: ({ origin }: { origin?: string }) => isExtension(origin),
  });
  // (another MIDI Jar has it: nothing then)
  server.on('error', () => {
    server = null;
  });
  let connections = 0;
  server.on('connection', (socket) => {
    connections += 1;
    lastConnection = Date.now();
    const connection = connections;
    socket.on('message', (data) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let message: any;
      try {
        message = JSON.parse(String(data));
      } catch (e) {
        return;
      }
      if (typeof message?.tab !== 'number') return;
      const key = `${connection}:${message.tab}`;
      if (message.type === 'songsterr') {
        const songsterr = message.state;
        if (!songsterr?.song?.songId || typeof songsterr.url !== 'string') {
          songsterrTabs.delete(key);
        } else {
          songsterrTabs.set(key, {
            tab: { key, url: songsterr.url, song: songsterr.song },
            socket,
            tabId: message.tab,
          });
        }
        return;
      }
      if (message.type === 'songsterrParts') {
        const request = partRequests.get(Number(message.id));
        if (!request) return;
        partRequests.delete(Number(message.id));
        clearTimeout(request.timeout);
        request.resolve(Array.isArray(message.files) ? message.files : []);
        return;
      }
      if (message.type !== 'state') return;
      const { state } = message as { state?: Omit<BrowserTab, 'key'> | null };
      if (!state?.id) {
        tabs.delete(key);
        return;
      }
      tabs.set(key, {
        tab: {
          key,
          id: String(state.id),
          title: String(state.title ?? ''),
          channel: String(state.channel ?? ''),
          playing: !!state.playing,
          positionMs: Number(state.positionMs) || 0,
          durationMs: Number(state.durationMs) || 0,
          rate: state.rate === undefined ? undefined : Number(state.rate) || 1,
          at: Number(state.at) || Date.now(),
        },
        socket,
        tabId: message.tab,
      });
    });
    socket.on('close', () => {
      [...tabs.keys()].forEach((key) => {
        if (key.startsWith(`${connection}:`)) tabs.delete(key);
      });
      [...songsterrTabs.keys()].forEach((key) => {
        if (key.startsWith(`${connection}:`)) songsterrTabs.delete(key);
      });
    });
  });
}

export function stopBrowserTabs() {
  server?.close();
  server = null;
  tabs.clear();
  songsterrTabs.clear();
}

/** The extension is there (a browser connected lately) */
export const isConnected = () => !!server && server.clients.size > 0 && lastConnection > 0;

/** The tabs playing a video (or paused on one) */
export function listTabs() {
  const now = Date.now();
  return [...tabs.values()]
    .filter(({ tab }) => now - tab.at < GONE_MS)
    .map(({ tab }) => {
      // where it is now (it moved on since it told)
      // (a slowed down video moves less than the time that passed)
      const elapsed = tab.playing ? (now - tab.at) * (tab.rate ?? 1) : 0;
      return { ...tab, positionMs: tab.positionMs + elapsed, at: now };
    });
}

/** Plays, pauses or moves a tab's video, or sets its speed ("rate": 1 is the real speed) */
export function controlTab(key: string, action: 'play' | 'pause' | 'seek' | 'rate', value = 0) {
  const entry = tabs.get(key);
  if (!entry) throw new Error('The tab no longer plays');
  entry.socket.send(
    JSON.stringify({
      type: 'control',
      tab: entry.tabId,
      do: action,
      ms: value,
      rate: action === 'rate' ? value : undefined,
    })
  );
}

/** The Songsterr songs opened in the browsers (the newest last) */
export const listSongsterrTabs = () => [...songsterrTabs.values()].map(({ tab }) => tab);

/**
 * A song's parts (their files), loaded by the Songsterr tab that has the song open, the way
 * its own player loads them: each part's text, or its error
 */
export function fetchSongsterrParts(key: string, urls: string[]): Promise<PartFile[]> {
  const entry = songsterrTabs.get(key);
  if (!entry) return Promise.reject(new Error('The Songsterr tab was closed'));
  lastPartRequest += 1;
  const id = lastPartRequest;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      partRequests.delete(id);
      reject(new Error('The Songsterr tab did not answer'));
    }, PARTS_TIMEOUT_MS);
    partRequests.set(id, { resolve, reject, timeout });
    entry.socket.send(JSON.stringify({ type: 'songsterrParts', tab: entry.tabId, id, urls }));
  });
}
