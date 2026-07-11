import { describe, expect, it } from "vitest";
import {
  absoluteCentsError,
  centsError,
  hzToMidi,
  midiToHz,
} from "../frequency";

describe("frequency", () => {
  it("maps A4 to 440 Hz", () => {
    expect(midiToHz(69)).toBeCloseTo(440, 6);
  });

  it("maps 440 Hz near MIDI 69", () => {
    expect(hzToMidi(440)).toBeCloseTo(69, 6);
  });

  it("computes cents error", () => {
    const sharp = midiToHz(60) * 2 ** (25 / 1200);
    expect(centsError(sharp, 60)).toBeCloseTo(25, 5);
    expect(absoluteCentsError(sharp, 60)).toBeCloseTo(25, 5);
  });
});
