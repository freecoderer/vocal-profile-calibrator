import type { VocalMeasurementSession } from "../schema/measurement-session.schema";
import { createEmptySession, createManualAttempt } from "./raw-session";

/** Demo RAW attempts — not a real voice measurement. */
export function createDemoSession(): VocalMeasurementSession {
  const session = createEmptySession({ startingNote: "C3" });
  const notes = [
    { note: "C3", effort: 1 as const, passed: true },
    { note: "B2", effort: 2 as const, passed: true },
    { note: "Bb2", effort: 3 as const, passed: true },
    { note: "A2", effort: 4 as const, passed: true },
    { note: "Ab2", effort: 5 as const, passed: false },
    { note: "C3", effort: 1 as const, passed: true, direction: "ascending" as const },
    { note: "C#3", effort: 1 as const, passed: true, direction: "ascending" as const },
    { note: "D3", effort: 2 as const, passed: true, direction: "ascending" as const },
    { note: "E4", effort: 2 as const, passed: true, direction: "ascending" as const },
    { note: "G4", effort: 3 as const, passed: true, direction: "ascending" as const },
    { note: "C5", effort: 4 as const, passed: true, direction: "ascending" as const },
    { note: "E5", effort: 5 as const, passed: false, direction: "ascending" as const },
  ];

  session.status = "review";
  session.attempts = notes.map((row, index) =>
    createManualAttempt({
      targetNote: row.note,
      attemptNumber: 1,
      direction: row.direction ?? "descending",
      effort: row.effort,
      passed: row.passed,
      vocalMode: "unknown",
      note: `demo attempt ${index + 1}`,
    }),
  );
  session.updatedAt = new Date().toISOString();
  return session;
}
