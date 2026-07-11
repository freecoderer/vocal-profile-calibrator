import { midiToNoteName, noteNameToMidi } from "./notes";
import type {
  VocalMeasurementAttempt,
  VocalMeasurementSession,
  VocalRawExport,
} from "../schema/measurement-session.schema";
import { VocalRawExportSchema } from "../schema/measurement-session.schema";

function nowIso(): string {
  return new Date().toISOString();
}

function randomId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function createEmptySession(options?: {
  startingNote?: string;
  displayName?: string;
}): VocalMeasurementSession {
  const startingNote = options?.startingNote ?? "C3";
  const startingMidi = noteNameToMidi(startingNote);
  const timestamp = nowIso();

  return {
    sessionId: randomId("session"),
    status: "setup",
    startedAt: timestamp,
    updatedAt: timestamp,
    startingNote,
    startingMidi,
    currentTargetNote: startingNote,
    currentTargetMidi: startingMidi,
    microphone: {
      deviceId: null,
      label: null,
      sampleRate: null,
    },
    attempts: [],
    generatedProfile: null,
  };
}

export function createManualAttempt(input: {
  targetNote: string;
  attemptNumber?: number;
  direction?: VocalMeasurementAttempt["direction"];
  effort?: VocalMeasurementAttempt["userInput"]["effort"];
  vocalMode?: VocalMeasurementAttempt["userInput"]["vocalMode"];
  passed?: boolean;
  medianHz?: number | null;
  centsError?: number | null;
  voicedRatio?: number;
  stableDurationSeconds?: number;
  confidence?: number;
  failureReasons?: NonNullable<
    VocalMeasurementAttempt["analysis"]
  >["failureReasons"];
  note?: string | null;
}): VocalMeasurementAttempt {
  const targetMidi = noteNameToMidi(input.targetNote);
  const passed = input.passed ?? true;
  const voicedRatio = input.voicedRatio ?? (passed ? 0.9 : 0.4);
  const stableDurationSeconds =
    input.stableDurationSeconds ?? (passed ? 2.0 : 0.5);
  const confidence = input.confidence ?? (passed ? 0.85 : 0.3);

  return {
    attemptId: randomId("attempt"),
    targetNote: midiToNoteName(targetMidi),
    targetMidi,
    direction: input.direction ?? "manual",
    attemptNumber: input.attemptNumber ?? 1,
    startedAt: nowIso(),
    audioFilePath: null,
    analysis: {
      targetNote: midiToNoteName(targetMidi),
      targetMidi,
      medianHz: input.medianHz ?? null,
      medianMidi: targetMidi,
      centsError: input.centsError ?? (passed ? 0 : 60),
      pitchIqrCents: passed ? 20 : 70,
      pitchDriftCents: passed ? 15 : 90,
      voicedRatio,
      stableDurationSeconds,
      rmsDb: null,
      peakDb: null,
      signalToNoiseRatioDb: null,
      clippingDetected: false,
      octaveErrorSuspected: false,
      passed,
      failureReasons: input.failureReasons ?? (passed ? [] : ["PITCH_TOO_FAR_FROM_TARGET"]),
      confidence,
    },
    userInput: {
      effort: input.effort ?? null,
      vocalMode: input.vocalMode ?? "unknown",
      note: input.note ?? null,
    },
    manuallyApproved: false,
  };
}

export function buildRawExport(input: {
  session: VocalMeasurementSession;
  displayName: string;
  referenceA4Hz?: number;
}): VocalRawExport {
  return VocalRawExportSchema.parse({
    exportKind: "vocal-measurement-raw",
    exportVersion: "1.0",
    exportedAt: nowIso(),
    displayName: input.displayName,
    referenceA4Hz: input.referenceA4Hz ?? 440,
    session: {
      ...input.session,
      updatedAt: nowIso(),
    },
  });
}

export function parseRawExport(input: unknown): VocalRawExport {
  return VocalRawExportSchema.parse(input);
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function rawExportFilename(session: VocalMeasurementSession): string {
  const date = session.startedAt.slice(0, 10);
  return `vocal-raw-${date}-${session.sessionId}.json`;
}
