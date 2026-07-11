export const DEFAULT_A4_HZ = 440;

export function midiToHz(midi: number, referenceA4Hz = DEFAULT_A4_HZ): number {
  return referenceA4Hz * 2 ** ((midi - 69) / 12);
}

export function hzToMidi(hz: number, referenceA4Hz = DEFAULT_A4_HZ): number {
  if (!(hz > 0)) {
    throw new RangeError(`Frequency must be positive, got ${hz}`);
  }
  return 69 + 12 * Math.log2(hz / referenceA4Hz);
}

export function hzToNearestMidi(
  hz: number,
  referenceA4Hz = DEFAULT_A4_HZ,
): number {
  return Math.round(hzToMidi(hz, referenceA4Hz));
}

/** Signed cents error of detected Hz relative to target MIDI. */
export function centsError(
  detectedHz: number,
  targetMidi: number,
  referenceA4Hz = DEFAULT_A4_HZ,
): number {
  const targetHz = midiToHz(targetMidi, referenceA4Hz);
  return 1200 * Math.log2(detectedHz / targetHz);
}

export function absoluteCentsError(
  detectedHz: number,
  targetMidi: number,
  referenceA4Hz = DEFAULT_A4_HZ,
): number {
  return Math.abs(centsError(detectedHz, targetMidi, referenceA4Hz));
}
