import { describe, expect, it } from "vitest";
import { buildAttemptAnalysis, detectOctaveError } from "../build-analysis";
import { parsePraatTsv } from "../parse-tsv";

describe("parsePraatTsv", () => {
  it("parses a full Praat row", () => {
    const row = parsePraatTsv(
      "261.63\t20.5\t12.0\t0.92\t2.1\t-18.0\t-6.0\t100\t92\t0\n",
    );
    expect(row.medianHz).toBeCloseTo(261.63);
    expect(row.pitchIqrCents).toBeCloseTo(20.5);
    expect(row.voicedRatio).toBeCloseTo(0.92);
    expect(row.analysisError).toBe(0);
  });

  it("treats empty fields as null", () => {
    const row = parsePraatTsv(
      ["", "", "", "0", "0", "", "", "0", "0", "2"].join("\t") + "\n",
    );
    expect(row.medianHz).toBeNull();
    expect(row.analysisError).toBe(2);
  });
});

describe("buildAttemptAnalysis", () => {
  it("passes a stable on-pitch row", () => {
    const analysis = buildAttemptAnalysis({
      targetMidi: 60,
      praat: {
        medianHz: 261.63,
        pitchIqrCents: 20,
        pitchDriftCents: 10,
        voicedRatio: 0.9,
        stableDurationSeconds: 2.0,
        rmsDb: -18,
        peakDb: -6,
        frameCount: 100,
        voicedFrameCount: 90,
        analysisError: 0,
      },
    });
    expect(analysis.passed).toBe(true);
    expect(analysis.failureReasons).toEqual([]);
  });

    it("fails far pitch error under lenient default", () => {
    const analysis = buildAttemptAnalysis({
      targetMidi: 60,
      praat: {
        medianHz: 300,
        pitchIqrCents: 20,
        pitchDriftCents: 10,
        voicedRatio: 0.9,
        stableDurationSeconds: 2.0,
        rmsDb: -18,
        peakDb: -6,
        frameCount: 100,
        voicedFrameCount: 90,
        analysisError: 0,
      },
    });
    expect(analysis.passed).toBe(false);
    expect(analysis.failureReasons).toContain("PITCH_TOO_FAR_FROM_TARGET");
  });

  it("passes ~45 cent error under lenient default", () => {
    const sharp = 261.63 * 2 ** (45 / 1200);
    const analysis = buildAttemptAnalysis({
      targetMidi: 60,
      praat: {
        medianHz: sharp,
        pitchIqrCents: 20,
        pitchDriftCents: 10,
        voicedRatio: 0.8,
        stableDurationSeconds: 1.2,
        rmsDb: -18,
        peakDb: -6,
        frameCount: 100,
        voicedFrameCount: 80,
        analysisError: 0,
      },
    });
    expect(analysis.passed).toBe(true);
  });

  it("flags octave errors without rewriting median", () => {
    expect(detectOctaveError(130.81, 60)).toBe(true);
    const analysis = buildAttemptAnalysis({
      targetMidi: 60,
      praat: {
        medianHz: 130.81,
        pitchIqrCents: 15,
        pitchDriftCents: 8,
        voicedRatio: 0.95,
        stableDurationSeconds: 2.0,
        rmsDb: -18,
        peakDb: -6,
        frameCount: 100,
        voicedFrameCount: 95,
        analysisError: 0,
      },
    });
    expect(analysis.octaveErrorSuspected).toBe(true);
    expect(analysis.passed).toBe(false);
    expect(analysis.medianHz).toBeCloseTo(130.81);
  });
});
