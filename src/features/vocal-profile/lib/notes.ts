const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

const NOTE_ALIASES: Record<string, string> = {
  "Db": "C#",
  "D#": "Eb",
  "Gb": "F#",
  "G#": "Ab",
  "A#": "Bb",
};

export function midiToNoteName(midi: number): string {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) {
    throw new RangeError(`MIDI must be an integer 0–127, got ${midi}`);
  }
  const name = NOTE_NAMES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

export function noteNameToMidi(note: string): number {
  const trimmed = note.trim();
  const match = trimmed.match(/^([A-Ga-g])([#b]?)(-?\d+)$/);
  if (!match) {
    throw new Error(`Invalid note name: ${note}`);
  }

  const letter = match[1].toUpperCase();
  const accidental = match[2];
  const octave = Number(match[3]);
  const raw = `${letter}${accidental}`;
  const canonical = NOTE_ALIASES[raw] ?? raw;
  const pitchClass = NOTE_NAMES.indexOf(
    canonical as (typeof NOTE_NAMES)[number],
  );
  if (pitchClass < 0) {
    throw new Error(`Invalid note name: ${note}`);
  }

  return (octave + 1) * 12 + pitchClass;
}

export function semitoneOffset(fromMidi: number, toMidi: number): number {
  return toMidi - fromMidi;
}

export function noteRangeLabel(lowestMidi: number, highestMidi: number): string {
  return `${midiToNoteName(lowestMidi)}–${midiToNoteName(highestMidi)}`;
}
