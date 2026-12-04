// On Linux, RtMidi appends the ALSA "client:port" numbers to port names
// (e.g. "Keystation 61 MK3:Keystation 61 MK3(USB MIDI) 32:0"). The client
// number changes on replug/reboot, so strip it to get a stable identity.
const ALSA_ADDRESS_SUFFIX = /\s+\d+:\d+$/;

export function stablePortName(name: string): string {
  return name.replace(ALSA_ADDRESS_SUFFIX, '');
}
