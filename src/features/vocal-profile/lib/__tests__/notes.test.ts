import { describe, expect, it } from "vitest";
import { midiToNoteName, noteNameToMidi } from "../notes";

describe("notes", () => {
  it("converts MIDI to note names", () => {
    expect(midiToNoteName(60)).toBe("C4");
    expect(midiToNoteName(69)).toBe("A4");
    expect(midiToNoteName(48)).toBe("C3");
  });

  it("converts note names to MIDI", () => {
    expect(noteNameToMidi("C4")).toBe(60);
    expect(noteNameToMidi("A4")).toBe(69);
    expect(noteNameToMidi("Bb2")).toBe(46);
    expect(noteNameToMidi("C#3")).toBe(49);
  });

  it("round-trips common notes", () => {
    for (const midi of [36, 48, 60, 72, 84]) {
      expect(noteNameToMidi(midiToNoteName(midi))).toBe(midi);
    }
  });
});
