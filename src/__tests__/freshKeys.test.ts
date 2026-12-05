import {
  buildNoteHits,
  freshKeysFor,
  KeyPress,
  PartEvent,
} from '../renderer/views/RhythmGame/rhythm';

const TEMPO = 120;
const strum = (time: number, midis: number[]): PartEvent[] =>
  midis.map((midi) => ({ time, duration: 200, midi, velocity: 90, role: 'rhythm', part: 'g' }));

// C major at 1 s
const [C_MAJOR] = buildNoteHits(strum(1000, [60, 64, 67]), TEMPO, true);
const [SINGLE] = buildNoteHits(strum(1000, [64]), TEMPO, true);

const pressed = (keys: Record<number, Partial<KeyPress>>) =>
  new Map(Object.entries(keys).map(([m, p]) => [Number(m), { time: 1000, used: false, ...p }]));

describe('freshKeysFor', () => {
  it('plays a chord with every key pressed for it', () => {
    const presses = pressed({ 60: {}, 64: {}, 67: {} });
    expect(freshKeysFor(C_MAJOR, [60, 64, 67], presses, 400, null)).toEqual([60, 64, 67]);
  });

  it('does not play a chord with one key struck again, the others held from before', () => {
    const presses = pressed({ 60: { used: true }, 64: { used: true }, 67: {} });
    expect(freshKeysFor(C_MAJOR, [60, 64, 67], presses, 400, null)).toBeNull();
  });

  it('does not count a key pressed long before the chord', () => {
    const presses = pressed({ 60: { time: 0 }, 64: {}, 67: {} });
    expect(freshKeysFor(C_MAJOR, [60, 64, 67], presses, 400, null)).toBeNull();
  });

  it('takes the notes in any octave, or in theirs with strict octaves', () => {
    const presses = pressed({ 48: {}, 76: {}, 67: {} });
    expect(freshKeysFor(C_MAJOR, [48, 67, 76], presses, 400, null)).toEqual([48, 67, 76]);
    expect(freshKeysFor(C_MAJOR, [48, 67, 76], presses, 400, 0)).toBeNull();
    const placed = pressed({ 72: {}, 76: {}, 79: {} });
    expect(freshKeysFor(C_MAJOR, [72, 76, 79], placed, 400, 12)).toEqual([72, 76, 79]);
  });

  it('needs a key for each note of a chord, doubled notes too', () => {
    const [POWER] = buildNoteHits(strum(1000, [45, 52, 57]), TEMPO, true);
    expect(freshKeysFor(POWER, [45, 52], pressed({ 45: {}, 52: {} }), 400, null)).toBeNull();
    const all = pressed({ 45: {}, 52: {}, 69: {} });
    expect(freshKeysFor(POWER, [45, 52, 69], all, 400, null)).toEqual([45, 52, 69]);
  });

  it('plays a single note with its key, whatever else is held', () => {
    const presses = pressed({ 60: { used: true }, 64: {} });
    expect(freshKeysFor(SINGLE, [60, 64], presses, 400, null)).toEqual([64]);
  });
});
