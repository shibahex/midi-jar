/**
 * MIDI Jar, in a Songsterr tab: the song of the page you opened is told to MIDI Jar (its
 * details, as the page has them), and the parts MIDI Jar asks for are loaded here, the way
 * the page's own player loads them, one at a time. Nothing is loaded unless MIDI Jar asks.
 */

const api = globalThis.browser ?? globalThis.chrome;

/** The parts' files are there (Songsterr's player loads them from there too) */
const PARTS_ORIGIN = 'https://dqsljvtekg760.cloudfront.net/';

/** The song of the page (Songsterr's own data in it), or null */
function song() {
  const json = document.getElementById('state')?.textContent;
  if (!json) return null;
  try {
    // eslint-disable-next-line no-control-regex
    const current = JSON.parse(json.replace(/[\u0000-\u001f]+/g, ' '))?.meta?.current;
    return current?.songId && current?.revisionId && current?.image ? current : null;
  } catch (e) {
    return null;
  }
}

let told = null;
function tell() {
  const current = song();
  const key = current ? `${current.songId}/${current.revisionId}` : null;
  if (key === told) return;
  told = key;
  api.runtime
    .sendMessage({ type: 'songsterr', state: current ? { url: location.href, song: current } : null })
    .catch?.(() => {});
}

// (Songsterr changes song without loading a new page)
tell();
setInterval(tell, 2000);
window.addEventListener('pagehide', () => {
  api.runtime.sendMessage({ type: 'songsterr', state: null }).catch?.(() => {});
});

api.runtime.onMessage.addListener((message) => {
  if (message?.type !== 'songsterrParts' || !Array.isArray(message.urls)) return;
  (async () => {
    const files = [];
    // eslint-disable-next-line no-restricted-syntax
    for (const url of message.urls) {
      if (typeof url !== 'string' || !url.startsWith(PARTS_ORIGIN)) {
        files.push({ error: 'not a part of the song' });
      } else {
        try {
          // eslint-disable-next-line no-await-in-loop
          const response = await fetch(url);
          // eslint-disable-next-line no-await-in-loop
          files.push(response.ok ? { text: await response.text() } : { error: `error ${response.status}` });
        } catch (e) {
          files.push({ error: String(e?.message ?? e) });
        }
      }
    }
    api.runtime.sendMessage({ type: 'songsterrParts', id: message.id, files }).catch?.(() => {});
  })();
});
