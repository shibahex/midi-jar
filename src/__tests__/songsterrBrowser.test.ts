import { importSongFromWeb } from '../renderer/helpers/songImport';
import { SongsterrTrack } from '../renderer/helpers/songsterr';

const URL = 'https://www.songsterr.com/a/wsa/band-song-tab-s42';

const song = {
  songId: 42,
  revisionId: 7,
  image: 'image',
  title: 'Song',
  artist: 'Band',
  tracks: [{ instrumentId: 27, isGuitar: true, name: 'Rhythm', partId: 0 }],
};

const guitar: SongsterrTrack = {
  tuning: [64, 59, 55, 50, 45, 40],
  measures: [0, 1].map(() => ({
    signature: [4, 4] as [number, number],
    voices: [
      {
        beats: [
          {
            duration: [1, 1] as [number, number],
            notes: [
              { string: 5, fret: 3 },
              { string: 4, fret: 2 },
              { string: 3, fret: 0 },
            ],
            chord: { text: 'C' },
          },
        ],
      },
    ],
  })),
};

const app = window.app as unknown as {
  fetchPage: jest.Mock;
  songsterr: { tabs: jest.Mock; parts: jest.Mock; open: jest.Mock; window: jest.Mock };
};

describe('Songsterr songs, from the browser', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('reads the song from the tab that has it open, never fetching Songsterr itself', async () => {
    app.songsterr.tabs.mockResolvedValue([{ key: '1:5', url: URL, song }]);
    app.songsterr.parts.mockResolvedValue([{ text: JSON.stringify(guitar) }]);

    const result = await importSongFromWeb(URL);

    expect(result.url).toBe(URL);
    expect(app.songsterr.parts).toHaveBeenCalledWith('1:5', [
      expect.stringMatching(/\/42\/7\/image\/0\.json$/),
    ]);
    expect(app.fetchPage).not.toHaveBeenCalled();
    expect(app.songsterr.open).not.toHaveBeenCalled();
  });

  it('reads the song in a Songsterr window of MIDI Jar when no browser tab has it', async () => {
    app.songsterr.tabs.mockResolvedValue([]);
    app.songsterr.window.mockResolvedValue({ key: 'window:1', url: URL, song });
    app.songsterr.parts.mockResolvedValue([{ text: JSON.stringify(guitar) }]);

    await importSongFromWeb(URL);

    expect(app.songsterr.window).toHaveBeenCalledWith(URL);
    expect(app.songsterr.parts).toHaveBeenCalledWith('window:1', expect.any(Array));
    expect(app.fetchPage).not.toHaveBeenCalled();
  });
});
