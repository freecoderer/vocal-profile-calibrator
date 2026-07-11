import { describe, expect, it } from "vitest";
import {
  buildMeasurementProgress,
  suggestRetargetMidi,
} from "../measurement-progress";
import { createEmptySession } from "../raw-session";

describe("suggestRetargetMidi", () => {
  it("returns null when within same semitone", () => {
    expect(
      suggestRetargetMidi({ targetMidi: 60, detectedMidi: 60 }),
    ).toBeNull();
  });

  it("suggests detected midi when ≥1 semitone away", () => {
    expect(
      suggestRetargetMidi({ targetMidi: 60, detectedMidi: 62 }),
    ).toBe(62);
  });
});

describe("buildMeasurementProgress", () => {
  it("reports wizard position before measure", () => {
    const info = buildMeasurementProgress({
      step: "mic",
      phase: "descending",
      session: createEmptySession({ startingNote: "C3" }),
      boundaryQueue: [],
      exploredLowMidi: null,
      exploredHighMidi: null,
    });
    expect(info.wizardIndex).toBe(1);
    expect(info.wizardLabel).toBe("마이크");
    expect(info.measureRatio).toBeNull();
  });
});
