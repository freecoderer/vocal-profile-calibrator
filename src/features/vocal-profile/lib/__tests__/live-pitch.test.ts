import { describe, expect, it } from "vitest";
import { detectPitchAutocorrelation } from "../live-pitch";
import { midiToHz } from "../frequency";

describe("detectPitchAutocorrelation", () => {
  it("estimates a sine near A4", () => {
    const sampleRate = 44100;
    const hz = midiToHz(69);
    const samples = new Float32Array(8192);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.sin((2 * Math.PI * hz * i) / sampleRate) * 0.4;
    }
    const frame = detectPitchAutocorrelation(samples, sampleRate);
    expect(frame.hz).not.toBeNull();
    expect(Math.abs((frame.hz ?? 0) - hz)).toBeLessThan(8);
    expect(frame.note).toBe("A4");
  });
});
