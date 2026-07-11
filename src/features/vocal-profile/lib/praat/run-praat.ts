import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import {
  MEASUREMENT_TIMING,
  SUPPORTED_MIDI_RANGE,
  DEFAULT_ANALYSIS_THRESHOLDS,
  type AnalysisThresholds,
} from "../../config/analysis-config";
import { midiToHz } from "../frequency";
import { midiToNoteName } from "../notes";
import type { VocalAttemptAnalysis } from "../../schema/analysis.schema";
import { measureWavPcmLevels } from "../wav";
import { buildAttemptAnalysis } from "./build-analysis";
import { parsePraatTsv } from "./parse-tsv";
import { getPraatScriptPath, resolvePraatBinary } from "./resolve-praat";

export class PraatNotFoundError extends Error {
  constructor() {
    super(
      "Praat executable not found. Install Praat and set PRAAT_PATH, or ensure Praat is on PATH.",
    );
    this.name = "PraatNotFoundError";
  }
}

function runCommand(
  command: string,
  args: string[],
): Promise<{ stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      windowsHide: true,
      shell: false,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ stdout, stderr, code }));
  });
}

function pitchFloorCeiling(targetMidi: number): {
  floorHz: number;
  ceilingHz: number;
} {
  const targetHz = midiToHz(targetMidi);
  // Wide enough for octave-error detection, clamped to supported singing range.
  const floorHz = Math.max(60, targetHz / 2.5);
  const ceilingHz = Math.min(1000, targetHz * 2.5);
  return { floorHz, ceilingHz };
}

export async function analyzeWavWithPraat(input: {
  wavBuffer: Buffer;
  targetMidi: number;
  targetNote?: string;
  referenceA4Hz?: number;
  thresholds?: AnalysisThresholds;
}): Promise<{
  analysis: VocalAttemptAnalysis;
  engineVersion: string;
  praatPath: string;
}> {
  if (
    input.targetMidi < SUPPORTED_MIDI_RANGE.lowestMidi ||
    input.targetMidi > SUPPORTED_MIDI_RANGE.highestMidi
  ) {
    throw new RangeError(
      `targetMidi ${input.targetMidi} outside supported range`,
    );
  }

  const praatPath = resolvePraatBinary();
  if (!praatPath) {
    throw new PraatNotFoundError();
  }

  const scriptPath = getPraatScriptPath();
  const workDir = await mkdtemp(path.join(tmpdir(), "vocal-praat-"));
  const wavPath = path.join(workDir, "attempt.wav");
  const tsvPath = path.join(workDir, "result.tsv");
  const thresholds = input.thresholds ?? DEFAULT_ANALYSIS_THRESHOLDS;

  try {
    await writeFile(wavPath, input.wavBuffer);

    const targetHz = midiToHz(input.targetMidi, input.referenceA4Hz ?? 440);
    const { floorHz, ceilingHz } = pitchFloorCeiling(input.targetMidi);
    const startTrim = MEASUREMENT_TIMING.startTrimMs / 1000;
    const endTrim = MEASUREMENT_TIMING.endTrimMs / 1000;

    const args = [
      "--run",
      scriptPath,
      wavPath,
      tsvPath,
      String(targetHz),
      String(startTrim),
      String(endTrim),
      String(floorHz),
      String(ceilingHz),
    ];

    const result = await runCommand(praatPath, args);
    if (result.code !== 0) {
      throw new Error(
        `Praat exited with code ${result.code}: ${result.stderr || result.stdout}`,
      );
    }

    const tsv = await readFile(tsvPath, "utf8");
    const row = parsePraatTsv(tsv);
    const pcm = measureWavPcmLevels(input.wavBuffer);
    const analysis = buildAttemptAnalysis({
      targetMidi: input.targetMidi,
      targetNote: input.targetNote ?? midiToNoteName(input.targetMidi),
      praat: row,
      referenceA4Hz: input.referenceA4Hz,
      pcmPeakAmplitude: pcm.peak,
      pcmRmsAmplitude: pcm.rms,
      thresholds,
    });

    return {
      analysis,
      engineVersion: "praat-cli",
      praatPath,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
