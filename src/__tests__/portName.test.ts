import { stablePortName } from '../main/midi/portName';
import { MidiRoute } from '../main/midi/MidiRoute';

describe('stablePortName', () => {
  it('strips the ALSA client:port suffix', () => {
    expect(stablePortName('Keystation 61 MK3:Keystation 61 MK3(USB MIDI) 32:0')).toBe(
      'Keystation 61 MK3:Keystation 61 MK3(USB MIDI)'
    );
    expect(stablePortName('Keystation 61 MK3:Keystation 61 MK3(USB MIDI) 44:0')).toBe(
      'Keystation 61 MK3:Keystation 61 MK3(USB MIDI)'
    );
  });

  it('leaves names without a suffix alone', () => {
    expect(stablePortName('chord-display/internal')).toBe('chord-display/internal');
    expect(stablePortName('IAC Driver Bus 1')).toBe('IAC Driver Bus 1');
  });

  it('migrates stored routes to stable names', () => {
    const route = MidiRoute.fromStore({
      input: 'Keystation 61 MK3:Keystation 61 MK3(USB MIDI) 32:0',
      output: 'Midi Through:Midi Through Port-0 14:0',
      type: 'physical',
      enabled: true,
    });
    expect(route.input).toBe('Keystation 61 MK3:Keystation 61 MK3(USB MIDI)');
    expect(route.output).toBe('Midi Through:Midi Through Port-0');
  });
});
