import { describe, expect, it } from "vitest";
import { midiToHz } from "../../frequency";
import { createSineWav } from "../../wav";
import { analyzeWavWithPraat, PraatNotFoundError } from "../run-praat";
import { resolvePraatBinary } from "../resolve-praat";

const praatAvailable = Boolean(resolvePraatBinary());

describe("analyzeWavWithPraat", () => {
  it.skipIf(!praatAvailable)(
    "detects a C4 sine close to target via Praat",
    async () => {
      const wav = createSineWav({
        frequencyHz: midiToHz(60),
        durationSeconds: 3,
      });
      const { analysis } = await analyzeWavWithPraat({
        wavBuffer: wav,
        targetMidi: 60,
        targetNote: "C4",
      });

      expect(analysis.medianHz).not.toBeNull();
      expect(Math.abs(analysis.centsError ?? 999)).toBeLessThan(25);
      expect(analysis.voicedRatio).toBeGreaterThan(0.7);
      expect(analysis.passed).toBe(true);
    },
    30000,
  );

  it.skipIf(praatAvailable)(
    "throws PraatNotFoundError when binary is missing",
    async () => {
      await expect(
        analyzeWavWithPraat({
          wavBuffer: createSineWav({
            frequencyHz: 440,
            durationSeconds: 1,
          }),
          targetMidi: 69,
        }),
      ).rejects.toBeInstanceOf(PraatNotFoundError);
    },
  );
});
